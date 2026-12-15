import type { NNView } from "../../night-ninja/src/index.ts";
export const NN_EVENTS = {
  create: "nn:create",
  join: "nn:join",
  claim: "nn:claim",
  action: "nn:action",
  update: "nn:update",
  emote: "nn:emote",
  emoted: "nn:emoted",
} as const;
export type NNAction =
  | { type: "DRAFT_PICK"; card: number }
  | { type: "DECIDE"; cards: number[] }
  | { type: "TARGET"; target: number; target2?: number }
  | { type: "CHOOSE"; choice: string; index?: number; give?: number; take?: number }
  | { type: "ACK" }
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
export interface NNAfkVote {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}
export interface NNSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: NNView | null;
  serverNow: number;
  deadline: number | null;
  nextSeq?: number;
  vote?: NNAfkVote | null;
  kicked?: boolean;
}
export interface NNAck {
  ok: boolean;
  pending?: boolean;
  replaced?: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: NNSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const NN_EMOTES = ["👍", "🤔", "😱", "🤫", "😂", "🗡️"] as const;
