import type { Opts } from "./data.ts";
import type { Move, View } from "./engine.ts";
import type { Pace } from "./pace.ts";

export const WFT_EVENTS = { create: "wft:create", join: "wft:join", claim: "wft:claim", act: "wft:act", update: "wft:update" } as const;
export const PHRASES = ["等我想想", "快走快走", "别压我", "压得好", "我记得在哪", "完全忘了", "谢谢搭车", "再来一瓶"] as const;
export type Settings = Opts & { pace: Pace };
export type WftAction =
  /** at 是出手时看到的事件号，对不上就不算，免得慢网把操作用到下一步 */
  | Move & { at?: number }
  | { type: "START" | "LOBBY" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<Settings> }
  | { type: "SAY"; n: number }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface WftPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; n: number }
export interface WftSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: WftPlayer[]; view: View | null; chat: Line[];
  /** 这一步还剩多久。hold 是演出还要多久 */
  wait: { left: number; total: number; hold: number; offline: number | null } | null;
}
