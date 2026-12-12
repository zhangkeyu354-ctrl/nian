import { roomSyncGuard } from "../room-sync-guard.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  LT_EVENTS,
  type LTClientCommand,
  type LTEmoted,
  type LTLobbyAction,
  type LTRoomSnapshot,
} from "../../../../packages/shared/src/lt-protocol.ts";
import type { Ack } from "../../../../packages/shared/src/protocol.ts";

const tokenKey = (code: string) => "lt-seat-" + code;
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
export const savedName = () => store.get("lt-name") ?? "";

/** 骗子酒馆是轮流出牌，没有同时操作 */
const SIMULTANEOUS = new Set<string>();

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

export const createLTRoom = () => call<{ code: string }>(LT_EVENTS.create, {});

export function useLTRoom(code: string, credentials?: { token?: string }) {
  const [snap, setSnap] = useState<LTRoomSnapshot | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(true);
  const [emotes, setEmotes] = useState<LTEmoted[]>([]);
  const offset = useRef(0);
  const latest = useRef<LTRoomSnapshot | null>(null);
  useEffect(() => {
    const s = socket();
    const accept = (v: LTRoomSnapshot) => {
      const cur = latest.current;
      if (cur && v.match === cur.match && v.stage === cur.stage && v.version < cur.version) return;
      latest.current = v;
      offset.current = v.serverNow - Date.now();
      setSnap(v);
    };
    const clearSeat = () => { try { localStorage.removeItem(tokenKey(code)); } catch {} };
    const join = async () => {
      const res = await call<{ snapshot: LTRoomSnapshot; replaced?: boolean }>(LT_EVENTS.join, { code, token: credentials?.token ?? store.get(tokenKey(code)) });
      if (!res.ok) return setError(res.error);
      if (res.replaced) clearSeat();
      setError(res.replaced ? "座位已在其他设备登录" : "");
      accept(res.snapshot);
    };
    const onUpdate = (v: LTRoomSnapshot) => v.code === code && accept(v);
    const onConnect = () => {
      setConnected(true);
      void join();
    };
    const onDisconnect = () => setConnected(false);
    const unbind = bindTokenReclaim(s, "lt", () => code, fresh => {
      store.set(tokenKey(code), fresh);
      void join();
    }, setError, () => {
      clearSeat();
      void join().then(() => setError("座位已在其他设备登录"));
    });
    s.on(LT_EVENTS.update, onUpdate);
    const onEmote = (m: LTEmoted) => {
      const at = Date.now();
      setEmotes((list) => [...list.filter((x) => at - x.at < 3000), { ...m, at }]);
      setTimeout(() => setEmotes((list) => list.filter((x) => Date.now() - x.at < 2900)), 3000);
    };
    s.on(LT_EVENTS.emoted, onEmote);
    (window as unknown as { render_game_to_text?: () => string }).render_game_to_text = () => JSON.stringify(latest.current);
    const stopGuard = roomSyncGuard(s, "lt", () => code, () => latest.current?.version, join);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    if (s.connected) onConnect();
    return () => {
      stopGuard();
      unbind();
      s.off(LT_EVENTS.update, onUpdate);
      s.off(LT_EVENTS.emoted, onEmote);
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
    };
  }, [code]);

  async function claim(name: string) {
    const res = await call<{ token: string; pending?: boolean }>(LT_EVENTS.claim, { code, name });
    if (!res.ok) return res.error;
    if (res.pending) return "等待房主或其他玩家上线确认";
    store.set(tokenKey(code), res.token);
    store.set("lt-name", name);
    const again = await call<{ snapshot: LTRoomSnapshot }>(LT_EVENTS.join, { code, token: res.token });
    if (again.ok) {
      latest.current = again.snapshot;
      setSnap(again.snapshot);
    }
    return null;
  }
  async function lobby(action: LTLobbyAction) {
    const token = credentials?.token ?? store.get(tokenKey(code));
    if (!token) return "请先加入房间";
    const res = await call(LT_EVENTS.lobby, { code, token, action });
    return res.ok ? null : res.error;
  }
  async function send(command: LTClientCommand) {
    const token = credentials?.token ?? store.get(tokenKey(code));
    if (!token) return "请先加入房间";
    let res = await call(LT_EVENTS.command, { code, token, command });
    // 大家同时出牌/传牌/点继续时，别人的操作会让版本号先变；这几种操作与先后无关，用最新版本号自动重发，不让玩家「再点一次」
    for (let n = 0; !res.ok && SIMULTANEOUS.has(command.type) && n < 4; n++) {
      if (!/画面已更新/.test(res.error)) break;
      await new Promise((r) => setTimeout(r, 60 + n * 90));
      const version = latest.current?.version;
      if (version === undefined) break;
      res = await call(LT_EVENTS.command, { code, token, command: { ...command, version } });
    }
    return res.ok ? null : res.error;
  }
  const now = () => Date.now() + offset.current;
  const emote = (emoji: string, target?: number) => { void call(LT_EVENTS.emote, { emoji, target }); };
  const poke = (seat: number) => { void call(LT_EVENTS.emote, { poke: seat }); };
  return { snap, error, connected, socket: socket(), now, claim, lobby, send, emotes, emote, poke };
}
