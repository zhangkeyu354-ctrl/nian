import type { LTView, Seconds } from "../../liars-tavern/src/index.ts";

/** 吹牛酒馆联机协议（事件名加 lt: 前缀） */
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

export const LT_EMOTES = ["👍", "😂", "😱", "🤥", "🍺", "🙏"] as const;

export interface LTRoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  host: boolean;
  bot?: boolean;
  auto?: boolean;
}

export interface LTRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: LTRoomPlayer[];
  mySeat: string | null;
  /** 开局后的座位顺序（playerId） */
  seats: string[];
  seconds: Seconds;
  version: number;
  serverNow: number;
  /** 第几场（再来一局 +1） */
  match: number;
  view: LTView | null;
}

export type LTLobbyAction =
  | { type: "SET_SECONDS"; seconds: Seconds }
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "START" };

/** version = 客户端看到的 snapshot.version，防止重复点击/旧画面出牌 */
export type LTClientCommand = { version: number } & ({ type: "PLAY"; cards: number[] } | { type: "CALL" });
