import { roomSyncGuard } from "../room-sync-guard.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  DD_EVENTS as E,
  type DDAction,
  type DDSnapshot,
  type DDAck,
} from "../../../../packages/shared/src/dd-protocol.ts";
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
export function useDDRoom(credentials?: { code?: string; token?: string }) {
  const [snapshot, setSnapshot] = useState<DDSnapshot | null>(null),
    [online, setOnline] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [settingNotice, setSettingNotice] = useState(""),
    [emotes, setEmotes] = useState<{ seat: number; emoji: string; at: number }[]>([]);
  const socket = useRef<Socket | null>(null),
    latest = useRef<DDSnapshot | null>(null),
    busy = useRef(false),
    code = useRef(
      credentials?.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "",
    ),
    token = useRef(credentials?.token ?? storage.get("dd:" + code.current) ?? "");
  const offset = useRef(0);
  const noticeTimer = useRef<number | null>(null);
  const inflight = useRef(0);
  const apply = (s: DDSnapshot) => {
    // 连点掷骰时还有请求在路上，别让较旧的序号覆盖本地已用掉的序号
    const prev = latest.current;
    if (inflight.current > 0 && prev?.code === s.code && (prev.nextSeq ?? 0) > (s.nextSeq ?? 0)) s = { ...s, nextSeq: prev.nextSeq };
    if (prev?.code === s.code && (prev.count !== s.count || prev.family !== s.family || (prev.wordPack ?? "classic") !== (s.wordPack ?? "classic")) && s.mySeat && s.mySeat !== s.hostId && s.players.some(p => p.id === s.mySeat && p.ready)) {
      setSettingNotice("房主改了设置，你仍保持已准备");
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      noticeTimer.current = window.setTimeout(() => setSettingNotice(""), 5000);
    }
    latest.current = s;
    offset.current = s.serverNow - Date.now();
    setSnapshot(s);
  };
  const request = (event: string, data: unknown): Promise<DDAck> =>
    new Promise((resolve) => {
      if (!socket.current?.connected)
        return resolve({ ok: false, error: "连接已断开，正在重连…" });
      socket.current
        .timeout(8000)
        .emit(event, data, (err: Error | null, ack: DDAck) => {
          if (ack?.snapshot) apply(ack.snapshot);
          resolve(err ? { ok: false, error: "连接超时，请重试" } : ack);
        });
    });
  const clearSeat = () => {
    token.current = "";
    try { localStorage.removeItem("dd:" + code.current); } catch {}
  };
  const sync = async () => {
    if (!code.current) return;
    const a = await request(E.join, {
      code: code.current,
      ...(token.current ? { token: token.current } : {}),
    });
    if (a.replaced) clearSeat();
    if (!a.ok) setError(a.error ?? "无法加入房间");
  };
  useEffect(() => {
    const s = io({ transports: ["websocket", "polling"] });
    socket.current = s;
    bindTokenReclaim(s, "dd", () => code.current, fresh => {
      token.current = fresh;
      storage.set("dd:" + code.current, fresh);
      setError("");
      void sync();
    }, setError, () => {
      clearSeat();
      void sync();
      setError("座位已在其他设备登录");
    });
    const onConnect = () => {
      setOnline(true);
      void sync();
    };
    s.on("connect", onConnect);
    if (s.connected) onConnect();
    s.on("disconnect", () => setOnline(false));
    s.on("connect_error", () => setOnline(false));
    s.on(E.update, apply);
    const stopGuard = roomSyncGuard(s, "dd", () => code.current, () => latest.current?.version, sync);
    s.on(E.emoted, (m: { seat: number; emoji: string; at: number }) => {
      setEmotes((list) => [...list.filter((x) => Date.now() - x.at < 3000), { ...m, at: Date.now() }]);
      setTimeout(() => setEmotes((list) => list.filter((x) => Date.now() - x.at < 2900)), 3000);
    });
    window.render_game_to_text = () => JSON.stringify(latest.current);
    return () => {
      stopGuard();
      s.disconnect();
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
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
    if (a.pending) {
      setError("等待房主确认是你本人");
      return false;
    }
    if (a.ok && a.token) {
      token.current = a.token;
      storage.set("dd:" + code.current, a.token);
      return true;
    }
    setError(a.error ?? "无法入座");
    return false;
  };
  return {
    settingNotice,
    snapshot,
    socket: socket.current,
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
        history.replaceState(null, "", "/?game=dd&room=" + a.code);
        return claim(name);
      }),
    join: (room: string, name: string) =>
      lock(async () => {
        code.current = room.trim().toUpperCase();
        token.current = storage.get("dd:" + code.current) ?? "";
        const a = await request(E.join, {
          code: code.current,
          ...(token.current ? { token: token.current } : {}),
        });
        if (a.replaced) clearSeat();
        if (!a.ok) {
          setError(a.error ?? "房间不存在");
          return false;
        }
        history.replaceState(null, "", "/?game=dd&room=" + code.current);
        return a.snapshot?.mySeat ? true : claim(name);
      }),
    claim: (name: string) => lock(() => claim(name)),
    emotes,
    /** 存草稿（不广播，不占操作序号）；失败时静默，下次再存 */
    saveDrawing: async (drawing: unknown) => {
      const s = latest.current;
      if (!s || !token.current || !socket.current?.connected) return false;
      return new Promise<boolean>((resolve) =>
        socket.current!.timeout(8000).emit("dd:save", { code: s.code, token: token.current, drawing }, (err: Error | null, a: DDAck) => resolve(!err && !!a?.ok)),
      );
    },
    /** 不排队的操作（掷骰要能连点） */
    fire: (action: DDAction) => {
      const s = latest.current;
      if (!s || !token.current) return;
      const seq = s.nextSeq ?? 1;
      latest.current = { ...s, nextSeq: seq + 1 };
      inflight.current++;
      void request(E.action, { code: s.code, token: token.current, version: s.version, seq, action }).then((a) => {
        inflight.current--;
        if (!a.ok && !a.snapshot) void sync();
      });
    },
    emote: (emoji: string) => {
      socket.current?.emit(E.emote, { emoji }, () => {});
    },
    act: (action: DDAction) =>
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
        }
        return a.ok;
      }),
  };
}
