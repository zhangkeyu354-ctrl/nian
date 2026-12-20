import type { HmView, HmAction, HmSide } from "./hm/engine.ts";
export const HM_EVENTS = {
  create: "hm:create",
  join: "hm:join",
  claim: "hm:claim",
  action: "hm:action",
  update: "hm:update",
  emote: "hm:emote",
  emoted: "hm:emoted",
} as const;
export type HMAction =
  | HmAction
  | { type: "SET_SETTINGS"; count?: number; side?: HmSide; spirits?: boolean; pulse?: boolean; trex?: boolean; sanctuaries?: boolean; sprites?: boolean }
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
export interface HMVoteState {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}
export interface HMSnapshot {
  code: string;
  version: number;
  mySeat: string | null;
  hostId: string | null;
  count: number;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: boolean }[];
  view: HmView | null;
  side: HmSide;
  spirits: boolean;
  pulse?: boolean; trex?: boolean; sanctuaries?: boolean; sprites?: boolean;
  turnEndsAt: number | null;
  serverNow: number;
  nextSeq?: number;
  vote: HMVoteState | null;
  kicked?: boolean;
}
export interface HMAck {
  ok: boolean;
  pending?: boolean;
  replaced?: boolean;
  error?: string;
  consumed?: boolean;
  snapshot?: HMSnapshot;
  code?: string;
  token?: string;
  playerId?: string;
}
export const HM_EMOTES = ["👍", "😂", "😱", "😭", "😤", "🙏"] as const;
