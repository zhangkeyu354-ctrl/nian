import type { CBRules, CBView, Pos } from "../../cabo/src/index.ts";

/** 卡波联机协议（事件名加 cb: 前缀） */
export const CB_EVENTS = {
  create: "cb:create",
  join: "cb:join",
  claim: "cb:claim",
  lobby: "cb:lobby",
  command: "cb:command",
  update: "cb:update",
  emote: "cb:emote",
  emoted: "cb:emoted",
} as const;

export const CB_EMOTES = ["👍", "😂", "🤔", "😱", "🙏", "👏"] as const;

export interface CBRoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  host: boolean;
  bot?: boolean;
  auto?: boolean;
  /** 本房间赢过几场 */
  wins: number;
}

export interface CBVoteState {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}

export interface CBRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: CBRoomPlayer[];
  mySeat: string | null;
  /** 开局后的座位顺序（playerId） */
  seats: string[];
  version: number;
  serverNow: number;
  /** 第几场（再来一场 +1） */
  match: number;
  rules: CBRules;
  view: CBView | null;
  vote: CBVoteState | null;
  kicked?: boolean;
}

export type CBLobbyAction =
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "SET_RULES"; rules: Partial<CBRules> }
  | { type: "REOPEN"; match: number }
  | { type: "START" }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" };

/** version = 客户端看到的 snapshot.version，防止重复点击/旧画面操作 */
export type CBClientCommand = { version: number } & (
  | { type: "LOOK"; idx: number[] }
  | { type: "READY" }
  | { type: "DRAW" }
  | { type: "TAKE" }
  | { type: "CALL" }
  | { type: "REPLACE"; idx: number[] }
  | { type: "DISCARD" }
  | { type: "PEEK"; idx: number }
  | { type: "SPY"; owner: number; idx: number }
  | { type: "SWAP"; a: Pos; b: Pos }
  | { type: "SKIP" }
  | { type: "DONE" }
  | { type: "SNAP"; idx: number; owner?: number; give?: number }
);
