import type { Opts } from "./data.ts";
import type { Move, View } from "./engine.ts";

export const TG_EVENTS = { create: "tg:create", join: "tg:join", claim: "tg:claim", act: "tg:act", update: "tg:update" } as const;
export type Pace = "slow" | "normal" | "fast";
/** 能说的话都不涉及自己手里是什么。原版不许透露手牌 */
export const PHRASES = ["稍等一下", "你确定吗？", "这枚让给你", "都定了吗？", "就这样吧", "再看看公共牌", "漂亮！", "可惜"] as const;
export type TgAction =
  | Move
  | { type: "START" | "LOBBY" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<Opts & { pace: Pace }> }
  | { type: "SAY"; n: number }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface TgPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; n: number }
export interface TgSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Opts & { pace: Pace }; players: TgPlayer[]; view: View | null; chat: Line[];
  /** 现在这一步还剩多久。offline 是在等掉线的人 */
  wait: { seconds: number; total: number; offline: number | null } | null;
  /** 这一场亮完牌多久了（毫秒）。刷新回来的人直接看结果，不重演 */
  since: number | null;
}
