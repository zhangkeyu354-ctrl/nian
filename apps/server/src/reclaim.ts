import { randomBytes, randomUUID } from "node:crypto";
import type { Server, Socket } from "socket.io";

export const seatName = (name: string) => name.trim().toLowerCase();
type Player = { id: string; name: string; token: string | null; online: boolean; bot?: boolean };
export type PartyGameSeat = { game: string; code: string; playerId: string; token: string };
type GameSeatRotation = (seat: PartyGameSeat, saveParty: (newGameToken: string) => void) => void;
const partyRotations = new WeakMap<Server, Map<string, GameSeatRotation>>();

export function partyGameRotation(io: Server, game: string) {
  return partyRotations.get(io)?.get(game);
}

export function registerPartyGameRotation(io: Server, game: string, rotation: GameSeatRotation) {
  const rotations = partyRotations.get(io) ?? new Map<string, GameSeatRotation>();
  rotations.set(game, rotation);
  partyRotations.set(io, rotations);
}
type Request = { id: string; target: Player; requester: Socket; approvers: Map<string, Socket>; phase: "original" | "room"; originalExpired: boolean; targetOnline: boolean; deadline?: number; timer?: ReturnType<typeof setTimeout> };

/** One coordinator per room. Room adapters map their existing credentials and presence into it. */
export class SeatReclaim {
  private requests = new Map<string, Request>();

  constructor(
    private readonly scope: { game: string; code: string },
    private readonly players: () => Player[],
    private readonly hostId: () => string | null,
    private readonly sockets: (id: string) => Socket[],
    private readonly rotate: (id: string, previous: string) => string,
    private readonly windowMs = 60_000,
    private readonly validateTarget?: (id: string, token: string) => void,
  ) {}

  request(name: string, requester: Socket): boolean {
    this.refresh();
    const wanted = seatName(name);
    if (!wanted) return false;
    const matches = this.players().filter(player => seatName(player.name) === wanted);
    if (matches.length === 0) return false;
    if (matches.length !== 1) throw new Error("房间内有多个同名座位");
    const target = matches[0];
    if (target.bot || !target.token) throw new Error("不能认领机器人座位");
    this.validateTarget?.(target.id, target.token);
    if (this.requests.has(target.id)) throw new Error("这个座位已有等待确认的请求");
    const request: Request = { id: randomUUID(), target, requester, approvers: new Map(), phase: target.online ? "original" : "room", originalExpired: false, targetOnline: target.online };
    this.requests.set(target.id, request);
    this.refresh();
    return true;
  }

  refresh() {
    const players = this.players();
    for (const request of this.requests.values()) {
      const target = players.find(player => player.id === request.target.id);
      if (!request.requester.connected || !target || target.token !== request.target.token) {
        this.finish(request);
        continue;
      }
      if (target.online && !request.targetOnline) request.originalExpired = false;
      request.targetOnline = target.online;
      const phase = target.online && !request.originalExpired ? "original" : "room";
      if (phase !== request.phase) {
        if (request.phase === "original") request.originalExpired = true;
        this.transition(request, phase);
      }
      const host = players.find(player => player.id === this.hostId() && player.id !== target.id);
      const eligible = phase === "original" ? [target] : host?.online ? [host] : players.filter(player => player.id !== target.id && player.online && !player.bot && player.token);
      const recipients = eligible.flatMap(player => this.sockets(player.id)).filter(socket => socket.connected);
      const live = new Set(recipients.map(socket => socket.id));
      for (const [id, socket] of request.approvers) if (!live.has(id)) {
        socket.emit("seat:reclaim-closed", { ...this.scope, id: request.id });
        request.approvers.delete(id);
      }
      if (!recipients.length) {
        if (request.deadline) this.transition(request, phase);
        continue;
      }
      if (!request.deadline) {
        request.deadline = Date.now() + this.windowMs;
        request.timer = setTimeout(() => this.expire(request), this.windowMs);
        request.timer.unref?.();
      }
      for (const recipient of recipients) {
        if (request.approvers.has(recipient.id)) continue;
        request.approvers.set(recipient.id, recipient);
        recipient.emit("seat:reclaim-offer", { ...this.scope, id: request.id, name: target.name, deadline: request.deadline, originalDevice: phase === "original" });
      }
    }
  }

  decide(id: string, from: Socket, allow: boolean): boolean {
    this.refresh();
    const request = [...this.requests.values()].find(item => item.id === id);
    if (!request || !request.approvers.has(from.id) || !request.deadline) return false;
    if (Date.now() >= request.deadline) {
      this.expire(request);
      return false;
    }
    if (!allow) {
      this.finish(request);
      return true;
    }
    try {
      const token = this.rotate(request.target.id, request.target.token!);
      this.finish(request, token);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "认领座位失败";
      for (const approver of request.approvers.values()) approver.emit("seat:reclaim-error", { ...this.scope, error: reason });
      this.finish(request, undefined, reason);
    }
    return true;
  }

  cancel() {
    for (const request of this.requests.values()) this.finish(request, undefined, "房间已解散");
  }

  private transition(request: Request, phase: Request["phase"]) {
    for (const socket of request.approvers.values()) socket.emit("seat:reclaim-closed", { ...this.scope, id: request.id });
    request.approvers.clear();
    clearTimeout(request.timer);
    request.deadline = undefined;
    request.phase = phase;
    request.id = randomUUID();
  }

  private expire(request: Request) {
    if (request.phase === "original") {
      request.originalExpired = true;
      this.transition(request, "room");
      this.refresh();
    } else {
      this.finish(request);
    }
  }

  private finish(request: Request, token?: string, error = "房主未同意") {
    if (this.requests.get(request.target.id) !== request) return;
    this.requests.delete(request.target.id);
    clearTimeout(request.timer);
    for (const socket of request.approvers.values()) socket.emit("seat:reclaim-closed", { ...this.scope, id: request.id });
    request.requester.emit("seat:reclaim-result", { ...this.scope, ...(token ? { token } : { error }) });
  }
}

/** Shared adapter for games whose lobby tracks player IDs on socket.data. */
export function attachedRoomReclaim<R extends {
  code: string;
  connections: Map<string, number | Set<string>>;
  file: { players: { playerId?: string; id?: string; name: string | null; token?: string | null; bot?: unknown }[] };
}>(io: Server, game: string, channel: (code: string) => string, save: (room: R) => void,
  options: {
    host: (room: R) => string | null;
    tokenSession?: boolean;
    roomKey?: string;
    seatKey?: string;
    playerKey?: string;
    mirrorToken?: (room: R, id: string, previous: string, token: string) => void;
    find?: (code: string) => R | undefined;
    isPartySeat?: (code: string, playerId: string, token: string) => boolean;
  }) {
  const coordinators = new WeakMap<R, SeatReclaim>();
  const roomKey = options.roomKey ?? game + "Room";
  const seatKey = options.seatKey ?? game + (options.tokenSession ? "Token" : "Seat");
  const idOf = (player: R["file"]["players"][number]) => player.playerId ?? player.id ?? "";
  const isOnline = (room: R, id: string) => {
    const connection = room.connections.get(id);
    return (typeof connection === "number" ? connection : connection?.size ?? 0) > 0;
  };
  const sessions = (room: R, id: string, token: string | null | undefined) => [...(io.sockets.adapter.rooms.get(channel(room.code)) ?? [])]
    .map(socketId => io.sockets.sockets.get(socketId))
    .filter((socket): socket is Socket => !!socket && socket.data[roomKey] === room && socket.data[seatKey] === (options.tokenSession ? token : id));
  const rotate = (room: R, id: string, previous: string, saveParty?: (token: string) => void) => {
    const player = room.file.players.find(item => idOf(item) === id && item.token === previous && !item.bot);
    if (!player) throw new Error("座位已经变化");
    if (!saveParty && options.isPartySeat?.(room.code, id, previous)) throw new Error("请从派对房认领座位");
    const token = randomBytes(18).toString("base64url");
    player.token = token;
    let saved = false;
    try {
      options.mirrorToken?.(room, id, previous, token);
      save(room);
      saved = true;
      saveParty?.(token);
    } catch (error) {
      player.token = previous;
      options.mirrorToken?.(room, id, token, previous);
      if (saved) save(room);
      throw error;
    }
    for (const socket of sessions(room, id, previous)) {
      socket.data[seatKey] = null;
      if (options.playerKey) delete socket.data[options.playerKey];
      socket.emit("seat:reclaim-replaced", { game, code: room.code });
    }
    room.connections.delete(id);
    return token;
  };
  const find = options.find;
  if (find) {
    registerPartyGameRotation(io, game, (seat, saveParty) => {
      const room = find(seat.code);
      if (!room) throw new Error("对局房间已关闭");
      rotate(room, seat.playerId, seat.token, saveParty);
    });
  }
  const forRoom = (room: R) => {
    const prior = coordinators.get(room);
    if (prior) return prior;
    const coordinator = new SeatReclaim({ game, code: room.code },
      () => room.file.players.map(player => ({
        id: idOf(player), name: player.name ?? "", token: player.token ?? null, bot: !!player.bot,
        online: isOnline(room, idOf(player)),
      })),
      () => options.host(room), id => sessions(room, id, room.file.players.find(player => idOf(player) === id)?.token),
      (id, previous) => rotate(room, id, previous), undefined,
      (id, token) => {
        if (options.isPartySeat?.(room.code, id, token)) throw new Error("请从派对房认领座位");
      });
    coordinators.set(room, coordinator);
    return coordinator;
  };
  return {
    forRoom,
    cancel: (room: R) => coordinators.get(room)?.cancel(),
    refresh: (room: R) => coordinators.get(room)?.refresh(),
    decide: (room: R, id: string, socket: Socket, allow: boolean) => coordinators.get(room)?.decide(id, socket, allow) ?? false,
    detachDissolvedRoom(room: R, event: string) {
      coordinators.get(room)?.cancel();
      const channelName = channel(room.code);
      for (const id of [...(io.sockets.adapter.rooms.get(channelName) ?? [])]) {
        const socket = io.sockets.sockets.get(id);
        if (!socket) continue;
        socket.emit(event, { code: room.code });
        if (socket.data[roomKey] === room) {
          delete socket.data[roomKey];
          delete socket.data[seatKey];
          if (options.playerKey) delete socket.data[options.playerKey];
        }
        socket.leave(channelName);
      }
    },
  };
}
