import type { Move, Options, State } from "./engine.ts";

export const MI_EVENTS = { create: "mi:create", join: "mi:join", claim: "mi:claim", act: "mi:act", update: "mi:update" } as const;
export const MI_MAX = 5;
export interface MiSettings extends Options { starterId: string | null; /** 一个人玩时亚瑟的难度：0、1、2 */ solo: number }
export type MiAction =
  | Move
  | { type: "TAKEOVER"; seat: number }
  | { type: "START" | "RESTART" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<MiSettings> }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface MiPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface MiSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: MiSettings; players: MiPlayer[];
  view: State | null;
  /** 断线代打倒计时，或者没划叉的人还剩多久由电脑代划 */
  wait: { kind: "offline" | "cross"; seat: number; seconds: number } | null;
  /** 在线但很久没动、可以请电脑代走这一回合的座位 */
  slow: number[];
}
