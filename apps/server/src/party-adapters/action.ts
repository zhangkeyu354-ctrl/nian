import { randomInt } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import type { PartyAdapter } from "../party.ts";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export interface ActionRoom {
  file: { code: string; version: number; players: { id: string; token: string | null; ready: boolean; bot?: unknown }[]; seq: Record<string, number>; state: unknown };
  claim(name: string): { token: string; playerId: string };
  save(): void;
}
interface Config<R extends ActionRoom> {
  game: string; min: number; max: number; bots: boolean;
  rooms: Map<string, R>; directory: string;
  create(code: string): R;
  action(room: R, token: string, command: { type: string; [key: string]: unknown }): void;
  settings?(count: number, settings?: unknown): { type: string; [key: string]: unknown };
  ranking(state: NonNullable<R["file"]["state"]>): number[] | null;
}

export function actionAdapter<R extends ActionRoom>(config: Config<R>): PartyAdapter {
  return {
    game: config.game, min: config.min, max: config.max, bots: config.bots,
    start(members, opts) {
      if (members.length > config.max || (!opts.short && members.length + opts.addBots < config.min) || members.length + opts.addBots > config.max || (opts.addBots && !config.bots)) throw Error("人数不符合游戏要求");
      let code: string;
      do code = Array.from({ length: 4 }, () => CHARS[randomInt(CHARS.length)]).join(""); while (config.rooms.has(code));
      const room = config.create(code);
      config.rooms.set(code, room);
      try {
        const first = room.claim(members[0].name);
        const command = config.settings?.(opts.short ? Math.max(config.min, members.length + opts.addBots) : members.length + opts.addBots, opts.settings);
        if (command) config.action(room, first.token, command);
        const seats = [first, ...members.slice(1).map(m => room.claim(m.name))];
        for (let i = 0; i < opts.addBots; i++) config.action(room, first.token, { type: "ADD_BOT" });
        for (const seat of seats) config.action(room, seat.token, { type: "READY" });
        if (!opts.short) config.action(room, first.token, { type: "START" });
        room.save();
        return { code, seats };
      } catch (e) {
        config.rooms.delete(code);
        rmSync(join(config.directory, code + ".json"), { force: true });
        throw e;
      }
    },
    join(code, name) {
      const room = config.rooms.get(code); if (!room) return null;
      const seat = room.claim(name); config.action(room, seat.token, { type: "READY" }); room.save(); return seat;
    },
    result(code) {
      const state = config.rooms.get(code)?.file.state;
      if (!state) return null;
      const ranking = config.ranking(state);
      return ranking ? { finished: true, ranking } : null;
    },
  };
}

export function rankScores(scores: number[]) {
  return scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b);
}

/** Team games award the same points to every member of a winning side. */
export function withWinnerPoints<A extends PartyAdapter>(base: A, winnerSeats: (code: string) => number[]): A {
  return { ...base, result(code) {
    const result = base.result(code);
    if (!result) return null;
    const winners = new Set(winnerSeats(code));
    return { ...result, points: result.ranking.map((_, seat) => winners.has(seat) ? result.ranking.length : 0) };
  } } as A;
}
