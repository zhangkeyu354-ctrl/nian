import type { Move, View } from "./engine.ts";
import type { Settings } from "./data.ts";
export const MQ_EVENTS = { create: "mq:create", join: "mq:join", claim: "mq:claim", act: "mq:act", update: "mq:update", ping: "mq:ping" } as const;
export type MqAction = Move | { type: "START" | "LOBBY" | "ADD_BOT" } | { type: "SETTINGS"; settings: Partial<Settings> } | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export type MqSnapshot = {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; problem: string;
  players: { id: string; name: string; bot?: boolean; online: boolean; host: boolean; auto: boolean }[];
  view: View | null; left: number | null; waiting: boolean;
};
