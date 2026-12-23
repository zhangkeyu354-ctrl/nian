import { roomSyncGuard } from "../room-sync-guard.ts";
import { bindTokenReclaim, type TokenRoomAck } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  TW_EVENTS as E,
  type TWAction,
  type TWSnapshot,
  type TWAck,
} from "../../../../packages/shared/src/tw-protocol.ts";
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
export function useTWRoom(credentials?: { code?: string; token?: string }) {
  const [snapshot, setSnapshot] = useState<TWSnapshot | null>(null),
    [online, setOnline] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [settingNotice, setSettingNotice] = useState("");
  const socket = useRef<Socket | null>(null),
    latest = useRef<TWSnapshot | null>(null),
    busy = useRef(false),
    code = useRef(
      credentials?.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "",
    ),
    token = useRef(credentials?.token ?? storage.get("tw:" + code.current) ?? "");
  const offset = useRef(0);
  const noticeTimer = useRef<number | null>(null);
  const apply = (s: TWSnapshot) => {
    if (latest.current?.code === s.code && latest.current.version > s.version)
      return;
    const prev = latest.current;
    if (prev?.code === s.code && prev.settings.count !== s.settings.count && s.mySeat !== null && s.mySeat !== undefined && s.players[s.mySeat]?.ready && s.players[s.mySeat].id !== s.hostId) {
      setSettingNotice("房主改了设置，你仍保持已准备");
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      noticeTimer.current = window.setTimeout(() => setSettingNotice(""), 5000);
    }
    latest.current = s;
    offset.current = s.serverNow - Date.now();
    setSnapshot(s);
  };
  const request = (event: string, data: unknown): Promise<TWAck & TokenRoomAck> =>
    new Promise((resolve) => {
      if (!socket.current?.connected)
        return resolve({ ok: false, error: "连接已断开，正在重连…" });
      socket.current
        .timeout(8000)
        .emit(event, data, (err: Error | null, ack: TWAck) => {
          if (ack?.snapshot) apply(ack.snapshot);
          resolve(err ? { ok: false, error: "连接超时，请重试" } : ack);
        });
    });
  const clearSeat = () => {
    token.current = "";
    try { localStorage.removeItem("tw:" + code.current); } catch {}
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
    bindTokenReclaim(s, "tw", () => code.current, fresh => {
      token.current = fresh;
      storage.set("tw:" + code.current, fresh);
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
    const stopGuard = roomSyncGuard(s, "tw", () => code.current, () => latest.current?.version, sync);

    return () => {
      stopGuard();
      s.disconnect();
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      socket.current = null;
    };
  }, []);
  const lock = async (fn: () => Promise<boolean>): Promise<boolean> => {
    // 上一个请求（比如自动上报见过的图、图片已加载）还没回来时等它一下，别把玩家的操作吞掉
    for (let i = 0; busy.current && i < 200; i++) await new Promise((r) => setTimeout(r, 20));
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
      storage.set("tw:" + code.current, a.token);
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
        history.replaceState(null, "", "/?game=tw&room=" + a.code);
        return claim(name);
      }),
    join: (room: string, name: string) =>
      lock(async () => {
        code.current = room.trim().toUpperCase();
        token.current = storage.get("tw:" + code.current) ?? "";
        const a = await request(E.join, {
          code: code.current,
          ...(token.current ? { token: token.current } : {}),
        });
        if (a.replaced) clearSeat();
        if (!a.ok) {
          setError(a.error ?? "房间不存在");
          return false;
        }
        history.replaceState(null, "", "/?game=tw&room=" + code.current);
        return a.snapshot?.mySeat !== null && a.snapshot?.mySeat !== undefined
          ? true
          : claim(name);
      }),
    claim: (name: string) => lock(() => claim(name)),
    act: (action: TWAction) =>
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
