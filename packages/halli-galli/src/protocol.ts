import type { Mode } from "./data.ts";
import type { View } from "./engine.ts";
import type { Level } from "./bot.ts";
import type { Pace } from "./pace.ts";

export const HG_EVENTS = { create: "hg:create", join: "hg:join", claim: "hg:claim", act: "hg:act", update: "hg:update", ping: "hg:ping", pong: "hg:pong" } as const;
export const PHRASES = ["手太快了吧", "我刚要按！", "谁按的？", "数错了数错了", "看牌别看我", "再来！"] as const;
export type Settings = {
  mode: Mode;
  /** hand：轮到谁谁点；auto：自动翻 */
  flip: "hand" | "auto";
  pace: Pace; ending: "last" | "all";
  /** 时间上限几分钟，0 是不限 */
  limit: 0 | 5 | 10;
  level: Level;
};
export type HgAction =
  /** board：按下那一刻屏幕上露着的局面；react：从那张牌露脸到按下多少毫秒 */
  | { type: "RING"; board: number; react: number; id: string }
  | { type: "FLIP"; board: number }
  | { type: "START" | "LOBBY" | "ADD_BOT" }
  | { type: "SETTINGS"; settings: Partial<Settings> }
  | { type: "SAY"; n: number }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
/** 网络快慢：0 好，1 一般，2 慢 */
export type Signal = 0 | 1 | 2;
export interface HgPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean; signal?: Signal }
/** best：最快一次按对用了多少毫秒；close：最冤的一次只慢了多少毫秒；fell：第几个出局 */
export interface Tally { got: number; bad: number; best: number; close: number; fell: number }
export interface HgSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: HgPlayer[]; view: View | null; tally: Tally[];
  chat: { id: number; seat: number; n: number }[];
  /** 最近一次按对：seq 是那件事的编号，ms 是各人按得多快，最快的在前 */
  race: { seq: number; ms: { seat: number; ms: number }[] } | null;
  /** 离“下一次铃就是最后一次”还剩多少毫秒；不限时是 null */
  left: number | null;
  /** 全桌断过线，正在等人回来 */
  waiting: boolean;
}
