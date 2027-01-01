import type { Opts } from "./data.ts";
import type { Move, View } from "./engine.ts";
import type { Pace } from "./pace.ts";

export const MOA_EVENTS = { create: "moa:create", join: "moa:join", claim: "moa:claim", act: "moa:act", update: "moa:update" } as const;
export const PHRASES = ["等我想想", "这幅我要定了", "太贵了", "捡到便宜了", "谁再加点", "好眼光", "亏大了", "快点快点"] as const;
export type Settings = Opts & { pace: Pace };
export type MoaAction =
  /** lot 是出手时看到的第几件，对不上就不算，免得慢网把出价用到下一幅画上 */
  | Move & { lot?: number }
  | { type: "START" | "LOBBY" | "ADD_BOT" | "READY" }
  | { type: "SETTINGS"; settings: Partial<Settings> }
  | { type: "SAY"; n: number }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface MoaPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; n: number }
export interface MoaSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: MoaPlayer[]; view: View | null; chat: Line[];
  /** 这一步还剩多久。演出的时候也有，auto 为真 */
  wait: { left: number; total: number; auto: boolean; offline: number | null } | null;
}
