import type { ReactNode } from "react";
import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Socket } from "socket.io-client";
import { useRoomDissolve } from "./RoomDissolve.tsx";
import { SeatReclaimDialog } from "./SeatReclaimDialog.tsx";

export type TokenRoomAck = { pending?: boolean; replaced?: boolean };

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

export function TokenRoomLifecycle({ socket, game, code, host, buttonClass, tokenKey = `${game}:${code}`, actionTarget, children }: {
  socket: Socket | null;
  game: string;
  code: string;
  host: boolean;
  buttonClass: string;
  tokenKey?: string;
  actionTarget?: string;
  children: ReactNode;
}) {
  if (!socket || !code) return children;
  return <ConnectedRoom socket={socket} game={game} code={code} host={host} buttonClass={buttonClass} tokenKey={tokenKey} actionTarget={actionTarget}>{children}</ConnectedRoom>;
}

export function tokenRoomView(room: { socket: Socket | null; snapshot: { code: string; mySeat: string | number | null; hostId: string | null; players: { id: string; seat: number }[] } | null }, game: string, party: boolean, buttonClass: string, content: ReactNode, actionTarget?: string) {
  const snapshot = room.snapshot;
  const seatId = typeof snapshot?.mySeat === "number" ? snapshot.players.find(player => player.seat === snapshot.mySeat)?.id : snapshot?.mySeat;
  return <TokenRoomLifecycle socket={room.socket} game={game} code={snapshot?.code ?? ""} host={!party && !!seatId && seatId === snapshot?.hostId} buttonClass={buttonClass} actionTarget={actionTarget}>{content}</TokenRoomLifecycle>;
}

function ConnectedRoom({ socket, game, code, host, buttonClass, tokenKey, actionTarget, children }: {
  socket: Socket; game: string; code: string; host: boolean; buttonClass: string; tokenKey: string; actionTarget?: string; children: ReactNode;
}) {
  const dissolve = useRoomDissolve(socket, game, code, tokenKey);
  const [target, setTarget] = useState<Element | null>(null);
  useLayoutEffect(() => { if (host && actionTarget) setTarget(document.querySelector(actionTarget)); });
  if (dissolve.closed) return <section><p role="status">房间已解散</p><a href="/">返回大厅</a></section>;
  const action = <span><button type="button" className={buttonClass} disabled={dissolve.busy} onClick={dissolve.dissolve}>解散房间</button>{dissolve.error && <span role="alert">{dissolve.error}</span>}</span>;
  return <>
    <SeatReclaimDialog socket={socket} game={game} code={code} />
    {children}
    {host && (target ? createPortal(action, target) : <section>{action}</section>)}
  </>;
}
