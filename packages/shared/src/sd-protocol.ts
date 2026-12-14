import type { Color, DuelView, Gem, Gems } from "../../splendor-duel/src/index.ts";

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
  view: DuelView | null;
}

export type SDLobbyAction =
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "KICK"; playerId: string }
  | { type: "START" };

export type SDClientCommand = { version: number } & (
  | { type: "PRIVILEGE"; cells: number[] }
  | { type: "REFILL" }
  | { type: "TAKE"; cells: number[] }
  | { type: "RESERVE"; level: 1 | 2 | 3; slot: number | "deck" }
  | { type: "BUY"; id: number }
  | { type: "JOKER"; col: Color }
  | { type: "MATCH"; cell: number }
  | { type: "STEAL"; gem: Gem }
  | { type: "ROYAL"; id: number }
  | { type: "DISCARD"; gems: Partial<Gems> }
  | { type: "PASS" }
);
