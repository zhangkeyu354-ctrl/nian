import type {FanMode} from "../../splendor-pokemon/src/fan-types.ts";
import type { PkmAction, PkmCard, PkmClientAction, PkmGameView, PkmTokens } from "../../splendor-pokemon/src/index.ts";

export const PKM_EVENTS = {
  create: "pkm:create",
  join: "pkm:join",
  claim: "pkm:claim",
  act: "pkm:act",
  update: "pkm:update",
} as const;

export const PKM_EMOTES = { hello: "你好", bravo: "漂亮", think: "想一想", cheer: "加油" } as const;
export type PkmEmote = keyof typeof PKM_EMOTES;

export type PkmRoomAction =
  | {type:"SET_FAN_MODE";mode:FanMode}
  | { type: "SET_COUNT"; count: number }
  | { type: "SET_TRAINER"; trainer: PkmTrainer }
  | { type: "READY" }
  | { type: "ADD_BOT" }
  | { type: "REMOVE_BOT"; playerId: string }
  | { type: "START"; firstPlayerId: string }
  | { type: "PLAY"; move: PkmClientAction }
  | { type: "REMATCH" }
  | { type: "LEAVE" }
  | { type: "TRANSFER_HOST" | "KICK_OFFLINE" | "TAKEOVER" | "VOTE_KICK"; playerId: string }
  | { type: "VOTE_NO" };

export type PkmTakeoverVote = { targetId: string; by: string; yes: string[]; need: number; expiresAt: number };

export type PkmNote = { version: number; who: string; text: string; at: number };

/** Final accepted move; only includes already-public table information. */
export type PkmFinalAction = {
  version: number;
  playerId: string;
  kind: PkmAction["type"];
  reveal?: { card: PkmCard; from?: PkmCard; paid?: PkmTokens };
};

/** 实体盒里的四块训练家立牌；每桌至多 4 人，每人一位、不重复。 */
export const PKM_TRAINERS = ["ash", "misty", "brock", "rocket"] as const;
export type PkmTrainer = typeof PKM_TRAINERS[number];
export const PKM_TRAINER_NAME: Record<PkmTrainer, string> = { ash: "小智", misty: "小霞", brock: "小刚", rocket: "火箭队" };

export interface PkmRoomSnapshot {
  code: string;
  version: number;
  nextSeq?: number;
  mySeat: string | null;
  hostId: string | null;
  players: { id: string; name: string; seat: number; connected: boolean; ready: boolean; bot: boolean; trainer: PkmTrainer }[];
  /** 最多座位数；坐满不是开局条件，2–4 名在座玩家均在线、均准备即可。 */
  count: number;
  match: number;
  fanSettings?:{mode:FanMode};
  party: boolean;
  phase: "waiting" | "playing" | "finished";
  view: PkmGameView | null;
  deadline: number | null;
  serverNow: number;
  lastAutomatic?: { playerId: string; source: "timeout" | "bot" };
  notes: PkmNote[];
  finalAction?: PkmFinalAction;
  vote?: PkmTakeoverVote;
  kicked?: true;
}

export type PkmRoomRequest = { code: string; token?: string };
export type PkmActRequest = { code: string; token: string; version: number; seq: number; action: PkmRoomAction };

export interface PkmRoomAck {
  ok: boolean;
  error?: string;
  code?: string;
  token?: string;
  playerId?: string;
  /** 未显式请求认领的同名者只收到此提示，不向老座位弹窗。 */
  nameTaken?: string;
  pending?: boolean;
  consumed?: boolean;
  snapshot?: PkmRoomSnapshot;
}
