import type { Move, Options, State } from "./engine.ts";

export const GH_EVENTS = { create: "gh:create", join: "gh:join", claim: "gh:claim", act: "gh:act", update: "gh:update" } as const;
export const GH_MAX = 4;
export interface GhSettings extends Options { starterId: string | null; /** 一个人玩时，官方单人对手的难度 */ solo?: 1 | 2 | 3 }
export type GhAction =
  | Move
  | { type: "UNDO" } | { type: "TAKEOVER"; seat: number }
  | { type: "START" | "RESTART" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<GhSettings> }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface GhPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface GhSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: GhSettings; players: GhPlayer[];
  view: State | null;
  /** 我还能撤回几步 */
  undo: number;
  /** 断线代打倒计时、皇帝结算自动继续倒计时、可以请电脑代走的座位 */
  wait: { kind: "offline"; seat: number; seconds: number } | { kind: "review"; seconds: number } | null;
  slow: number[];
}
