import type { AzLevel, AzMove, AzSettings } from "./az/index.ts";
import type { BaseView } from "./az/base.ts";
import type { PavView } from "./az/pavilion.ts";
import type { SinView } from "./az/sintra.ts";
import type { DuelView } from "./az/duel.ts";
import type { GardenView } from "./az/garden.ts";
export const AZ_EVENTS = { create: "az:create", join: "az:join", claim: "az:claim", action: "az:action", update: "az:update", emote: "az:emote", emoted: "az:emoted" } as const;
export type AZAction =
  | { type: "PLAY"; move: AzMove }
  | { type: "SET_SETTINGS"; count?: number; settings?: AzSettings }
  | { type: "ADD_BOT"; level?: AzLevel }
  | { type: "BOT_LEVEL"; seat: number; level: AzLevel }
  | { type: "REMOVE_BOT"; seat: number }
  | { type: "READY" }
  | { type: "START"; seed?: number }
  | { type: "LEAVE" }
  | { type: "KICK"; seat: number }
  | { type: "REMATCH" }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" };
export interface AZVoteState { target: number; by: number; yes: number[]; need: number; expiresAt: number }
export type AzView = BaseView | PavView | SinView | DuelView | GardenView;
export interface AZSnapshot {
  code: string; version: number; mySeat: string | null; hostId: string | null; count: number;
  players: { id: string; name: string; seat: number; ready: boolean; connected: boolean; bot?: AzLevel }[];
  settings: AzSettings;
  view: AzView | null;
  /** 正在等哪些座位操作，以及各自的截止时间 */
  waiting: number[]; endsAt: Record<number, number>;
  serverNow: number; nextSeq?: number; vote: AZVoteState | null; kicked?: boolean;
}
export interface AZAck { ok: boolean; pending?: boolean; replaced?: boolean; error?: string; consumed?: boolean; snapshot?: AZSnapshot; code?: string; token?: string; playerId?: string }
export const AZ_EMOTES = ["👍", "😂", "😱", "😭", "😤", "🙏"] as const;
