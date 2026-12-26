import type { Opts } from "./data.ts";
import type { Move, View } from "./engine.ts";

export const FN_EVENTS = { create: "fn:create", join: "fn:join", claim: "fn:claim", act: "fn:act", update: "fn:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export const PHRASES = ["等我想想", "你可别拿那排！", "这排归我了", "哇，好大一群", "差一张！", "快点快点", "漂亮！", "可惜"] as const;
export type Settings = Opts & { pace: Pace };
export type FnAction =
  | Move
  | { type: "START" | "LOBBY" | "ADD_BOT" | "NEXT" }
  | { type: "SETTINGS"; settings: Partial<Settings> }
  | { type: "SAY"; n: number }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface FnPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; n: number }
export interface FnSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: FnPlayer[]; view: View | null; chat: Line[];
  /** 现在这一步还剩多久。offline 是在等掉线的人 */
  wait: { seconds: number; total: number; offline: number | null } | null;
}
