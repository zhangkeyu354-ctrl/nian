import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { registerPartyGameRotation, SeatReclaim, seatName } from "./reclaim.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom } from "./token-room-lifecycle.ts";
import { tickWitchTown } from "../../../packages/witch-town/src/events.ts";
import {
  createWitchTown,
  viewForWitchTown,
  reduceWitchTown,
  upgradeWitchTown,
  type WTState,
} from "../../../packages/witch-town/src/index.ts";
import {
  WT_EVENTS,
  type WTActionRequest,
  type WTRoomSnapshot,
} from "../../../packages/shared/src/wt-protocol.ts";

function fail(code: string): never {
  throw new Error(code);
}
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
interface WTSeat {
  id: string;
  name: string;
  tokenHash: string;
  ready: boolean;
  claimKeyHash?: string;
}
interface RoomFile {
  schemaVersion: 1;
  game: "witch-town";
  code: string;
  capacity: number;
  version: number;
  createdAt: number;
  updatedAt: number;
  hostId: string | null;
  players: WTSeat[];
  state: WTState | null;
  receipts: Record<string, { signature: string; version: number }>;
  ruleAuditCode?: string;
  claimSecret?: string;
}
interface WTStoreOptions {
  allowCandidateCounts?: boolean;
  maxRooms?: number;
  idleMs?: number;
}

/** Server-authoritative snapshots on disk; synchronous transactions serialize commands
 * within the existing single-process Node service. No await occurs between check/write. */
export class WTRoomStore {
  dispose = () => {};
  /** Read-only statistics hooks, filled by attachWitchTown. Do not join IO rooms
   * or change the existing presence/health/daily statistics semantics. */
  statsBindingCode: (socketId: string) => string | undefined = () => undefined;
  statsPlayingBindings: () => Array<{ code: string; socketId: string }> = () => [];
  statsHasSeat(code: string, playerId: string, token: string) {
    const tokenHash = hash(token);
    return this.rooms.get(code)?.players.some(p => p.id === playerId && p.tokenHash === tokenHash) === true;
  }
  statsIsPlaying(code: string) {
    const state = this.rooms.get(code)?.state;
    return !!state && state.phase !== "over";
  }
  private rooms = new Map<string, RoomFile>();
  private detached = new Map<string, number>();
  readonly connections = new Map<string, Map<string, number>>();
  readonly loadErrors: string[] = [];
  constructor(
    private dir: string,
    private options: WTStoreOptions = {},
    private protectedRoom: (code: string) => boolean = () => false,
    private onExpired?: (code: string) => void,
  ) {
    mkdirSync(dir, { recursive: true });
    for (const name of readdirSync(dir).filter((n) =>
      /^[A-F0-9]{8}\.json$/.test(n),
    )) {
      try {
        const r = JSON.parse(readFileSync(join(dir, name), "utf8")) as RoomFile;
        if (
          r.schemaVersion !== 1 ||
          r.game !== "witch-town" ||
          `${r.code}.json` !== name ||
          !Array.isArray(r.players) ||
          !Number.isInteger(r.version)
        )
          fail("BAD_SAVE");
        if (r.state) {
          r.state = upgradeWitchTown(r.state);
          // M4 resolves these former rule-review locks; preserve cards and prior choices.
          if (
            r.state.checkRequired === "CHECK_REQUIRED:EVENT_RULE_REVIEW" &&
            /^CHECK_REQUIRED:X0[1-9]:/.test(r.ruleAuditCode ?? "")
          ) {
            r.state.checkRequired = null;
            delete r.ruleAuditCode;
          }
        }
        this.rooms.set(r.code, r);
      } catch {
        this.loadErrors.push(name);
      }
    }
  }
  /** 派对房用：本局结束后的赢家，没结束返回 null */
  outcome(code: string) {
    const r = this.rooms.get(code);
    const o = r?.state?.phase === "over" ? r.state.outcome : null;
    return r && o ? { players: r.players.map((p) => p.id), winners: o.winners } : null;
  }
  hasRoom(code: string) {
    return this.rooms.has(code) || this.rooms.has(code.toUpperCase());
  }
  get size() {
    return this.rooms.size;
  }
  private room(code: unknown) {
    return (
      (typeof code === "string" && this.rooms.get(code)) ||
      fail("ROOM_NOT_FOUND")
    );
  }
  private seat(r: RoomFile, token: unknown) {
    if (typeof token !== "string" || !token || token.length > 128)
      fail("BAD_CREDENTIAL");
    return (
      r.players.find((p) => p.tokenHash === hash(token)) ??
      fail("BAD_CREDENTIAL")
    );
  }
  private save(r: RoomFile) {
    const file = join(this.dir, `${r.code}.json`),
      temp = `${file}.tmp`;
    writeFileSync(temp, JSON.stringify(r), { mode: 0o600, flush: true });
    renameSync(temp, file);
    this.rooms.set(r.code, r);
  }
  markDetached(code: string) {
    if (this.rooms.has(code)) this.detached.set(code, Date.now());
  }
  prune(now = Date.now()) {
    const idleMs = this.options.idleMs ?? 24 * 3600_000;
    if (!Number.isFinite(idleMs) || idleMs <= 0) return;
    for (const [code, room] of this.rooms) {
      // 不动进行中/待裁定的对局。非玩家的旁观连接和派对子桌同样受保护。
      if (room.state && room.state.phase !== "over") continue;
      const last = Math.max(room.updatedAt, this.detached.get(code) ?? 0);
      if (!Number.isFinite(last) || now - last < idleMs) continue;
      if (this.protectedRoom(code) || [...(this.connections.get(code)?.values() ?? [])].some(n => n > 0)) continue;
      try {
        this.dissolve(code);
        this.onExpired?.(code);
      } catch { console.warn("女巫镇：清理过期房间失败", code); }
    }
  }
  create(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 4 || capacity > 12)
      fail("BAD_CAPACITY");
    const maxRooms = this.options.maxRooms ?? 200;
    if (this.rooms.size >= maxRooms) this.prune();
    if (this.rooms.size >= maxRooms) fail("TOO_MANY_ROOMS");
    let code: string;
    do {
      code = randomBytes(4).toString("hex").toUpperCase();
    } while (this.rooms.has(code));
    const now = Date.now();
    this.save({
      schemaVersion: 1,
      game: "witch-town",
      code,
      capacity,
      version: 0,
      createdAt: now,
      updatedAt: now,
      hostId: null,
      players: [],
      state: null,
      receipts: {},
      claimSecret: randomBytes(32).toString("hex"),
    });
    return code;
  }
  claim(code: string, name: unknown, claimKey?: unknown) {
    const r = structuredClone(this.room(code));
    if (
      claimKey !== undefined &&
      (typeof claimKey !== "string" ||
        !/^[a-zA-Z0-9_-]{32,128}$/.test(claimKey))
    )
      fail("BAD_CLAIM_KEY");
    if (typeof name !== "string" || !name.trim() || name.trim().length > 24)
      fail("BAD_NAME");
    const keyHash = typeof claimKey === "string" ? hash(claimKey) : undefined;
    const existing = keyHash
      ? r.players.find((p) => p.claimKeyHash === keyHash)
      : undefined;
    const recoveredToken = () =>
      createHmac("sha256", r.claimSecret!)
        .update(`${code}:${claimKey}`)
        .digest("base64url");
    if (existing) {
      if (existing.name !== name.trim()) fail("CLAIM_KEY_REUSED");
      const token = recoveredToken();
      if (hash(token) !== existing.tokenHash) fail("BAD_SAVE");
      return { playerId: existing.id, token };
    }
    if (r.state) fail("ALREADY_STARTED");
    if (r.players.length >= r.capacity) fail("ROOM_FULL");
    if (typeof name !== "string" || !name.trim() || name.trim().length > 24)
      fail("BAD_NAME");
    r.claimSecret ??= randomBytes(32).toString("hex");
    const token = keyHash
        ? recoveredToken()
        : randomBytes(24).toString("base64url"),
      id = randomBytes(12).toString("hex");
    r.players.push({
      id,
      name: name.trim(),
      tokenHash: hash(token),
      ready: false,
      ...(keyHash ? { claimKeyHash: keyHash } : {}),
    });
    r.hostId ??= id;
    r.version++;
    r.updatedAt = Date.now();
    this.save(r);
    return { playerId: id, token };
  }
  action(code: string, token: string, req: WTActionRequest, now = Date.now()) {
    const current = this.room(code),
      me = this.seat(current, token);
    if (
      !req ||
      typeof req.requestId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(req.requestId) ||
      !Number.isInteger(req.version) ||
      !req.action ||
      typeof req.action !== "object"
    )
      fail("BAD_REQUEST");
    const key = `${me.id}:${req.requestId}`,
      signature = JSON.stringify({ version: req.version, action: req.action });
    const old = current.receipts[key];
    if (old) {
      if (old.signature !== signature) fail("REQUEST_ID_REUSED");
      return old.version;
    }
    if (req.version !== current.version) fail("STALE_VERSION");
    const r = structuredClone(current),
      seat = r.players.find((p) => p.id === me.id)!;
    if (req.action.type === "READY") {
      if (r.state) fail("ALREADY_STARTED");
      if (typeof req.action.ready !== "boolean") fail("BAD_REQUEST");
      seat.ready = req.action.ready;
    } else if (req.action.type === "KICK") {
      if (me.id !== r.hostId) fail("HOST_ONLY");
      if (r.state) fail("ALREADY_STARTED");
      if (req.action.playerId === me.id) fail("BAD_REQUEST");
      r.players = r.players.filter((p) => p.id !== (req.action as { playerId: string }).playerId);
    } else if (req.action.type === "START") {
      if (me.id !== r.hostId) fail("HOST_ONLY");
      if (r.state) fail("ALREADY_STARTED");
      if (r.players.length < 4) fail("NEED_FOUR_PLAYERS");
      if (r.players.some((p) => !p.ready)) fail("NOT_READY");
      r.state = createWitchTown(
        {
          players: r.players.map((p) => ({ id: p.id, name: p.name })),
          // X11 explicit user instruction: playable provisional counts, never labelled confirmed.
          countsProfile: "candidate-59",
          allowCandidateCounts: true,
        },
        () => randomInt(0x100000000) / 0x100000000,
      );
    } else {
      if (!r.state) fail("NOT_STARTED");
      try {
        r.state = reduceWitchTown(r.state, me.id, req.action, {
          now,
          random: () => randomInt(0x100000000) / 0x100000000,
        });
      } catch (e) {
        if (
          ["CONSPIRACY_PICK", "CONSPIRACY_REVEAL", "REVEAL_TRYAL"].includes(
            req.action.type,
          ) &&
          e instanceof Error &&
          e.message.startsWith("CHECK_REQUIRED")
        ) {
          r.state.checkRequired = "CHECK_REQUIRED:EVENT_RULE_REVIEW";
          r.ruleAuditCode = e.message;
          r.version++;
          this.save(r);
          fail("CHECK_REQUIRED:EVENT_RULE_REVIEW");
        }
        throw e;
      }
    }
    // Secret dawn ballots merge serially but do not advance the public revision.
    // Otherwise the revision gap itself reveals how many witch holders voted.
    const secret = [
      "DAWN_TARGET",
      "NIGHT_TARGET",
      "CONSPIRACY_PICK",
      "TITUBA_REORDER",
    ].includes(req.action.type);
    const privateOnly =
      secret &&
      current.state &&
      r.state &&
      JSON.stringify(viewForWitchTown(current.state, null)) ===
        JSON.stringify(viewForWitchTown(r.state, null));
    if (!privateOnly) r.version++;
    r.updatedAt = Date.now();
    r.receipts[key] = { signature, version: r.version };
    this.save(r);
    return r.version;
  }
  tick(now = Date.now()) {
    const changed: string[] = [];
    for (const current of this.rooms.values()) {
      if (!current.state || current.state.checkRequired) continue;
      const r = structuredClone(current);
      try {
        const next = tickWitchTown(
          r.state!,
          now,
          () => randomInt(0x100000000) / 0x100000000,
        );
        if (!next) continue;
        r.state = next;
      } catch (e) {
        if (!(e instanceof Error) || !e.message.startsWith("CHECK_REQUIRED"))
          throw e;
        r.state!.checkRequired = "CHECK_REQUIRED:EVENT_RULE_REVIEW";
        r.ruleAuditCode = e.message;
      }
      r.version++;
      r.updatedAt = now;
      this.save(r);
      changed.push(r.code);
    }
    return changed;
  }
  snapshot(code: string, token: string | null): WTRoomSnapshot {
    const r = this.room(code),
      me = token === null ? null : this.seat(r, token);
    return {
      game: "witch-town",
      code: r.code,
      capacity: r.capacity,
      version: r.version,
      stage: r.state ? "game" : "lobby",
      mySeat: me?.id ?? null,
      players: r.players.map((p) => ({
        id: p.id,
        name: p.name,
        ready: p.ready,
        host: p.id === r.hostId,
        connected: (this.connections.get(code)?.get(p.id) ?? 0) > 0,
      })),
      view: r.state ? viewForWitchTown(r.state, me?.id ?? null) : null,
      milestone: "M4_RULE_ENGINE",
    };
  }
  connected(code: string, id: string, delta: number) {
    let m = this.connections.get(code);
    if (!m) this.connections.set(code, (m = new Map()));
    m.set(id, Math.max(0, (m.get(id) ?? 0) + delta));
  }
  reclaimMembers(code: string) {
    return this.room(code).players.map(player => ({ id: player.id, name: player.name, token: player.tokenHash, online: (this.connections.get(code)?.get(player.id) ?? 0) > 0 }));
  }
  hostId(code: string) { return this.room(code).hostId; }
  isClaimReplay(code: string, key: unknown) {
    return typeof key === "string" && this.room(code).players.some(player => player.claimKeyHash === hash(key));
  }
  rotateSeat(code: string, id: string, previous: string, saveParty?: (token: string) => void) {
    const original = this.room(code);
    const next = structuredClone(original);
    const player = next.players.find(candidate => candidate.id === id && candidate.tokenHash === previous);
    if (!player) fail("BAD_CREDENTIAL");
    const token = randomBytes(32).toString("base64url");
    player.tokenHash = hash(token);
    delete player.claimKeyHash;
    this.save(next);
    try { saveParty?.(token); } catch (error) { this.save(original); throw error; }
    this.connections.get(code)?.delete(id);
    return token;
  }
  dissolve(code: string) {
    rmSync(join(this.dir, this.room(code).code + ".json"), { force: true });
    this.rooms.delete(code);
    this.connections.delete(code);
    this.detached.delete(code);
  }
}

export function attachWitchTown(
  io: Server,
  dir: string,
  options: WTStoreOptions = {},
) {
  const bindings = new Map<
    string,
    { code: string; token: string | null; playerId: string | null }
  >();
  const reclaim = new Map<string, SeatReclaim>();
  const store = new WTRoomStore(dir, options,
    code => [...bindings.values()].some(b => b.code === code) || partyOwnsRoom(io, "wt", code),
    code => { reclaim.get(code)?.cancel(); reclaim.delete(code); },
  );
  store.statsBindingCode = socketId => {
    const b = bindings.get(socketId);
    return b?.playerId && b.token && store.statsHasSeat(b.code, b.playerId, b.token) ? b.code : undefined;
  };
  store.statsPlayingBindings = () => [...bindings.keys()].flatMap(socketId => {
    const code = store.statsBindingCode(socketId);
    return code && store.statsIsPlaying(code) && io.sockets.sockets.has(socketId) ? [{ code, socketId }] : [];
  });
  const rotate = (code: string, id: string, previous: string, saveParty?: (token: string) => void) => {
    if (!saveParty && partyOwnsRoom(io, "wt", code)) throw Error("请从房间认领座位");
    const token = store.rotateSeat(code, id, previous, saveParty);
    for (const [socketId, binding] of bindings) {
      if (binding.code !== code || binding.playerId !== id) continue;
      bindings.delete(socketId);
      io.sockets.sockets.get(socketId)?.emit("seat:reclaim-replaced", { game: "wt", code });
    }
    return token;
  };
  registerPartyGameRotation(io, "wt", (seat, saveParty) => rotate(seat.code, seat.playerId, hash(seat.token), saveParty));
  const forRoom = (code: string) => {
    const existing = reclaim.get(code);
    if (existing) return existing;
    const requests = new SeatReclaim({ game: "wt", code }, () => store.reclaimMembers(code), () => store.hostId(code),
      id => [...bindings].flatMap(([socketId, binding]) => {
        const socket = io.sockets.sockets.get(socketId);
        return socket && binding.code === code && binding.playerId === id ? [socket] : [];
      }), (id, previous) => rotate(code, id, previous));
    reclaim.set(code, requests);
    return requests;
  };
  const broadcast = (
    code: string,
    witchesOnly = false,
    playerOnly?: string,
  ) => {
    reclaim.get(code)?.refresh();
    for (const [id, b] of bindings)
      if (
        b.code === code &&
        (!playerOnly || b.playerId === playerOnly) &&
        (!witchesOnly || store.snapshot(code, b.token).view?.private?.everWitch)
      )
        io.sockets.sockets
          .get(id)
          ?.emit(WT_EVENTS.update, store.snapshot(code, b.token));
  };
  io.on("connection", (socket: Socket) => {
    const detach = () => {
      const b = bindings.get(socket.id);
      if (b) {
        bindings.delete(socket.id);
        store.markDetached(b.code);
        if (b.playerId) store.connected(b.code, b.playerId, -1);
        broadcast(b.code);
      }
    };
    const attach = (code: string, token: string | null) => {
      const v = store.snapshot(code, token);
      detach();
      bindings.set(socket.id, { code, token, playerId: v.mySeat });
      if (v.mySeat) store.connected(code, v.mySeat, 1);
      broadcast(code);
      return store.snapshot(code, token);
    };
    const on = (event: string, handle: (r: any) => unknown) =>
      socket.on(event, (r: unknown, ack: unknown) => {
        if (typeof ack !== "function") return;
        try {
          if (!r || typeof r !== "object") fail("BAD_REQUEST");
          ack({ ok: true, data: handle(r) });
        } catch (e) {
          ack({
            ok: false,
            error: e instanceof Error ? e.message : "WT_ERROR",
          });
        }
      });
    on(WT_EVENTS.create, (r) => ({ code: store.create(r.capacity) }));
    on(WT_EVENTS.join, (r) => attach(r.code, r.token ?? null));
    socket.on("room:version:wt", (req, ack) => {
      if (typeof ack !== "function") return;
      const binding = bindings.get(socket.id);
      if (!binding || binding.code !== req?.code) return ack({ ok: false, error: "请重新连接房间" });
      ack({ ok: true, version: store.snapshot(binding.code, binding.token).version });
    });
    on(WT_EVENTS.claim, (r) => {
      if (typeof r.name === "string" && !store.isClaimReplay(r.code, r.claimKey) && store.reclaimMembers(r.code).some(player => seatName(player.name) === seatName(r.name))) {
        if (partyOwnsRoom(io, "wt", r.code)) throw Error("请从房间认领座位");
        if (forRoom(r.code).request(r.name, socket)) return { pending: true };
      }
      const seat = store.claim(r.code, r.name, r.claimKey);
      attach(r.code, seat.token);
      return { ...seat, snapshot: store.snapshot(r.code, seat.token) };
    });
    socket.on("seat:reclaim-decide:wt", (req, ack) => {
      if (typeof ack !== "function") return;
      const binding = bindings.get(socket.id);
      const ok = !!binding && binding.code === req?.code && typeof req?.id === "string" && typeof req?.allow === "boolean" && (reclaim.get(binding.code)?.decide(req.id, socket, req.allow) ?? false);
      if (ok && binding) broadcast(binding.code);
      ack({ ok });
    });
    socket.on("room:dissolve:wt", (req, ack) => {
      if (typeof ack !== "function") return;
      const binding = bindings.get(socket.id);
      try {
        if (!binding?.playerId || binding.code !== req?.code || store.hostId(binding.code) !== binding.playerId) throw Error("只有房主可以解散房间");
        if (partyOwnsRoom(io, "wt", binding.code)) throw Error("请先回到房间");
        const { code } = binding;
        store.dissolve(code);
        reclaim.get(code)?.cancel();
        reclaim.delete(code);
        for (const [socketId, member] of bindings) if (member.code === code) {
          bindings.delete(socketId);
          io.sockets.sockets.get(socketId)?.emit("room:dissolved:wt", { code });
        }
        ack({ ok: true });
      } catch (error) { ack({ ok: false, error: error instanceof Error ? error.message : "解散失败" }); }
    });
    on(WT_EVENTS.action, (r) => {
      // Bound authenticated identity, never a client-supplied actor ID or token.
      const b = bindings.get(socket.id);
      if (!b?.token) fail("BAD_CREDENTIAL");
      if (r.code !== b.code) fail("BAD_CREDENTIAL");
      const before = JSON.stringify(store.snapshot(b.code, null));
      try {
        store.action(b.code, b.token, r.request);
      } catch (e) {
        if (before !== JSON.stringify(store.snapshot(b.code, null)))
          broadcast(b.code);
        throw e;
      }
      const publicChanged =
        before !== JSON.stringify(store.snapshot(b.code, null));
      if (publicChanged) broadcast(b.code);
      else if (
        ["CONSPIRACY_PICK", "TITUBA_REORDER"].includes(r.request.action.type)
      )
        broadcast(b.code, false, b.playerId ?? undefined);
      else if (
        r.request.action.type === "DAWN_TARGET" ||
        r.request.action.type === "NIGHT_TARGET"
      )
        broadcast(b.code, true);
      return store.snapshot(b.code, b.token);
    });
    socket.on("disconnect", detach);
  });
  const timer = setInterval(() => {
    try {
      for (const code of store.tick()) broadcast(code);
    } catch (e) {
      console.error(
        "WT_TIMER_ERROR",
        e instanceof Error ? e.message : "UNKNOWN",
      );
    }
  }, 250);
  timer.unref();
  const cleanup = setInterval(() => store.prune(), 60_000);
  cleanup.unref();
  store.dispose = () => { clearInterval(timer); clearInterval(cleanup); };
  onEngineClose(io, store.dispose);
  return store;
}
