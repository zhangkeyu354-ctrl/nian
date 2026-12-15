import { roomSyncGuard } from "../room-sync-guard.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  SD_EVENTS,
  type SDClientCommand,
  type SDLobbyAction,
  type SDRoomSnapshot,
} from "../../../../packages/shared/src/sd-protocol.ts";
import type { Ack } from "../../../../packages/shared/src/protocol.ts";

const tokenKey = (code: string) => "sd-seat-" + code;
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
export const savedName = () => store.get("sd-name") ?? "";

/** 大家可以同时点、和先后无关的操作：版本号变了就用最新的自动重发 */
const SIMULTANEOUS = new Set<string>([]);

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

export const createSDRoom = () => call<{ code: string }>(SD_EVENTS.create, {});

export function useSDRoom(code: string, credentials?: { token?: string }) {
  const [snap, setSnap] = useState<SDRoomSnapshot | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(true);
  const [emotes, setEmotes] = useState<{ name: string; emoji: string; at: number }[]>([]);
  const offset = useRef(0);
  const latest = useRef<SDRoomSnapshot | null>(null);
  useEffect(() => {
    const s = socket();
    const accept = (v: SDRoomSnapshot) => {
      const cur = latest.current;
      if (cur && v.match === cur.match && v.stage === cur.stage && v.version < cur.version) return;
      latest.current = v;
      offset.current = v.serverNow - Date.now();
      setSnap(v);
    };
    const clearSeat = () => { try { localStorage.removeItem(tokenKey(code)); } catch {} };
    const join = async () => {
      const res = await call<{ snapshot: SDRoomSnapshot; replaced?: boolean }>(SD_EVENTS.join, { code, token: credentials?.token ?? store.get(tokenKey(code)) });
      if (!res.ok) return setError(res.error);
      if (res.replaced) clearSeat();
      setError(res.replaced ? "座位已在其他设备登录" : "");
      accept(res.snapshot);
    };
    const onUpdate = (v: SDRoomSnapshot) => v.code === code && accept(v);
    const onConnect = () => {
      setConnected(true);
      void join();
    };
    const onDisconnect = () => setConnected(false);
    const unbind = bindTokenReclaim(s, "sd", () => code, fresh => {
      store.set(tokenKey(code), fresh);
      void join();
    }, setError, () => {
      clearSeat();
      void join().then(() => setError("座位已在其他设备登录"));
    });
    s.on(SD_EVENTS.update, onUpdate);
    const onEmote = (m: { name: string; emoji: string; at: number }) => {
      const at = Date.now();
      setEmotes((list) => [...list.filter((x) => at - x.at < 3000), { ...m, at }]);
      setTimeout(() => setEmotes((list) => list.filter((x) => Date.now() - x.at < 2900)), 3000);
    };
    s.on(SD_EVENTS.emoted, onEmote);
    (window as unknown as { render_game_to_text?: () => string }).render_game_to_text = () => JSON.stringify(latest.current);
    const stopGuard = roomSyncGuard(s, "sd", () => code, () => latest.current?.version, join);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    if (s.connected) onConnect();
    return () => {
      stopGuard();
      unbind();
      s.off(SD_EVENTS.update, onUpdate);
      s.off(SD_EVENTS.emoted, onEmote);
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
    };
  }, [code]);

  async function claim(name: string) {
    const res = await call<{ token: string; pending?: boolean }>(SD_EVENTS.claim, { code, name });
    if (!res.ok) return res.error;
    if (res.pending) return "等待房主确认是你本人";
    store.set(tokenKey(code), res.token);
    store.set("sd-name", name);
    const again = await call<{ snapshot: SDRoomSnapshot }>(SD_EVENTS.join, { code, token: res.token });
    if (again.ok) {
      latest.current = again.snapshot;
      setSnap(again.snapshot);
    }
    return null;
  }
  async function lobby(action: SDLobbyAction) {
    const token = credentials?.token ?? store.get(tokenKey(code));
    if (!token) return "请先加入房间";
    const res = await call(SD_EVENTS.lobby, { code, token, action });
    return res.ok ? null : res.error;
  }
  async function send(command: SDClientCommand) {
    const token = credentials?.token ?? store.get(tokenKey(code));
    if (!token) return "请先加入房间";
    let res = await call(SD_EVENTS.command, { code, token, command });
    // 大家同时出牌/传牌/点继续时，别人的操作会让版本号先变；这几种操作与先后无关，用最新版本号自动重发，不让玩家「再点一次」
    for (let n = 0; !res.ok && SIMULTANEOUS.has(command.type) && n < 4; n++) {
      if (!/画面已更新/.test(res.error)) break;
      await new Promise((r) => setTimeout(r, 60 + n * 90));
      const version = latest.current?.version;
      if (version === undefined) break;
      res = await call(SD_EVENTS.command, { code, token, command: { ...command, version } });
    }
    return res.ok ? null : res.error;
  }
  const now = () => Date.now() + offset.current;
  const emote = (emoji: string) => { void call(SD_EVENTS.emote, { emoji }); };
  return { snap, error, connected, socket: socket(), now, claim, lobby, send, emotes, emote };
}
