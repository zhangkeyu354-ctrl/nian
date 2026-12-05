import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";

export function clearRoomCredential(game: string, code: string, tokenKey: string) {
  try {
    localStorage.removeItem(tokenKey);
    localStorage.removeItem(`hall:hide-resume:${game}:${code}`);
  } catch { /* browser may block storage */ }
}

export function useRoomDissolve(socket: Socket | null, game: string, code: string, tokenKey: string) {
  const [closedCode, setClosedCode] = useState("");
  const [remaining, setRemaining] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!socket) return;
    const event = `room:dissolved:${game}`;
    const closed = (room: { code: string }) => {
      if (room.code !== code) return;
      clearRoomCredential(game, code, tokenKey);
      setClosedCode(code);
    };
    socket.on(event, closed);
    return () => { socket.off(event, closed); };
  }, [socket, game, code, tokenKey]);

  const dissolve = () => {
    if (!socket || remaining || !window.confirm("解散这个房间？本局将结束。")) return;
    setRemaining(true);
    setError("");
    socket.timeout(8000).emit(`room:dissolve:${game}`, { code }, (timeout: Error | null, result?: { ok: boolean; error?: string }) => {
      setRemaining(false);
      if (!result?.ok) setError(timeout ? "连接超时，请重试" : result?.error ?? "解散失败");
    });
  };
  return { closed: !!code && closedCode === code, dissolve, busy: remaining, error };
}
