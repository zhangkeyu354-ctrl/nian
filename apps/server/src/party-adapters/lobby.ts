import type { PartyAdapter } from "../party.ts";

interface LobbyRoom {
  code: string;
  file: { players: { playerId: string; token?: string; name: string }[] };
  state: unknown;
  claim(name: string): string;
  lobby(token: string, action: never): void;
  idByToken(token: string): string | null;
}
interface LobbyStore<R extends LobbyRoom> { rooms: Map<string, R>; create(): R; save(room: R): void }
export function lobbyParty<R extends LobbyRoom>(config: {
  game: string; min: number; max: number; bots: boolean; store: LobbyStore<R>;
  addBot?: (room: R, hostToken: string) => void;
  configure?: (room: R, hostToken: string, settings?: unknown) => void;
  deferStart?: boolean;
  prepare?: (room: R, opts: { deckScope?: string }) => void;
  ranking: (room: R) => number[] | null;
  points?: (room: R) => number[];
}): PartyAdapter {
  return {
    game: config.game, min: config.min, max: config.max, bots: config.bots,
    start(members, opts) {
      if (!members.length || members.length > config.max || (!opts.short && members.length + opts.addBots < config.min) || members.length + opts.addBots > config.max || (opts.addBots && !config.bots)) throw Error("人数不符合游戏要求");
      const room = config.store.create();
      try {
        const seats = members.map(m => { const token = room.claim(m.name); const playerId = room.idByToken(token); if (!playerId) throw Error("游戏房间入座失败"); return { token, playerId }; });
        config.prepare?.(room, opts);
        config.configure?.(room, seats[0].token, opts.settings);
        for (let i = 0; i < opts.addBots; i++) {
          if (!config.addBot) throw Error("该游戏没有人机补位接口");
          config.addBot(room, seats[0].token);
        }
        if (!config.deferStart && !opts.short) room.lobby(seats[0].token, { type: "START" } as never);
        config.store.save(room);
        return { code: room.code, seats };
      } catch (error) {
        // Existing stores own their persistence lifecycle; remove only the newly created room.
        config.store.rooms.delete(room.code);
        throw error;
      }
    },
    join(code, name) {
      const room = config.store.rooms.get(code); if (!room) return null;
      const token = room.claim(name); const playerId = room.idByToken(token); if (!playerId) return null; config.store.save(room); return { token, playerId };
    },
    result(code) {
      const room = config.store.rooms.get(code);
      const ranking = room && config.ranking(room);
      return ranking ? { finished: true, ranking, points: config.points?.(room!) } : null;
    },
  };
}
