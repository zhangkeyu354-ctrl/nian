// Web and server exchange public projections only; CaState/Catalog are never wire types.
import type { Animal, CaAction, CaConfig, CaView, Point } from "./ca/engine.ts";

export const CA_EVENTS = {
  create: "ca:create", join: "ca:join", claim: "ca:claim", act: "ca:act",
  update: "ca:view", leave: "ca:leave", closed: "room:dissolved:ca", detached: "ca:detached",
} as const;
export const CA_LIMITS = { min: 1, max: 4 } as const;
export const CA_EXPANSION_MAX = 6;
export const CA_OFFLINE_MS = 90_000;
export const CA_VOTE_MS = 60_000;
export const CA_ONLINE_REPLY_MS = 20_000;

export type CaCommand =
  | { type: "START"; options?: CaConfig }
  | { type: "SET_CONFIG"; options: CaConfig }
  | { type: "ACT"; input: CaAction }
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT" | "KICK_OFFLINE" | "TRANSFER"; playerId: string }
  | { type: "TAKEOVER"; playerId: string }
  | { type: "VOTE_KICK" | "VOTE_NO" | "CANCEL_VOTE"; playerId: string; voteId?: number }
  | { type: "REMATCH" | "RESUME_CONTROL" };

export type CaSeatView = {
  id: string; name: string; online: boolean; bot?: true;
  managed?: true; // Real person still owns this seat; temporarily played by the system.
  takeoverEligibleAt?: number;
  takeoverKind?: "offline" | "idle";
};
export type CaTakeoverVote = {
  id: number; targetId: string; by: string; yes: string[]; no: string[]; need: number; expiresAt: number;
  targetMode: "offline" | "idle"; respondUntil?: number;
};
export type CaTakeoverNotice = {
  kind: "managed" | "resumed" | "vote-cancelled" | "vote-expired" | "target-returned" | "kept-control";
  targetId: string; by?: string; at: number;
};
/** Idempotent receipt, not a playback instruction. Clients key it by room code, match and turn. */
export type CaLastPlacement = {
  match: number; turn: number; seatId: string; tileId: string;
  tileIndex: number; tokenIndex: number; animal: Animal; position: Point;
  rotation: number; wildlifeAt: Point | null; earnedNature: boolean;
};
export interface CaRoomView {
  code: string;
  version: number;
  match: number;
  party: boolean;
  phase: "waiting" | "playing" | "finished";
  hostId: string | null;
  seats: CaSeatView[];
  seatLimit: number; // Pending/active mode: four without expanded habitat tiles, six with them.
  me: number; // -1 is an unseated viewer
  config: CaConfig;
  readyToDeal: boolean; // Base stock readiness, independent of optional expansion flags.
  catalogNotice?: string;
  expansionReady: boolean;
  expansionNotice?: string;
  expansionWildlifeReady: boolean;
  expansionWildlifeNotice?: string;
  startGate: { minimum: number; online: number; absent: number; ready: boolean } | null;
  info: CaView | null;
  turn: number | null; // active index in seats, not the game turn number
  waitingForReconnect: boolean;
  deadline: number | null; // connected humans have no action clock
  serverNow: number;
  vote?: CaTakeoverVote; // Authenticated seated players only.
  takeoverNotice?: CaTakeoverNotice;
  systemMove?: { seat: number; source: "bot" | "timeout" | "managed" };
  lastPlacement?: CaLastPlacement;
  ranking: number[] | null; // stable seat indices; shared winners remain in info.winners
}
export interface CaAck {
  ok: boolean;
  error?: string;
  code?: string;
  token?: string;
  playerId?: string;
  parent?: string;
  nameTaken?: string;
  pending?: boolean;
  preserved?: boolean;
  snapshot?: CaRoomView;
}
