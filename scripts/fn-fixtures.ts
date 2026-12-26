import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { choose } from "../packages/cubirds/src/bot.ts";
import { BASE_OPTS, keeps, kindOf, type Opts } from "../packages/cubirds/src/data.ts";
import { apply, nextRound, robinStep, setup, tally, viewFor, type State } from "../packages/cubirds/src/engine.ts";
export const rng = (seed: number) => (m: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * m); };
export function step(s: State, r: (m: number) => number) { if (s.step === "round") nextRound(s, r); else if (s.step === "robin") robinStep(s, r); else apply(s, s.active, choose(viewFor(s, s.active), s.active, r), r); }
function reach(n: number, o: Partial<Opts>, ok: (s: State) => boolean): State { for (let k = 1; k < 900; k++) { const r = rng(k * 7919), s = setup(n, { ...BASE_OPTS, ...o }, r); for (let i = 0; i < 900 && s.step !== "over"; i++) { if (ok(s)) return s; step(s, r); } if (ok(s)) return s; } throw Error("摆不出这个局面"); }
const mine = (s: State, step = "lay") => s.active === 0 && s.step === step, kinds = (s: State) => tally(s.hands[0]).filter(x => x > 0).length;
/** 真规则走出来的各种局面，座位 0 是自己 */
export const LOOKS: Record<string, () => State> = {
  刚开局: () => reach(3, {}, s => mine(s) && s.turn < 3), 三人: () => reach(3, {}, s => mine(s) && s.turn > 14 && s.hands[0].length > 8), 两人: () => reach(2, {}, s => mine(s) && s.turn > 10), 五人: () => reach(5, {}, s => mine(s) && s.turn > 25 && s.rows.some(r => r.length > 8)),
  手牌很多: () => reach(4, {}, s => mine(s) && s.hands[0].length >= 14), /** 牌堆里各抽一张补齐，手牌最挤的样子 */ 八种都有: () => { const s = reach(5, {}, s => mine(s) && kinds(s) >= 4 && s.hands[0].length > 7); for (let k = 0; k < 8; k++) if (!s.hands[0].some(c => kindOf(c) === k)) for (const from of [s.deck, s.discard]) { const i = from.findIndex(c => kindOf(c) === k); if (i >= 0) { s.hands[0].push(...from.splice(i, 1)); break; } } return s; }, 长排: () => reach(5, {}, s => mine(s) && kinds(s) > 2 && s.rows.some(r => r.length >= 10)), 摸牌: () => reach(3, {}, s => mine(s, "draw") && s.turn > 9), 成群: () => reach(3, {}, s => mine(s, "flock") && tally(s.hands[0]).filter((x, k) => keeps(k, x)).length === 1), 两种能成群: () => reach(4, {}, s => mine(s, "flock") && tally(s.hands[0]).filter((x, k) => keeps(k, x)).length === 2),
  要清空手牌: () => reach(3, {}, s => mine(s, "flock") && kinds(s) === 1 && tally(s.hands[0]).some((x, k) => keeps(k, x) > 0) && s.kept[0].length < 4), 空手摸不摸: () => reach(3, {}, s => mine(s, "draw") && !s.hands[0].length),
  抢收藏: () => reach(4, { mode: "steal" }, s => mine(s, "steal") && s.kept.some((k, i) => i > 0 && k.length > 2)), 罗宾: () => reach(1, { mode: "robin", extra: 1 }, s => mine(s) && s.turn > 12), 等别人: () => reach(4, {}, s => s.active === 2 && s.step === "lay" && s.turn > 16), 赢了: () => reach(3, {}, s => s.step === "over" && s.winners.includes(0)), 输了五人: () => reach(5, {}, s => s.step === "over" && !s.winners.includes(0)),
};
const CH = "ABCDEFGHJKLMNPQRSTUVWXYZ", NAME = ["小满", "电脑·咕咕", "电脑·啾啾", "电脑·圆滚滚", "一个很长的名字呀"]; let made = 0;
/** 存成房间文件。robots 为假时别人都掉线，画面停住不动 */
export function room(rooms: string, state: State, robots = false) {
  const code = "F" + CH[Math.floor(made / 576)] + CH[Math.floor(made / 24) % 24] + CH[made++ % 24], now = Date.now();
  writeFileSync(join(rooms, code + ".json"), JSON.stringify({ schema: 1, code, createdAt: now, updatedAt: now, version: 1, hostId: "p0", players: Array.from({ length: state.n }, (_, i) => ({ id: "p" + i, token: "seat-token-" + code + i, name: state.opts.mode === "robin" && i ? "罗宾" : NAME[i], ...(robots && i ? { bot: true } : {}) })), state, settings: { ...state.opts, pace: "slow" }, match: 1, chat: [], said: 0 })); return code;
}
