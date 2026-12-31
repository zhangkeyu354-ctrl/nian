import type { Ev, Level, Move, Perk, Result, Seatcol, Stage, StarSrc, Tale } from "./engine.ts";
import type { Frame, View } from "./view.ts";

export const ED_EVENTS = { create: "ed:create", join: "ed:join", claim: "ed:claim", act: "ed:act", update: "ed:update" } as const;
export type Pace = "none" | "slow" | "normal" | "fast";
/** perks 和 colors 记在座位编号上 */
export interface EdSettings { stage: Stage; level: Level; pace: Pace; /** 第一次玩：三行的族照规则书固定 */ first: boolean; goal: number; less: StarSrc[]; perks: Record<string, Perk>; colors: Record<string, Seatcol>; /** 单人：谁当主魔像 */ main: number; /** 单人：打故事模式，和它的难度 */ tale: boolean; taleLevel: Level }
export const ED_DEFAULT: EdSettings = { stage: "A", level: "beginner", pace: "normal", first: true, goal: 4, less: [], perks: {}, colors: {}, main: 0, tale: false, taleLevel: "beginner" };
export const EMOTES = ["赞", "稳住", "想想", "靠你了", "好险"] as const;
export type Emote = typeof EMOTES[number];
export type EdAction =
  | Move
  | { type: "START" | "RESTART" | "NEXT" | "ADD_BOT" | /** 故事从头再来 */ "TALE_NEW" }
  | { type: "SETTINGS"; settings: Partial<Omit<EdSettings, "perks" | "colors">> }
  | { type: "SEAT"; perk?: Perk | null; color?: Seatcol }
  | { type: "EMOTE"; emote: Emote }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface EdPlayer { id: string; name: string; online: boolean; host: boolean; color: Seatcol; perk?: Perk; bot?: boolean; /** 电脑正在代打 */ auto?: boolean; emote?: { k: Emote; at: number } }
/** 过过的关写成 A:beginner */
export interface EdProgress { stage: Stage; level: Level; cleared: string[]; tries: Record<string, number>; best: Record<string, string[]>; /** 故事模式打到哪了 */ tale?: Tale | null; /** 存的时候正在打故事 */ story?: boolean }
export interface EdSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: EdSettings; players: EdPlayer[]; view: View | null; /** 刚刚发生的事，照着演 */ film: Frame[] | null; log: Ev[]; result: Result | null;
  cleared: string[]; tries: number; /** 这一局做到的挑战 */ feats: string[]; /** 故事模式的记录 */ tale: Tale | null; saveCode: string | null;
  /** 现在在等谁。seat 是 −1 就是等大家 */
  wait: { kind: "first" | "turn" | "ask" | "offline" | "bot"; seat: number; seconds: number; total: number } | null;
}
