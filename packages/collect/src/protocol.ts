import type { Opts } from "./data.ts";
import type { Move, View } from "./engine.ts";

export const DY_EVENTS = { create: "dy:create", join: "dy:join", claim: "dy:claim", act: "dy:act", update: "dy:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export const PHRASES = ["等我想想", "别看我！", "这张归我", "差一张！", "谁来拦他一下", "快点快点", "漂亮！", "可惜"] as const;
export type Settings = Opts & { pace: Pace };
export type DyAction =
  /** at 是出手时看到的进度，对不上就不算，免得连点或慢网把旧操作用到新局面上 */
  | Move & { at?: number }
  | { type: "START" | "LOBBY" | "ADD_BOT" | "READY" }
  | { type: "SETTINGS"; settings: Partial<Settings> }
  | { type: "SAY"; n: number }
  | { type: "SEAT"; target: string; to: number }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface DyPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; n: number }
export interface DySnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: DyPlayer[]; view: View | null; chat: Line[];
  /** 现在这一步还剩多久。offline 是在等掉线的人 */
  wait: { seconds: number; total: number; offline: number | null } | null;
}
