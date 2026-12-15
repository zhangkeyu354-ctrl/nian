import type { HDView } from "../../criminal-dance/src/index.ts";
export const HD_EVENTS = {
  create: "hd:create",
  join: "hd:join",
  claim: "hd:claim",
  action: "hd:action",
  update: "hd:update",
  dissolve: "hd:dissolve",
  dissolved: "hd:dissolved",
  emote: "hd:emote",
  emoted: "hd:emoted",
} as const;
export type HDAction =
  | { type: "PLAY"; card: number }
  | { type: "TARGET"; target: number }
  | { type: "PICK"; card: number }
  | { type: "ACK" }
  | { type: "SET_OPTIONS"; target?: number | null; boy?: boolean }
  | { type: "SET_COUNT"; count: number }
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; seat: number }
  | { type: "READY" }
  | { type: "START"; seed?: number }
  | { type: "LEAVE" }
  | { type: "KICK"; seat: number }
  | { type: "REMATCH" }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" };
export interface HDAfkVote {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}
export interface HDSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  target: number;
  boy: boolean;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: HDView | null;
  serverNow: number;
  deadline: number | null;
  nextSeq?: number;
  vote?: HDAfkVote | null;
  kicked?: boolean;
}
export interface HDAck {
  pending?: boolean;
  replaced?: boolean;
  ok: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: HDSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const HD_EMOTES = ["👍", "🤔", "😱", "🤫", "😂", "🕵️"] as const;
