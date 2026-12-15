import type { TCView } from "../../tucano/src/index.ts";
export const TC_EVENTS = {
  create: "tc:create",
  join: "tc:join",
  claim: "tc:claim",
  action: "tc:action",
  update: "tc:update",
  emote: "tc:emote",
  emoted: "tc:emoted",
} as const;
export type TCAction =
  | { type: "TAKE"; column: number }
  | { type: "TOUCAN"; card: number; target?: number; pick?: number }
  | { type: "JOKER"; fruit: number }
  | { type: "SET_SETTINGS"; count?: number }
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
export interface TCVoteState {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}
export interface TCSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: TCView | null;
  serverNow: number;
  nextSeq?: number;
  vote: TCVoteState | null;
  kicked?: boolean;
}
export interface TCAck {
  ok: boolean;
  pending?: boolean;
  replaced?: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: TCSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const TC_EMOTES = ["👍", "😂", "😱", "😭", "😤", "🙏"] as const;
