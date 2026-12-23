/** 传情画意联机：连接、重连、动作排队、画作按编号取一次就缓存。服务器在 apps/server/src/drawing-rooms.ts。 */
import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { gameScope, type Chunk, type Drawing, type GameView } from "../../../../packages/drawing-party/src/index.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { roomSyncGuard } from "../room-sync-guard.ts";
import { drawingId } from "../drawing/id.ts";

export interface TpSnapshot {
  code: string; version: number; mode: "tp" | "fa"; count: number; words?: boolean; host: string; me: string | null;
  players: { id: string; name: string; ready: boolean; connected: boolean }[];
  view: GameView | null; serverNow: number; ephemeral: boolean;
}
export type Album = NonNullable<GameView["albums"]>[number];
export type Page = Album["entries"][number];
/** 服务器明确拒绝的操作，和「没收到回信」区分开 */
export class Rejected extends Error {}
const KEY = "dp-token-";
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} };
export const tokenKey = (code: string) => KEY + code;

export function useTpRoom(cred: { code?: string; token?: string }) {
  const socket: Socket = useMemo(() => io({ autoConnect: false }), []);
  const [snap, setSnap] = useState<TpSnapshot | null>(null), [online, setOnline] = useState(false), [pending, setPending] = useState(0), [error, setError] = useState("");
  const [arts, setArts] = useState<Record<string, Drawing>>({});
  const code = useRef(cred.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? ""), last = useRef<TpSnapshot | null>(null), offset = useRef(0);
  const onThrow = useRef<(e: { from: string; kind: number }) => void>(() => {});
  const token = () => cred.token ?? read(KEY + code.current);

  const request = async (event: string, payload: object) => {
    let r: any;
    try { r = await socket.timeout(8000).emitWithAck(event, payload); } catch { throw Error("网络有点慢，没收到回信，再试一次"); }
    if (!r?.ok) throw new Rejected(r?.error ?? "没做成，再试一次");
    return r;
  };
  const take = (s: TpSnapshot) => {
    if (last.current?.code === s.code && s.version < last.current.version) return;
    offset.current = s.serverNow - Date.now();
    last.current = s; setSnap(s); collect(s.view);
  };
  const cache = useRef(new Map<string, Drawing>()), asking = useRef(new Set<string>());
  const publish = () => setArts(Object.fromEntries(cache.current));
  /** 新翻开的画跟着广播来，其余的按编号要一次 */
  const collect = (v: GameView | null) => {
    if (!v?.albums) return;
    const want: string[] = []; let added = false;
    for (const a of v.albums) for (const e of a.entries) {
      if (e.kind !== "drawing" || !e.drawingId || cache.current.has(e.drawingId)) continue;
      if (e.drawing) { cache.current.set(e.drawingId, e.drawing); added = true; } else if (!asking.current.has(e.drawingId)) want.push(e.drawingId);
    }
    if (added) publish();
    if (!want.length) return;
    want.forEach((id) => asking.current.add(id));
    request("dp:drawings", { code: code.current, ids: want }).then((r) => { for (const [id, d] of Object.entries(r.drawings ?? {})) cache.current.set(id, d as Drawing); publish(); })
      .catch(() => {}).finally(() => want.forEach((id) => asking.current.delete(id)));
  };
  const refresh = async (next = code.current) => {
    const r = await request("dp:join", { code: next, token: token() });
    if (r.snapshot.mode !== "tp") { location.replace(`/?game=${r.snapshot.mode}&room=${next}`); return; }
    if (r.replaced) { write(KEY + next, null); setError("座位已在其他设备登录"); }
    last.current = null; take(r.snapshot);
  };
  const guard = async (run: () => Promise<unknown>) => {
    setPending((n) => n + 1);
    try { await run(); setError(""); return true; } catch (e) { setError(""); setTimeout(() => setError((e as Error).message)); return false; } finally { setPending((n) => n - 1); }
  };
  useEffect(() => {
    const fail = (e: Error) => setError(e.message);
    const stop = roomSyncGuard(socket, "tp", () => code.current, () => last.current?.version, async () => { if (code.current) await refresh().catch(fail); });
    const up = () => { setOnline(true); if (code.current) void refresh().catch(fail); };
    socket.on("connect", up); socket.on("disconnect", () => setOnline(false));
    socket.on("dp:update", (s: TpSnapshot) => { if (s.mode === "tp" && s.code === code.current) take(s); });
    socket.on("dp:throw", (e: { from: string; kind: number }) => onThrow.current(e));
    bindTokenReclaim(socket, "tp", () => code.current, (fresh) => { write(KEY + code.current, fresh); void refresh().catch(fail); }, setError, () => { write(KEY + code.current, null); void refresh().then(() => setError("座位已在其他设备登录"), fail); });
    socket.connect(); if (socket.connected) up();
    return () => { stop(); socket.off(); socket.disconnect(); };
  }, []);

  const enter = async (next: string) => { code.current = next; history.replaceState(null, "", `/?game=tp&room=${next}`); await refresh(next); };
  const claimSeat = async (name: string) => {
    const r = await request("dp:claim", { code: code.current, name });
    if (r.pending) throw Error("等房主确认是你本人");
    write(KEY + code.current, r.token); last.current = null; take(r.snapshot);
  };
  /** 一个接一个发，连着点不会丢；按下那一刻属于哪个阶段就按哪个阶段算 */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const act = (action: object) => {
    const v = last.current?.view, scope = v ? gameScope(v) : "lobby", op = drawingId();
    const go = () => guard(async () => take((await request("dp:action", { code: code.current, token: token(), op, scope, action })).snapshot));
    const p = line.current.then(go, go); line.current = p; return p;
  };
  const first = (run: () => Promise<unknown>) => { const p = guard(run); line.current = p; return p; };
  return {
    socket, snapshot: snap, online, pending: pending > 0, error, offset, arts, act, onThrow, refresh,
    // 入座没办完之前，别的操作都排在后面等
    create: (name: string, count: number) => first(async () => { await enter((await request("dp:create", { mode: "tp", count })).code); await claimSeat(name); }),
    join: (next: string, name: string) => first(async () => { await enter(next); if (!last.current?.me) await claimSeat(name); }),
    claim: (name: string) => first(() => claimSeat(name)),
    stroke: (scope: string, chunk: Chunk) => request("dp:stroke", { code: code.current, token: token(), scope, chunk }),
    edit: (scope: string, kind: "undo" | "clear", revision: number, op: string) => request("dp:edit", { code: code.current, token: token(), scope, kind, revision, op }),
    toss: (kind: number) => void request("dp:throw", { code: code.current, token: token(), kind }).catch(() => {}),
    forget: () => { write(KEY + code.current, null); write("resume:last", null); },
  };
}
export type Room = ReturnType<typeof useTpRoom>;
