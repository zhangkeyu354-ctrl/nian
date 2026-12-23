import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { RoomAction, RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import type { Ack } from "../../../../packages/shared/src/protocol.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { roomSyncGuard } from "../room-sync-guard.ts";
import { setNickname } from "../nickname.ts";

/** 出包魔法师（ab）和续作（aw）共用：game 传代号 */
export type Game = "ab" | "aw";
const TIMEOUT = "网络超时，请再试一次";
export const seatKey = (game: Game, code: string) => game + "-seat-" + code;
const cookie = (game: Game, code: string) => `zl_s_${game}_seat_${code}`;
/** 座位凭证存两份：微信有时会清掉 localStorage。 */
function readSeat(game: Game, code: string) {
  try { const v = localStorage.getItem(seatKey(game, code)); if (v) return v; } catch { /* 无痕模式 */ }
  try { return decodeURIComponent(document.cookie.split("; ").find(x => x.startsWith(cookie(game, code) + "="))?.split("=")[1] ?? ""); } catch { return ""; }
}
function writeSeat(game: Game, code: string, token: string) {
  try { if (token) localStorage.setItem(seatKey(game, code), token); else localStorage.removeItem(seatKey(game, code)); } catch { /* 无痕模式 */ }
  try { document.cookie = `${cookie(game, code)}=${encodeURIComponent(token)}; Path=/; Max-Age=${token ? 86400 : 0}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`; } catch { /* 禁用 cookie */ }
}
const call = <T extends object>(s: Socket, event: string, data: object): Promise<Ack<T>> => new Promise(resolve => s.timeout(6500).emit(event, data, (err: unknown, r?: Ack<T>) => resolve(!err && r ? r : { ok: false, error: TIMEOUT })));
const connect = () => io({ transports: ["websocket", "polling"] });

/** 开新房。同一次点击只开一间：刷新、重复渲染都回到同一间。 */
const making = new Map<string, Promise<Ack<{ code: string }>>>();
export function createRoom(game: Game, nonce: string) {
  let id = /^[a-f0-9]{32}$/.test(nonce) ? nonce : "";
  if (!id) {
    try { id = sessionStorage.getItem(game + "-create") ?? ""; } catch { /* 无痕模式 */ }
    if (!id) id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
    try { sessionStorage.setItem(game + "-create", id); } catch { /* 无痕模式 */ }
  }
  const old = making.get(game + id); if (old) return old;
  const s = connect(), p = call<{ code: string }>(s, game + ":create", { requestId: id }).finally(() => { making.delete(game + id); s.disconnect(); if (!nonce) try { sessionStorage.removeItem(game + "-create"); } catch { /* 无痕模式 */ } });
  making.set(game + id, p); return p;
}

export function useRoom<V, O, M>(game: Game, code: string, partyToken?: string) {
  type Snap = RoomSnapshot<V, O>;
  const [snap, setSnap] = useState<Snap | null>(null), [online, setOnline] = useState(false), [error, setError] = useState("");
  const socket = useRef<Socket | null>(null), latest = useRef<Snap | null>(null), token = useRef(""), syncRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    const s = connect(); let alive = true, run = 0, joining: Promise<void> | null = null;
    socket.current = s; latest.current = null; token.current = partyToken ?? readSeat(game, code); setSnap(null); setOnline(false); setError("");
    const accept = (n: Snap) => { const old = latest.current; if (!alive || n.code !== code || old && n.version < old.version) return; latest.current = n; setSnap(n); };
    const sync = () => {
      if (!s.connected || !alive) return Promise.resolve(); if (joining) return joining;
      const mine = ++run;
      joining = (async () => {
        const go = () => call<{ snapshot: Snap; replaced?: boolean }>(s, game + ":join", { code, token: token.current || undefined });
        let r = await go(); if (!r.ok && r.error === TIMEOUT && mine === run && s.connected) r = await go();
        if (!alive || mine !== run || !s.connected) return;
        if (!r.ok) { setError(r.error); return; }
        if (r.replaced && !partyToken) { writeSeat(game, code, ""); token.current = ""; }
        accept(r.snapshot); setOnline(true); setError(r.replaced ? "座位已经在别的设备上登录" : "");
      })().finally(() => { if (mine === run) joining = null; });
      return joining;
    };
    syncRef.current = sync;
    const off = () => { run++; joining = null; setOnline(false); };
    s.on("connect", () => void sync()); s.on("disconnect", off); s.on(game + ":update", accept);
    const guard = roomSyncGuard(s, game, () => code, () => latest.current?.version, sync);
    const unbind = bindTokenReclaim(s, game, () => code, fresh => { if (partyToken) return; token.current = fresh; writeSeat(game, code, fresh); off(); setError(""); void sync(); }, setError,
      () => { if (partyToken) return; token.current = ""; writeSeat(game, code, ""); latest.current = null; setSnap(null); off(); void sync(); });
    const timer = window.setInterval(() => { if (s.connected && !latest.current) void sync(); }, 12_000);
    return () => { alive = false; run++; guard(); unbind(); window.clearInterval(timer); s.disconnect(); socket.current = null; };
  }, [game, code, partyToken]);
  return {
    /** 桌上说一句话；没发出去也不打扰 */
    say(k: number) { socket.current?.emit(game + ":say", { code, token: token.current, k }, () => {}); },
    snap, online, error, socket: socket.current, retry: () => syncRef.current(),
    async claim(name: string): Promise<string | null> {
      const s = socket.current; if (!s?.connected) return "正在连接，请稍等";
      const r = await call<{ token?: string; pending?: boolean }>(s, game + ":claim", { code, name });
      if (!r.ok) return r.error; if (r.pending) return "这个昵称已有座位，正在等原设备或房主确认"; if (!r.token) return "没能入座，请重试";
      token.current = r.token; writeSeat(game, code, r.token); setNickname(name); await syncRef.current(); return null;
    },
    async act(action: RoomAction<M, O>): Promise<string | null> {
      const s = socket.current; if (!s?.connected) return "网络断了，正在重连";
      const r = await call(s, game + ":act", { code, token: token.current, version: latest.current?.version, action });
      if (!r.ok && r.error === TIMEOUT) await syncRef.current();
      return r.ok ? null : r.error;
    },
  };
}
export type Net<V, O, M> = ReturnType<typeof useRoom<V, O, M>>;
