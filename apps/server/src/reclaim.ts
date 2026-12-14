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
type Approver = { socket: Socket; playerId: string };
type Request = { id: string; target: Player; requester: Socket; approvers: Map<string, Approver>; approvals: Set<string>; needed: number; phase: "room"; deadline?: number; timer?: ReturnType<typeof setTimeout> };

/**
 * One coordinator per room. Room adapters map their existing credentials and presence into it.
 *
 * 安全规则（2026-12-12 收紧，防止有人用同名新设备顶掉别人的座位）：
 * - 本人原设备在线：直接告诉申请人「这个名字有人在用」，不再给在线玩家弹确认框
 *   （2026-12-12 玩家反馈「老有新设备想登录」：同名的朋友、自动加入都会触发）。
 *   本人在申请过程中回来了，申请自动作废。
 * - 本人离线：只问房主（房主不是被认领的人）；房主不在就一直等房主回来。
 * - 被认领的就是房主且离线：需要另外两位在线玩家都同意。
 * - 发起请求的那台设备永远不会收到确认框；被拒绝或超时后同一座位 60 秒内不能再申请。
 * - 认领成功后通知房间里所有人，谁的座位换了设备大家都看得到。
 */
export class SeatReclaim {
  private requests = new Map<string, Request>();
  private cooldown = new Map<string, number>();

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
    if (target.bot || !target.token) throw new Error("这个座位现在由人机在打，等这局结束后再用房间号加入");
    this.validateTarget?.(target.id, target.token);
    if (this.requests.has(target.id)) throw new Error("这个座位已有等待确认的请求");
    if (target.online) throw new Error(`「${target.name}」正在线上，这个名字已经有人在用。如果是你本人换设备，请先关掉原来设备上的页面，过半分钟再试；不是的话请换个名字。`);
    if ((this.cooldown.get(target.id) ?? 0) > Date.now()) throw new Error("这个座位的认领刚被拒绝，请 1 分钟后再试");
    const request: Request = { id: randomUUID(), target, requester, approvers: new Map(), approvals: new Set(), needed: 1, phase: "room" };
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
      if (target.online) {
        this.finish(request, undefined, "座位本人已经回来了");
        continue;
      }
      const hostId = this.hostId();
      const host = hostId && hostId !== target.id ? players.find(player => player.id === hostId) : undefined;
      let eligible: Player[];
      if (host) {
        eligible = host.online && !host.bot ? [host] : [];
        request.needed = 1;
      } else {
        eligible = players.filter(player => player.id !== target.id && player.online && !player.bot && player.token);
        request.needed = 2;
      }
      eligible = eligible.filter(player => !request.approvals.has(player.id));
      const recipients = eligible.flatMap(player => this.sockets(player.id).map(socket => ({ socket, playerId: player.id })))
        .filter(({ socket }) => socket.connected && socket !== request.requester && socket.id !== request.requester.id);
      const live = new Set(recipients.map(({ socket }) => socket.id));
      for (const [id, approver] of request.approvers) if (!live.has(id)) {
        approver.socket.emit("seat:reclaim-closed", { ...this.scope, id: request.id });
        request.approvers.delete(id);
      }
      if (!recipients.length || new Set(recipients.map(item => item.playerId)).size + request.approvals.size < request.needed) {
        if (request.deadline) this.transition(request);
        continue;
      }
      if (!request.deadline) {
        request.deadline = Date.now() + this.windowMs;
        request.timer = setTimeout(() => this.expire(request), this.windowMs);
        request.timer.unref?.();
      }
      for (const recipient of recipients) {
        if (request.approvers.has(recipient.socket.id)) continue;
        request.approvers.set(recipient.socket.id, recipient);
        recipient.socket.emit("seat:reclaim-offer", { ...this.scope, id: request.id, name: target.name, deadline: request.deadline, originalDevice: false, needed: request.needed });
      }
    }
  }

  decide(id: string, from: Socket, allow: boolean): boolean {
    this.refresh();
    const request = [...this.requests.values()].find(item => item.id === id);
    const approver = request?.approvers.get(from.id);
    if (!request || !approver || approver.socket !== from || !request.deadline) return false;
    if (Date.now() >= request.deadline) {
      this.expire(request);
      return false;
    }
    if (!allow) {
      this.finish(request, undefined, request.needed > 1 ? "没有获得同意" : "房主未同意", true);
      return true;
    }
    request.approvals.add(approver.playerId);
    if (request.approvals.size < request.needed) {
      for (const [socketId, item] of request.approvers) if (item.playerId === approver.playerId) {
        item.socket.emit("seat:reclaim-closed", { ...this.scope, id: request.id });
        request.approvers.delete(socketId);
      }
      return true;
    }
    try {
      const token = this.rotate(request.target.id, request.target.token!);
      this.finish(request, token);
      for (const player of this.players()) for (const socket of this.sockets(player.id))
        socket.emit("seat:reclaim-notice", { ...this.scope, name: request.target.name });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "认领座位失败";
      for (const item of request.approvers.values()) item.socket.emit("seat:reclaim-error", { ...this.scope, error: reason });
      this.finish(request, undefined, reason);
    }
    return true;
  }

  cancel() {
    for (const request of this.requests.values()) this.finish(request, undefined, "房间已解散");
  }

  private transition(request: Request) {
    for (const { socket } of request.approvers.values()) socket.emit("seat:reclaim-closed", { ...this.scope, id: request.id });
    request.approvers.clear();
    request.approvals.clear();
    clearTimeout(request.timer);
    request.deadline = undefined;
    request.id = randomUUID();
  }

  private expire(request: Request) {
    this.finish(request, undefined, "房主未同意", true);
  }

  private finish(request: Request, token?: string, error = "房主未同意", cool = false) {
    if (this.requests.get(request.target.id) !== request) return;
    this.requests.delete(request.target.id);
    clearTimeout(request.timer);
    if (cool) this.cooldown.set(request.target.id, Date.now() + this.windowMs);
    for (const { socket } of request.approvers.values()) socket.emit("seat:reclaim-closed", { ...this.scope, id: request.id });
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
