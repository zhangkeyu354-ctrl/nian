import { roomSyncGuard } from "../room-sync-guard.ts";
import { bindTokenReclaim, type TokenRoomAck } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  ND_EVENTS as E,
  type NDAction,
  type NDSnapshot,
  type NDAck,
} from "../../../../packages/shared/src/nd-protocol.ts";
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
export function useNDRoom(credentials?: { code?: string; token?: string }) {
  const [snapshot, setSnapshot] = useState<NDSnapshot | null>(null),
    [online, setOnline] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const socket = useRef<Socket | null>(null),
    latest = useRef<NDSnapshot | null>(null),
    busy = useRef(false),
    code = useRef(
      credentials?.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "",
    ),
    token = useRef(credentials?.token ?? storage.get("nd:" + code.current) ?? "");
  const offset = useRef(0);
  const apply = (s: NDSnapshot) => {
    if (latest.current?.code === s.code && latest.current.version > s.version)
      return;
    latest.current = s;
    offset.current = s.serverNow - Date.now();
    setSnapshot(s);
  };
  const request = (event: string, data: unknown): Promise<NDAck & TokenRoomAck> =>
    new Promise((resolve) => {
      if (!socket.current?.connected)
        return resolve({ ok: false, error: "连接已断开，正在重连…" });
      socket.current
        .timeout(8000)
        .emit(event, data, (err: Error | null, ack: NDAck) => {
          if (ack?.snapshot) apply(ack.snapshot);
          resolve(err ? { ok: false, error: "连接超时，请重试" } : ack);
        });
    });
  const clearSeat = () => {
    token.current = "";
    try { localStorage.removeItem("nd:" + code.current); } catch {}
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
    bindTokenReclaim(s, "nd", () => code.current, fresh => {
      token.current = fresh;
      storage.set("nd:" + code.current, fresh);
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
    const stopGuard = roomSyncGuard(s, "nd", () => code.current, () => latest.current?.version, sync);

    return () => {
      stopGuard();
      s.disconnect();
      socket.current = null;
    };
  }, []);
  const lock = async (fn: () => Promise<boolean>) => {
    // 上一个操作还没回来就等一等，不吞掉这次点击
    for (let i = 0; busy.current && i < 60; i++) await new Promise((r) => setTimeout(r, 50));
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
      storage.set("nd:" + code.current, a.token);
      return true;
    }
    setError(a.error ?? "无法入座");
    return false;
  };
  return {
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
        history.replaceState(null, "", "/?game=nd&room=" + a.code);
        return claim(name);
      }),
    join: (room: string, name: string) =>
      lock(async () => {
        code.current = room.trim().toUpperCase();
        token.current = storage.get("nd:" + code.current) ?? "";
        const a = await request(E.join, {
          code: code.current,
          ...(token.current ? { token: token.current } : {}),
        });
        if (a.replaced) clearSeat();
        if (!a.ok) {
          setError(a.error ?? "房间不存在");
          return false;
        }
        history.replaceState(null, "", "/?game=nd&room=" + code.current);
        return a.snapshot?.mySeat !== null && a.snapshot?.mySeat !== undefined
          ? true
          : claim(name);
      }),
    claim: (name: string) => lock(() => claim(name)),
    act: (action: NDAction) =>
      lock(async () => {
        const s = latest.current;
        if (!s || !token.current) return false;
        const once = (now: NDSnapshot) => request(E.action, {
          code: now.code,
          token: token.current,
          version: now.version,
          seq: now.nextSeq,
          round: now.view?.round,
          action,
        });
        let a = await once(s);
        // 别人刚好同时操作，局面版本变了：同一轮同一阶段就按最新的再发一次
        if (!a.ok && /状态已更新/.test(a.error ?? "")) {
          if (!a.snapshot) await sync();
          const n = latest.current;
          if (n && n.view?.round === s.view?.round && n.view?.phase === s.view?.phase && n.version !== s.version) a = await once(n);
        }
        if (!a.ok) {
          setError(a.error ?? "操作失败");
          if (!a.snapshot) await sync();
        }
        return a.ok;
      }),
  };
}
