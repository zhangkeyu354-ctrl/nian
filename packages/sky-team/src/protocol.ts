import type { Ev, Move, Perk, Result, Seat } from "./engine.ts";
import type { Frame, View } from "./view.ts";

export const SKY_EVENTS = { create: "sky:create", join: "sky:join", claim: "sky:claim", act: "sky:act", update: "sky:update" } as const;
export type Pace = "none" | "slow" | "normal" | "fast";
export const RUSH = [60, 70, 80] as const;
export interface SkySettings { /** 哪条航线 */ id: string; pace: Pace; /** 挑好的能力，数量由航线定 */ perks: Perk[]; /** 限时航线每轮几秒 */ seconds: number; /** 全程不讨论 */ mute: boolean; /** 谁当机长，null 是照坐下的顺序 */ pilot: string | null }
export const SKY_DEFAULT: SkySettings = { id: "YUL-green", pace: "normal", perks: [], seconds: 60, mute: false, pilot: null };
/** 掷骰前能说的话。掷完就不能说了，这是原版规则 */
export const SAYS = { stay: "这轮先别往前", go1: "这轮走 1 格", go2: "这轮走 2 格", here: "先清眼前的飞机", ahead: "先清前面的飞机", level: "轴线放平", left: "往机长这边偏", right: "往副机长这边偏", gear: "我多放起落架", flap: "我多放襟翼", brake: "该放刹车了", cup: "攒点咖啡", low: "引擎放小点数", fuel: "我来管燃油", intern: "我来带实习生", alarm: "先解警报", ok: "好", no: "换个办法" } as const;
export type Say = keyof typeof SAYS;
export const EMOTES = ["漂亮", "好险", "再来一次", "靠你了"] as const;
export type Emote = typeof EMOTES[number];
export type SkyAction =
  | Move
  | { type: "START" | "RESTART" | "NEXT" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<SkySettings> }
  | { type: "SAY"; say: Say }
  | { type: "EMOTE"; emote: Emote }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface SkyPlayer { id: string; name: string; online: boolean; host: boolean; /** 0 机长，1 副机长 */ seat: Seat; bot?: boolean; /** 电脑正在代打 */ auto?: boolean; emote?: { k: Emote; at: number } }
export interface SkyProgress { id: string; cleared: string[]; tries: Record<string, number> }
export interface SkySnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: SkySettings; players: SkyPlayer[]; view: View | null; /** 刚刚发生的事，照着演 */ film: Frame[] | null; log: Ev[]; result: Result | null;
  cleared: string[]; tries: Record<string, number>; saveCode: string | null; /** 这一轮掷骰前说过的话 */ says: { seat: Seat; k: Say }[];
  /** 现在在等谁。seat 是 −1 就是两个人都要做 */
  wait: { kind: "talk" | "turn" | "ask" | "offline" | "bot"; seat: number; seconds: number; total: number } | null;
  /** 限时航线这一轮还剩几秒 */
  rush: { seconds: number; total: number } | null;
}
