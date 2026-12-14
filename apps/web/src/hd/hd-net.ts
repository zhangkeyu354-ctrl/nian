import { useEffect, useRef, useState } from "react";
import { roomSyncGuard } from "../room-sync-guard.ts";
import { io, type Socket } from "socket.io-client";
import {
  HD_EVENTS as E,
  type HDAction,
  type HDSnapshot,
  type HDAck,
} from "../../../../packages/shared/src/hd-protocol.ts";
const storage = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
};
export function useHDRoom(credentials?: { code?: string; token?: string }) {
  const [snapshot, setSnapshot] = useState<HDSnapshot | null>(null),
    [online, setOnline] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [emotes, setEmotes] = useState<{ seat: number; emoji: string; at: number }[]>([]);
  const socket = useRef<Socket | null>(null),
    latest = useRef<HDSnapshot | null>(null),
    busy = useRef(false),
    code = useRef(
      credentials?.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "",
    ),
    token = useRef(credentials?.token ?? storage.get("hd:" + code.current) ?? "");
  const offset = useRef(0);
  const apply = (s: HDSnapshot) => {
    latest.current = s;
    offset.current = s.serverNow - Date.now();
    setSnapshot(s);
  };
  const clearSeat = (roomCode: string) => {
    token.current = "";
    try {
      localStorage.removeItem("hd:" + roomCode);
      localStorage.removeItem("hall:hide-resume:hd:" + roomCode);
    } catch { /* browser may block storage */ }
  };
  const request = (event: string, data: unknown): Promise<HDAck> =>
    new Promise((resolve) => {
      if (!socket.current?.connected)
        return resolve({ ok: false, error: "连接已断开，正在重连…" });
      socket.current
        .timeout(8000)
        .emit(event, data, (err: Error | null, ack: HDAck) => {
          if (ack?.snapshot) apply(ack.snapshot);
          resolve(err ? { ok: false, error: "连接超时，请重试" } : ack);
        });
    });
  const sync = async () => {
    if (!code.current) return;
    const a = await request(E.join, {
      code: code.current,
      ...(token.current ? { token: token.current } : {}),
    });
    if (a.replaced) { clearSeat(code.current); setError("座位已在其他设备登录"); }
    else if (!a.ok) setError(a.error ?? "无法加入房间");
  };
  useEffect(() => {
    const s = io({ transports: ["websocket", "polling"] });
    socket.current = s;
    const onConnect = () => {
      setOnline(true);
      void sync();
    };
    s.on("connect", onConnect);
    if (s.connected) onConnect();
    s.on("disconnect", () => setOnline(false));
    s.on("connect_error", () => setOnline(false));
    s.on(E.update, apply);
    const stopGuard = roomSyncGuard(s, "hd", () => code.current, () => latest.current?.version, sync);
    s.on(E.dissolved, ({ code: closed }: { code: string }) => {
      if (closed !== code.current) return;
      clearSeat(closed);
      location.assign("/");
    });
    s.on("seat:reclaim-result", (result: { game: string; code: string; token?: string; error?: string }) => {
      if (result.game !== "hd" || result.code !== code.current) return;
      if (!result.token) { setError(result.error ?? "房主未同意"); return; }
      token.current = result.token;
      storage.set("hd:" + code.current, result.token);
      setError("");
      void sync();
    });
    s.on("seat:reclaim-replaced", (result: { game: string; code: string }) => {
      if (result.game !== "hd" || result.code !== code.current) return;
      token.current = "";
      setError("座位已在其他设备登录");
    });
    s.on(E.emoted, (m: { seat: number; emoji: string; at: number }) => {
      setEmotes((list) => [...list.filter((x) => Date.now() - x.at < 3000), { ...m, at: Date.now() }]);
      setTimeout(() => setEmotes((list) => list.filter((x) => Date.now() - x.at < 2900)), 3000);
    });
    window.render_game_to_text = () => JSON.stringify(latest.current);
    return () => {
      stopGuard();
      s.disconnect();
      socket.current = null;
    };
  }, []);
  const lock = async (fn: () => Promise<boolean>) => {
    if (busy.current) return false;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      return await fn();
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const claim = async (name: string) => {
    const a = await request(E.claim, { code: code.current, name });
    if (a.ok && a.token) {
      token.current = a.token;
      storage.set("hd:" + code.current, a.token);
      return true;
    }
    setError(a.pending ? "等待房主确认是你本人" : a.error ?? "无法入座");
    return false;
  };
  return {
    snapshot,
    socket: socket.current,
    managedByParty: !!credentials?.code,
    dissolve: () => lock(async () => {
      if (!code.current || !token.current) return false;
      const result = await request(E.dissolve, { code: code.current, token: token.current });
      if (!result.ok) setError(result.error ?? "解散失败");
      return result.ok;
    }),
    online,
    pending,
    error,
    setError,
    offset,
    create: (name: string) =>
      lock(async () => {
        if (!name.trim()) {
          setError("请填写昵称");
          return false;
        }
        const a = await request(E.create, {});
        if (!a.ok || !a.code) {
          setError(a.error ?? "创建失败");
          return false;
        }
        code.current = a.code;
        token.current = "";
        history.replaceState(null, "", "/?game=hd&room=" + a.code);
        return claim(name);
      }),
    join: (room: string, name: string) =>
      lock(async () => {
        code.current = room.trim().toUpperCase();
        token.current = storage.get("hd:" + code.current) ?? "";
        const a = await request(E.join, {
          code: code.current,
          ...(token.current ? { token: token.current } : {}),
        });
        if (!a.ok) {
          setError(a.error ?? "房间不存在");
          return false;
        }
        history.replaceState(null, "", "/?game=hd&room=" + code.current);
        return a.snapshot?.mySeat ? true : claim(name);
      }),
    claim: (name: string) => lock(() => claim(name)),
    emotes,
    emote: (emoji: string) => {
      socket.current?.emit(E.emote, { emoji }, () => {});
    },
    act: (action: HDAction) =>
      lock(async () => {
        const s = latest.current;
        if (!s || !token.current) return false;
        const a = await request(E.action, {
          code: s.code,
          token: token.current,
          version: s.version,
          seq: s.nextSeq,
          action,
        });
        if (!a.ok) {
          setError(a.error ?? "操作失败");
          if (!a.snapshot) await sync();
        } else if (action.type === "LEAVE") clearSeat(s.code);
        return a.ok;
      }),
  };
}
