import type { Move, Options, State } from "./engine.ts";

export const LV_EVENTS = { create: "lv:create", join: "lv:join", claim: "lv:claim", act: "lv:act", update: "lv:update" } as const;
export const LV_MAX = 8;
export interface LvSettings extends Options { starterId: string | null }
export const LV_DEFAULT: LvSettings = { edition: "royale", tiles: 3, mods: [], neutral: true, slot: false, cards: false, open: false, starterId: null };
export type LvAction =
  | Move
  | { type: "TAKEOVER"; seat: number }
  | { type: "START" | "RESTART" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<LvSettings> }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface LvPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface LvSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: LvSettings; players: LvPlayer[];
  view: State | null;
  /** 断线代打，或者本轮结果页还有多久自动继续 */
  wait: { kind: "offline" | "rest" | "slow"; seat: number; seconds: number } | null;
  /** 在线但很久没动、可以请电脑代走的座位 */
  slow: number[];
}
