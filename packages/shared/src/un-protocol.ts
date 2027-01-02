import type { Color, UNRules, UNView } from "../../uno/src/index.ts";

/** UNO联机协议（事件名加 cb: 前缀） */
export const UN_EVENTS = {
  create: "un:create",
  join: "un:join",
  claim: "un:claim",
  lobby: "un:lobby",
  command: "un:command",
  update: "un:update",
  emote: "un:emote",
  emoted: "un:emoted",
} as const;

export const UN_EMOTES = ["👍", "😂", "🤔", "😱", "🙏", "👏"] as const;

export interface UNRoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  host: boolean;
  bot?: boolean;
  auto?: boolean;
  /** 本房间赢过几场 */
  wins: number;
}

export interface UNRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: UNRoomPlayer[];
  mySeat: string | null;
  /** 开局后的座位顺序（playerId） */
  seats: string[];
  version: number;
  serverNow: number;
  /** 第几场（再来一场 +1） */
  match: number;
  rules: UNRules;
  view: UNView | null;
  /** 进行中的「投票移出」：target 是座位号（lineup 索引） */
  vote?: { target: number; by: number; votes: number; need: number; mine: boolean; endsAt: number } | null;
  /** 我已被移出本局（挂机被人机接替） */
  kicked?: boolean;
}

export type UNLobbyAction =
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "SET_RULES"; rules: Partial<UNRules> }
  | { type: "REOPEN"; match: number }
  | { type: "START" };

/** version = 客户端看到的 snapshot.version，防止重复点击/旧画面操作 */
export type UNClientCommand = { version: number } & (
  | { type: "PLAY"; id: number; color?: Color; target?: number; uno?: boolean }
  | { type: "DRAW" }
  | { type: "PASS" }
  | { type: "CHALLENGE" }
  | { type: "PICK"; color: Color }
  | { type: "UNO" }
  | { type: "CATCH"; target: number }
  | { type: "READY" }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" }
);
