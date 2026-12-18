import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { PKM_EVENTS as E, PKM_EMOTES, type PkmEmote, type PkmRoomAck, type PkmRoomAction, type PkmRoomSnapshot } from "../../../../packages/shared/src/pkm-protocol.ts";
import { getNickname, setNickname } from "../nickname.ts";
import { clearRoomCredential } from "../RoomDissolve.tsx";
export const PKM_TITLE = "璀璨宝石：宝可梦";
const CODE = /^[A-HJ-NP-Z2-9]{4}$/;
export const pkmHref = (code = "") => "/?game=pkm" + (code ? "&room=" + encodeURIComponent(code) : "");
export const seatKey = (code: string) => "pkm-seat-" + code;
export const pkmCode = (value: unknown) => typeof value === "string" ? value.trim().toUpperCase() : "";
function roomInUrl() {
  const code = pkmCode(new URLSearchParams(location.search).get("room"));
  return CODE.test(code) ? code : "";
}
function tokenFor(code: string) {
  try {
    return localStorage.getItem(seatKey(code))
      || document.cookie.split(";").map(x => x.trim()).find(x => x.startsWith(seatKey(code) + "="))?.slice(seatKey(code).length + 1)
      || sessionStorage.getItem(seatKey(code))
      || "";
  } catch { return ""; }
}
function setToken(code: string, token: string) {
  try { localStorage.setItem(seatKey(code), token); } catch {}
  try { sessionStorage.setItem(seatKey(code), token); } catch {}
  try { document.cookie = seatKey(code) + "=" + token + "; Path=/; SameSite=Lax; Max-Age=2592000" + (location.protocol === "https:" ? "; Secure" : ""); } catch {}
}
export function forgetPkmSeat(code: string) {
  clearRoomCredential("pkm", code, seatKey(code));
  try { sessionStorage.removeItem(seatKey(code)); } catch {}
  try { document.cookie = seatKey(code) + "=; Path=/; SameSite=Lax; Max-Age=0"; } catch {}
}
export { PKM_EMOTES };

async function ask(socket: Socket, event: string, payload: object): Promise<PkmRoomAck> {
  if (!socket.connected) return { ok: false, error: "网络未连上，请稍候。" };
  try { return await socket.timeout(7500).emitWithAck(event, payload) as PkmRoomAck; }
  catch { return { ok: false, error: "服务器还没有回应，确认桌面状态后再操作。" }; }
}

type PartyCredentials = { code: string; token: string };
export function usePkmNet(party?: PartyCredentials) {
  const [socket] = useState(() => io({ transports: ["websocket", "polling"], autoConnect: false, forceNew: true }));
  const [online, setOnline] = useState(false);
  const [code, setCode] = useState(() => party?.code ?? roomInUrl());
  const [room, setRoom] = useState<PkmRoomSnapshot | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingClaim, setPendingClaim] = useState(false);
  const [duplicateName, setDuplicateName] = useState("");
  const [emote, setEmote] = useState<{ name: string; label: string } | null>(null);
  const [emoteReady, setEmoteReady] = useState(true);
  const current = useRef(code);
  const snapshot = useRef<PkmRoomSnapshot | null>(null);
  const credential = useRef(party?.token ?? tokenFor(code));
  const request = useRef(false);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emoteReadyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const partyMode = !!party;
  const partyToken = party?.token;

  const install = (next?: PkmRoomSnapshot) => {
    if (!next || next.code !== current.current || (snapshot.current?.version ?? -1) > next.version) return;
    snapshot.current = next;
    setRoom(next);
  };
  const join = async (value: string, retryInvalid = true) => {
    let result = await ask(socket, E.join, { code: value, token: credential.current || undefined });
    if (value !== current.current) return;
    if (!result.ok && !partyMode && retryInvalid && credential.current && result.error?.includes("凭证")) {
      forgetPkmSeat(value);
      credential.current = "";
      result = await ask(socket, E.join, { code: value });
      if (value !== current.current) return;
    }
    if (!result.ok) return setError(result.error ?? "进房失败。");
    install(result.snapshot);
    setError("");
  };

  useEffect(() => {
    const connect = () => {
      setOnline(true);
      if (current.current) void join(current.current);
    };
    const disconnect = () => { setOnline(false); };
    const connectError = () => setError("暂时连不上服务器，正在重试。");
    const reclaim = (message: { game?: string; code?: string; token?: string; ok?: boolean; error?: string }) => {
      if (message.game !== "pkm" || current.current !== message.code || partyMode) return;
      setPendingClaim(false);
      if (pendingTimer.current !== null) clearTimeout(pendingTimer.current);
      if (message.token) {
        setToken(message.code, message.token);
        credential.current = message.token;
        setDuplicateName("");
        void join(message.code);
      } else if (message.error) setError(message.error);
    };
    const showEmote = (data: { code: string; name: string; emote: PkmEmote }) => {
      if (current.current !== data.code || !PKM_EMOTES[data.emote]) return;
      if (emoteTimer.current !== null) clearTimeout(emoteTimer.current);
      setEmote({ name: data.name, label: PKM_EMOTES[data.emote] });
      emoteTimer.current = setTimeout(() => setEmote(null), 2500);
    };
    const expired = (message: { code: string }) => {
      if (message.code !== current.current || partyMode) return;
      forgetPkmSeat(message.code);
      credential.current = "";
      setError("这个座位已经换到另一台设备。");
      void join(message.code);
    };
    socket.on("connect", connect).on("disconnect", disconnect).on("connect_error", connectError)
      .on(E.update, install).on("seat:reclaim-result", reclaim).on("seat:reclaimed:pkm", expired).on("pkm:emote-show", showEmote);
    socket.connect();
    return () => {
      for (const timer of [pendingTimer, emoteTimer, emoteReadyTimer]) if (timer.current !== null) clearTimeout(timer.current);
      socket.off("connect", connect).off("disconnect", disconnect).off("connect_error", connectError)
        .off(E.update, install).off("seat:reclaim-result", reclaim).off("seat:reclaimed:pkm", expired).off("pkm:emote-show", showEmote);
      socket.disconnect();
    };
  }, [socket, partyMode, partyToken]);

  useEffect(() => {
    if (!party?.code || current.current === party.code && credential.current === party.token) return;
    current.current = party.code;
    snapshot.current = null;
    credential.current = party.token;
    setCode(party.code);
    setRoom(null);
    if (socket.connected) void join(party.code);
  }, [party?.code, partyToken, socket]);

  async function tracked(task: () => Promise<PkmRoomAck>): Promise<PkmRoomAck> {
    if (request.current) return { ok: false, error: "上一项操作还在确认。" };
    request.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await task();
      if (!result.ok) setError(result.error ?? "操作没有完成。");
      return result;
    } finally {
      request.current = false;
      setBusy(false);
    }
  }

  const create = (name: string) => tracked(async () => {
    if (!name.trim()) return { ok: false, error: "先填写昵称再建房。" };
    const result = await ask(socket, E.create, { name });
    if (result.ok && result.code && result.token) {
      current.current = result.code;
      credential.current = result.token;
      setToken(result.code, result.token);
      setNickname(name);
      history.replaceState(null, "", pkmHref(result.code));
      setCode(result.code);
      install(result.snapshot);
    }
    return result;
  });

  const go = (roomCode: string, name: string) => tracked(async () => {
    const sought = pkmCode(roomCode);
    if (!CODE.test(sought)) return { ok: false, error: "请输入正确的四位房号。" };
    try {
      const out = await fetch("/api/find-room?code=" + encodeURIComponent(sought), { cache: "no-store" });
      const match = await out.json() as { party?: string; games?: string[] };
      if (name.trim()) setNickname(name);
      if (match.party) {
        location.assign("/?party=" + encodeURIComponent(match.party));
        return { ok: true };
      }
      if (!match.games?.includes("pkm")) return { ok: false, error: "没有找到这张宝可梦牌桌，请核对房号。" };
      current.current = sought;
      credential.current = tokenFor(sought);
      snapshot.current = null;
      setRoom(null);
      history.replaceState(null, "", pkmHref(sought));
      setCode(sought);
      await join(sought);
      return { ok: true };
    } catch { return { ok: false, error: "没有查到房间，请检查网络后重试。" }; }
  });

  const claim = (name: string, reclaim = false) => tracked(async () => {
    if (!name.trim()) return { ok: false, error: "先填写你的昵称。" };
    setNickname(name);
    const result = await ask(socket, E.claim, { code: current.current, name, reclaim });
    install(result.snapshot);
    if (result.nameTaken) setDuplicateName(result.nameTaken);
    if (result.pending) {
      setPendingClaim(true);
      if (pendingTimer.current !== null) clearTimeout(pendingTimer.current);
      pendingTimer.current = setTimeout(() => { setPendingClaim(false); setError("没有收到认领确认，可以重新申请。"); }, 48_000);
    }
    if (result.token) {
      credential.current = result.token;
      setToken(current.current, result.token);
      setDuplicateName("");
      setPendingClaim(false);
    }
    return result;
  });

  const act = (action: PkmRoomAction) => tracked(async () => {
    const seen = snapshot.current;
    if (!seen || !seen.nextSeq || !credential.current) return { ok: false, error: "先连回自己的座位。" };
    const receipt = await ask(socket, E.act, {
      code: seen.code, token: credential.current, version: seen.version, seq: seen.nextSeq, action,
    });
    install(receipt.snapshot);
    if (receipt.ok && action.type === "LEAVE" && !partyMode) {
      forgetPkmSeat(seen.code);
      credential.current = "";
      location.assign("/");
    }
    return receipt;
  });

  const sendEmote = async (kind: PkmEmote) => {
    if (!emoteReady || !credential.current) return;
    setEmoteReady(false);
    if (emoteReadyTimer.current !== null) clearTimeout(emoteReadyTimer.current);
    emoteReadyTimer.current = setTimeout(() => setEmoteReady(true), 1600);
    const result = await ask(socket, "pkm:emote", { code: current.current, token: credential.current, emote: kind });
    if (!result.ok) setError(result.error ?? "表情没送到。");
  };

  return {
    socket, online, code, room, error, busy, pendingClaim, duplicateName, emote, emoteReady,
    create, go, claim, act, sendEmote,
    defaultName: getNickname,
  };
}

export type PkmNet = ReturnType<typeof usePkmNet>;
