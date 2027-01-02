import type { LTView, Mode, Seconds } from "../../liars-tavern/src/index.ts";

/** 骗子酒馆联机协议（事件名加 lt: 前缀） */
export const LT_EVENTS = {
  create: "lt:create",
  join: "lt:join",
  claim: "lt:claim",
  lobby: "lt:lobby",
  command: "lt:command",
  update: "lt:update",
  emote: "lt:emote",
  emoted: "lt:emoted",
} as const;

/** 快捷喊话（短、好笑） */
export const LT_EMOTES = ["骗狗呢？", "妈的，真的？", "我信你个鬼", "就这？", "你手抖什么", "快点出啊", "稳得很", "求放过", "点头", "摇头", "歪头", "拍桌"] as const;
/** 喊话或催人：seat 是发出的人在牌桌上的座位（等人时为 -1），poke 是被催的座位 */
export interface LTEmoted { name: string; seat: number; emoji?: string; target?: number; poke?: number; at: number }

export interface LTRoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  host: boolean;
  bot?: boolean;
  auto?: boolean;
}

export interface LTVoteState {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}

export interface LTRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: LTRoomPlayer[];
  mySeat: string | null;
  /** 开局后的座位顺序（playerId） */
  seats: string[];
  seconds: Seconds;
  mode: Mode;
  version: number;
  serverNow: number;
  /** 第几场（再来一局 +1） */
  match: number;
  view: LTView | null;
  vote: LTVoteState | null;
  kicked?: boolean;
}

export type LTLobbyAction =
  | { type: "SET_SECONDS"; seconds: Seconds }
  | { type: "SET_MODE"; mode: Mode }
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "REOPEN"; match: number }
  | { type: "START" }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" };

/** version = 客户端看到的 snapshot.version，防止重复点击/旧画面出牌 */
export type LTClientCommand = { version: number } & ({ type: "BID"; count:number; face:number } | { type: "PLAY"; cards: number[] } | { type: "CALL" });
