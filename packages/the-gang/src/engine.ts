import { best, catOf, isFace, isJoker, JACK, muscle, rankOf, suitOf, cardOf, type Card } from "./poker.ts";
import { exitsFor, starsFor, TOOL_IDS, type ChallengeId, type Opts, type SpecialistId, type ToolId } from "./data.ts";

export type Rng = (n: number) => number;
/** 一枚筹码。hold 是谁拿着，null 是还在桌子中间 */
export interface Chip { star: number; hold: number | null; /** 暗面：第一次被拿走后就锁住 */ dark?: boolean }
/** 大家商量要用哪位专家。ok 是谁点了同意 */
export interface Plan { id: SpecialistId; phone: boolean; by: number; who: number; to?: number; v?: number; ok: boolean[] }
/** 专家要某个人自己挑牌 */
export interface Task { k: "show" | "drop"; id: SpecialistId; who: number; to?: number }
export type News =
  | { k: "cat"; seat: number; cat: number; round: number } | { k: "faces" | "sums"; list: number[] } | { k: "count"; seat: number; v: number; count: number }
  | { k: "muscle"; seat: number } | { k: "swap"; seat: number; id: SpecialistId } | { k: "saw"; seat: number; to: number } | { k: "redraw"; seat: number; id: ChallengeId; count: number }
  | { k: "night"; seat: number; card: Card } | { k: "tool"; seat: number; id: ToolId; cards?: [Card, Card][] } | { k: "pass" | "mix" } | { k: "joker"; seat: number; board?: boolean } | { k: "swapped"; at: number[] } | { k: "guess"; what: "rank" | "cat"; v: number; right: boolean };
export type Step = "joker" | "pass" | "mix" | "deal" | "vote" | "chips" | "last" | "tool" | "guess" | "show" | "over" | "end";
type Job = { k: "jokers" } | { k: "now"; id: SpecialistId } | { k: "open"; r: number } | { k: "trip"; r: number } | { k: "chips"; r: number };
export interface State {
  v: 1; n: number; opts: Opts; heist: number; wins: number; alarms: number; need: number; max: number;
  deck: Card[]; hands: Card[][]; /** 公共牌，一摞一格 */ board: Card[][]; /** 梭哈每人面前的明牌 */ open: Card[][][]; /** 香蕉船：第 i 格在 i 和下一位中间 */ edge: Card[][][];
  step: Step; round: number; jobs: Job[]; /** 每轮的筹码，0 不用 */ chips: Chip[][]; exits: Chip[];
  challenges: ChallengeId[]; specialist: SpecialistId | null; used: boolean; perm: ChallengeId | null; pileC: number[]; pileS: number[]; goneC: number; goneS: number; extra: boolean; /** 撬棍多翻出来的那张，只留一场 */ bonus: ChallengeId | null; /** 半路换小丑，换完回到哪一步 */ resume: Step | null;
  plan: Plan | null; task: Task | null; news: News[]; muscle: number | null;
  jokers: { seat: number; two: Card[] }[]; picks: (number | null)[]; dealing: { cards: Card[]; need: number; own: boolean } | null; dealer: number | null; shy: boolean[];
  /** 私下知道的事：谁看过谁的哪张 */ peeks: { seat: number; from: number; card: Card }[]; memo: { cards: Card[]; how: "pass" | "mix" | "redraw" }[][];
  tools: (ToolId | null)[]; spent: boolean[]; phone: { seat: number; two: SpecialistId[]; armed: SpecialistId | null } | null; bar: boolean; jam: boolean; alter: Record<number, [Card, Card][]>;
  vaults: number[]; vaultAt: number; locks: { yellow: boolean; orange: boolean };
  order: number[]; shown: number; keys: (number | null)[]; wrong: number[]; asks: ("rank" | "cat")[]; missed: boolean;
  result: { win: boolean; bars: number; alarm: boolean; vaults: number[] } | null; history: { win: boolean; bars: number; alarm: boolean }[]; seq: number;
}
export type Move =
  | { type: "TAKE"; round: number; id: number; from: number | null } | { type: "BACK"; round: number } | { type: "EXIT"; id: number; from: number | null } | { type: "STAY" }
  | { type: "PICK"; v: number | null } | { type: "DEAL"; cards: Card[] } | { type: "JOKER"; card: Card | null }
  | { type: "PLAN"; id: SpecialistId; who: number; to?: number; v?: number; phone?: boolean } | { type: "AGREE" } | { type: "REFUSE" } | { type: "CARD"; card: Card } | { type: "ARM"; id: SpecialistId | null }
  | { type: "TOOL"; id: ToolId; cards?: Card[]; suit?: number; d?: 1 | -1 } | { type: "KEEP" } | { type: "SHY"; on: boolean } | { type: "READY" };

const fail = (m: string): never => { throw Error(m); };
export const shuffle = <T>(x: T[], rng: Rng) => { for (let i = x.length - 1; i > 0; i--) { const j = rng(i + 1); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const ten = () => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export interface Piles { c: number[]; s: number[]; goneC: number; goneS: number }
/** 第一次玩照编号 1 到 10 翻，翻完一轮再洗乱 */
export const freshPiles = (): Piles => ({ c: ten(), s: ten(), goneC: 0, goneS: 0 });

export function setup(n: number, opts: Opts, rng: Rng, piles: Piles = freshPiles(), dealer = 0): State {
  const s: State = {
    v: 1, n, opts, heist: 0, wins: 0, alarms: 0, need: opts.vaults ? 5 : 3, max: opts.level === "master" ? 2 : 3, deck: [], hands: [], board: [], open: [], edge: [], step: "chips", round: 0, jobs: [], chips: [], exits: [],
    challenges: [], specialist: null, used: false, perm: null, pileC: [...piles.c], pileS: [...piles.s], goneC: piles.goneC, goneS: piles.goneS, extra: false, bonus: null, resume: null, plan: null, task: null, news: [], muscle: null, jokers: [], picks: [], dealing: null, dealer: opts.flow.startsWith("dealer") ? dealer % n : null, shy: Array(n).fill(false),
    peeks: [], memo: [], tools: Array(n).fill(null), spent: Array(n).fill(false), phone: null, bar: false, jam: false, alter: {}, vaults: opts.vaults ? shuffle([0, 0, 0, 1, 2], rng) : [0, 0, 0], vaultAt: 0, locks: { yellow: false, orange: false },
    order: [], shown: 0, keys: [], wrong: [], asks: [], missed: false, result: null, history: [], seq: 0,
  };
  if (opts.tools) { const t = shuffle([...TOOL_IDS], rng); s.tools = s.tools.map((_, i) => t[i]); const p = s.tools.indexOf("phone"); if (p >= 0) s.phone = { seat: p, two: shuffle(ten(), rng).slice(0, 2) as SpecialistId[], armed: null }; }
  if (opts.level === "pro" || opts.level === "master") { s.pileC = shuffle(ten().slice(1), rng); if (opts.level === "pro") s.perm = s.pileC.shift() as ChallengeId; }
  heist(s, rng); return s;
}
export const has = (s: { challenges: readonly number[] }, id: ChallengeId) => s.challenges.includes(id);

/** 开一场新的行动 */
function heist(s: State, rng: Rng) {
  const last = s.history[s.history.length - 1]; s.heist++;
  const lv = s.opts.level, down = lv === "pro" || lv === "master" ? null : ten;
  const draw = (k: "C" | "S") => { const pile = k === "C" ? s.pileC : s.pileS, x = pile.shift()!; if (k === "C") s.goneC++; else s.goneS++; pile.push(x); if ((k === "C" ? s.goneC : s.goneS) % 10 === 0 && down) shuffle(pile, rng); return x; };
  if (lv === "master") { if (s.heist === 1) s.challenges = s.pileC.splice(0, 2) as ChallengeId[]; else { const keep = s.challenges.filter(x => x !== s.bonus).sort((a, b) => a - b).slice(1); s.challenges = [...keep, s.pileC.shift() as ChallengeId]; } }
  else { s.challenges = s.perm ? [s.perm] : []; s.specialist = null; if (last && lv !== "basic") { if (last.win) s.challenges.push(draw("C") as ChallengeId); else s.specialist = draw("S") as SpecialistId; } }
  // 撬棍响了警报：多一张没在用的挑战
  const more = s.extra; s.extra = false; s.bonus = null; if (more) { const left = ten().filter(x => !s.challenges.includes(x as ChallengeId) && (lv !== "master" || x !== 1 && s.pileC.includes(x))); if (left.length) { const x = left[rng(left.length)] as ChallengeId; s.challenges.push(x); s.bonus = x; if (lv === "master") s.pileC = s.pileC.filter(y => y !== x); } }
  if (last && s.dealer !== null) nextDealer(s);
  const flow = s.opts.flow, n = s.n, base = (flow === "stud" ? 3 : flow === "omaha" ? 4 : 2) + (has(s, 10) ? 1 : 0);
  s.deck = shuffle(Array.from({ length: s.opts.jokers ? 54 : 52 }, (_, i) => i), rng); s.hands = Array.from({ length: n }, (_, i) => s.deck.splice(0, base + (flow === "dealer1" && s.dealer === i ? 5 : 0)));
  s.board = []; s.open = Array.from({ length: n }, () => []); s.edge = Array.from({ length: n }, () => []);
  const stars = starsFor(n), top = Math.max(...stars);
  s.chips = [0, 1, 2, 3, 4].map(r => r ? stars.map(star => ({ star, hold: null, ...(r < 4 && (has(s, 2) && star === 1 || has(s, 6) && star === top) || r === 2 && s.locks.yellow || r === 3 && s.locks.orange ? { dark: true } : {}) })) : []);
  s.exits = Array.from({ length: exitsFor(n, s.opts) }, () => ({ star: 0, hold: null })); s.locks = { yellow: false, orange: false };
  s.round = 0; s.used = false; s.plan = null; s.task = null; s.news = []; s.muscle = null; s.jokers = []; s.picks = []; s.dealing = null; s.peeks = []; s.memo = Array.from({ length: n }, () => []); s.bar = false; s.jam = false; s.alter = {};
  s.order = []; s.shown = 0; s.keys = Array(n).fill(null); s.wrong = []; s.asks = []; s.missed = false; s.result = null;
  s.jobs = [{ k: "jokers" }]; const now = [3, 6, 8, 9] as SpecialistId[];
  if (s.specialist && now.includes(s.specialist)) { s.jobs.push({ k: "now", id: s.specialist }); s.used = true; }
  if (s.phone?.armed && now.includes(s.phone.armed)) { s.jobs.push({ k: "now", id: s.phone.armed }); spend(s, s.phone.seat); s.news.push({ k: "tool", seat: s.phone.seat, id: "phone" }); }
  s.jobs.push({ k: "open", r: 1 }); go(s, rng);
}
function nextDealer(s: State) { for (let i = 1; i <= s.n; i++) { const d = (s.dealer! + i) % s.n; if (!s.shy[d]) { s.dealer = d; return; } } s.dealer = (s.dealer! + 1) % s.n; }
function spend(s: State, seat: number) { s.spent[seat] = true; }
/** 往桌上放一张公开的牌。翻到小丑就换成叠在一起的两张 */
function stack(s: State, first?: Card): Card[] {
  const out = [first ?? s.deck.shift()!]; for (let i = 0; i < out.length; i++) if (isJoker(out[i])) { out.splice(i, 1, s.deck.shift()!, s.deck.shift()!); i--; s.news.push({ k: "joker", seat: -1, board: true }); } return out;
}
/** 一件一件往下走，走到要人决定的地方停下 */
function go(s: State, rng: Rng) {
  for (;;) {
    const j = s.jobs.shift(); if (!j) return;
    if (j.k === "jokers") {
      s.jokers = []; for (let i = 0; i < s.n; i++) { const at = s.hands[i].findIndex(isJoker); if (at < 0) continue; s.hands[i].splice(at, 1); s.news.push({ k: "joker", seat: i }); s.jokers.push({ seat: i, two: s.deck.splice(0, 2) }); }
      if (s.jokers.length) { s.step = "joker"; s.jobs.unshift({ k: "jokers" }); return; } continue;
    }
    if (j.k === "now") {
      if (j.id === 3) s.news.push({ k: "faces", list: s.hands.map(h => h.filter(isFace).length) });
      else if (j.id === 8) s.news.push({ k: "sums", list: s.hands.map(h => h.reduce((a, c) => a + Math.min(rankOf(c) === 14 ? 11 : 10, rankOf(c)), 0)) });
      else { s.step = j.id === 6 ? "pass" : "mix"; s.picks = Array(s.n).fill(null); return; } continue;
    }
    if (j.k === "open") { if (reveal(s, j.r)) return; s.jobs.unshift({ k: "trip", r: j.r }); continue; }
    if (j.k === "trip") {
      if (j.r === 2 && (has(s, 3) || has(s, 7))) {
        const face = s.board.flat().some(isFace), white = s.chips[1], top = Math.max(...white.map(c => c.star)), hit = (id: 3 | 7, star: number) => {
          const seat = white.find(c => c.star === star)?.hold; if (seat == null) return; const old = s.hands[seat]; s.memo[seat].push({ cards: old, how: "redraw" }); s.hands[seat] = s.deck.splice(0, old.length); s.peeks = s.peeks.filter(p => p.from !== seat); s.news.push({ k: "redraw", seat, id, count: old.length });
        };
        if (face && has(s, 3)) hit(3, 1); if (!face && has(s, 7)) hit(7, top); s.jobs.unshift({ k: "jokers" }, { k: "chips", r: j.r }); continue;
      }
      s.jobs.unshift({ k: "chips", r: j.r }); continue;
    }
    // 快速潜入没有白筹码，仓促撤离没有橙筹码
    s.round = j.r; if (j.r === 1 && has(s, 1) || j.r === 3 && has(s, 5)) { s.jobs.unshift({ k: "open", r: j.r + 1 }); continue; }
    s.step = "chips"; return;
  }
}
/** 翻开这一轮的牌。要人挑的话返回 true */
function reveal(s: State, r: number): boolean {
  s.round = r; const f = s.opts.flow, k = r === 1 ? 0 : r === 2 ? 3 : 1;
  if (f === "vote") { if (r === 1) { for (let i = 0; i < 5; i++) s.board.push(stack(s)); return false; } s.step = "vote"; s.picks = Array(s.n).fill(null); return true; }
  if (f === "stud") { for (let i = 0; i < s.n; i++) s.open[i].push(stack(s)); return false; }
  if (r === 1) return false;
  if (f === "banana") { for (let i = 0; i < s.n; i++) s.edge[i].push(stack(s)); return false; }
  if (f === "texas" || f === "omaha") { for (let i = 0; i < k; i++) s.board.push(stack(s)); return false; }
  if (f !== "dealer1" && r > 2 && f === "dealer2") nextDealer(s);
  s.step = "deal"; s.dealing = f === "dealer1" ? { cards: [], need: k, own: true } : { cards: s.deck.splice(0, k + 1), need: k, own: false }; return true;
}

/** 这个人能用的公开牌，一摞一格 */
export function stacksOf(s: { opts: Opts; n: number; board: Card[][]; open: Card[][][]; edge: Card[][][] }, seat: number): Card[][] {
  if (s.opts.flow === "stud") return s.open[seat]; if (s.opts.flow === "banana") return s.n === 1 ? s.edge[0] : [...s.edge[(seat + s.n - 1) % s.n], ...s.edge[seat]]; return s.board;
}
export const keyOf = (s: State, seat: number, hand = s.hands[seat]) => { const k = best(hand, stacksOf(s, seat), s.opts.flow === "omaha").key; return s.muscle === seat ? muscle(k) : k; };
const exited = (s: State, seat: number) => s.exits.some(c => c.hold === seat);
/** 要亮牌的人里，红筹码最高的那个 */
export const topSeat = (s: State) => s.order[s.order.length - 1];
export const waitingFor = (s: State): number[] => {
  const all = Array.from({ length: s.n }, (_, i) => i);
  if (s.step === "joker") return s.jokers.map(j => j.seat); if (s.plan) return all.filter(i => !s.plan!.ok[i]); if (s.task) return [s.task.who];
  switch (s.step) {
    case "pass": case "mix": case "vote": return all.filter(i => s.picks[i] === null); case "deal": return [s.dealer!];
    case "chips": { const c = s.chips[s.round]; return all.filter(i => !c.some(x => x.hold === i)); }
    case "last": return lastSeats(s).filter(i => s.picks[i] === null); case "tool": return [s.order[s.shown]]; case "guess": return all.filter(i => i !== topSeat(s) && s.picks[i] === null); case "over": return all.filter(i => s.picks[i] === null); default: return [];
  }
};
/** 亮牌以前还来得及用东西的人 */
const early: ToolId[] = ["night", "bar", "jam"];
const lastSeats = (s: State) => { const pro = s.specialist && !s.used && [1, 2, 4, 5, 7, 10].includes(s.specialist); return Array.from({ length: s.n }, (_, i) => i).filter(i => pro || !s.spent[i] && s.tools[i] && (early.includes(s.tools[i]!) || s.tools[i] === "phone" && s.phone!.two.some(x => ![3, 6, 8, 9].includes(x)))); };
const free = (s: State) => { if (s.plan) fail("先决定要不要请这位专家"); if (s.task) fail("等专家的事办完再拿筹码"); };

function take(list: Chip[], id: number, seat: number, from: number | null) {
  const c = Number.isInteger(id) ? list[id] : undefined; if (!c) return fail("没有这枚筹码"); if (c.hold === seat) fail("这枚已经在你手里了"); if (c.hold !== (from ?? null)) fail("这枚刚刚换了地方，再看一眼");
  if (c.dark && c.hold !== null) fail("暗面的筹码拿走以后就不能再换人"); const mine = list.find(x => x.hold === seat); if (mine?.dark) fail("你手里是暗面的筹码，不能换了"); if (mine) mine.hold = null; c.hold = seat;
}
function back(list: Chip[], seat: number) { const c = list.find(x => x.hold === seat) ?? fail("你手里没有这一轮的筹码"); if (c.dark) fail("暗面的筹码拿了就不能放回来"); c.hold = null; }
function settle(s: State, rng: Rng) {
  if (s.chips[s.round].some(c => c.hold === null) || s.round === 4 && s.exits.some(c => c.hold === null)) return;
  if (s.round < 4) { s.jobs = [{ k: "open", r: s.round + 1 }]; go(s, rng); return; }
  s.order = Array.from({ length: s.n }, (_, i) => i).filter(i => !exited(s, i)).sort((a, b) => red(s, a) - red(s, b) || a - b); s.asks = [...(has(s, 4) ? ["rank" as const] : []), ...(has(s, 9) ? ["cat" as const] : [])];
  s.picks = Array(s.n).fill(null); if (lastSeats(s).length) s.step = "last"; else next(s);
}
export const red = (s: { chips: Chip[][] }, seat: number) => s.chips[4].find(c => c.hold === seat)?.star ?? 0;
/** 下一个该亮牌的人之前，还有没有事要办 */
function next(s: State) {
  s.step = "show"; if (s.shown >= s.order.length) return; const seat = s.order[s.shown];
  if (s.asks.length && s.shown === s.order.length - 1 && !s.wrong.length) { s.step = "guess"; s.picks = Array(s.n).fill(null); return; }
  if (!s.spent[seat] && (s.tools[seat] === "smoke" || s.tools[seat] === "pick")) s.step = "tool";
}
/** 亮一个人的牌，由服务器按节奏推 */
export function showNext(s: State, rng: Rng) {
  if (s.step !== "show") return; if (s.shown >= s.order.length) { finish(s, rng); return; }
  const seat = s.order[s.shown], key = keyOf(s, seat), star = red(s, seat); s.keys[seat] = key; s.seq++;
  // 和所有星数比自己低的人比；0 星之间不分先后，一样大不算错
  if (s.order.slice(0, s.shown).some(x => red(s, x) < star && s.keys[x]! > key)) s.wrong.push(seat);
  s.shown++; if (s.shown < s.order.length) next(s);
}
function finish(s: State, _rng: Rng) {
  const win = !s.wrong.length && !s.missed, bars = win ? Math.min(s.bar ? 2 : 1, s.need - s.wins) : 0, alarm = !win && !s.jam, opened = s.vaults.slice(s.vaultAt, s.vaultAt + bars);
  for (let i = 0; i < s.n; i++) if (s.keys[i] === null) s.keys[i] = keyOf(s, i);
  s.wins += bars; s.vaultAt += bars; if (alarm) { s.alarms++; if (s.bar) s.extra = true; } if (opened.includes(1)) s.locks.yellow = true; if (opened.includes(2)) s.locks.orange = true;
  s.result = { win, bars, alarm, vaults: opened }; s.history.push({ win, bars, alarm }); s.step = s.wins >= s.need || s.alarms >= s.max ? "end" : "over"; s.picks = Array(s.n).fill(null); s.seq++;
}
/** 猜对没有。猜点数只看手牌，猜牌型看最后那五张；烟雾弹、开锁器还没用，照现在的牌算 */
function judge(s: State, v: number) {
  const top = topSeat(s), what = s.asks[0], right = what === "rank" ? s.hands[top].some(c => rankOf(c) === v) : catOf(keyOf(s, top)) === v; s.asks.shift(); s.news.push({ k: "guess", what, v, right }); if (!right) s.missed = true; next(s);
}
/** 大家猜的不一样：听最多人的，一样多就听先坐下的 */
const crowd = (picks: (number | null)[]) => { const m = new Map<number, number>(); for (const p of picks) if (p !== null) m.set(p, (m.get(p) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 14; };

/** 专家能不能这么用。能用返回空字符串 */
export function whyNotPlan(s: { n: number; step: Step; specialist: number | null; used: boolean; round: number }, m: { id: number; who: number; to?: number; v?: number }): string {
  const seat = (x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < s.n; if (s.step !== "chips" && s.step !== "last") return "现在不能请专家"; if (!seat(m.who)) return "先挑一个人";
  if (m.id === 1 && (!seat(m.to) || m.to === m.who)) return "再挑一个看牌的人"; if (m.id === 4 && !(Number.isInteger(m.v) && m.v! >= 2 && m.v! <= 14)) return "再挑一个点数"; return "";
}
function doPlan(s: State) {
  const p = s.plan!; s.plan = null; if (p.phone) { spend(s, s.phone!.seat); s.news.push({ k: "tool", seat: s.phone!.seat, id: "phone" }); } else s.used = true; const h = s.hands[p.who];
  switch (p.id) {
    case 1: s.task = { k: "show", id: 1, who: p.who, to: p.to }; break;
    case 2: s.news.push({ k: "cat", seat: p.who, cat: catOf(keyOf(s, p.who)), round: s.round }); break;
    case 4: s.news.push({ k: "count", seat: p.who, v: p.v!, count: h.filter(c => rankOf(c) === p.v).length }); break;
    case 5: h.push(s.deck.shift()!); if (isJoker(h[h.length - 1])) { h.pop(); s.news.push({ k: "joker", seat: p.who }); s.jokers = [{ seat: p.who, two: s.deck.splice(0, 2) }]; s.resume = s.step; s.step = "joker"; } s.task = { k: "drop", id: 5, who: p.who }; break;
    case 7: h.push(JACK); s.task = { k: "drop", id: 7, who: p.who }; break;
    case 10: s.muscle = p.who; s.news.push({ k: "muscle", seat: p.who }); break;
  }
}

export function apply(s: State, seat: number, m: Move, rng: Rng) {
  if (!Number.isInteger(seat) || seat < 0 || seat >= s.n) fail("请先坐下"); if (!m || typeof m !== "object") fail("请求格式错误"); const hand = s.hands[seat], mine = (c: unknown) => typeof c === "number" && hand.includes(c) ? c : fail("这张牌不在你手里");
  switch (m.type) {
    case "TAKE": if (s.step !== "chips") fail("现在不能拿筹码"); if (m.round !== s.round) fail("这一轮已经定了"); free(s); take(s.chips[s.round], m.id, seat, m.from); settle(s, rng); break;
    case "BACK": if (s.step !== "chips" || m.round !== s.round) fail("这一轮已经定了"); free(s); back(s.chips[s.round], seat); break;
    case "EXIT": if (s.step !== "chips" || s.round !== 4) fail("最后一轮才能拿退出筹码"); free(s); take(s.exits, m.id, seat, m.from); settle(s, rng); break;
    case "STAY": if (s.step !== "chips" || s.round !== 4) fail("这一轮已经定了"); free(s); back(s.exits, seat); break;
    case "JOKER": {
      const j = s.step === "joker" ? s.jokers.find(x => x.seat === seat) : undefined; if (!j) return fail("你没有小丑要换"); const wild = j.two.some(isJoker);
      if (m.card === null) { if (!wild) fail("要从两张里留一张"); j.two = s.deck.splice(0, 2); break; }
      if (typeof m.card !== "number" || !j.two.includes(m.card) || isJoker(m.card)) fail("要从这两张里留一张"); hand.push(m.card); s.jokers = s.jokers.filter(x => x !== j); if (s.jokers.length) break; if (s.resume) { s.step = s.resume; s.resume = null; } else go(s, rng); break;
    }
    case "PICK": {
      const v = m.v;
      if (s.step === "pass") { if (s.picks[seat] !== null) fail("已经选好了，等其他人"); mine(v); s.picks[seat] = v; if (s.picks.some(x => x === null)) break; for (let i = 0; i < s.n; i++) { s.memo[i].push({ cards: [s.picks[i]!], how: "pass" }); s.hands[i] = s.hands[i].filter(c => c !== s.picks[i]); } for (let i = 0; i < s.n; i++) s.hands[(i + 1) % s.n].push(s.picks[i]!); s.news.push({ k: "pass" }); go(s, rng); break; }
      if (s.step === "vote") { if (s.picks[seat] !== null) fail("已经投过了，等其他人"); if (!Number.isInteger(v) || v! < 0 || v! >= s.board.length) fail("挑一张公共牌"); s.picks[seat] = v; if (s.picks.some(x => x === null)) break; const c = s.board.map((_, i) => s.picks.filter(x => x === i).length), hi = Math.max(...c), at = c.flatMap((x, i) => x === hi ? [i] : []); for (const i of at) s.board[i] = stack(s); s.news = s.news.filter(x => x.k !== "swapped"); s.news.push({ k: "swapped", at }); s.jobs.unshift({ k: "trip", r: s.round }); go(s, rng); break; }
      if (s.step === "guess") { if (seat === topSeat(s)) fail("猜的是你的牌，你不能出主意"); const ok = s.asks[0] === "rank" ? v !== null && v >= 2 && v <= 14 : v !== null && v >= 1 && v <= 10; if (v !== null && (!Number.isInteger(v) || !ok)) fail("挑一个再确定"); s.picks[seat] = v; const all = s.picks.filter((_, i) => i !== topSeat(s)); if (all.every(x => x !== null && x === all[0])) judge(s, all[0]!); break; }
      fail("现在不用选"); break;
    }
    case "DEAL": {
      const d = s.step === "deal" && seat === s.dealer ? s.dealing : null; if (!d) return fail("现在不是你当荷官"); const from = d.own ? hand : d.cards, list = Array.isArray(m.cards) ? m.cards : []; if (list.length !== d.need || new Set(list).size !== d.need || list.some(c => !from.includes(c))) fail(`要挑 ${d.need} 张`);
      if (d.own) s.hands[seat] = hand.filter(c => !list.includes(c)); s.dealing = null; for (const c of list) s.board.push(stack(s, c)); s.jobs.unshift({ k: "trip", r: s.round }); go(s, rng); break;
    }
    case "PLAN": {
      const own = m.phone === true, why = whyNotPlan(s, m); if (why) fail(why); free(s); if (own ? s.phone?.seat !== seat || s.spent[seat] || !s.phone.two.includes(m.id) || [3, 6, 8, 9].includes(m.id) : s.specialist !== m.id || s.used) fail("现在请不到这位专家");
      s.plan = { id: m.id, phone: own, by: seat, who: m.who, ...(m.id === 1 ? { to: m.to } : {}), ...(m.id === 4 ? { v: m.v } : {}), ok: Array.from({ length: s.n }, (_, i) => i === seat) }; break;
    }
    case "AGREE": if (!s.plan) fail("现在没有提议"); s.plan!.ok[seat] = true; if (s.plan!.ok.every(Boolean)) doPlan(s); break;
    case "REFUSE": if (!s.plan) fail("现在没有提议"); s.plan = null; break;
    case "CARD": {
      const t = s.step === "joker" ? null : s.task; if (!t || t.who !== seat) return fail("现在不用挑牌"); mine(m.card); if (t.k === "drop" && t.id === 7 && m.card === JACK) fail("要扔的是别的手牌"); s.task = null;
      if (t.k === "show") { s.peeks.push({ seat: t.to!, from: seat, card: m.card }); s.news.push({ k: "saw", seat, to: t.to! }); } else { s.hands[seat] = hand.filter(c => c !== m.card); s.peeks = s.peeks.filter(p => p.from !== seat || p.card !== m.card); s.news.push({ k: "swap", seat, id: t.id }); } break;
    }
    case "ARM": if (s.phone?.seat !== seat || s.spent[seat]) fail("你没有能用的电话"); if (m.id !== null && (!s.phone!.two.includes(m.id) || ![3, 6, 8, 9].includes(m.id))) fail("这位专家不能预约"); s.phone!.armed = m.id; break;
    case "TOOL": {
      const t = s.tools[seat]; if (!t || t !== m.id || s.spent[seat]) fail("你没有这件工具"); const cards = m.cards ?? [];
      if (early.includes(t!)) { if (s.step !== "chips" && s.step !== "last") fail("要在亮牌以前用"); free(s); if (t === "night") { mine(cards[0]); s.news.push({ k: "night", seat, card: cards[0] }); } else { if (t === "bar") s.bar = true; else s.jam = true; s.news.push({ k: "tool", seat, id: t! }); } spend(s, seat); if (s.step === "last" && !waitingFor(s).length) next(s); break; }
      if (t === "phone") fail("电话要从专家那里用"); if (s.step !== "tool" || s.order[s.shown] !== seat) fail("轮到你亮牌的时候才能用");
      const swap = toolSwap(s, seat, m); if (typeof swap === "string") return fail(swap); s.alter[seat] = swap; s.hands[seat] = hand.map(c => swap.find(x => x[0] === c)?.[1] ?? c); s.news.push({ k: "tool", seat, id: t!, cards: swap }); spend(s, seat); s.step = "show"; break;
    }
    case "KEEP": if (s.step === "last") { s.picks[seat] = 1; if (!waitingFor(s).length) next(s); break; } if (s.step !== "tool" || s.order[s.shown] !== seat) fail("现在不用决定"); s.step = "show"; break;
    case "SHY": s.shy[seat] = m.on === true; break;
    case "READY": if (s.step === "mix") { if (s.picks[seat] !== null) fail("已经准备好了"); s.picks[seat] = 1; if (s.picks.some(x => x === null)) break; const size = s.hands.map(h => h.length), all = shuffle(s.hands.flat(), rng); s.hands.forEach((h, i) => s.memo[i].push({ cards: h, how: "mix" })); s.hands = size.map(k => all.splice(0, k)); s.news.push({ k: "mix" }); go(s, rng); break; }
      if (s.step !== "over") fail("现在不用准备"); s.picks[seat] = 1; if (!waitingFor(s).length) heist(s, rng); break;
    default: fail("没有这个操作");
  }
  s.seq++;
}
/** 时间到了，猜牌就照多数人的算 */
export function closeGuess(s: State) { if (s.step === "guess") { judge(s, crowd(s.picks)); s.seq++; } }
/** 烟雾弹、开锁器怎么改牌。不行就返回原因 */
export function toolSwap(s: Pick<State, "opts" | "n" | "board" | "open" | "edge" | "hands" | "tools">, seat: number, m: { id: ToolId; cards?: Card[]; suit?: number; d?: number }): [Card, Card][] | string {
  const hand = s.hands[seat], list = [...new Set(m.cards ?? [])]; if (!list.length || list.some(c => !hand.includes(c))) return "先挑手牌"; if (list.includes(JACK)) return "这张 J 是专家牌，改不了";
  if (m.id === "smoke") { if (list.length > 2) return "最多改两张"; if (!Number.isInteger(m.suit) || m.suit! < 0 || m.suit! > 3) return "挑一种花色"; return list.map(c => [c, cardOf(rankOf(c), m.suit!)]); }
  if (list.length !== 1) return "只能改一张"; if (m.d !== 1 && m.d !== -1) return "加 1 还是减 1"; const c = list[0], r = (rankOf(c) - 2 + m.d + 13) % 13 + 2, to = cardOf(r, suitOf(c));
  if ([...hand.filter(x => x !== c), ...stacksOf(s, seat).flat()].filter(x => rankOf(x) === r).length >= 4) return "不能凑出五张一样的"; return [[c, to]];
}

export interface View {
  n: number; me: number; opts: Opts; heist: number; wins: number; alarms: number; need: number; max: number; step: Step; round: number;
  hand: Card[] | null; counts: number[]; board: Card[][]; open: Card[][][]; edge: Card[][][]; chips: Chip[][]; exits: Chip[]; /** 停电：这几轮的筹码收走了 */ dark: number[];
  challenges: ChallengeId[]; specialist: SpecialistId | null; used: boolean; perm: ChallengeId | null; plan: Plan | null; task: Task | null; news: News[]; muscle: number | null;
  joker: Card[] | null; done: boolean[]; pick: number | null; /** 猜牌时大家选的，互相看得见 */ votes: (number | null)[]; deal: { need: number; own: boolean; cards: Card[] | null } | null; dealer: number | null; shy: boolean[];
  peeks: { from: number; card: Card }[]; memo: { cards: Card[]; how: "pass" | "mix" | "redraw" }[]; night: { seat: number; card: Card }[];
  tool: ToolId | null; spent: boolean[]; phone: { seat: number; two: SpecialistId[] | null; armed: SpecialistId | null } | null; bar: boolean; jam: boolean; locks: { yellow: boolean; orange: boolean }; vaults: number[];
  order: number[]; shown: number; keys: (number | null)[]; hands: (Card[] | null)[]; alter: Record<number, [Card, Card][]>; wrong: number[]; ask: "rank" | "cat" | null; top: number | null; missed: boolean;
  result: State["result"]; history: State["history"]; waiting: number[]; seq: number;
}
/** 发给某个座位的画面。别人的手牌、没翻的牌、偷看到的、手里的工具都不在里面。me 是 −1 就是旁观 */
export function viewFor(s: State, me: number): View {
  const over = s.step === "over" || s.step === "end", dark = has(s, 8) && !over ? [1, 2, 3].filter(r => r < s.round) : [], showing = new Set(over ? Array.from({ length: s.n }, (_, i) => i) : s.order.slice(0, s.shown)), mine = me >= 0 && me < s.n;
  return structuredClone({
    n: s.n, me: mine ? me : -1, opts: s.opts, heist: s.heist, wins: s.wins, alarms: s.alarms, need: s.need, max: s.max, step: s.step, round: s.round, hand: mine ? s.hands[me] : null, counts: s.hands.map(h => h.length), board: s.board, open: s.open, edge: s.edge,
    chips: s.chips.map((c, r) => dark.includes(r) ? c.map(x => ({ ...x, hold: null })) : c), exits: s.exits, dark, challenges: s.challenges, specialist: s.specialist, used: s.used, perm: s.perm, plan: s.plan, task: s.step === "joker" ? null : s.task, news: s.news, muscle: s.muscle,
    joker: mine && s.step === "joker" ? s.jokers.find(j => j.seat === me)?.two ?? null : null, done: s.step === "chips" ? Array(s.n).fill(false) : Array.from({ length: s.n }, (_, i) => s.picks[i] != null), pick: mine ? s.picks[me] ?? null : null, votes: s.step === "guess" ? s.picks : [],
    deal: s.dealing ? { need: s.dealing.need, own: s.dealing.own, cards: me === s.dealer ? s.dealing.own ? s.hands[me] : s.dealing.cards : null } : null, dealer: s.dealer, shy: s.shy, peeks: s.peeks.filter(p => p.seat === me).map(p => ({ from: p.from, card: p.card })), memo: mine ? s.memo[me] : [],
    night: s.news.flatMap(x => x.k === "night" && s.hands[x.seat].includes(x.card) ? [{ seat: x.seat, card: x.card }] : []), tool: mine ? s.tools[me] : null, spent: s.spent, phone: s.phone ? { seat: s.phone.seat, two: s.phone.seat === me ? s.phone.two : null, armed: s.phone.seat === me ? s.phone.armed : null } : null, bar: s.bar, jam: s.jam, locks: s.locks, vaults: s.vaults.slice(0, s.vaultAt),
    order: s.order, shown: s.shown, keys: s.keys.map((k, i) => showing.has(i) ? k : null), hands: s.hands.map((h, i) => showing.has(i) || i === me ? h : null), alter: Object.fromEntries(Object.entries(s.alter)), wrong: s.wrong, ask: s.step === "guess" ? s.asks[0] ?? null : null, top: s.order.length ? topSeat(s) : null, missed: s.missed, result: s.result, history: s.history, waiting: waitingFor(s), seq: s.seq,
  });
}
