import type { PartyAdapter } from "../party.ts";
import { actionAdapter, type ActionRoom } from "./action.ts";

interface VersionedRoom extends ActionRoom {
  me(token: string): { id: string } | undefined;
  action(token: string, version: number, seq: number, command: never): unknown;
}
export function versionedParty<R extends VersionedRoom>(config: {
  game: string; min: number; max: number; bots: boolean; rooms: Map<string, R>; directory: string;
  create(code: string): R; settings?: (count: number, settings?: unknown) => { type: string; [key: string]: unknown };
  ranking(state: R["file"]["state"]): number[] | null;
}): PartyAdapter {
  return actionAdapter({ ...config,
    action(room, token, command) {
      const player = room.me(token);
      if (!player) throw Error("入座凭证无效");
      room.action(token, room.file.version, (room.file.seq[player.id] ?? 0) + 1, command as never);
    },
    settings: config.settings ?? (count => ({ type: "SET_SETTINGS", count })),
  });
}
