import type { Move, Opts, View } from "./engine.ts";

export const MT_EVENTS = { create: "mt:create", join: "mt:join", claim: "mt:claim", act: "mt:act", update: "mt:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export const MIN = 2, MAX = 8;
/** 点一下就能说的话 */
export const PHRASES = ["快快快！", "你手里几张？", "别打我！", "干他！", "哈哈哈", "有人要赢了！", "求放过", "漂亮！"] as const;
export type Settings = Opts & { pace: Pace };
export type MtAction =
  | Move
  | { type: "START" | "LOBBY" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<Settings> }
  | { type: "SAY"; n: number }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface MtPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; n: number }
export interface MtSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: MtPlayer[]; view: View | null; chat: Line[];
  /** 现在这一步还剩多久。offline 是在等掉线的人 */
  wait: { seconds: number; total: number; offline: number | null } | null;
  /** 打完多久了（毫秒）。刷新回来的人直接看结果，不重演 */
  since: number | null;
}
