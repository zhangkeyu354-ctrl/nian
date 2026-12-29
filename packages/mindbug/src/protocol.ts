import type { Move, News, NewsKind, Opts, View } from "./engine.ts";
export const MB_EVENTS = { create: "mb:create", join: "mb:join", claim: "mb:claim", act: "mb:act", update: "mb:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export const MIN = 2, MAX = 2;
/** 点一下就能说的话 */
export const PHRASES = ["想清楚哦", "这只我要了！", "放马过来", "好险！", "哈哈哈", "快一点嘛", "厉害！", "再来一局？"] as const;
export type Settings = Opts & { pace: Pace };
export type MbAction = Move | { type: "START" | "LOBBY" | "ADD_BOT" } | { type: "SETTINGS"; settings: Partial<Settings> } | { type: "SAY"; n: number } | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface MbPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; n: number }
export interface MbSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: MbPlayer[]; view: View | null; chat: Line[];
  wait: { seconds: number; total: number; offline: number | null } | null;
  /** 打完多久了（毫秒）。刷新回来的人直接看结果，不重演 */
  since: number | null;
}
/** 每条动静演多久（毫秒）。前后端用同一张表：前端照着演，后端照着等 */
const SPAN: Record<NewsKind, number> = { open: 2600, turn: 500, play: 900, bug: 1700, nobug: 350, enter: 650, fx: 650, mute: 900, attack: 550, hunt: 600, guard: 600, pass: 250, clash: 950, hit: 1000, lose: 800, heal: 800, hurt: 700, dead: 800, take: 900, drop: 700, steal: 800, give: 700, back: 700, stay: 700, sneak: 600, revive: 800, win: 1200, rest: 0 };
export const spanOf = (q: News) => SPAN[q.k] ?? 400;
