import type { Move, View, Wish } from "./engine.ts";
import type { Settings } from "./data.ts";
export const FC_EVENTS = { create: "fc:create", join: "fc:join", claim: "fc:claim", act: "fc:act", update: "fc:update", ping: "fc:ping" } as const;
export type FcAction = Move | { type: "START" | "LOBBY" | "ADD_BOT" } | { type: "WISH"; side: Wish } | { type: "SETTINGS"; settings: Partial<Settings> } | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export type FcSnapshot = {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; problem: string;
  players: { id: string; name: string; bot?: boolean; online: boolean; host: boolean; auto: boolean; wish: Wish }[];
  view: View | null; left: number | null; waiting: boolean;
};
