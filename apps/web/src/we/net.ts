import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { WE_EVENTS, type WeAction, type WeSnapshot } from "../../../../packages/werewords/src/protocol.ts";
import type { Ack } from "../../../../packages/shared/src/protocol.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { roomSyncGuard } from "../room-sync-guard.ts";

export const seatKey = (code: string) => "we-seat-" + code;
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const write = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* 隐私模式：刷新后要重新入座 */ } };

let shared: Socket | null = null;
const socket = () => (shared ??= io({ transports: ["websocket", "polling"] }));
const call = <T>(event: string, payload: unknown) => new Promise<Ack<T>>((ok) =>
  socket().timeout(8000).emit(event, payload, (err: unknown, res: Ack<T>) => ok(err ? { ok: false, error: "连接服务器超时，请检查网络" } : res)));

let creating: Promise<Ack<{ code: string }>> | null = null;
export const createRoom = () => (creating ??= call<{ code: string }>(WE_EVENTS.create, { requestId: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("") }).then((r) => { if (!r.ok) creating = null; return r; }));

type Loose<T> = T extends { match: number } ? Omit<T, "match"> : T;
export type WeInput = Loose<WeAction>;
export function useWe(code: string, partyToken?: string) {
  const [snap, setSnap] = useState<WeSnapshot | null>(null), [error, setError] = useState(""), [connected, setConnected] = useState(true);
  const latest = useRef<WeSnapshot | null>(null), offset = useRef(0);
  const token = () => partyToken ?? read(seatKey(code));
  useEffect(() => {
    const s = socket();
    let live = true;
    latest.current = null; setSnap(null); setError("");
    const accept = (v: WeSnapshot) => {
      if (!live || v.code !== code || (latest.current && v.version < latest.current.version)) return;
      latest.current = v; offset.current = v.serverNow - Date.now(); setSnap(v);
    };
    const join = async () => {
      const res = await call<{ snapshot: WeSnapshot; replaced?: boolean }>(WE_EVENTS.join, { code, token: token() || undefined });
      if (!live) return;
      if (!res.ok) return setError(res.error);
      if (res.replaced && !partyToken) write(seatKey(code), "");
      setError(res.replaced ? "座位已在其他设备登录" : "");
      accept(res.snapshot);
    };
    const up = () => { setConnected(true); void join(); }, down = () => setConnected(false);
    const unbind = bindTokenReclaim(s, "we", () => code, (fresh) => { if (!partyToken) { write(seatKey(code), fresh); void join(); } }, setError, () => {
      if (partyToken) return;
      write(seatKey(code), ""); latest.current = null; void join();
    });
    const guard = roomSyncGuard(s, "we", () => code, () => latest.current?.version, join);
    const text = () => JSON.stringify(latest.current);
    (window as unknown as { render_game_to_text?: () => string }).render_game_to_text = text;
    s.on(WE_EVENTS.update, accept); s.on("connect", up); s.on("disconnect", down);
    if (s.connected) up();
    return () => { live = false; guard(); unbind(); s.off(WE_EVENTS.update, accept); s.off("connect", up); s.off("disconnect", down); void call("we:leave", { code }); };
  }, [code, partyToken]);
  async function claim(name: string) {
    const res = await call<{ token: string; pending?: boolean }>(WE_EVENTS.claim, { code, name });
    if (!res.ok) return res.error;
    if (res.pending) return "等房主确认是你本人";
    write(seatKey(code), res.token); write("zl:nickname", name);
    const again = await call<{ snapshot: WeSnapshot }>(WE_EVENTS.join, { code, token: res.token });
    if (!again.ok) return again.error;
    latest.current = again.snapshot; setSnap(again.snapshot);
    return null;
  }
  async function act(input: WeInput): Promise<string | null> {
    if (!token()) return "请先入座";
    const res = await call(WE_EVENTS.act, { code, token: token(), action: { ...input, match: latest.current?.match ?? 0 } });
    return res.ok ? null : res.error;
  }
  return { snap, error, connected, socket: socket(), claim, act, now: () => Date.now() + offset.current };
}
export type Net = ReturnType<typeof useWe>;
