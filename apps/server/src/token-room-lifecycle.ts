import { rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { attachedRoomReclaim } from "./reclaim.ts";

type PartyOwnership = (game: string, code: string, playerId?: string, token?: string) => boolean;
const ownership = new WeakMap<Server, PartyOwnership>();
export function registerPartyOwnership(io: Server, lookup: PartyOwnership) {
  ownership.set(io, lookup);
}

export function tokenRoomLifecycle<R extends {
  code: string;
  connections: Map<string, number>;
  file: { players: { id: string; name: string; token: string; bot?: boolean }[] };
  save(): void;
}>(io: Server, game: string, rooms: Map<string, R>, directory: string, channel: (code: string) => string) {
  const host = (room: R) => room.file.players[0];
  const lifecycle = attachedRoomReclaim<R>(io, game, channel, room => room.save(), {
    host: room => host(room)?.id ?? null,
    tokenSession: true,
    find: code => rooms.get(code),
    isPartySeat: (code, id, token) => ownership.get(io)?.(game, code, id, token) ?? false,
  });
  const attach = (socket: Socket, broadcast: (room: R) => void) => {
    const handle = (event: string, callback: (request: { code?: unknown; id?: unknown; allow?: unknown }) => object) => {
      socket.on(event, (request, ack) => {
        if (typeof ack !== "function") return;
        try { ack({ ok: true, ...callback(request ?? {}) }); }
        catch (error) { ack({ ok: false, error: error instanceof Error ? error.message : "房间操作失败" }); }
      });
    };
    const find = (code: unknown) => typeof code === "string" ? rooms.get(code.toUpperCase()) : undefined;
    handle(`seat:reclaim-decide:${game}`, req => {
      const room = find(req.code);
      const ok = !!room && typeof req.id === "string" && typeof req.allow === "boolean" && lifecycle.decide(room, req.id, socket, req.allow);
      if (ok) broadcast(room);
      return { ok };
    });
    handle(`room:dissolve:${game}`, req => {
      const room = find(req.code);
      if (!room) throw Error("房间不存在");
      const owner = host(room);
      if (!owner || owner.bot || socket.data[game + "Room"] !== room || socket.data[game + "Token"] !== owner.token) throw Error("只有房主可以解散房间");
      if (ownership.get(io)?.(game, room.code)) throw Error("请先回到派对房");
      rmSync(join(directory, room.code + ".json"), { force: true });
      rooms.delete(room.code);
      lifecycle.detachDissolvedRoom(room, `room:dissolved:${game}`);
      return {};
    });
  };
  return { ...lifecycle, attach };
}
