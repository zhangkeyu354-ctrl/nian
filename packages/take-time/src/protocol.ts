import { CHAPTERS, CLOCK, CLOCKS, type Move, type TokenId, type View } from "./engine.ts";

export const TT_EVENTS = { create: "tt:create", join: "tt:join", claim: "tt:claim", act: "tt:act", update: "tt:update" } as const;
export type Pace = "slow" | "normal" | "fast";
export interface TtSettings { clock: string; tokens: TokenId[]; pace: Pace; /** 自由选关：不用一关一关解锁 */ free: boolean }
export const TT_DEFAULT: TtSettings = { clock: "1-1", tokens: [], pace: "normal", free: false };
/** 进度：打过几次；过了的记下是几个人、带了哪几枚标记过的 */
export interface Book { tried: Record<string, number>; done: Record<string, { n: number; tokens: TokenId[] }> }
export const emptyBook = (): Book => ({ tried: {}, done: {} });
/** 这一桌的存档：过关进度，加上接下来打哪面钟、怎么打 */
export interface Progress { book: Book; clock: string; tokens: TokenId[]; free: boolean; /** 上次没过，多给几次明放 */ bonus: number }
/** 讨论时点一下就能说的话。at 和 v 按表盘时段填 */
export const PHRASES = ["按参考目标来", "小牌先放", "大牌明放", "前两张明放", "听房主的", "同意", "我有不同想法", "我准备好了"] as const;
export type TtAction =
  | Move
  | { type: "START" | "RETRY" | "NEXT" | "LOBBY" | "FINISH" | "ADD_BOT" | "AIMS" }
  /** 开局前：房主把自己以前的进度带进来 */
  | { type: "BOOK"; book: Book }
  | { type: "SETTINGS"; settings: Partial<TtSettings> }
  | { type: "SAY"; text: string }
  | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface TtPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打 */ auto?: boolean }
export interface Line { id: number; seat: number; text: string }
export interface TtSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: TtSettings; players: TtPlayer[]; book: Book;
  view: View | null; chat: Line[];
  /** 现在这一步还剩多久。seat 是 −1 就是在等好几个人 */
  wait: { kind: "talk" | "first" | "play" | "drop" | "offline"; seat: number; seconds: number; total: number } | null;
  /** 揭晓了多久（毫秒）：刚结束才从头演，回来的人直接看结果 */
  ended: number | null;
  /** 派对房：房主点了结束这一桌 */ closed: boolean;
  /** 这一桌的存档码；还没打过就是 null */ saveCode: string | null;
}
const ids = CLOCKS.map(c => c.id);
/** 官方：一关一关往下打，打过（不管过没过）就能去下一关。幻影在打完第一章以后开放。 */
export function unlocked(book: Book, free: boolean, id: string) {
  const c = CLOCK[id]; if (!c) return false; if (free || id === "1-1" || book.tried[id]) return true;
  if (c.ch === "M") return c.no === 1 ? !!book.tried["1-4"] : !!book.tried[`M-${c.no - 1}`];
  const i = ids.indexOf(id); return !!book.tried[ids[i - 1]];
}
/** 重生标记：四十关都打过才解锁；昼夜那枚要打过幻影四关 */
export const tokenOpen = (book: Book, free: boolean, t: TokenId) => free || (t === "bird" ? ids.filter(x => CLOCK[x].ch === "M") : ids.filter(x => CLOCK[x].ch !== "M")).every(x => book.tried[x]);
export const nextClock = (id: string) => { const i = ids.indexOf(id), c = CLOCK[ids[i + 1]]; return c && (c.ch !== "M" || CLOCK[id].ch === "M") ? c.id : null; };
/** 一开始该去哪关：第一个还没过的 */
export const frontier = (book: Book) => ids.find(x => CLOCK[x].ch !== "M" && !book.done[x] && unlocked(book, false, x)) ?? "1-1";
export const doneCount = (book: Book) => ids.filter(x => book.done[x]).length;
export const chapterOf = (id: string) => CHAPTERS.find(c => c.id === CLOCK[id].ch)!;
/** 收进来的进度可能被改坏，只留认得的 */
export function cleanBook(raw: unknown, tokens: readonly TokenId[]): Book {
  const out = emptyBook(), r = raw as Partial<Book> | null; if (!r || typeof r !== "object") return out;
  for (const id of ids) {
    const t = r.tried && typeof r.tried === "object" ? r.tried[id] : 0, d = r.done && typeof r.done === "object" ? r.done[id] : undefined; if (Number.isInteger(t) && t! > 0) out.tried[id] = Math.min(999, t!);
    if (d && typeof d === "object" && [2, 3, 4].includes(d.n)) { out.done[id] = { n: d.n, tokens: Array.isArray(d.tokens) ? tokens.filter(x => d.tokens.includes(x)) : [] }; out.tried[id] ??= 1; }
  }
  return out;
}
export const mergeBook = (a: Book, b: Book): Book => ({ tried: Object.fromEntries(ids.flatMap(x => Math.max(a.tried[x] ?? 0, b.tried[x] ?? 0) ? [[x, Math.max(a.tried[x] ?? 0, b.tried[x] ?? 0)]] : [])), done: { ...b.done, ...a.done } });
