import type { Socket } from "socket.io-client";

/** A small version probe repairs missed pushes without polling private snapshots. */
export function roomSyncGuard(
  socket: Socket,
  game: string,
  code: () => string,
  localVersion: () => number | undefined,
  sync: () => Promise<unknown>,
  probeToken?: (roomCode: string) => string | null,
  repairOnConnect = true, // Caller may already perform an authenticated join on every connect.
) {
  let lastResponse = Date.now();
  let probing = false;
  let syncing = false;
  const repair = async () => {
    if (!socket.connected || !code() || syncing) return;
    syncing = true;
    try { await sync(); } finally { syncing = false; }
  };
  const probe = async () => {
    const roomCode = code();
    if (!socket.connected || !roomCode || probing) return;
    const token = probeToken?.(roomCode);
    if (probeToken && !token) return;
    probing = true;
    try {
      const answer = await socket.timeout(4000).emitWithAck(`room:version:${game}`, { code: roomCode, ...(token ? { token } : {}) }) as { ok: boolean; version?: number };
      lastResponse = Date.now();
      if (answer.ok && typeof answer.version === "number" && (localVersion() ?? -1) < answer.version) await repair();
    } catch {
      if (Date.now() - lastResponse > 20_000) {
        socket.disconnect();
        socket.connect();
      }
    } finally { probing = false; }
  };
  const onVisible = () => { if (document.visibilityState === "visible") void repair(); };
  const onOnline = () => void repair();
  const onConnect = () => { lastResponse = Date.now(); if (repairOnConnect) void repair(); };
  const onMessage = () => { lastResponse = Date.now(); };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", onOnline);
  socket.on("connect", onConnect);
  socket.onAny(onMessage);
  const timer = window.setInterval(() => void probe(), 5_000);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", onOnline);
    socket.off("connect", onConnect);
    socket.offAny(onMessage);
  };
}
