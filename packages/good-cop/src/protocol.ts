import type { Move, Options, PromoId, View } from "./engine.ts";

export const GC_EVENTS = { create: "gc:create", join: "gc:join", claim: "gc:claim", act: "gc:act", update: "gc:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export interface GcSettings extends Options { pace: Pace; starterId: string | null }
export const GC_DEFAULT: GcSettings = { module: "base", smuggler: false, firstPromo: false, classicGuns: false, pace: "normal", starterId: null };
export type GcAction =
  | Move
  /** 自动略过：不是开枪就不问我 */
  | { type: "HOLD"; on: boolean }
  | { type: "START" | "RESTART" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<GcSettings> }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface GcPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean; career?: { promos: PromoId[]; medals: number } }
export interface GcSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: GcSettings; players: GcPlayer[];
  view: View | null;
  /** 现在这一步还剩多久。seat 是 −1 就是在等好几个人 */
  wait: { kind: "arrange" | "act" | "react" | "aim" | "ask" | "offline"; seat: number; seconds: number; total: number } | null;
  hold: boolean;
}
/** 刚宣布自己要开枪、还没人插手：除了爆裂弹，不必再问开枪的人要不要用装备 */
export const ownShot = (v: View, me: number) => (v.action?.k === "shoot" || v.action?.k === "bite") && v.action.by === me && !v.stirred && !v.usable.ExplodingRounds?.ok;
