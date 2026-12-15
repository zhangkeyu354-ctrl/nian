import type { PSView } from "../../presages/src/index.ts";
export const PS_EVENTS = {
  create: "ps:create",
  join: "ps:join",
  claim: "ps:claim",
  action: "ps:action",
  update: "ps:update",
  emote: "ps:emote",
  emoted: "ps:emoted",
} as const;
export type PSAction =
  | { type: "PLAY"; card: number; dir?: "LOW" | "HIGH"; target?: number; mode?: "SEE" | "SHOW"; pick?: number }
  | { type: "PICK"; card: number }
  | { type: "NEXT_ROUND" }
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
export interface PSAfkVote {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}
export interface PSSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: PSView | null;
  serverNow: number;
  nextSeq?: number;
  vote?: PSAfkVote | null;
  kicked?: boolean;
}
export interface PSAck {
  ok: boolean;
  pending?: boolean;
  replaced?: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: PSSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const PS_EMOTES = ["👍", "😂", "😱", "😭", "🤔", "🙏"] as const;
