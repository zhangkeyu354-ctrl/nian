import type { ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { useRoomDissolve } from "./RoomDissolve.tsx";
import { SeatReclaimDialog } from "./SeatReclaimDialog.tsx";

export function bindTokenReclaim(socket: Socket, game: string, code: () => string, accepted: (token: string) => void, rejected: (error: string) => void, replaced: () => void) {
  const isHere = (event: { game: string; code: string }) => event.game === game && event.code === code();
  socket.on("seat:reclaim-result", (result: { game: string; code: string; token?: string; error?: string }) => {
    if (!isHere(result)) return;
    if (result.token) accepted(result.token);
    else rejected(result.error ?? "房主未同意");
  });
  socket.on("seat:reclaim-replaced", (event: { game: string; code: string }) => { if (isHere(event)) replaced(); });
}

export function TokenRoomLifecycle({ socket, game, code, host, buttonClass, children }: {
  socket: Socket | null;
  game: string;
  code: string;
  host: boolean;
  buttonClass: string;
  children: ReactNode;
}) {
  if (!socket || !code) return children;
  return <ConnectedRoom socket={socket} game={game} code={code} host={host} buttonClass={buttonClass}>{children}</ConnectedRoom>;
}

export function tokenRoomView(room: { socket: Socket | null; snapshot: { code: string; mySeat: string | null; hostId: string | null } | null }, game: string, party: boolean, buttonClass: string, content: ReactNode) {
  const snapshot = room.snapshot;
  return <TokenRoomLifecycle socket={room.socket} game={game} code={snapshot?.code ?? ""} host={!party && !!snapshot?.mySeat && snapshot.mySeat === snapshot.hostId} buttonClass={buttonClass}>{content}</TokenRoomLifecycle>;
}

function ConnectedRoom({ socket, game, code, host, buttonClass, children }: {
  socket: Socket; game: string; code: string; host: boolean; buttonClass: string; children: ReactNode;
}) {
  const dissolve = useRoomDissolve(socket, game, code, `${game}:${code}`);
  if (dissolve.closed) return <section><p role="status">房间已解散</p><a href="/">返回大厅</a></section>;
  return <>
    <SeatReclaimDialog socket={socket} game={game} code={code} />
    {children}
    {host && <section><button type="button" className={buttonClass} disabled={dissolve.busy} onClick={dissolve.dissolve}>解散房间</button>{dissolve.error && <p role="alert">{dissolve.error}</p>}</section>}
  </>;
}
