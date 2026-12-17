import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { clearRoomCredential } from "../RoomDissolve.tsx";
import { roomSyncGuard } from "../room-sync-guard.ts";

export type EkReceipt =
  | { ok: true }
  | {
      ok: false;
      kind: "offline" | "stale" | "rejected" | "timeout" | "busy";
      error: string;
    };
const fail = (
  kind: Exclude<EkReceipt, { ok: true }>["kind"],
  error: string,
): EkReceipt => ({ ok: false, kind, error });

import type { SiteEdition } from "../../../../packages/threshold/src/site-editions.ts";
import type { SiteRecipe } from "../../../../packages/threshold/src/site-recipes.ts";
export type EkEdition = SiteEdition;
export type EkView = {
  code: string;
  version: number;
  match: number;
  phase: "waiting" | "playing" | "finished";
  party: boolean;
  hostId: string | null;
  me: number;
  turn: number | null;
  waitingForReconnect: boolean;
  ranking: number[] | null;
  seats: { id: string; name: string; online: boolean; bot?: true }[];
  timing?: { kind: "response" | "turn"; seat: number; deadline: number | null; left: number; serverAt: number };
  systemMove?: { seat: number; source: "bot" | "timeout" };
  startGate: {
    ready: boolean;
    online: number;
    absent: number;
    minimum: number;
  } | null;
  privateZone: {
    cards: string[];
    known: string[];
    marked?: number[];
    blind?: boolean;
    seenDraw?: string;
    mayWatch?: boolean;
    observedDepths?: number[];
    duelOrder?: boolean;
    mimics?: string[];
    reclaimChoices?: string[];
    seenBlind?: { kind: "favor" | "contribution"; card: string };
  } | null;
  info: {
    edition: EkEdition;
    recipe?: SiteRecipe;
    short: boolean;
    dualRisk?: boolean;
    visibleTop?: "implodeUp" | null;
    actionSeat: number | null;
    prompt: string | null;
    event: string;
    counts: number[];
    marked?: string[][];
    barkOwners?: number[];
    towerOwner?: number | null;
    stashCount?: number;
    redirected?: number[];
    contribution?: "potluck" | "gather" | "feed" | "grave";
    dead?: { seat: number; cause: string }[];
    returnCount?: number;
    godOwner?: number;
    duel?: { actor: number; opponent: number };
    duelReveal?: { winner: number; loser: number };
    revealed?: string[] | null;
    threat?: "bark" | "devil";
    removed: number[];
    credits: number;
    remaining: number;
    catalog: string[];
    reply?: {
      actor: number;
      lastActor: number | null;
      kind: string;
      target?: number;
      blocked: boolean;
    };
    direction: 1 | -1;
    discard: string | null;
  } | null;
};
type Reply<R> =
  ({ ok: true } & R) | { ok: false; error: string; timeout?: boolean };
type Entry = {
  code: string;
  token?: string;
  snapshot: EkView;
  parent?: string;
};
// The hall opens /site on an already active Socket.IO manager. A manually
// started client must not inherit that manager's auto-connect behavior;
// otherwise it can send two namespace CONNECT packets before the first ACK.
const socket = () =>
  io({
    transports: ["websocket", "polling"],
    autoConnect: false,
    forceNew: true,
  });
const key = (code: string) => "ek-seat-" + code;
export const keyForEk = key;
const seatToken = (code: string) => {
  try {
    return localStorage.getItem(key(code)) ?? "";
  } catch {
    return "";
  }
};
const remember = (code: string, token: string) => {
  try {
    localStorage.setItem(key(code), token);
  } catch {
    /* may be unavailable */
  }
};
export function newEkRequestId() {
  return [...crypto.getRandomValues(new Uint8Array(24))]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
async function ask<R>(
  s: Socket,
  event: string,
  req: object,
): Promise<Reply<R>> {
  try {
    return (await s.timeout(7500).emitWithAck(event, req)) as Reply<R>;
  } catch {
    return {
      ok: false,
      timeout: true,
      error: "未收到服务器回执，请先核对牌桌状态。",
    };
  }
}
export async function createEk(name: string, requestId: string) {
  const s = socket();
  try {
    s.connect();
    const result = await ask<Entry>(s, "ek:create", { name, requestId });
    if (result.ok && result.token) remember(result.code, result.token);
    return result;
  } finally {
    s.disconnect();
  }
}
export function useEkRoom(code: string, partyToken?: string) {
  const transport = useRef<Socket | null>(null),
    latest = useRef<EkView | null>(null);
  const token = useRef(""),
    repair = useRef<() => Promise<unknown>>(async () => {});
  const inFlight = useRef(false);
  const [view, setView] = useState<EkView | null>(null),
    [connected, setConnected] = useState(false);
  const [error, setError] = useState(""),
    [closed, setClosed] = useState(false),
    [pending, setPending] = useState(false);
  useEffect(() => {
    const s = socket();
    transport.current = s;
    latest.current = null;
    token.current = partyToken ?? seatToken(code);
    setView(null);
    setClosed(false);
    setConnected(false);
    setError("");
    let live = true,
      joining = false,
      ended = false,
      generation = 0;
    function accept(v: EkView, fresh = false) {
      if (
        !live ||
        ended ||
        v.code !== code ||
        (!fresh && latest.current && v.version < latest.current.version)
      )
        return;
      latest.current = v;
      setView(v);
    }
    async function join() {
      if (!live || ended || joining || !s.connected) return;
      joining = true;
      const hop = ++generation;
      let result = await ask<Entry>(s, "ek:join", {
        code,
        token: token.current || undefined,
      });
      if (
        live &&
        !ended &&
        hop === generation &&
        !result.ok &&
        !partyToken &&
        token.current &&
        /座位凭证无效/.test(result.error)
      ) {
        clearRoomCredential("ek", code, key(code));
        token.current = "";
        result = await ask<Entry>(s, "ek:join", { code });
      }
      if (!live || ended || hop !== generation) return;
      joining = false;
      if (result.ok && result.parent) {
        location.replace("/?party=" + encodeURIComponent(result.parent));
        return;
      }
      if (result.ok) {
        accept(result.snapshot, true);
        setConnected(true);
      } else {
        setConnected(false);
        setError(result.error);
        if (!partyToken && /房间不存在/.test(result.error))
          clearRoomCredential("ek", code, key(code));
      }
    }
    const lose = ({
      code: endedCode,
      reason,
    }: {
      code: string;
      reason?: string;
    }) => {
      if (endedCode !== code || !live) return;
      ended = true;
      generation++;
      token.current = "";
      latest.current = null;
      if (!partyToken) clearRoomCredential("ek", code, key(code));
      setView(null);
      setConnected(false);
      setClosed(true);
      if (reason) setError(reason);
    };
    s.on("ek:view", accept)
      .on("ek:detached", lose)
      .on("room:dissolved:ek", lose);
    s.on("disconnect", () => {
      generation++;
      joining = false;
      setConnected(false);
    });
    repair.current = join;
    const guard = roomSyncGuard(
      s,
      "ek",
      () => (ended ? "" : code),
      () => latest.current?.version,
      join,
    );
    s.connect();
    return () => {
      live = false;
      generation++;
      guard();
      s.disconnect();
      transport.current = null;
    };
  }, [code, partyToken]);

  async function receipt<R>(
    event: string,
    params: object,
    finish: (result: R) => void,
  ): Promise<EkReceipt> {
    const s = transport.current;
    if (inFlight.current) return fail("busy", "等待上一条操作的回执。");
    if (!s?.connected || !connected)
      return fail("offline", "等原座位同步或恢复连接。");
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      const res = await ask<R>(s, event, { code, ...params });
      if (s !== transport.current) return fail("offline", "已离开该牌桌。");
      if (res.ok) {
        finish(res);
        return { ok: true };
      }
      setError(res.error);
      if (res.timeout) {
        // The move might have reached the server. Keep further actions
        // disabled until we obtain another trusted snapshot. Never resend.
        setConnected(false);
        void repair.current();
        return fail("timeout", res.error);
      }
      if (res.error === "牌桌已更新") {
        void repair.current();
        return fail("stale", res.error);
      }
      if (/失效|重新/.test(res.error)) void repair.current();
      return fail("rejected", res.error);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  async function sending<R>(
    event: string,
    params: object,
    finish: (result: R) => void,
  ) {
    return (await receipt(event, params, finish)).ok;
  }
  async function actWithReceipt(
    command: object,
    expectedVersion: number,
  ): Promise<EkReceipt> {
    if (
      !Number.isSafeInteger(expectedVersion) ||
      latest.current?.version !== expectedVersion
    )
      return fail("stale", "牌桌已更新，请重新核对所选位置。");
    return receipt<{ snapshot: EkView }>(
      "ek:act",
      { version: expectedVersion, command },
      (res) => apply(res.snapshot),
    );
  }
  function apply(v: EkView) {
    if (
      v.code === code &&
      (!latest.current || v.version >= latest.current.version)
    ) {
      latest.current = v;
      setView(v);
    }
  }
  return {
    view,
    connected,
    error,
    closed,
    pending,
    socket: transport.current,
    retry: () => {
      setError("");
      void repair.current();
    },
    claim: (name: string) =>
      sending<Entry>("ek:claim", { name }, (res) => {
        if (!partyToken && res.token) {
          token.current = res.token;
          remember(code, res.token);
        }
        apply(res.snapshot);
      }),
    actWithReceipt,
    act: (command: object) =>
      sending<{ snapshot: EkView }>(
        "ek:act",
        { version: latest.current?.version, command },
        (res) => apply(res.snapshot),
      ),
    leave: (exit: (preserved: boolean) => void) =>
      sending<{ preserved: boolean }>(
        "ek:leave",
        { version: latest.current?.version },
        (res) => {
          if (!partyToken && !res.preserved)
            clearRoomCredential("ek", code, key(code));
          exit(res.preserved);
        },
      ),
  };
}
