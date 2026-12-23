/** 犯罪现场的联机：建房、入座、重连、发指令。界面不碰 socket。 */
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { CS_EVENTS, type CSNightAction } from "../../../../packages/shared/src/cs-protocol.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { roomSyncGuard } from "../room-sync-guard.ts";
import type { Ack, Snapshot } from "./types.ts";

export const storageKey = (code: string) => `crime-scene:${code.toUpperCase()}`;
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* 无痕模式 */ } };

export function useCrimeRoom(credentials: { code?: string; token?: string }) {
  const [code, setCodeState] = useState(credentials.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const socketRef = useRef<Socket | null>(null), codeRef = useRef(code), version = useRef<number | undefined>(undefined);
  /** 手机和服务器的钟差多少，倒计时都按服务器的钟算 */
  const offset = useRef(0);
  const setCode = (c: string) => { codeRef.current = c; setCodeState(c); };
  const accept = useCallback((s: Snapshot) => {
    if (s.now && !s.paused) offset.current = s.now - Date.now();
    version.current = s.version; setSnapshot(s);
  }, []);
  const send = useCallback(async (event: string, payload: object): Promise<Ack> => {
    const socket = socketRef.current;
    if (!socket?.connected) throw new Error("连接中断，请稍后重试");
    const result = await socket.timeout(10_000).emitWithAck(event, payload) as Ack;
    if (!result.ok) throw new Error(result.error ?? "操作失败");
    if (result.snapshot) accept(result.snapshot);
    if (result.privateMessage) setError(result.privateMessage);
    return result;
  }, [accept]);
  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    try { setError(""); await action(); return true; }
    catch (cause) { setError(cause instanceof Error && !/timed out/.test(cause.message) ? cause.message : "网络有点慢，请再试一次"); return false; }
    finally { setBusy(false); }
  }, []);
  const tokenOf = useCallback(() => credentials.token ?? (codeRef.current ? read(storageKey(codeRef.current)) : null), [credentials.token]);

  useEffect(() => {
    const socket = io({ transports: ["websocket"], reconnection: true });
    socketRef.current = socket;
    const replaced = () => { write(storageKey(codeRef.current), null); setSnapshot(null); setError("座位已在其他设备登录"); };
    const resume = async (roomCode: string, token: string) => { if ((await send(CS_EVENTS.join, { code: roomCode, token })).replaced) replaced(); };
    const back = async () => { const token = tokenOf(); if (codeRef.current && token) await run(() => resume(codeRef.current, token)); };
    bindTokenReclaim(socket, "cs", () => codeRef.current, (fresh) => { write(storageKey(codeRef.current), fresh); void run(() => resume(codeRef.current, fresh)); }, setError, replaced);
    socket.on(CS_EVENTS.update, (next: Snapshot) => { if (next.code === codeRef.current) accept(next); });
    const stopGuard = roomSyncGuard(socket, "cs", () => codeRef.current, () => version.current, back);
    socket.on("connect", () => void back());
    socket.on("connect_error", () => setError("无法连接游戏服务器"));
    return () => { stopGuard(); socket.disconnect(); socketRef.current = null; };
  }, [accept, run, send, tokenOf]);

  const claim = async (roomCode: string, name: string) => {
    if (!name.trim()) throw new Error("请先填写昵称");
    const upper = roomCode.toUpperCase();
    const result = await send(CS_EVENTS.claim, { code: upper, name: name.trim() });
    setCode(upper);
    history.replaceState({}, "", `/?game=crime-scene&room=${upper}`);
    if (result.pending) { setError("等待房主确认是你本人"); return; }
    if (!result.token || !result.snapshot) throw new Error("加入房间失败");
    write(storageKey(upper), result.token);
    accept(result.snapshot);
  };
  const auth = () => ({ code: codeRef.current, token: tokenOf() });
  return {
    socket: socketRef.current, code, setCode, snapshot, error, setError, busy, offset,
    create: (name: string) => run(async () => { if (!name.trim()) throw new Error("请先填写昵称"); const r = await send(CS_EVENTS.create, {}); if (!r.code) throw new Error("建房失败"); await claim(r.code, name); }),
    join: (name: string) => run(async () => { if (!codeRef.current.trim()) throw new Error("请输入房间号"); await claim(codeRef.current, name); }),
    lobby: (action: object) => run(() => send(CS_EVENTS.lobby, { ...auth(), action })),
    act: (command: object) => run(() => send(CS_EVENTS.command, { ...auth(), command })),
    chat: (text: string) => run(() => send(CS_EVENTS.chat, { ...auth(), text })),
    assist: (action: CSNightAction) => run(() => send(CS_EVENTS.nightAssist, { ...auth(), action })),
  };
}
export type Room = ReturnType<typeof useCrimeRoom>;
