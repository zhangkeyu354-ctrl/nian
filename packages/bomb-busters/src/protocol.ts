import type { Move, View } from "./engine.ts";

export const BB_EVENTS = { create: "bb:create", join: "bb:join", claim: "bb:claim", act: "bb:act", update: "bb:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export interface BbSettings { mission: number; pace: Pace; captainId: string | null; /** 情人节那关：在一起几年，决定拿哪件装备 */ years: number | null }
export const BB_DEFAULT: BbSettings = { mission: 1, pace: "normal", captainId: null, years: null };
/** 游戏里能发的表情。水下的几关不能说话，只剩大拇指。 */
export const EMOTES = ["赞", "稳住", "想想", "等等", "好险"] as const;
export type Emote = typeof EMOTES[number];
export type BbAction =
  | Move
  | { type: "START" | "RESTART" | "NEXT" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<BbSettings> }
  | { type: "EMOTE"; emote: Emote }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface BbPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean; emote?: { k: Emote; at: number } }
export interface BbSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: BbSettings; players: BbPlayer[]; view: View | null;
  /** 这桌拆成过的关 */
  cleared: number[]; /** 关卡存档码，存过才有 */ saveCode: string | null; /** 这一关试了第几次 */ tries: number;
  /** 现在这一步还剩多久。seat 是 −1 就是在等好几个人 */
  wait: { kind: "brief" | "turn" | "snip" | "free" | "ask" | "offline"; seat: number; seconds: number; total: number } | null;
  /** 限时关：还剩几秒 */
  clock: number | null;
}
