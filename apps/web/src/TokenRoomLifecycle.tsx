import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Socket } from "socket.io-client";
import { useRoomDissolve } from "./RoomDissolve.tsx";
import { SeatReclaimDialog } from "./SeatReclaimDialog.tsx";

export type TokenRoomAck = { pending?: boolean; replaced?: boolean };
type SwapSeatPlayer = { id: string; name?: string | null; seat?: number; bot?: unknown };
type SwapOffer = { game: string; code: string; id: string; fromName: string; deadline: number };

export function bindTokenReclaim(socket: Socket, game: string, code: () => string, accepted: (token: string) => void, rejected: (error: string) => void, replaced: () => void) {
  const isHere = (event: { game: string; code: string }) => event.game === game && event.code === code();
  const resultReceived = (result: { game: string; code: string; token?: string; error?: string }) => {
    if (!isHere(result)) return;
    if (result.token) accepted(result.token);
    else rejected(result.error ?? "房主未同意");
  };
  const seatReplaced = (event: { game: string; code: string }) => { if (isHere(event)) replaced(); };
  socket.on("seat:reclaim-result", resultReceived);
  socket.on("seat:reclaim-replaced", seatReplaced);
  return () => {
    socket.off("seat:reclaim-result", resultReceived);
    socket.off("seat:reclaim-replaced", seatReplaced);
  };
}

export function TokenRoomLifecycle({ socket, game, code, host, buttonClass, tokenKey = `${game}:${code}`, actionTarget, party, mySeatId, players, inGame, children }: {
  socket: Socket | null;
  game: string;
  code: string;
  host: boolean;
  buttonClass: string;
  tokenKey?: string;
  actionTarget?: string;
  party?: boolean;
  mySeatId?: string | null;
  players?: SwapSeatPlayer[];
  inGame?: boolean;
  children: ReactNode;
}) {
  if (!socket || !code) return children;
  return <ConnectedRoom socket={socket} game={game} code={code} host={host} buttonClass={buttonClass} tokenKey={tokenKey} actionTarget={actionTarget} party={party} mySeatId={mySeatId} players={players} inGame={inGame}>{children}</ConnectedRoom>;
}

export function tokenRoomView(room: { socket: Socket | null; snapshot: { code: string; mySeat: string | number | null; hostId: string | null; players: { id: string; name?: string | null; seat: number; bot?: unknown }[]; view?: unknown } | null }, game: string, party: boolean, buttonClass: string, content: ReactNode, actionTarget?: string) {
  const snapshot = room.snapshot;
  const seatId = typeof snapshot?.mySeat === "number" ? snapshot.players.find(player => player.seat === snapshot.mySeat)?.id : snapshot?.mySeat;
  return <TokenRoomLifecycle socket={room.socket} game={game} code={snapshot?.code ?? ""} host={!party && !!seatId && seatId === snapshot?.hostId} buttonClass={buttonClass} actionTarget={actionTarget} party={party} mySeatId={seatId ?? null} players={snapshot?.players} inGame={!!snapshot?.view}>{content}</TokenRoomLifecycle>;
}

function ConnectedRoom({ socket, game, code, host, buttonClass, tokenKey, actionTarget, party, mySeatId, players, inGame, children }: {
  socket: Socket; game: string; code: string; host: boolean; buttonClass: string; tokenKey: string; actionTarget?: string; party?: boolean; mySeatId?: string | null; players?: SwapSeatPlayer[]; inGame?: boolean; children: ReactNode;
}) {
  const dissolve = useRoomDissolve(socket, game, code, tokenKey);
  const [target, setTarget] = useState<Element | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapMsg, setSwapMsg] = useState("");
  const [swapBusy, setSwapBusy] = useState(false);
  const [swapOffers, setSwapOffers] = useState<SwapOffer[]>([]);
  const [paused, setPaused] = useState(false);
  const swapOffer = swapOffers[0];
  const canSwap = !party && !inGame && !!mySeatId && (players?.length ?? 0) >= 2;
  const canPause = !party && !!inGame && !!mySeatId;

  useEffect(() => { if (!inGame) setPaused(false); }, [inGame]);
  useEffect(() => {
    const onOffer = (item: SwapOffer) => {
      if (item.game === game && item.code === code) setSwapOffers(q => [...q.filter(x => x.id !== item.id), item]);
    };
    const onClosed = (item: { game: string; code: string; id: string }) => {
      if (item.game === game && item.code === code) setSwapOffers(q => q.filter(x => x.id !== item.id));
    };
    const onResult = (item: { game: string; code: string; ok: boolean; error?: string }) => {
      if (item.game !== game || item.code !== code) return;
      setSwapBusy(false);
      if (item.ok) { setSwapMsg("座位已交换"); setSwapOpen(false); }
      else setSwapMsg(item.error ?? "交换座位未完成");
    };
    socket.on("seat:swap-offer", onOffer);
    socket.on("seat:swap-closed", onClosed);
    socket.on("seat:swap-result", onResult);
    return () => {
      socket.off("seat:swap-offer", onOffer);
      socket.off("seat:swap-closed", onClosed);
      socket.off("seat:swap-result", onResult);
    };
  }, [socket, game, code]);

  const requestSwap = async (targetId: string) => {
    setSwapBusy(true);
    setSwapMsg("");
    try {
      const res = await socket.timeout(5000).emitWithAck(`seat:swap-request:${game}`, { code, targetId }) as { ok: boolean; pending?: boolean; swapped?: boolean; error?: string };
      if (!res.ok) { setSwapMsg(res.error ?? "换座失败"); setSwapBusy(false); }
      else if (res.swapped) { setSwapMsg("座位已交换"); setSwapOpen(false); setSwapBusy(false); }
      else if (res.pending) { setSwapMsg("已发出换座请求，等待对方确认…"); }
    } catch {
      setSwapMsg("换座请求超时，请重试");
      setSwapBusy(false);
    }
  };
  const decideSwap = async (allow: boolean) => {
    if (!swapOffer) return;
    setSwapBusy(true);
    try { await socket.timeout(5000).emitWithAck(`seat:swap-decide:${game}`, { code, id: swapOffer.id, allow }); }
    finally { setSwapBusy(false); setSwapOffers(q => q.filter(x => x.id !== swapOffer.id)); }
  };

  useLayoutEffect(() => { if ((host || canSwap || canPause) && actionTarget) setTarget(document.querySelector(actionTarget)); });
  if (dissolve.closed) return <section><p role="status">房间已解散</p><a href="/">返回大厅</a></section>;
  const hasActions = host || canSwap || canPause;
  const action = <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
    {canSwap && <button type="button" className={buttonClass} onClick={() => { setSwapMsg(""); setSwapOpen(true); }}>换座</button>}
    {canPause && <button type="button" className={buttonClass} onClick={() => setPaused(true)}>暂离</button>}
    {host && <button type="button" className={buttonClass} disabled={dissolve.busy} onClick={dissolve.dissolve}>解散房间</button>}
    {dissolve.error && <span role="alert">{dissolve.error}</span>}
  </span>;
  return <>
    <SeatReclaimDialog socket={socket} game={game} code={code} />
    {swapOffer && createPortal(<div className="seat-reclaim-backdrop">
      <section className="seat-reclaim-dialog" role="alertdialog" aria-modal="true" aria-label="交换座位请求">
        <h2>交换座位请求</h2>
        <p>「{swapOffer.fromName}」想和你交换座位，同意吗？</p>
        <div>
          <button type="button" disabled={swapBusy} onClick={() => void decideSwap(false).catch(() => {})}>拒绝</button>
          <button type="button" disabled={swapBusy} onClick={() => void decideSwap(true).catch(() => {})}>同意交换</button>
        </div>
      </section>
    </div>, document.body)}
    {swapOpen && canSwap && createPortal(<div className="seat-reclaim-backdrop" onClick={() => setSwapOpen(false)}>
      <section className="seat-reclaim-dialog" role="dialog" aria-modal="true" aria-label="交换座位" onClick={e => e.stopPropagation()}>
        <h2>选择要交换的座位</h2>
        <div style={{ display: "grid", gap: 8, margin: "10px 0" }}>
          {(players ?? []).map((p, idx) => p.id === mySeatId ? null : (
            <button key={p.id} type="button" disabled={swapBusy} onClick={() => void requestSwap(p.id)}>
              {(p.seat ?? idx) + 1} 号 · {p.name || "玩家"}{p.bot ? "（人机，直接换）" : "（需对方同意）"}
            </button>
          ))}
        </div>
        {swapMsg && <p role="status">{swapMsg}</p>}
        <button type="button" onClick={() => setSwapOpen(false)}>关闭</button>
      </section>
    </div>, document.body)}
    {paused && canPause && createPortal(<div className="seat-reclaim-backdrop">
      <section className="seat-reclaim-dialog" role="dialog" aria-modal="true" aria-label="已暂离">
        <h2>你已暂离</h2>
        <p>座位与对局进度已保留，随时可以回到原座位继续。</p>
        <button type="button" onClick={() => setPaused(false)}>回到原座位</button>
      </section>
    </div>, document.body)}
    {children}
    {hasActions && (target ? createPortal(action, target) : <section>{action}</section>)}
  </>;
}
