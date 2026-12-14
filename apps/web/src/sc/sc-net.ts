import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { roomSyncGuard } from "../room-sync-guard.ts";
import { io, type Socket } from "socket.io-client";
import {
  SC_EVENTS as E,
  type SCAction,
  type SCSnapshot,
  type SCAck,
} from "../../../../packages/shared/src/sc-protocol.ts";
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
export function useSCRoom(credentials?: { code?: string; token?: string }) {
  const [snapshot, setSnapshot] = useState<SCSnapshot | null>(null),
    [online, setOnline] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const socket = useRef<Socket | null>(null),
    latest = useRef<SCSnapshot | null>(null),
    busy = useRef(false),
    code = useRef(
      credentials?.code ??
        new URLSearchParams(location.search).get("room")?.toUpperCase() ??
        "",
    ),
    token = useRef(
      credentials?.token ?? storage.get("sc:" + code.current) ?? "",
    );
  const offset = useRef(0);
  const apply = (s: SCSnapshot) => {
    if (latest.current?.code === s.code && latest.current.version > s.version)
      return;
    latest.current = s;
    offset.current = s.serverNow - Date.now();
    setSnapshot(s);
  };
  const request = (event: string, data: unknown): Promise<SCAck> =>
    new Promise((resolve) => {
      if (!socket.current?.connected)
        return resolve({ ok: false, error: "连接已断开，正在重连…" });
      socket.current
        .timeout(8000)
        .emit(event, data, (err: Error | null, ack: SCAck) => {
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
    if (!a.ok) setError(a.error ?? "无法加入房间");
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
    const stopGuard = roomSyncGuard(s, "sc", () => code.current, () => latest.current?.version, sync);
    // 换设备接回座位：原设备 / 房主同意后发来新凭证；本设备的座位被别处接走时清掉旧凭证
    const stopReclaim = bindTokenReclaim(s, "sc", () => code.current, (fresh) => {
      token.current = fresh;
      storage.set("sc:" + code.current, fresh);
      setError("");
      void sync();
    }, setError, () => {
      token.current = "";
      try { localStorage.removeItem("sc:" + code.current); } catch {}
      void sync();
      setError("座位已在其他设备登录");
    });

    return () => {
      stopReclaim();
      stopGuard();
      s.disconnect();
      socket.current = null;
    };
  }, []);
  const lock = async (fn: () => Promise<boolean>): Promise<boolean | null> => {
    if (busy.current) return null; // 上一个请求还没回来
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
    if ((a as { pending?: boolean }).pending) {
      setError("这个昵称已有座位，正在请原设备或房主确认，确认后自动回到原座位");
      return false;
    }
    if (a.ok && a.token) {
      token.current = a.token;
      storage.set("sc:" + code.current, a.token);
      return true;
    }
    setError(a.error ?? "无法入座");
    return false;
  };
  return {
    snapshot,
    socketRef: socket,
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
        history.replaceState(null, "", "/?game=sc&room=" + a.code);
        return claim(name);
      }),
    join: (room: string, name: string) =>
      lock(async () => {
        code.current = room.trim().toUpperCase();
        token.current = storage.get("sc:" + code.current) ?? "";
        const a = await request(E.join, {
          code: code.current,
          ...(token.current ? { token: token.current } : {}),
        });
        if (!a.ok) {
          setError(a.error ?? "房间不存在");
          return false;
        }
        history.replaceState(null, "", "/?game=sc&room=" + code.current);
        return a.snapshot?.mySeat !== null && a.snapshot?.mySeat !== undefined
          ? true
          : claim(name);
      }),
    claim: (name: string) => lock(() => claim(name)),
    act: (action: SCAction) =>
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
