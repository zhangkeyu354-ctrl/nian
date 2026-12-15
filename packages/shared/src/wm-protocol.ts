import type { CharPoolId, ClaimResponse, Declaration, WMRules, WMView } from "../../word-mahjong/src/index.ts";

/** 文字麻将联机协议（事件名加 wm: 前缀） */
export const WM_EVENTS = {
  create: "wm:create",
  join: "wm:join",
  claim: "wm:claim",
  lobby: "wm:lobby",
  command: "wm:command",
  update: "wm:update",
  emote: "wm:emote",
  emoted: "wm:emoted",
} as const;

export const WM_EMOTES = ["👍", "😂", "🤔", "😱", "🙏", "👏"] as const;

export interface WMRoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  host: boolean;
  bot?: boolean;
  auto?: boolean;
  /** 本房间累计胡牌次数 */
  wins: number;
  /** 本房间累计得分 */
  score: number;
}

export interface WMVoteState {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}

export interface WMRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: WMRoomPlayer[];
  mySeat: string | null;
  /** 开局后的座位顺序（playerId） */
  seats: string[];
  version: number;
  serverNow: number;
  /** 第几局（再来一局 +1） */
  match: number;
  /** 流局次数 */
  exhausts: number;
  /** 字池版本 */
  pool: CharPoolId;
  /** 房间设置（含字池） */
  rules: WMRules;
  view: WMView | null;
  vote: WMVoteState | null;
  kicked?: boolean;
}

export type WMLobbyAction =
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "SET_POOL"; pool: CharPoolId }
  | { type: "SET_RULES"; rules: Partial<Pick<WMRules, "chi" | "specials" | "modes" | "packs" | "multiHu">> }
  | { type: "START" }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" };

/** version = 客户端看到的 snapshot.version，防止重复点击/旧画面出牌 */
export type WMClientCommand = { version: number } & (
  | { type: "DISCARD"; tile: number }
  | { type: "DECLARE"; decl: Declaration }
  | { type: "CLAIM"; response: ClaimResponse }
  | { type: "CANCEL" }
  | { type: "VOTE"; agree: boolean }
);
