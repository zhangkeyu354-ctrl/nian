import type { FLView } from "../../flip7/src/index.ts";
export const FL_EVENTS = {
  create: "fl:create",
  join: "fl:join",
  claim: "fl:claim",
  action: "fl:action",
  update: "fl:update",
  emote: "fl:emote",
  emoted: "fl:emoted",
} as const;
export type FLAction =
  | { type: "HIT" }
  | { type: "STAY" }
  | { type: "TARGET"; target: number }
  | { type: "ACK" }
  | { type: "SET_OPTIONS"; target?: number | null }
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
export interface FLVoteState {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}
export interface FLSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  target: number;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: FLView | null;
  serverNow: number;
  deadline: number | null;
  nextSeq?: number;
  vote: FLVoteState | null;
  kicked?: boolean;
}
export interface FLAck {
  ok: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: FLSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const FL_EMOTES = ["👍", "😱", "🥶", "🙏", "😂", "🔥"] as const;
