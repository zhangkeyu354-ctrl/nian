import { power } from "./cards.ts";
import type { Move, News, Opts, View } from "./engine.ts";
export const GD_EVENTS = { create: "gd:create", join: "gd:join", claim: "gd:claim", act: "gd:act", update: "gd:update" } as const;
/** 一手牌最多想多少秒 */
export const SECS = [20, 30, 60, 90] as const;
export const MAX = 6;
/** 点一下就能说的话。规则不许和搭档通牌，所以只有气氛话 */
export const PHRASES = ["快点吧，我等得花儿都谢了", "你的牌打得也太好了！", "不怕神一样的对手，就怕猪一样的队友", "搭档，稳住，我们能赢", "哎哟，砸到我了", "炸弹还有没有？", "这手气，绝了！", "手气真背，想换个座", "饭前不掼蛋，等于没吃饭", "掼蛋掼得好，说明有头脑", "别急，好戏在后头", "我这把牌，做梦都能笑醒", "承让，承让", "你是对面派来的吧？", "高手，这是高手！", "大意了，没有闪", "让你们先走一步", "再来一局，我不服！"] as const;
export type Settings = Opts & { secs: (typeof SECS)[number] }
/** 朝别人扔过去的东西。图在 assets/gd，名字就是文件名 */
export const TOSSES = [{ k: "t-poop", name: "扔粑粑" }, { k: "t-tomato", name: "扔西红柿" }, { k: "t-slipper", name: "扔拖鞋" }, { k: "t-coffee", name: "送杯咖啡" }, { k: "t-flower", name: "送束花" }, { k: "t-like", name: "点个赞" }] as const;
/** 自己头上冒出来的表情 */
export const FACES = [{ k: "e-laugh", name: "笑死" }, { k: "e-smug", name: "得意" }, { k: "e-cool", name: "稳了" }, { k: "e-shock", name: "啊？" }, { k: "e-cry", name: "哭" }, { k: "e-angry", name: "气死" }, { k: "e-sleep", name: "等睡着了" }, { k: "e-beg", name: "求放过" }] as const;
export type GdAction = Move | { type: "START" | "LOBBY" | "ADD_BOT" | "MIX" } | { type: "SETTINGS"; settings: Partial<Settings> } | { type: "SAY"; n: number } | { type: "FACE"; n: number } | { type: "TOSS"; n: number; to: number } | { type: "AUTO"; on: boolean } | { type: "SWAP"; a: number; b: number } | { type: "KICK_OFFLINE" | "TRANSFER_HOST" | "REMOVE_BOT"; target: string };
export interface GdPlayer { id: string; name: string; online: boolean; host: boolean; bot?: boolean; /** 电脑正在代打：掉线、连着两次没动，或者自己点了托管 */ auto?: "away" | "self" }
export interface Line { id: number; seat: number; n: number; /** 不写就是说话 */ k?: "face" | "toss"; to?: number }
export interface GdSnapshot {
  code: string; version: number; mySeat: string | null; match: number; settings: Settings; players: GdPlayer[]; view: View | null; chat: Line[];
  wait: { seconds: number; total: number; offline: number | null } | null;
}
/** 每件事演多久（毫秒）。前端照着演，后端等演完再让下一家动 */
export function spanOf(q: News, decks = 2): number {
  if (q.k === "play") { const f = power(q.play!, decks); return !f ? ["tube", "plate", "run"].includes(q.play!.k) ? 750 : 420 : f >= 10.5 ? 2600 : f >= 5.5 ? 1900 : 1400; }
  return { deal: 2600, resist: 1700, pay: 1100, give: 900, pass: 260, win: 450, wind: 700, out: 900, end: 1300, over: 800 }[q.k];
}
