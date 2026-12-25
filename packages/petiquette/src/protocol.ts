import type { Mode, Move, View } from "./engine.ts";

export const PQ_EVENTS = { create: "pq:create", join: "pq:join", claim: "pq:claim", act: "pq:act", update: "pq:update" } as const;
export const PQ_MAX = 6;
export type Pace = "slow" | "normal" | "fast";
/** 每人选一张的时间（秒）；一起猜时商量再多一分钟 */
export const PACE: Record<Pace, number> = { slow: 180, normal: 90, fast: 45 };
export const TALK_MORE = 60, SHOW_LIMIT = 60;
export interface PqSettings { mode: Mode; /** 合作打几轮，0 = 每人主答一次 */ rounds: number; pace: Pace; starterId: string | null }
export type PqAction =
  | Move
  | { type: "START" | "RESTART" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<PqSettings> }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface PqPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 断线太久，这局先不等 */ away?: boolean }
export interface PqSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: PqSettings; players: PqPlayer[]; view: View | null;
  /** 这一步还剩几秒；演出没播完时停在满格 */
  clock: { seconds: number; total: number; hold: number } | null;
}
