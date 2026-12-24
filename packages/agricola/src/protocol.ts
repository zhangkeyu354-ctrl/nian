import type { Draft, DraftProgress, GameState, Goods, Interaction, PlayerState, Score } from "../engine/index.mjs";
import type { Step } from "./bot.ts";

export const AG_EVENTS = { create: "ag:create", join: "ag:join", claim: "ag:claim", act: "ag:act", update: "ag:update", quote: "ag:quote" } as const;
export const AG_MAX = 6;
export const DECKS = ["A", "B", "C", "D", "E"] as const;
export type Deck = typeof DECKS[number];
/** 旧版（2007 年那一版）的牌组：世锦赛、法兰德斯 */
export const OLD_DECKS = ["CWM", "CFL"] as const;
export type OldDeck = typeof OLD_DECKS[number];
/** 旧版里零散做好的几张，只要用旧版牌就混进去。 */
export const OLD_EXTRA = ["CE", "CG", "CI", "CNL", "CPI", "CWA", "CZ"];
export interface AgSettings {
  /** 不发手牌：官方入门玩法 */
  family: boolean;
  decks: Deck[];
  /** 用旧版的牌，不能和沼泽、父母、四季、灌溉一起开 */
  old: boolean; oldDecks: OldDeck[];
  /** 轮抽：每次传几张；0 就是直接发牌 */
  draft: 0 | 7 | 8 | 9 | 10;
  /** 单人局从更多牌里自己留 7 张 */
  choose7: boolean;
  parents: boolean; draftParents: boolean; seasons: boolean; moor: boolean; balance: boolean; snake: boolean;
  starterId: string | null;
  /** 灌溉：只能和不发手牌一起开 */
  water: boolean;
  /** 两人一队，正好 4 个人时能开；mate 是和第一个座位同队的是第几个座位 */
  team: boolean; mate: 1 | 2 | 3;
}
export const DEFAULTS: AgSettings = { family: false, decks: [...DECKS], old: false, oldDecks: [...OLD_DECKS], draft: 0, choose7: false, parents: false, draftParents: false, seasons: false, moor: false, balance: false, snake: false, starterId: null, water: false, team: false, mate: 2 };

export type AgAction =
  | Step | { t: "TAKEOVER" | "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string }
  | { t: "START" | "RESTART" | "ADD_BOT" } | { t: "SETTINGS"; settings: Partial<AgSettings> };
export interface AgPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface LogLine { n: number; key: string; params?: Record<string, unknown>; [k: string]: unknown }
export interface Space { id: string; /** 第几轮翻开的；0 是一开始就有的格子 */ opened: number; resources: Goods; takenBy: { playerId: string; workerId?: string }[]; [k: string]: unknown }
export interface AgView {
  round: number; phase: string; actor: number; waiting: number[]; over: boolean;
  players: PlayerState[]; spaces: Space[]; upcoming: number; majors: string[];
  log: LogLine[]; interaction: Interaction; scores: Score[] | null;
  /** 现在能走的行动格；只有轮到自己才有 */
  open: string[];
  /** 现在派一个人就能打出的手牌、能建的主要改良；只有轮到自己才有 */
  playable: string[];
  capacities: Record<string, Record<string, number>>;
  draft: DraftProgress | null; parents: { mother: string[]; father: string[] } | null;
  season: unknown; moor: unknown;
  /** 不发手牌 */
  bare: boolean;
  /** 灌溉：抽到的 4 座磨坊 */
  water: NonNullable<GameState["water"]> | null;
  /** 两人一队：对坐的是队友 */
  team: boolean;
  undo: boolean; undoAll: boolean;
}
export interface AgSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: AgSettings;
  /** 开局后按先后手排，和 view.players 一一对应 */
  players: AgPlayer[]; view: AgView | null;
  wait: { seat: number; seconds: number } | null; slow: number[];
}
export type { Draft, GameState };
