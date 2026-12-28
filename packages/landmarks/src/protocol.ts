import type { AmuletMode, Mode, Move, Team, View } from "./engine.ts";

export const LD_EVENTS = { create: "ld:create", join: "ld:join", claim: "ld:claim", act: "ld:act", update: "ld:update" } as const;
export interface LdSettings { mode: Mode; amuletMode?: AmuletMode }
export type LdAction =
  | Exclude<Move, { type: "PLACE" }>
  /** clue 是我看到的词：别人同时在标位置，桌面版本会变，用词来认是不是同一步 */
  | { type: "PLACE"; cell: number; clue: string }
  | { type: "START" | "RESTART" | "SHUFFLE" | "QUIT" | "TAKE_MAP" | "PASS_LEAD" }
  | { type: "SETTINGS"; settings: Partial<LdSettings> }
  | { type: "NAV"; target: string }
  | { type: "TEAM"; target: string; team: Team }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST"; target: string };
export interface LdPlayer { id: string; name: string; online: boolean; host: boolean; team: Team; nav: boolean }
export interface LdSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: LdSettings; players: LdPlayer[];
  view: View | null;
  /** 在等的人离线，或者想了很久：多久以后同伴可以换人、结束 */
  wait: { seat: number; offline: boolean; seconds: number } | null;
}
