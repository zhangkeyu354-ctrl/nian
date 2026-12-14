import type { Command, DuelView } from "../../splendor-duel/src/index.ts";

/** 璀璨宝石·对决联机协议（事件名加 sd: 前缀） */
export const SD_EVENTS = {
  create: "sd:create",
  join: "sd:join",
  claim: "sd:claim",
  lobby: "sd:lobby",
  command: "sd:command",
  update: "sd:update",
  emote: "sd:emote",
  emoted: "sd:emoted",
} as const;

export const SD_EMOTES = ["👍", "😂", "🤔", "😱", "🙏", "👑"] as const;

export interface SDRoomPlayer {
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

export interface SDRoomSnapshot {
  code: string;
  stage: "lobby" | "game";
  players: SDRoomPlayer[];
  mySeat: string | null;
  seats: string[];
  version: number;
  serverNow: number;
  deadline: number | null;
  match: number;
  /** 等待区的规则选项 */
  rules: SDRules;
  view: DuelView | null;
}
export interface SDRules { counterfeiters: boolean }

export type SDLobbyAction =
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "SET_RULES"; rules: SDRules }
  | { type: "START" };

/** version = 客户端看到的 snapshot.version，防止重复点击/旧画面操作 */
export type SDClientCommand = { version: number } & DistOmit<Command, "actor">;
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
