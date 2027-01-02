import type { EndRule, NMView, Seconds, SpecialArgs, Variant } from "../../six-nimmt/src/index.ts";

/** 牛头王联机协议（事件名加 nm: 前缀） */
export const NM_EVENTS = {
  create: "nm:create",
  join: "nm:join",
  claim: "nm:claim",
  lobby: "nm:lobby",
  command: "nm:command",
  update: "nm:update",
  emote: "nm:emote",
  emoted: "nm:emoted",
} as const;

export const NM_EMOTES = ["👍", "😂", "😱", "😭", "🐮", "🙏"] as const;

export interface NMRoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  host: boolean;
  bot?: boolean;
  auto?: boolean;
}

export interface NMVoteState {
  target: number;
  by: number;
  yes: number[];
  need: number;
  expiresAt: number;
}

export interface NMRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: NMRoomPlayer[];
  mySeat: string | null;
  /** 开局后的座位顺序（playerId） */
  seats: string[];
  variant: Variant;
  end: EndRule;
  seconds: Seconds;
  version: number;
  serverNow: number;
  /** 第几场（再来一局 +1） */
  match: number;
  view: NMView | null;
  vote: NMVoteState | null;
  kicked?: boolean;
}

export type NMLobbyAction =
  | { type: "SET_VARIANT"; variant: Variant }
  | { type: "SET_END"; end: EndRule }
  | { type: "SET_SECONDS"; seconds: Seconds }
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "REOPEN"; match: number }
  | { type: "START" }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" };

/** version = 客户端看到的 snapshot.version，防止重复点击/旧画面出牌 */
export type NMClientCommand = { version: number } & (
  | { type: "PICK"; card: number; flip?: boolean }
  | { type: "PASS"; card: number }
  | { type: "DRAFT"; card: number }
  | { type: "ROW"; row: number }
  | { type: "NEXT" }
  | { type: "UNSTOP"; row: number }
  | { type: "CONTINUE" }
  | ({ type: "SPECIAL" } & SpecialArgs)
);
