/** 德国心脏病验收用的固定局面：直接写成房间存档，让真服务器读回来 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DECKS, type Card, type Mode } from "../packages/halli-galli/src/data.ts";
import { setup, type State } from "../packages/halli-galli/src/engine.ts";
import type { Settings } from "../packages/halli-galli/src/protocol.ts";

export type Look = { state: State | null; settings: Partial<Settings>; names: string[]; tally?: object[]; /** 除了自己都是电脑 */ bots?: boolean };
const seeded = (k: number) => (n: number) => { k = k * 16807 % 2147483647; return k % n; };
const NAMES = ["站在门口的小王", "小月", "阿哲", "糯米团子大王", "大树", "可乐"];
const c = (fruit: string, n: number) => (x: Card) => x.kind === "count" && x.fruit === fruit && x.n === n, clown = (color: number, happy = true) => (x: Card) => x.kind === "clown" && x.color === color && x.happy === happy, mix = (...f: string[]) => (x: Card) => x.kind === "mix" && x.fruits.length === f.length && f.every(y => (x.fruits as string[]).includes(y)), beast = (a: string) => (x: Card) => x.kind === "animal" && x.animal === a, band = (f: string, h: string, i: string) => (x: Card) => x.kind === "band" && x.fruit === f && x.hue === h && x.instrument === i, singer = (x: Card) => x.kind === "singer";
type Pick = (c: Card) => boolean;
/** 摆一桌：每个座位最上面是哪张。decks 是各人剩几张暗牌 */
function table(mode: Mode, tops: (Pick | null)[], decks: number[] = [], more: Partial<State> = {}): Look {
  const n = tops.length, s = setup(n, { mode, ending: "last" }, seeded(7)), pool = DECKS[mode].map((_, i) => i), open = tops.map(t => { if (!t) return []; const k = pool.findIndex(i => t(DECKS[mode][i])); if (k < 0) throw Error("没有这张牌"); return pool.splice(k, 1); });
  s.seats = tops.map((_, i) => ({ deck: [], open: open[i], out: false, wrong: 0 })); decks.forEach((d, i) => { s.seats[i].deck = pool.splice(0, d); }); if (!decks.length) pool.splice(0).forEach((card, k) => s.seats[k % n].deck.push(card)); else s.seats[n - 1].deck.push(...pool.splice(0));
  Object.assign(s, { locked: false, turn: 0, board: 9, seq: 9, log: [{ k: "flip", seat: n - 1, card: s.seats[n - 1].open[0] ?? 0, board: 9, seq: 9 }] }, more); return { state: s, settings: { mode, pace: "slow" }, names: NAMES.slice(0, n), bots: true };
}
const few = [9, 6, 11, 3, 8];
export const LOOKS: Record<string, () => Look> = {
  候场: () => ({ state: null, settings: {}, names: NAMES.slice(0, 3), bots: true }), 候场满: () => ({ state: null, settings: { mode: "extreme", flip: "auto" }, names: NAMES, bots: true }), 候场两人: () => ({ state: null, settings: { mode: "party" }, names: NAMES.slice(0, 2), bots: true }),
  经典2: () => table("classic", [c("banana", 3), c("strawberry", 4)]), 经典3: () => table("classic", [c("banana", 3), c("strawberry", 4), c("plum", 5)], few.slice(0, 2)), 经典4: () => table("classic", [c("banana", 3), c("strawberry", 4), c("lime", 1), c("plum", 4)]), 经典5: () => table("classic", [c("banana", 3), c("strawberry", 4), c("lime", 3), c("plum", 4), c("banana", 1)]), 经典6: () => table("classic", [c("banana", 3), c("strawberry", 4), c("lime", 3), c("plum", 4), c("lime", 1), c("strawberry", 2)], few),
  小丑2: () => table("junior", [clown(0), clown(5)]), 小丑3: () => table("junior", [clown(1), clown(1, false), clown(7)]), 小丑4: () => table("junior", [clown(2), clown(4), clown(6, false), clown(3)]),
  极限2: () => table("extreme", [mix("banana", "lime"), mix("strawberry")]), 极限4: () => table("extreme", [mix("banana", "lime"), mix("strawberry", "plum", "banana"), beast("elephant"), mix("plum")], [], {}), 极限6: () => { const l = table("extreme", [mix("banana", "lime"), mix("strawberry", "plum", "banana"), beast("monkey"), mix("plum"), mix("lime", "plum", "strawberry"), null]); l.state!.bell = l.state!.seats[5].deck.splice(0, 4).map(card => ({ card, from: 5 })); return l; },
  派对2: () => table("party", [band("banana", "red", "guitar"), band("lime", "green", "drums")]), 派对4: () => table("party", [band("banana", "red", "guitar"), band("lime", "green", "drums"), band("strawberry", "yellow", "saxophone"), band("banana", "green", "saxophone")]),
  按对经典6: () => table("classic", [c("banana", 3), c("strawberry", 4), c("banana", 2), c("plum", 5).bind(null), c("lime", 1), c("strawberry", 2)], few), 按对经典3: () => table("classic", [c("banana", 3), c("strawberry", 4), c("banana", 2)]), 按对小丑4: () => table("junior", [clown(2), clown(4), clown(4), clown(3)]), 按对极限4: () => table("extreme", [mix("banana", "lime"), mix("lime", "plum", "banana"), beast("elephant"), mix("plum")]), 按对派对4: () => table("party", [band("banana", "red", "guitar"), band("lime", "red", "guitar"), band("strawberry", "yellow", "saxophone"), band("banana", "green", "saxophone")]), 按对李子: () => table("party", [singer, band("lime", "red", "guitar"), band("strawberry", "yellow", "saxophone")]),
  /** 整局最后一下：桌子要留到演完才换结算 */
  按对最后一铃: () => { const l = LOOKS.按对经典3(); l.state!.last = "time"; return l; },
  按错经典4: () => table("classic", [c("banana", 3), c("strawberry", 4), c("lime", 1), c("plum", 4)], few.slice(0, 3)), 按错极限5: () => table("extreme", [beast("elephant"), mix("strawberry", "plum", "banana"), mix("lime"), mix("plum"), beast("pig")]), 按错派对3: () => table("party", [band("banana", "red", "guitar"), band("lime", "green", "drums"), band("strawberry", "yellow", "saxophone")]),
  最后一次铃: () => { const l = table("classic", [c("banana", 3), c("lime", 2), c("banana", 2)], [12, 14, 0]); l.state!.seats[1].deck.push(...l.state!.seats[2].deck.splice(0)); return l; },
  剩两人: () => { const l = table("classic", [c("banana", 3), null, c("lime", 2), null], [20, 0, 0, 0], { last: "rule" }); l.state!.seats[2].deck = l.state!.seats[3].deck.splice(0); l.state!.seats[1].out = l.state!.seats[3].out = true; return l; },
  没牌了: () => { const l = table("classic", [c("banana", 3), c("lime", 2), c("plum", 1), c("strawberry", 1)], [0, 20, 0]); l.state!.turn = 1; return l; },
  结算: () => { const l = table("classic", [c("banana", 3), null, c("lime", 2), null, null, null], [20, 0, 0, 0, 0]); const s = l.state!; s.seats[2].deck = s.seats[5].deck.splice(0); [1, 3, 4, 5].forEach(i => { s.seats[i].out = true; }); Object.assign(s, { last: "rule", over: true, locked: true, turn: -1, winners: [2] }); l.tally = [[5, 1, 640, 60, 0], [2, 4, 910, 210, 1], [6, 0, 480, 0, 0], [1, 2, 1200, 0, 2], [3, 3, 700, 30, 4], [0, 1, 0, 0, 3]].map(([got, bad, best, close, fell]) => ({ got, bad, best, close, fell })); return l; },
  结算两人: () => { const l = table("junior", [null, null], [0]); const s = l.state!; s.seats[0].deck = s.seats[1].deck.splice(0); s.seats[1].out = true; Object.assign(s, { over: true, locked: true, turn: -1, winners: [0] }); l.tally = [{ got: 9, bad: 1, best: 532, close: 90, fell: 0 }, { got: 5, bad: 3, best: 620, close: 40, fell: 1 }]; return l; },
};
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let made = 0;
/** 写成存档，返回房号。0 号是真人，凭证是 seat-token-房号-0 */
export function room(dir: string, l: Look, patch: Record<string, unknown> = {}) {
  mkdirSync(dir, { recursive: true }); const k = made++, code = "HG" + CHARS[Math.floor(k / 32) % 32] + CHARS[k % 32], now = Date.now(), blank = () => ({ got: 0, bad: 0, best: 0, close: 0, fell: 0 });
  writeFileSync(join(dir, code + ".json"), JSON.stringify({ schema: 1, code, createdAt: now, updatedAt: now, version: 5, hostId: "p0" + code, players: l.names.map((name, i) => ({ id: `p${i}${code}`, name: i && l.bots ? "电脑·" + name : name, token: `seat-token-${code}-${i}`, ...(i && l.bots ? { bot: true } : {}) })), state: l.state, settings: { mode: "classic", flip: "hand", pace: "normal", ending: "last", limit: 10, level: "normal", ...l.settings }, match: 1, chat: [], said: 0, tally: l.tally ?? l.names.map(blank), race: null, left: 540_000, ...patch }));
  return code;
}
