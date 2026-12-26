import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { HgAction, HgSnapshot } from "../../../../packages/halli-galli/src/protocol.ts";
import type { Ack } from "../../../../packages/shared/src/protocol.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { roomSyncGuard } from "../room-sync-guard.ts";
import { setNickname } from "../nickname.ts";

const TIMEOUT = "网络超时，请再试一次", LOST = "请先重新确认座位";
export const seatKey = (code: string) => "hg-seat-" + code;
const cookie = (code: string) => "zl_s_hg_seat_" + code;
/** 座位凭证存两份：微信有时会清掉 localStorage。 */
function readSeat(code: string) {
  try { const v = localStorage.getItem(seatKey(code)); if (v) return v; } catch { /* 无痕模式 */ }
  try { return decodeURIComponent(document.cookie.split("; ").find(x => x.startsWith(cookie(code) + "="))?.split("=")[1] ?? ""); } catch { return ""; }
}
function writeSeat(code: string, token: string) {
  try { if (token) localStorage.setItem(seatKey(code), token); else localStorage.removeItem(seatKey(code)); } catch { /* 无痕模式 */ }
  try { document.cookie = `${cookie(code)}=${encodeURIComponent(token)}; Path=/; Max-Age=${token ? 86400 : 0}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`; } catch { /* 禁用 cookie */ }
}
const call = <T extends object>(s: Socket, event: string, data: object): Promise<Ack<T>> => new Promise(resolve => s.timeout(6500).emit(event, data, (err: unknown, r?: Ack<T>) => resolve(!err && r ? r : { ok: false, error: TIMEOUT })));
const connect = () => io({ transports: ["websocket", "polling"] });

/** 开新房。同一次点击只开一间：刷新、重复渲染都回到同一间。 */
const making = new Map<string, Promise<Ack<{ code: string }>>>();
export function createRoom(nonce: string) {
  let id = /^[a-f0-9]{32}$/.test(nonce) ? nonce : "";
  if (!id) {
    try { id = sessionStorage.getItem("hg-create") ?? ""; } catch { /* 无痕模式 */ }
    if (!id) id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
    try { sessionStorage.setItem("hg-create", id); } catch { /* 无痕模式 */ }
  }
  const old = making.get(id); if (old) return old;
  const s = connect(), p = call<{ code: string }>(s, "hg:create", { requestId: id }).finally(() => { making.delete(id); s.disconnect(); if (!nonce) try { sessionStorage.removeItem("hg-create"); } catch { /* 无痕模式 */ } });
  making.set(id, p); return p;
}

export function useHgRoom(code: string, partyToken?: string) {
  const [snap, setSnap] = useState<HgSnapshot | null>(null), [online, setOnline] = useState(false), [error, setError] = useState(""), [rtt, setRtt] = useState(0);
  const socket = useRef<Socket | null>(null), latest = useRef<HgSnapshot | null>(null), token = useRef(""), syncRef = useRef<() => Promise<void>>(async () => {}), up = useRef(false);
  /** 连着但没有回音：换一条新的连接，等它接回座位 */
  const reopen = async () => { const s = socket.current; if (!s) return; s.disconnect(); s.connect(); for (let i = 0; i < 60 && !up.current && socket.current === s; i++) await new Promise(r => setTimeout(r, 100)); };
  useEffect(() => {
    const s = connect(); let alive = true, run = 0, joining: Promise<void> | null = null;
    socket.current = s; latest.current = null; token.current = partyToken ?? readSeat(code); setSnap(null); up.current = false; setOnline(false); setError("");
    // 入座时服务器给的一定是最新的。服务器重启后版本号可能变小，不能拿旧号码挡住它，不然画面再也不动。
    const accept = (n: HgSnapshot, sure = false) => { const old = latest.current; if (!alive || n.code !== code || !sure && old && n.version < old.version) return; latest.current = n; setSnap(n); };
    const sync = () => {
      if (!s.connected || !alive) return Promise.resolve(); if (joining) return joining;
      const mine = ++run;
      joining = (async () => {
        const go = () => call<{ snapshot: HgSnapshot; replaced?: boolean }>(s, "hg:join", { code, token: token.current || undefined });
        let r = await go(); if (!r.ok && r.error === TIMEOUT && mine === run && s.connected) r = await go();
        if (!alive || mine !== run || !s.connected) return;
        if (!r.ok) { if (r.error === TIMEOUT) { s.disconnect(); s.connect(); } else setError(r.error); return; }
        if (r.replaced && !partyToken) { writeSeat(code, ""); token.current = ""; }
        accept(r.snapshot, true); up.current = true; setOnline(true); setError(r.replaced ? "座位已经在别的设备上登录" : "");
      })().finally(() => { if (mine === run) joining = null; });
      return joining;
    };
    syncRef.current = sync;
    const off = () => { run++; joining = null; up.current = false; setOnline(false); };
    s.on("connect", () => void sync()); s.on("disconnect", off); s.on("hg:update", accept); s.on("hg:ping", (m: { t: number; rtt: number }) => { s.emit("hg:pong", m.t); setRtt(m.rtt); });
    const guard = roomSyncGuard(s, "hg", () => code, () => latest.current?.version, sync);
    const unbind = bindTokenReclaim(s, "hg", () => code, fresh => { if (partyToken) return; token.current = fresh; writeSeat(code, fresh); off(); setError(""); void sync(); }, setError,
      () => { if (partyToken) return; token.current = ""; writeSeat(code, ""); latest.current = null; setSnap(null); off(); void sync(); });
    // 连上了却没接回座位，或者被服务器断开（这种不会自动重连），都要自己再试
    const timer = window.setInterval(() => { if (!s.connected && !s.active) s.connect(); else if (s.connected && (!latest.current || !up.current)) void sync(); }, 4_000);
    return () => { alive = false; run++; guard(); unbind(); window.clearInterval(timer); s.disconnect(); socket.current = null; };
  }, [code, partyToken]);
  return {
    snap, online, error, rtt, socket: socket.current, retry: () => socket.current?.connected ? syncRef.current() : reopen(),
    async claim(name: string): Promise<string | null> {
      const s = socket.current; if (!s?.connected) return "正在连接，请稍等";
      const r = await call<{ token?: string; pending?: boolean }>(s, "hg:claim", { code, name });
      if (!r.ok) return r.error; if (r.pending) return "这个昵称已有座位，正在等原设备或房主确认"; if (!r.token) return "没能入座，请重试";
      token.current = r.token; writeSeat(code, r.token); setNickname(name); await syncRef.current(); return null;
    },
    /** 按铃、翻牌：发出去就不等了，结果看桌面。按铃只在一秒内没送到时补发一次，编号相同，服务器只算一次。返回这一下有没有算数 */
    async quick(action: HgAction): Promise<boolean> {
      const s = socket.current; if (!s?.connected) return false; const at = performance.now();
      const send = () => new Promise<Ack<{ ignored?: boolean }>>(done => s.timeout(900).emit("hg:act", { code, token: token.current, action }, (err: unknown, r?: Ack<{ ignored?: boolean }>) => done(!err && r ? r : { ok: false, error: TIMEOUT })));
      let r = await send(); if (!r.ok && r.error === LOST) { await syncRef.current(); if (performance.now() - at < 1000) r = await send(); }
      if (!r.ok) { if (r.error === TIMEOUT) void reopen(); else void syncRef.current(); return false; } return !r.ignored;
    },
    async act(action: HgAction): Promise<string | null> {
      const s = socket.current; if (!s?.connected) return "网络断了，正在重连";
      const send = () => call(s, "hg:act", { code, token: token.current, version: latest.current?.version, action }), at = () => { const v = latest.current?.view; return v ? [latest.current!.match, v.over, v.seq].join() : ""; }, was = at();
      let r = await send();
      // 服务器不认得这条连接了（多半刚重启）：接回座位再送一次
      if (!r.ok && r.error === LOST) { await syncRef.current(); r = await send(); }
      // 没有回音：重新连上看看桌面。已经往前走了，就是刚才那一下其实送到了
      if (!r.ok && r.error === TIMEOUT) { await reopen(); if (at() !== was) return null; }
      else if (!r.ok) void syncRef.current();
      return r.ok ? null : r.error;
    },
  };
}
export type HgNet = ReturnType<typeof useHgRoom>;
