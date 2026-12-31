import { power } from "./cards.ts";
import type { Move, News, Opts, View } from "./engine.ts";
export const GD_EVENTS = { create: "gd:create", join: "gd:join", claim: "gd:claim", act: "gd:act", update: "gd:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export const MAX = 6;
/** 点一下就能说的话。规则不许和搭档通牌，所以只有气氛话 */
export const PHRASES = ["快点吧，茶都凉了", "这一手漂亮！", "搭档，稳住", "哎哟，砸到我了", "炸弹还有没有？", "手气真背", "让你们先走一步", "再来一局？"] as const;
export type Settings = Opts & { pace: Pace };
export type GdAction = Move | { type: "START" | "LOBBY" | "ADD_BOT" | "MIX" } | { type: "SETTINGS"; settings: Partial<Settings> } | { type: "SAY"; n: number } | { type: "AUTO"; on: boolean } | { type: "SWAP"; a: number; b: number } | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface GdPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打：掉线、连着两次没动，或者自己点了托管 */ auto?: "away" | "self" }
export interface Line { id: number; seat: number; n: number }
export interface GdSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: GdPlayer[]; view: View | null; chat: Line[];
  wait: { seconds: number; total: number; offline: number | null } | null;
}
/** 每件事演多久（毫秒）。前端照着演，后端等演完再让下一家动 */
export function spanOf(q: News, decks = 2): number {
  if (q.k === "play") { const f = power(q.play!, decks); return !f ? ["tube", "plate", "run"].includes(q.play!.k) ? 750 : 420 : f >= 10.5 ? 2600 : f >= 5.5 ? 1900 : 1400; }
  return { deal: 2600, resist: 1700, pay: 1100, give: 900, pass: 260, win: 450, wind: 700, out: 900, end: 1300, over: 800 }[q.k];
}
