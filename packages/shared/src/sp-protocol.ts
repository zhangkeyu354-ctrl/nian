import type { SPView, Target, Source, TrickSet } from "../../spots/src/index.ts";
export const SP_EVENTS = {
  create: "sp:create",
  join: "sp:join",
  claim: "sp:claim",
  action: "sp:action",
  update: "sp:update",
  emote: "sp:emote",
  emoted: "sp:emoted",
} as const;
export type SPAction =
  | { type: "TRICK"; tile: number; guard?: number; bolt?: number; dig?: { seat: number; idx: number; delta: 1 | -1 }[]; trot?: { from: { dog: number; slot: number }; to: { dog: number; slot: number } } | null; retrieve?: number; dogpile?: Source | null }
  | { type: "SCORE" }
  | { type: "PLACE"; targets: Target[] }
  | { type: "REROLL"; pick?: number[] }
  | { type: "CONTINUE"; dogpile?: Source | null }
  | { type: "STOP" }
  | { type: "SET_SETTINGS"; count?: number; tricks?: TrickSet }
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; seat: number }
  | { type: "READY" }
  | { type: "START"; seed?: number }
  | { type: "LEAVE" }
  | { type: "KICK"; seat: number }
  | { type: "REMATCH" };
export interface SPSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  tricks: TrickSet;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: SPView | null;
  serverNow: number;
  nextSeq?: number;
}
export interface SPAck {
  ok: boolean;
  pending?: boolean;
  replaced?: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: SPSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const SP_EMOTES = ["👍", "😂", "😱", "😭", "🐶", "🦴"] as const;
