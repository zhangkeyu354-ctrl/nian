import { rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { attachedRoomReclaim } from "./reclaim.ts";

type PartyOwnership = (game: string, code: string, playerId?: string, token?: string) => boolean;
const ownership = new WeakMap<Server, PartyOwnership>();
export function registerPartyOwnership(io: Server, lookup: PartyOwnership) {
  ownership.set(io, lookup);
}
export function partyOwnsSeat(io: Server, game: string, code: string, playerId: string, token: string) {
  return ownership.get(io)?.(game, code, playerId, token) ?? false;
}
export function partyOwnsRoom(io: Server, game: string, code: string) {
  return ownership.get(io)?.(game, code) ?? false;
}

export function tokenRoomLifecycle<R extends {
  code: string;
  connections: Map<string, number | Set<string>>;
  file: { hostId?: string | null; players: { id?: string; playerId?: string; name: string | null; token?: string | null; bot?: unknown }[] };
  save?(): void;
}>(io: Server, game: string, rooms: Map<string, R>, directory: string, channel: (code: string) => string,
  options?: { save?: (room: R) => void; remove?: (room: R) => void; seatSession?: boolean; socketPrefix?: string; eligible?: (room: R) => boolean; hostId?: (room: R) => string | null }) {
  const idOf = (player: R["file"]["players"][number] | undefined) => player?.playerId ?? player?.id ?? null;
  const host = (room: R) => {
    const id = options?.hostId?.(room) ?? room.file.hostId;
    return id ? room.file.players.find(player => idOf(player) === id) : room.file.players[0];
  };
  const prefix = options?.socketPrefix ?? game;
  const roomKey = prefix + "Room";
  const sessionKey = prefix + (options?.seatSession ? "Seat" : "Token");
  const find = (code: unknown) => {
    const room = typeof code === "string" ? rooms.get(code.toUpperCase()) : undefined;
    return room && (!options?.eligible || options.eligible(room)) ? room : undefined;
  };
  const lifecycle = attachedRoomReclaim<R>(io, game, channel, room => {
    if (options?.save) options.save(room);
    else if (room.save) room.save();
    else throw Error("房间保存失败");
  }, {
    host: room => idOf(host(room)),
    tokenSession: !options?.seatSession,
    roomKey,
    seatKey: sessionKey,
    playerKey: prefix + "PlayerId",
    find,
    isPartySeat: (code, id, token) => ownership.get(io)?.(game, code, id, token) ?? false,
  });
  const swaps = new Map<string, { room: R; fromId: string; toId: string; deadline: number; timer: ReturnType<typeof setTimeout>; requester: Socket }>();
  const inGame = (room: R) => {
    const file = room.file as Record<string, unknown>;
    if (file.state) return true;
    if (file.game && typeof file.game === "object") return true;
    if (file.round && typeof file.round === "object") return true;
    if (typeof file.phase === "string" && file.phase !== "LOBBY" && file.phase !== "WAITING") return true;
    return false;
  };
  const playerOfSocket = (room: R, s: Socket) => {
    const cred = s.data[sessionKey];
    if (typeof cred !== "string") return undefined;
    return options?.seatSession
      ? room.file.players.find(p => idOf(p) === cred)
      : room.file.players.find(p => p.token === cred);
  };
  const socketsOf = (room: R, playerId: string) => {
    const list: Socket[] = [];
    for (const sid of io.sockets.adapter.rooms.get(channel(room.code)) ?? []) {
      const s = io.sockets.sockets.get(sid);
      if (s && s.data[roomKey] === room && idOf(playerOfSocket(room, s)) === playerId) list.push(s);
    }
    return list;
  };
  const performSwap = (room: R, fromId: string, toId: string, broadcast: (room: R) => void) => {
    if (inGame(room)) throw Error("对局已开始，不能交换座位");
    const a = room.file.players.findIndex(p => idOf(p) === fromId);
    const b = room.file.players.findIndex(p => idOf(p) === toId);
    if (a < 0 || b < 0 || a === b) throw Error("座位信息已变化，请重试");
    [room.file.players[a], room.file.players[b]] = [room.file.players[b], room.file.players[a]];
    const file = room.file as typeof room.file & { version?: number };
    if (typeof file.version === "number") file.version++;
    if (options?.save) options.save(room);
    else if (room.save) room.save();
    broadcast(room);
  };
  const attach = (socket: Socket, broadcast: (room: R) => void) => {
    const handle = (event: string, callback: (request: { code?: unknown; id?: unknown; allow?: unknown; targetId?: unknown }) => object) => {
      socket.on(event, (request, ack) => {
        if (typeof ack !== "function") return;
        try { ack({ ok: true, ...callback(request ?? {}) }); }
        catch (error) { ack({ ok: false, error: error instanceof Error ? error.message : "房间操作失败" }); }
      });
    };
    handle(`seat:reclaim-decide:${game}`, req => {
      const room = find(req.code);
      const ok = !!room && typeof req.id === "string" && typeof req.allow === "boolean" && lifecycle.decide(room, req.id, socket, req.allow);
      if (ok) broadcast(room);
      return { ok };
    });
    handle(`seat:swap-request:${game}`, req => {
      const room = find(req.code);
      if (!room || socket.data[roomKey] !== room) throw Error("请重新连接房间");
      if (inGame(room)) throw Error("对局已开始，不能交换座位");
      const me = playerOfSocket(room, socket);
      const myId = idOf(me);
      if (!me || !myId) throw Error("请先入座");
      const targetId = typeof req.targetId === "string" ? req.targetId : "";
      const target = room.file.players.find(p => idOf(p) === targetId);
      if (!target || targetId === myId) throw Error("不能与该座位交换");
      if (target.bot) {
        performSwap(room, myId, targetId, broadcast);
        return { swapped: true };
      }
      const targetSockets = socketsOf(room, targetId);
      if (!targetSockets.length) throw Error("对方当前不在线，无法请求交换座位");
      const id = `${room.code}:${myId}:${targetId}:${Date.now()}`;
      const deadline = Date.now() + 30_000;
      const timer = setTimeout(() => {
        const item = swaps.get(id);
        if (!item) return;
        swaps.delete(id);
        for (const ts of socketsOf(room, targetId)) ts.emit("seat:swap-closed", { game, code: room.code, id });
        item.requester.emit("seat:swap-result", { game, code: room.code, id, ok: false, error: "交换座位请求已超时" });
      }, 30_000);
      timer.unref();
      swaps.set(id, { room, fromId: myId, toId: targetId, deadline, timer, requester: socket });
      for (const ts of targetSockets) ts.emit("seat:swap-offer", { game, code: room.code, id, fromName: me.name ?? "玩家", deadline });
      return { pending: true, id };
    });
    handle(`seat:swap-decide:${game}`, req => {
      const room = find(req.code);
      if (!room || socket.data[roomKey] !== room) throw Error("请重新连接房间");
      const id = typeof req.id === "string" ? req.id : "";
      const item = swaps.get(id);
      if (!item || item.room !== room) throw Error("交换请求已过期");
      const myId = idOf(playerOfSocket(room, socket));
      if (!myId || myId !== item.toId) throw Error("无权处理该交换请求");
      clearTimeout(item.timer);
      swaps.delete(id);
      for (const ts of socketsOf(room, item.toId)) ts.emit("seat:swap-closed", { game, code: room.code, id });
      if (!req.allow) {
        item.requester.emit("seat:swap-result", { game, code: room.code, id, ok: false, error: "对方拒绝了交换座位" });
        return { allowed: false };
      }
      performSwap(room, item.fromId, item.toId, broadcast);
      item.requester.emit("seat:swap-result", { game, code: room.code, id, ok: true });
      return { allowed: true };
    });
    handle(`room:version:${game}`, req => {
      const room = find(req.code);
      if (!room || socket.data[roomKey] !== room) throw Error("请重新连接房间");
      const file = room.file as typeof room.file & { version?: number; commands?: unknown[]; updatedAt?: number };
      return { version: file.version ?? file.commands?.length ?? file.updatedAt ?? 0 };
    });
    handle(`room:dissolve:${game}`, req => {
      const room = find(req.code);
      if (!room) throw Error("房间不存在");
      const owner = host(room);
      const credential = options?.seatSession ? idOf(owner) : owner?.token;
      if (!credential || owner?.bot || socket.data[roomKey] !== room || socket.data[sessionKey] !== credential) throw Error("只有房主可以解散房间");
      if (ownership.get(io)?.(game, room.code)) throw Error("请先回到派对房");
      if (options?.remove) options.remove(room);
      else rmSync(join(directory, room.code + ".json"), { force: true });
      rooms.delete(room.code);
      lifecycle.detachDissolvedRoom(room, `room:dissolved:${game}`);
      return {};
    });
  };
  return { ...lifecycle, attach };
}
