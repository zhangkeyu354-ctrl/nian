import { roomSyncGuard } from "../room-sync-guard.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  KB_EVENTS,
  type KBLobbyAction,
  type KBRoomSnapshot,
} from "../../../../packages/shared/src/kb-protocol.ts";
import type { Ack } from "../../../../packages/shared/src/protocol.ts";

const tokenKey = (code: string) => "kb-seat-" + code;
export const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* 隐私模式：刷新后需重新加入 */
    }
  },
};
export const savedName = () => store.get("kb-name") ?? store.get("rr-name") ?? store.get("cn-name") ?? "";

let shared: Socket | null = null;
const socket = () => (shared ??= io({ transports: ["websocket", "polling"] }));
const call = <T>(ev: string, payload: unknown) =>
  new Promise<Ack<T>>((ok) =>
    socket()
      .timeout(8000)
      .emit(ev, payload, (err: unknown, res: Ack<T>) =>
        ok(err ? { ok: false, error: "连接服务器超时，请检查网络。" } : res),
      ),
  );

export const createKBRoom = () => call<{ code: string }>(KB_EVENTS.create, {});

export function useKBRoom(code: string, credentials?: { token?: string }) {
  const [snap, setSnap] = useState<KBRoomSnapshot | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(true);
  const offset = useRef(0);
  const latest = useRef<KBRoomSnapshot | null>(null);
  useEffect(() => {
    const s = socket();
    const accept = (v: KBRoomSnapshot) => {
      const cur = latest.current;
      if (cur && v.round === cur.round && v.stage === cur.stage && v.version < cur.version) return;
      latest.current = v;
      offset.current = v.serverNow - Date.now();
      setSnap(v);
    };
    const clearSeat = () => { try { localStorage.removeItem(tokenKey(code)); } catch {} };
    const join = async () => {
      const res = await call<{ snapshot: KBRoomSnapshot; replaced?: boolean }>(KB_EVENTS.join, { code, token: credentials?.token ?? store.get(tokenKey(code)) });
      if (!res.ok) return setError(res.error);
      if (res.replaced) clearSeat();
      setError(res.replaced ? "座位已在其他设备登录" : "");
      accept(res.snapshot);
    };
    const onUpdate = (v: KBRoomSnapshot) => v.code === code && accept(v);
    const onConnect = () => {
      setConnected(true);
      void join();
    };
    const onDisconnect = () => setConnected(false);
    const unbind = bindTokenReclaim(s, "kb", () => code, fresh => {
      store.set(tokenKey(code), fresh);
      void join();
    }, setError, () => {
      clearSeat();
      void join().then(() => setError("座位已在其他设备登录"));
    });
    s.on(KB_EVENTS.update, onUpdate);
    const stopGuard = roomSyncGuard(s, "kb", () => code, () => latest.current?.version, join);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    if (s.connected) onConnect();
    return () => {
      stopGuard();
      unbind();
      s.off(KB_EVENTS.update, onUpdate);
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
    };
  }, [code]);

  async function claim(name: string) {
    const res = await call<{ token: string; pending?: boolean }>(KB_EVENTS.claim, { code, name });
    if (!res.ok) return res.error;
    if (res.pending) return "等待房主或其他玩家上线确认";
    store.set(tokenKey(code), res.token);
    store.set("kb-name", name);
    const again = await call<{ snapshot: KBRoomSnapshot }>(KB_EVENTS.join, { code, token: res.token });
    if (again.ok) {
      latest.current = again.snapshot;
      setSnap(again.snapshot);
    }
    return null;
  }
  async function lobby(action: KBLobbyAction) {
    const token = credentials?.token ?? store.get(tokenKey(code));
    if (!token) return "请先加入房间";
    const res = await call(KB_EVENTS.lobby, { code, token, action });
    return res.ok ? null : res.error;
  }
  async function play(cardIds: string[], version: number) {
    const token = credentials?.token ?? store.get(tokenKey(code));
    if (!token) return "请先加入房间";
    const res = await call(KB_EVENTS.command, { code, token, command: { type: "PLAY", cardIds, version } });
    return res.ok ? null : res.error;
  }
  const now = () => Date.now() + offset.current;
  return { snap, error, connected, socket: socket(), now, claim, lobby, play };
}
