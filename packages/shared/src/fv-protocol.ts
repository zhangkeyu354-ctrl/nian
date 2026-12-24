import type { Choice, FVView } from "../../flip7-vengeance/src/index.ts";
export const FV_EVENTS = {
  create: "fv:create",
  join: "fv:join",
  claim: "fv:claim",
  action: "fv:action",
  update: "fv:update",
  emote: "fv:emote",
  emoted: "fv:emoted",
} as const;
export type FVAction =
  | { type: "HIT" }
  | { type: "STAY" }
  | { type: "GIVE"; target: number }
  | { type: "PICK"; picks: Choice[] }
  | { type: "REVENGE"; target: number | null }
  | { type: "ACK" }
  | { type: "SET_OPTIONS"; target?: number | null; brutal?: boolean }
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
export interface FVVoteState {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}
export interface FVSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  target: number;
  brutal: boolean;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: FVView | null;
  serverNow: number;
  deadline: number | null;
  nextSeq?: number;
  vote: FVVoteState | null;
  kicked?: boolean;
}
export interface FVAck {
  ok: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: FVSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const FV_EMOTES = ["👍", "😱", "😈", "🙏", "😂", "🔥"] as const;
