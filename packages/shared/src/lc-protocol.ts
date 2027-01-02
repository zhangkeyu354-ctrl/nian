import type { Cat, LCRules, LCView, PayMode } from "../../la-cuenta/src/index.ts";

/** 买单联机协议（事件名加 lc: 前缀） */
export const LC_EVENTS = {
  create: "lc:create",
  join: "lc:join",
  claim: "lc:claim",
  lobby: "lc:lobby",
  command: "lc:command",
  update: "lc:update",
  emote: "lc:emote",
  emoted: "lc:emoted",
} as const;

export const LC_EMOTES = ["👍", "😂", "😱", "🙏", "💸", "🤫"] as const;

export interface LCRoomPlayer {
  playerId: string;
  name: string;
  connected: boolean;
  host: boolean;
  bot?: boolean;
  /** 断线，正由人机代打 */
  auto?: boolean;
  /** 本房间赢过几场 */
  wins: number;
}
export interface LCRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: LCRoomPlayer[];
  mySeat: string | null;
  /** 开局后的座位顺序（playerId） */
  seats: string[];
  version: number;
  serverNow: number;
  /** 第几场（再来一场 +1） */
  match: number;
  rules: LCRules;
  /** 到这个时刻由服务器替他走；TIPS 是加小费截止，NEXT 是自动去下一家 */
  deadline: { kind: "TURN" | "TIPS" | "SPLIT" | "CLEANUP" | "NEXT"; at: number } | null;
  view: LCView | null;
  vote?: { target: number; by: number; votes: number; need: number; mine: boolean; endsAt: number } | null;
  /** 我已被移出本局（挂机被人机接替） */
  kicked?: boolean;
}
export type LCLobbyAction =
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "SET_RULES"; rules: Partial<LCRules> }
  | { type: "REOPEN"; match: number }
  | { type: "START" };
/** version = 客户端看到的 snapshot.version，防止重复点击和旧画面操作 */
export type LCClientCommand = { version: number } & (
  | { type: "PLAY"; id: number; ups?: number; cat?: Cat }
  /** seen 是按下时看到的总价，变了服务器会要求重看 */
  | { type: "CALL"; seen?: number }
  | { type: "PASS" }
  | { type: "TIP" }
  | { type: "TIP_DONE" }
  | { type: "PAY"; mode: PayMode; target?: number }
  | { type: "CLEANUP"; drop?: number[] }
  | { type: "TAKEOVER"; seat: number }
  | { type: "VOTE_KICK"; seat: number }
  | { type: "VOTE_NO" }
);
