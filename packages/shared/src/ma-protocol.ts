import type { MAView } from "../../magical-athlete/src/privacy.ts";
import type { MACommand } from "../../magical-athlete/src/types.ts";
import type { TrackId } from "../../magical-athlete/src/track-registry.ts";

/** 魔法运动员联机协议（与黎明杀机共用同一个服务器，事件名加 ma: 前缀，互不干扰） */
export const MA_EVENTS = {
  create: "ma:create",
  join: "ma:join",
  claim: "ma:claim",
  lobby: "ma:lobby",
  command: "ma:command",
  afk: "ma:afk",
  update: "ma:update",
} as const;

export interface MAAfkVote {
  target: string;
  by: string;
  yes: string[];
  need: number;
  expiresAt: number;
}

export type MAAfkAction =
  | { type: "TAKEOVER"; target: string }
  | { type: "VOTE_KICK"; target: string }
  | { type: "VOTE_NO" };

export interface MAPointsSetting {
  gold: number;
  silver: number;
}

export interface MARoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: Array<{ playerId: string; name: string; connected: boolean; host: boolean; bot?: boolean }>;
  mySeat: string | null;
  points: MAPointsSetting[];
  /** Public four-race schedule, including repeated maps. */
  schedule: TrackId[];
  /** 3 人房可选双选手变体；2 人房固定双选手 */
  variant: "standard" | "double";
  /** draft：轮流选秀；random：随机模式，每人随机发 4 名、全场不重复 */
  deal: "draft" | "random";
  /** Optional for old snapshots; missing means base36 only. */
  secondWind?: boolean;
  secondWindOnly?: boolean;
  /** 已执行命令数，提交时带上防止重复/过期 */
  version: number;
  view: MAView | null;
  vote?: MAAfkVote | null;
  kicked?: boolean;
}

export type MALobbyAction =
  | { type: "START" }
  | { type: "REOPEN" }
  | { type: "SET_POINTS"; points: MAPointsSetting[] }
  | { type: "SET_SCHEDULE"; schedule: TrackId[] }
  | { type: "SHUFFLE_SCHEDULE" }
  | { type: "SET_DEAL"; deal: "draft" | "random" }
  | { type: "SET_SECOND_WIND"; enabled: boolean; only?: boolean }
  | { type: "KICK"; playerId: string }
  | { type: "ADD_BOT" };

/** 浏览器提交的命令：player 由服务器按凭证填写 */
export type MAClientCommand =
  | { type: "DRAFT"; racer: string }
  | { type: "CHOOSE"; racer?: string; racers?: string[] }
  | { type: "ANSWER"; value: string };

export type { MACommand };
