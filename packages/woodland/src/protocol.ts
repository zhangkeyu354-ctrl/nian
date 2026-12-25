import type { Ev, Move, Setup, View } from "./engine.ts";

export const WL_EVENTS = { create: "wl:create", join: "wl:join", claim: "wl:claim", act: "wl:act", update: "wl:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export type Rare = "off" | "mix" | "deal";
export interface WlSettings { pace: Pace; starterId: string | null; /** 加哪几盒扩展 */ alpine: boolean; edge: boolean; /** 珍稀牌：不用、洗进牌堆、每人发两张 */ rare: Rare; /** 特殊山洞 */ caves: boolean }
export const WL_DEFAULT: WlSettings = { pace: "normal", starterId: null, alpine: false, edge: false, rare: "off", caves: false };
export const setupOf = (s: WlSettings): Setup => ({ packs: (["alpine", "edge"] as const).filter(k => s[k]), rare: s.rare, caves: s.caves });
export type WlAction =
  | Move
  | { type: "START" | "RESTART" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<WlSettings> }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface WlPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface WlSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: WlSettings; players: WlPlayer[]; view: View | null;
  /** 现在这一步还剩多久 */
  wait: { kind: "turn" | "ask" | "offline"; seat: number; seconds: number; total: number } | null;
}
/** 每件事演多久（毫秒）。服务器按它推迟倒计时和电脑的下一步，网页按它演。 */
export const beat = (e: Ev): number => ({ start: 1700, turn: 260, draw: 330, winter: 1900, place: 760, flip: 480, fungi: 420, bear: 900, cave: 600, sweep: 900, again: 620, bonus: 420, skip: 0, end: 1500, den: 700, bats: 600, vole: 0, panda: 900, troll: 900, fir: 1900, turned: 500 })[e.t];
