import { czFeedback, unlockCzSound } from "./feedback.ts";
import { roomSyncGuard } from "../room-sync-guard.ts";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  CZ_EVENTS,
  type CzCommand,
  type CzLobby,
  type CzSnapshot,
} from "../../../../packages/shared/src/cz-protocol.ts";
import type { Ack } from "../../../../packages/shared/src/protocol.ts";

const tokenKey = (code: string) => "cz-seat-" + code;
export const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* 隐私模式：刷新后需重新加入 */
    }
  },
};
export const savedName = () => store.get("cz-name") ?? "";


let shared: Socket | null = null;
const socket = () => (shared ??= io({ transports: ["websocket", "polling"] }));
const TIMEOUT = "连接服务器超时，请检查网络。";
const call = <T>(ev: string, payload: unknown) =>
  new Promise<Ack<T>>((ok) =>
    socket()
      .timeout(8000)
      .emit(ev, payload, (err: unknown, res: Ack<T>) =>
        ok(err ? { ok: false, error: TIMEOUT } : res),
      ),
  );

let pendingCreation: Promise<Ack<{ code: string }>> | undefined;
let creationId = "";
export function createCzRoom() {
  if (pendingCreation) return pendingCreation;
  // Reuse the intent on timeout: the server may have created a room while
  // the acknowledgement was lost. No private credential enters the URL.
  creationId ||= Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, "0")).join("");
  pendingCreation = call<{code:string}>(CZ_EVENTS.create,{requestId:creationId})
    .then(answer => {
      if (answer.ok) creationId = "";
      return answer;
    })
    .finally(() => { pendingCreation = undefined; });
  return pendingCreation;
}

export function useCzRoom(code: string, credentials?: { token?: string }) {
  const [snap, setSnap] = useState<CzSnapshot | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [emotes, setEmotes] = useState<{ name: string; emoji: string; at: number }[]>([]);
  const offset = useRef(0);
  const latest = useRef<CzSnapshot | null>(null);
  useEffect(() => {
    const s = socket();
    const accept = (v: CzSnapshot) => {
      const cur = latest.current;
      if (cur?.code === v.code && v.version < cur.version) return;
      latest.current = v;
      offset.current = v.serverNow - Date.now();
      setSnap(v);
      if (!cur || cur.code !== v.code || !v.mySeat || v.mySeat !== cur.mySeat || !v.view) return;
      const phase = v.view.phase;
      if (cur.match === v.match && cur.view?.phase === phase && cur.view.round === v.view.round) return;
      if (phase === "CLUES") czFeedback("deal");
      if (phase === "GUESS") czFeedback("reveal");
      if (phase === "ROUND_END") {
        const mine = v.players.findIndex((p) => p.playerId === v.mySeat);
        czFeedback((v.view.result?.gained[mine] ?? 0) > 0 ? "score" : "reveal");
      }
    };
    const clearSeat = () => { try { localStorage.removeItem(tokenKey(code)); } catch {} };
    let joinEpoch = 0;
    let mounted = true;
    let pendingJoin: { token: string | null; task: Promise<void> } | undefined;
    const join = () => {
      if (!s.connected) return Promise.resolve();
      const token = credentials?.token ?? store.get(tokenKey(code));
      if (pendingJoin?.token === token) return pendingJoin.task;
      const epoch = ++joinEpoch;
      const task = (async () => {
        const request = () => call<{ snapshot: CzSnapshot; replaced?: boolean }>(CZ_EVENTS.join, { code, token });
        const current = () => mounted && epoch === joinEpoch && s.connected;
        let res = await request();
        // A lost ACK should not strand the room with a live socket and a stale snapshot.
        if (current() && !res.ok && res.error === TIMEOUT) res = await request();
        if (!current()) return;
        if (!res.ok) return setError(res.error);
        if (res.replaced) clearSeat();
        setError(res.replaced ? "座位已在其他设备登录" : "");
        accept(res.snapshot);
        setConnected(true);
      })().finally(() => {
        if (epoch === joinEpoch) pendingJoin = undefined;
      });
      pendingJoin = { token, task };
      return task;
    };
    const onUpdate = (v: CzSnapshot) => v.code === code && accept(v);
    const onConnect = () => {
      void join();
    };
    const onDisconnect = () => {
      ++joinEpoch;
      pendingJoin = undefined;
      setConnected(false);
    };
    const unbind = bindTokenReclaim(s, "cz", () => code, fresh => {
      store.set(tokenKey(code), fresh);
      void join();
    }, setError, () => {
      clearSeat();
      setSnap(null);
      void join().then(() => setError("座位已在其他设备登录"));
    });
    s.on(CZ_EVENTS.update, onUpdate);
    const onEmote = (m: { name: string; emoji: string; at: number }) => {
      const at = Date.now();
      setEmotes((list) => [...list.filter((x) => at - x.at < 3000), { ...m, at }]);
      setTimeout(() => setEmotes((list) => list.filter((x) => Date.now() - x.at < 2900)), 3000);
    };
    s.on(CZ_EVENTS.emoted, onEmote);
    (window as unknown as { render_game_to_text?: () => string }).render_game_to_text = () => JSON.stringify(latest.current);
    const stopGuard = roomSyncGuard(s, "cz", () => code, () => latest.current?.version, join);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    // iOS/WeChat may require activating Web Audio synchronously from a local gesture.
    window.addEventListener("pointerup", unlockCzSound, { passive: true });
    window.addEventListener("keydown", unlockCzSound);
    if (s.connected) onConnect();
    return () => {
      mounted = false;
      stopGuard();
      unbind();
      s.off(CZ_EVENTS.update, onUpdate);
      s.off(CZ_EVENTS.emoted, onEmote);
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      window.removeEventListener("pointerup", unlockCzSound);
      window.removeEventListener("keydown", unlockCzSound);
    };
  }, [code, credentials?.token]);

  async function claim(name: string) {
    const res = await call<{ token: string; pending?: boolean }>(CZ_EVENTS.claim, { code, name });
    if (!res.ok) return res.error;
    if (res.pending) return "等待房主确认是你本人";
    store.set(tokenKey(code), res.token);
    store.set("cz-name", name);
    const again = await call<{ snapshot: CzSnapshot }>(CZ_EVENTS.join, { code, token: res.token });
    if (again.ok) {
      latest.current = again.snapshot;
      setSnap(again.snapshot);
    }
    return null;
  }
  async function lobby(action: CzLobby) {
    const token = credentials?.token ?? store.get(tokenKey(code));
    if (!token) return "请先加入房间";
    const res = await call(CZ_EVENTS.lobby, { code, token, action });
    return res.ok ? null : res.error;
  }
  async function send(command: CzCommand) {
    unlockCzSound();
    const token = credentials?.token ?? store.get(tokenKey(code));
    if (!token) return "请先加入房间";
    const res = await call(CZ_EVENTS.command, { code, token, command });
    if (!res.ok) czFeedback("error");
    else if (command.type !== "CONTINUE") czFeedback("lock");
    return res.ok ? null : res.error;
  }
  const now = () => Date.now() + offset.current;
  const emote = (emoji: string) => { void call(CZ_EVENTS.emote, { emoji }); };
  return { snap, error, connected, socket: socket(), now, claim, lobby, send, emotes, emote };
}
