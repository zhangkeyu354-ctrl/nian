import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { CA_EVENTS as E, type CaAck, type CaCommand, type CaRoomView } from "../../../../packages/shared/src/ca-protocol.ts";
import type { CaAction } from "../../../../packages/shared/src/ca/types.ts";
import { getNickname, setNickname } from "../nickname.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { roomSyncGuard } from "../room-sync-guard.ts";

export type CaCredentials = { code: string; token: string };
type CaTableStamp = Pick<CaRoomView, "code" | "match" | "version">;
export const caHref = (code = "") => "/?game=ca" + (code ? "&room=" + encodeURIComponent(code) : "");
const CODE = /^[A-HJ-NP-Z2-9]{4}$/;
const normal = (code: string) => code.trim().toUpperCase();
const key = (code: string) => "ca-seat-" + code;
function roomInUrl() {
  const c = normal(new URLSearchParams(location.search).get("room") ?? "");
  return CODE.test(c) ? c : "";
}
// Site-wide installSeatBackup handles the matching localStorage key and its WeChat cookie backup.
function tokenFor(code: string) {
  if (!code) return "";
  try { const s = localStorage.getItem(key(code)); if (s) return s; } catch { /* no persistent storage */ }
  try { return sessionStorage.getItem(key(code)) ?? ""; } catch { return ""; }
}
function remember(code: string, token: string) {
  if (!CODE.test(code)) return;
  try { if (token) localStorage.setItem(key(code), token); else localStorage.removeItem(key(code)); } catch {}
  try { if (token) sessionStorage.setItem(key(code), token); else sessionStorage.removeItem(key(code)); } catch {}
}
const OFFLINE_HINT="还没连上服务器，请稍候。", RECONNECT_HINT="连接中断，正在尝试重新连线。";
const fail = (error: string): CaAck => ({ ok: false, error });
async function ask(socket: Socket, event: string, payload: object): Promise<CaAck> {
  if (!socket.connected) return fail(OFFLINE_HINT);
  try { return await socket.timeout(7500).emitWithAck(event, payload) as CaAck; }
  catch { return fail("还没收到服务器回应，请先核对桌面再重试。"); }
}
function idempotencyKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

export function useCaNet(party?: CaCredentials) {
  const [socket] = useState(() => io({ autoConnect: false, forceNew: true, transports: ["websocket", "polling"] }));
  const [code, setCode] = useState(() => party?.code ?? roomInUrl());
  const [room, setRoom] = useState<CaRoomView | null>(null);
  const [online, setOnline] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [duplicateName, setDuplicateName] = useState("");
  const [pendingClaim, setPendingClaim] = useState(false), [closed, setClosed] = useState(false);
  const current = useRef({ code, token: party?.token ?? tokenFor(code) });
  const seen = useRef<CaRoomView | null>(null), locked = useRef(false);
  const opening = useRef<{ name: string; key: string } | null>(null);
  const partyMode = !!party;
  function install(v?: CaRoomView) {
    if (!v || current.current.code !== v.code || (seen.current && seen.current.version > v.version)) return;
    seen.current = v; setRoom(v);
  }
  function select(c: string, token: string, rewrite: boolean) {
    current.current = { code: c, token };
    seen.current = null; setRoom(null); setCode(c); setError(""); setDuplicateName(""); setPendingClaim(false); setClosed(false);
    if (rewrite) history.replaceState(null, "", caHref(c));
  }
  async function join(): Promise<CaAck> {
    const who = current.current;
    if (!who.code) return { ok: true };
    let out = await ask(socket, E.join, { code: who.code, token: who.token || undefined });
    if (who !== current.current) return fail("房间已变更。");
    if (out.parent && !partyMode) { location.assign("/?party=" + encodeURIComponent(out.parent)); return out; }
    if (!partyMode && !out.ok && who.token && out.error?.includes("凭证")) {
      remember(who.code, ""); who.token = "";
      out = await ask(socket, E.join, { code: who.code });
      if (who !== current.current) return fail("房间已变更。");
    }
    if (out.ok) { install(out.snapshot); setError(""); }
    else setError(out.error ?? "没能进入房间。");
    return out;
  }

  useEffect(() => {
    const connected = () => { setOnline(true); setError(previous=>previous===OFFLINE_HINT||previous===RECONNECT_HINT?"":previous); };
    const disconnected = () => { setOnline(false); setPendingClaim(false); };
    const connectError = () => { setOnline(false); setError(RECONNECT_HINT); };
    const ended = (e: { code: string; reason?: string }) => {
      if (e.code !== current.current.code) return;
      if (!partyMode) remember(e.code, "");
      select("", "", !partyMode); setClosed(true); setError(e.reason ?? "房间已由房主关闭。");
    };
    const unbind = bindTokenReclaim(socket, "ca", () => current.current.code, token => {
      if (partyMode) return;
      current.current = { code: current.current.code, token };
      remember(current.current.code, token); setPendingClaim(false); setDuplicateName("");
      void join();
    }, msg => { setPendingClaim(false); setError(msg); }, () => {
      if (partyMode) return;
      remember(current.current.code, "");
      current.current = { code: current.current.code, token: "" }; setPendingClaim(false);
      void join().then(() => setError("座位已转移到经确认的新设备。"));
    });
    const stop = roomSyncGuard(socket, "ca", () => current.current.code, () => seen.current?.version,
      async () => { if (!locked.current) await join(); });
    socket.on("connect", connected).on("disconnect", disconnected).on("connect_error", connectError)
      .on(E.update, install).on(E.closed, ended).on(E.detached, ended);
    socket.connect();
    return () => {
      stop(); unbind();
      socket.off("connect", connected).off("disconnect", disconnected).off("connect_error", connectError)
        .off(E.update, install).off(E.closed, ended).off(E.detached, ended);
      socket.disconnect();
    };
  }, [socket, partyMode]);

  useEffect(() => {
    if (!party || party.code === current.current.code && party.token === current.current.token) return;
    select(party.code, party.token, false);
    if (socket.connected) void join();
  }, [party?.code, party?.token]);

  async function tracked(fn: () => Promise<CaAck>): Promise<CaAck> {
    if (locked.current) return fail("上一项操作还在确认。");
    locked.current = true; setBusy(true); setError("");
    try {
      const res = await fn();
      if (!res.ok) setError(res.error ?? "操作未完成。");
      return res;
    } catch { const res = fail("网络暂时没有回应，请重试。"); setError(res.error!); return res; }
    finally { locked.current = false; setBusy(false); }
  }
  const create = (name: string) => tracked(async () => {
    name = name.trim();
    if (!name || partyMode) return fail("请从普通房入口填写昵称。");
    if (!opening.current || opening.current.name !== name) opening.current = { name, key: idempotencyKey() };
    const out = await ask(socket, E.create, { name, requestId: opening.current.key });
    if (out.ok && out.code && out.token) {
      opening.current = null;
      remember(out.code, out.token); setNickname(name);
      select(out.code, out.token, true); install(out.snapshot);
    }
    return out;
  });
  async function doClaim(name: string, reclaim = false) {
    const who = current.current, clean = name.trim();
    if (!clean || !who.code || partyMode) return fail("请从候场页填写昵称。");
    const out = await ask(socket, E.claim, { code: who.code, name: clean, ...(reclaim ? { reclaim: true } : {}) });
    if (who !== current.current) return fail("房间已变更。");
    if (out.ok) setNickname(clean);
    if (out.token) {
      current.current = { code: who.code, token: out.token }; remember(who.code, out.token);
      setDuplicateName(""); setPendingClaim(false);
    } else {
      if (out.nameTaken) setDuplicateName(out.nameTaken);
      setPendingClaim(!!out.pending);
    }
    install(out.snapshot); return out;
  }
  const claim = (name: string, reclaim = false) => tracked(() => doClaim(name, reclaim));
  const go = (raw: string, name = "") => tracked(async () => {
    const c = normal(raw);
    if (!CODE.test(c) || partyMode) return fail("请输入正确的四位房号。");
    // The site's locator sends a party subtable code back to its parent, not to a new seat.
    const resp = await fetch("/api/locate?code=" + encodeURIComponent(c), { cache: "no-store" });
    if (resp.ok) {
      const body = await resp.json() as { matches: { kind: string; game?: string; url: string }[] };
      const parent = body.matches.find(m => m.kind === "party");
      if (parent) { if (name.trim()) setNickname(name); location.assign(parent.url); return { ok: true }; }
      if (body.matches.length && !body.matches.some(m => m.game === "ca")) return fail("这个房号不属于卡斯卡迪亚之旅。");
    }
    // Do not change the URL (or leave the previous table) for a nonexistent room.
    const token = tokenFor(c);
    let out = await ask(socket, E.join, { code: c, token: token || undefined });
    let active = token;
    if (!out.ok && token && out.error?.includes("凭证")) {
      remember(c, ""); active = ""; out = await ask(socket, E.join, { code: c });
    }
    if (out.parent) { location.assign("/?party=" + encodeURIComponent(out.parent)); return out; }
    if (!out.ok || !out.snapshot) return out;
    select(c, active, true); install(out.snapshot);
    if (!active && name.trim() && out.snapshot.me < 0 && (out.snapshot.phase === "waiting" ||
      out.snapshot.seats.some(s => !s.bot && s.name.trim().toLowerCase() === name.trim().toLowerCase()))) return await doClaim(name);
    return out;
  });
  const act = (command: CaCommand, from?: CaTableStamp) => tracked(async () => {
    const v = seen.current, who = current.current;
    if (!v || v.me < 0 || !who.token) return fail("请先坐回自己的座位。");
    // Never apply a click rendered before a new setup picker, market or match.
    const quick = command.type === "ACT" && (command.input.type === "quick-place" || command.input.type === "quick-swap");
    if (from && (from.code !== v.code || from.match !== v.match || !quick && from.version !== v.version))
      return fail("桌面已更新，请按最新状态重试。");
    const isBallot = command.type === "VOTE_KICK" || command.type === "VOTE_NO" || command.type === "CANCEL_VOTE";
    // Tie a click in the vote panel to that specific vote, never to a later proposal.
    const payload = isBallot && command.voteId === undefined && v.vote?.targetId === command.playerId
      ? { ...command, voteId: v.vote.id } : command;
    const out = await ask(socket, E.act, { code: v.code, token: who.token, version: v.version, match: v.match, command: payload });
    if (who === current.current) install(out.snapshot);
    return out;
  });
  const move = (input: CaAction, from: CaTableStamp) => act({ type: "ACT", input }, from);
  const leave = () => tracked(async () => {
    if (partyMode) return fail("请用房间顶栏返回。");
    const v = seen.current;
    if (!v) return fail("未连接房间。");
    const out = await ask(socket, E.leave, { code: v.code, version: v.version });
    if (out.ok) {
      if (!out.preserved) remember(v.code, "");
      select("", "", true); location.assign("/");
    }
    return out;
  });
  const dissolve = () => tracked(async () => {
    const v = seen.current;
    if (!v || partyMode) return fail("请从普通房确认解散。");
    return await ask(socket, "room:dissolve:ca", { code: v.code, version: v.version });
  });

  return { socket, code, room, online, busy, error, closed, pendingClaim, duplicateName, create, go, claim,
    act, move, leave, dissolve, defaultName: getNickname };
}
export type CaNet = ReturnType<typeof useCaNet>;
