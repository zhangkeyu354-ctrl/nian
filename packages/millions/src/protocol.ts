import type { Move, View } from "./engine.ts";
import type { Settings } from "./data.ts";
export const BW_EVENTS = { create: "bw:create", join: "bw:join", claim: "bw:claim", act: "bw:act", update: "bw:update", ping: "bw:ping" } as const;
export type BwAction = Move | { type: "START" | "LOBBY" | "ADD_BOT" } | { type: "SETTINGS"; settings: Partial<Settings> } | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export type BwSnapshot = {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; problem: string;
  players: { id: string; name: string; bot?: boolean; online: boolean; host: boolean; auto: boolean }[];
  view: View | null; left: number | null; waiting: boolean;
};
