import type { Color, GMView, Gems } from "../../splendor/src/index.ts";

/** 璀璨宝石联机协议（事件名加 gm: 前缀） */
export const GM_EVENTS = {
  create: "gm:create",
  join: "gm:join",
  claim: "gm:claim",
  lobby: "gm:lobby",
  command: "gm:command",
  update: "gm:update",
  emote: "gm:emote",
  emoted: "gm:emoted",
} as const;

export const GM_EMOTES = ["👍", "😂", "🤔", "😱", "🙏", "💎"] as const;

export interface GMRoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  host: boolean;
  bot?: boolean;
  /** 断线或超时，人机在代打 */
  auto?: boolean;
  /** 本房间赢过几场 */
  wins: number;
}

export interface GMRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: GMRoomPlayer[];
  mySeat: string | null;
  /** 开局后的座位顺序（playerId） */
  seats: string[];
  version: number;
  serverNow: number;
  /** 当前这一步的截止时间（服务器时钟）；null = 没在等人 */
  deadline: number | null;
  match: number;
  /** 等待区的规则选项 */
  rules: GMRules;
  view: GMView | null;
}
/** 扩展模块：要塞、贸易站（二选一） */
export interface GMRules { forts: boolean; posts?: boolean }

export type GMLobbyAction =
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "SET_RULES"; rules: GMRules }
  | { type: "START" };

/** version = 客户端看到的 snapshot.version，防止重复点击/旧画面操作 */
export type GMClientCommand = { version: number } & (
  | { type: "TAKE"; colors: Color[] }
  | { type: "RESERVE"; level: 1 | 2 | 3; slot: number | "deck" }
  | { type: "BUY"; id: number }
  | { type: "DISCARD"; gems: Partial<Gems> }
  | { type: "NOBLE"; id: number }
  | { type: "PASS" }
  | { type: "FORT"; mode: "place" | "remove"; id: number }
  | { type: "FORT"; mode: "move"; from: number; id: number }
  | { type: "FORT"; mode: "skip" }
  | { type: "CONQUER"; id: number }
  | { type: "CONQUER_SKIP" }
  | { type: "POST_GEM"; color: Color }
);
