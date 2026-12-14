import { safeGet, safeSet } from "./storage.ts";
import { roomSyncGuard } from "../room-sync-guard.ts";
import { bindTokenReclaim, type TokenRoomAck } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  enqueueEffects,
  ackEffects,
  type EffectBatch,
} from "./effect-queue.ts";
import {
  XB_EVENTS as E,
  type XBSnapshot,
  type XBEffect,
} from "../../../../packages/shared/src/xb-protocol.ts";
interface Reply extends TokenRoomAck {
  ok: boolean;
  error?: string;
  code?: string;
  token?: string;
  snapshot?: XBSnapshot;
}
export function useXB(code: string, partyToken?: string) {
  const [snapshot, setSnapshot] = useState<XBSnapshot | null>(null),
    [connected, setConnected] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [batches, setBatches] = useState<EffectBatch[]>([]);
  const effectSerial = useRef(0);
  const latest = useRef<XBSnapshot | null>(null);
  const socket = useRef<Socket | null>(null),
    pending = useRef(false);
  const send = (event: string, data: object): Promise<Reply> =>
    new Promise((resolve, reject) => {
      const s = socket.current;
      if (!s?.connected) {
        reject(Error("连接已断开，输入已保留，正在重连"));
        return;
      }
      s.timeout(8000).emit(event, data, (err: Error | null, r: Reply) =>
        err
          ? reject(Error("服务器暂未回应，请重连后确认结果"))
          : r?.ok
            ? resolve(r)
            : reject(Error(r?.error ?? "操作未成功，请重试")),
      );
    });
  useEffect(() => {
    const s = io({ reconnection: true });
    socket.current = s;
    const key = "xb-token:" + code;
    const removeSeat = () => { try { localStorage.removeItem(key); } catch {} };
    const replaced = () => {
      removeSeat();
      setSnapshot(null);
      setError("座位已在其他设备登录");
    };
    const update = (v: XBSnapshot) => {
      if (latest.current && latest.current.version > v.version) return;
      latest.current = v;
      setSnapshot(v);
    };
    const sync = async () => {
      const token = partyToken ?? safeGet("local", key);
      if (!code || !token) return;
      try {
        const result = await send(E.join, { code, token });
        if (result.replaced) replaced();
        if (result.snapshot) update(result.snapshot);
      } catch (error) { setError(error instanceof Error ? error.message : "同步失败"); }
    };
    const unbind = bindTokenReclaim(s, "xb", () => code, token => {
      safeSet("local", key, token);
      send(E.join, { code, token }).then(result => {
        if (result.replaced) return replaced();
        if (result.snapshot) update(result.snapshot);
        setError("");
      }).catch(error => setError(error.message));
    }, setError, replaced);
    const onConnect = () => {
      const token = partyToken ?? safeGet("local", key);
      setError("");
      if (code && token) {
        send(E.join, { code, token })
          .then((r) => {
            if (r.replaced) replaced();
            if (r.snapshot) update(r.snapshot);
            setConnected(true);
          })
          .catch((e) => {
            setError(e.message);
            setConnected(false);
          });
      } else setConnected(true);
    };
    s.on("connect", onConnect);
    if (s.connected) onConnect();
    s.on("disconnect", () => setConnected(false));
    s.on(E.update, update);
    const stopGuard = roomSyncGuard(s, "xb", () => code, () => latest.current?.version, sync);
    s.on(E.effects, (items: XBEffect[]) => {
      const id = ++effectSerial.current;
      setBatches((old) => enqueueEffects(old, id, items));
    });
    s.on(E.fun, (funHits: Record<string, number>) =>
      setSnapshot((old) => (old ? { ...old, funHits } : old)),
    );
    return () => {
      stopGuard();
      unbind();
      s.disconnect();
      socket.current = null;
    };
  }, [code]);
  async function run(event: string, data: object) {
    if (pending.current) return null;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await send(event, data);
      if (r.pending) {
        setError("等待房主确认是你本人");
        return null;
      }
      if (r.snapshot) setSnapshot(r.snapshot);
      if (r.token) safeSet("local", "xb-token:" + code, r.token);
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败");
      return null;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const consumeEffects = (through: number) =>
    setBatches((old) => ackEffects(old, through));
  return {
    snapshot,
    socket: socket.current,
    connected,
    error,
    busy,
    batches,
    consumeEffects,
    run,
    setError,
  };
}
