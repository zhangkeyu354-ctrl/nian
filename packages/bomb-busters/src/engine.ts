/** 炸弹克星的规则。纯函数加一份能存盘的状态，不碰网络、不看时间。出处和裁定见 docs/bomb-busters/规则.md。 */
import { CHALLENGES, fits, GEARS, GRID68, GRID69, GRID70, mission, RED, valName, wiresOf, YEL, type ConsId, type GearId, type Mission, type Role } from "./data.ts";
export * from "./data.ts";

export const MIN = 2, MAX = 5;
/** 提示：n 就是这个数；not 不是这个数；par 单双；cnt 这一架有几根 */
export interface Tag { k: "n" | "not" | "par" | "cnt"; v: number }
export interface Wire { id: number; c: "b" | "r" | "y"; /** 排序用的数，蓝线就是它的数字 */ v: number; cut?: true; /** 挂着 X，不按大小排 */ x?: true; /** 反着放，只有别人看得见 */ flip?: true; tags: Tag[] }
/** none：手里没有这个数；red：红线排在这个数后面 */
export interface Side { k: "n" | "not" | "none" | "red"; v: number }
export interface Stand { seat: number; wires: Wire[]; side: Side[]; links: { k: "eq" | "ne"; a: number; b: number }[] }
export interface Player { stands: number[]; role: Role; used: boolean; oxy: number; cards: { v: number; up: boolean }[]; cons: ConsId | null; /** 大家都知道他手里有的数字 */ claims: number[]; heart: number }
export interface Gear { id: GearId; open: boolean; used: boolean; lock?: number; /** 盖着，没人知道是什么 */ down?: true }
export interface Marker { v: number; maybe: boolean }
export type Step = "brief" | "setup" | "turn" | "snip" | "free" | "over";
export interface Challenge { id: number; done: boolean; dead?: boolean; nums?: number[] }

export type AskKind = "hint" | "pickCut" | "pickHint" | "swap" | "token" | "place" | "stand" | "side" | "who" | "bet" | "card" | "cell" | "link" | "heart" | "cons" | "rotate" | "face";
export interface Ask { id: number; seat: number; k: AskKind; slots?: number[]; vals?: number[]; seats?: number[]; picks?: string[]; /** 说的是哪个数 */ v?: number; v2?: number; from?: number; left?: number; must?: boolean; tag?: Tag["k"] | "none" }
export interface Answer { slot?: number; val?: number; seat?: number; pick?: string }
type Op = { op: string; seat?: number; [k: string]: unknown };
export type Ev = { n: number; t: string; p: number; [k: string]: unknown };
export interface Past { seat: number; kind: "duo" | "solo" | "red" | "special"; val: number; ok: boolean; turn: number }

export interface State {
  id: number; n: number; captain: number; players: Player[]; stands: Stand[]; step: Step; ready: number[];
  dial: number; start: number; cap: number;
  gear: Gear[]; pile: GearId[]; deck: GearId[]; markers: { red: Marker[]; yellow: Marker[] }; yellows: number;
  tokens: number[]; valid: number[];
  nums: { v: number; up: boolean }[]; draw: number[]; top: number | null; end: 0 | 1; danger: number; goal: number; goalDone: boolean;
  cons: { cur: ConsId | null; deck: ConsId[]; pair: ConsId[]; extra: { at: number; c: ConsId }[]; off: number[]; dead: boolean }; weak: number; accused: boolean;
  chal: Challenge[]; nano: { pos: number; dir: 1 | -1; wires: Wire[] } | null; pool: number;
  ticks: string[]; links: number[]; coffee: number; pairDone: boolean;
  turn: number; actor: number; doer: number; need: number | null; acted: boolean; stab: boolean; next: number | null; last: number; idle: number; bet: { by: number; v: number } | null;
  swapFrom: number; ask: Ask | null; queue: Op[]; hist: Past[]; result: { win: boolean; why: string; seat?: number } | null; events: Ev[]; seq: number; askSeq: number; wireSeq: number;
}
export type With = "double" | "3" | "5" | "triple";
export type Move =
  | { type: "READY" } | { type: "ROLE"; role: Role }
  | { type: "CUT"; own: number; val: number; own2?: number; val2?: number; at: number[]; with?: With; xy?: "gear" | "role"; cards?: number[]; to?: number }
  | { type: "SOLO"; slots: number[]; val: number; fast?: boolean; cards?: number[]; to?: number }
  | { type: "RED" } | { type: "SPECIAL"; slots: number[]; red?: boolean } | { type: "PASS" } | { type: "SNIP" } | { type: "NAME"; seat: number }
  | { type: "GEAR"; id: GearId; slots?: number[]; seat?: number; seats?: number[]; val?: number; stand?: number }
  | { type: "SKILL"; slot?: number; seat?: number; val?: number } | { type: "COFFEE"; seat: number }
  | { type: "CONS" } | { type: "ACCUSE"; seat: number; cons: ConsId } | { type: "FOUL" } | { type: "TIMEUP" }
  | { type: "ANSWER"; id: number; answer: Answer };
export type Rnd = (n: number) => number;

const fail = (m: string): never => { throw Error(m); };
export const shuffle = <T>(list: T[], rnd: Rnd) => { for (let i = list.length - 1; i > 0; i--) { const j = rnd(i + 1); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const uniq = <T>(l: T[]) => [...new Set(l)];
const seq = (n: number, from = 1) => Array.from({ length: n }, (_, i) => i + from);
const is = (s: { id: number }, ...ids: number[]) => ids.includes(s.id);

// ── 看局面 ──
export const valOf = (w: Wire) => w.c === "b" ? w.v : w.c === "y" ? YEL : RED;
export const standOf = (s: State, id: number) => s.stands.findIndex(x => x.wires.some(w => w.id === id));
export const wireOf = (s: State, id: number) => { for (const x of s.stands) { const w = x.wires.find(q => q.id === id); if (w) return w; } return undefined; };
export const wiresAt = (s: State, seat: number) => s.players[seat].stands.flatMap(i => s.stands[i].wires);
export const leftAt = (s: State, seat: number) => wiresAt(s, seat).filter(w => !w.cut);
export const alive = (s: State, seat: number) => leftAt(s, seat).length > 0;
export const living = (s: State) => s.players.flatMap((_, i) => alive(s, i) ? [i] : []);
const total = (s: State, v: number) => v === YEL ? s.yellows : 4;
export const cutOf = (s: State, v: number) => s.stands.reduce((a, x) => a + x.wires.filter(w => w.cut && valOf(w) === v).length, 0);
const isBad = (s: State, w: Wire) => w.c === "r" || !!s.danger && w.v === s.danger && w.c === "b";
const ordered = (s: State, from: number) => seq(s.n, 0).map(i => (from + i) % s.n);
const noInfo = (s: State) => s.id === 58;
/** 这个人现在要守哪条约束 */
export function ruleOf(s: State, seat: number): ConsId | null {
  if (is(s, 32, 37, 57)) return s.cons.cur;
  if (is(s, 31, 61)) return s.cons.off.includes(seat) ? null : s.players[seat].cons;
  if (is(s, 34)) return !s.cons.dead && s.weak === seat ? s.players[seat].cons : null;
  return null;
}
const allows = (c: ConsId | null, v: number) => c === "A" ? v % 2 === 0 : c === "B" ? v % 2 === 1 : c === "C" ? v <= 6 : c === "D" ? v >= 7 && v <= 12 : c === "E" ? v >= 4 && v <= 9 : c === "F" ? v < 4 || v > 9 : true;
const CONS_WHY: Partial<Record<ConsId, string>> = { A: "约束：只能剪双数", B: "约束：只能剪单数", C: "约束：只能剪 1 到 6", D: "约束：只能剪 7 到 12", E: "约束：只能剪 4 到 9", F: "约束：不能剪 4 到 9" };
const breath = (s: State, v: number) => s.id === 44 ? Math.ceil(v / 4) : v;
/** 用两张亮着的数字牌凑出 v 的所有办法 */
export const sums = (nums: State["nums"], v: number) => { const up = nums.filter(c => c.up).map(c => c.v), out: [number, number][] = []; for (const a of up) for (const b of up) if (a > b && (a + b === v || a - b === v)) out.push([a, b]); return out; };
export const reach69 = (ticks: string[]) => GRID69.map((row, r) => row.findIndex((_, c) => !ticks.includes(r + ":" + c)));
export const open70 = (s: Pick<State, "links" | "ticks">, v: number) => s.links.flatMap(i => GRID70[i].cells.flatMap((c, j) => c === v && !s.ticks.includes(i + ":" + j) ? [i + ":" + j] : []));
/** 纳诺脚下和面前的数字 */
export const path59 = (s: { nums: State["nums"]; nano: { pos: number; dir: 1 | -1 } | null }) => { const { pos, dir } = s.nano!; return s.nums.flatMap((c, i) => c.up && (i - pos) * dir >= 0 ? [c.v] : []); };

/** 这个数字现在能不能剪；能剪返回 null，不能剪返回原因 */
export function blockVal(s: State, seat: number, v: number, four = false): string | null {
  if (v === RED || v === s.danger) return "红线不能剪";
  if (s.need !== null && v !== s.need) return `这回合只能剪 ${s.need}`;
  if (v === YEL && is(s, 41, 48)) return "黄线要用这关的特别动作剪";
  if (is(s, 9, 16)) { const i = s.nums.findIndex(c => c.v === v); if (i > 0) for (const c of s.nums.slice(0, i)) if (cutOf(s, c.v) < (s.id === 9 ? 2 : 4)) return `要先剪${s.id === 9 ? "两根" : "完"} ${c.v}`; }
  if (s.id === 36 && s.nums.some(c => c.v === v)) { const at = s.end === 0 ? s.nums[0] : s.nums[s.nums.length - 1]; if (at.v !== v) return `箭头指着 ${at.v}，要先剪它`; }
  if (is(s, 23, 39) && !s.goalDone && v === s.goal) return `${v} 要用特别动作，四根一次剪`;
  if (s.id === 46 && v === 7) return "7 要留到最后一次剪完";
  if (s.id === 26 && !s.nums.some(c => c.v === v && c.up)) return `数字牌 ${v} 已经翻过去了`;
  if (s.id === 47 && !sums(s.nums, v).length) return `剩下的数字牌凑不出 ${v}`;
  if (s.id === 59 && !path59(s).includes(v)) return cutOf(s, v) >= 4 ? `${v} 剪完了` : `纳诺往前走不到 ${v}`;
  if (s.id === 65 && !s.players[seat].cards.some(c => c.up && c.v === v)) return `你面前没有数字牌 ${v}`;
  if (s.id === 44 && s.pool < breath(s, v)) return "氧气不够";
  if (is(s, 49, 63) && s.players[seat].oxy < v) return `氧气不够，剪 ${v} 要 ${v} 瓶`;
  if (s.id === 69 && !reach69(s.ticks).some((c, r) => c >= 0 && GRID69[r][c] === v)) return `${valName(v)}还没轮到`;
  if (s.id === 70 && open70(s, v).length < (four ? 2 : 1)) return four ? `要两个 ${valName(v)} 都连上` : `${valName(v)}还没连上`;
  const c = ruleOf(s, seat); if (!allows(c, v)) return CONS_WHY[c!]!;
  return null;
}
const hinted = (w: Wire) => w.tags.length > 0;
/** 自己这根线能不能拿来剪 */
export function blockOwn(s: State, seat: number, w: Wire): string | null {
  if (w.cut) return "剪过了"; if (s.id === 35 && w.x && cutOf(s, YEL) < s.yellows) return "黄线全部剪完，才能剪带 X 的线";
  if (ruleOf(s, seat) === "H" && hinted(w)) return "约束：有提示的线不能剪";
  return w.flip ? null : blockVal(s, seat, valOf(w));
}
/** 队友这根线能不能指 */
export function blockAt(s: State, seat: number, id: number): string | null {
  const i = standOf(s, id); if (i < 0) return "没有这根线"; const x = s.stands[i], w = x.wires.find(q => q.id === id)!, up = x.wires.filter(q => !q.cut), c = ruleOf(s, seat);
  if (w.cut) return "这根剪过了"; if (x.seat === seat) return "要指队友的线";
  if (s.id === 35 && w.x && cutOf(s, YEL) < s.yellows) return "黄线全部剪完，才能剪带 X 的线";
  if (s.id === 38 && w.flip) return "这根只有队长自己能剪";
  if (s.id === 71 && s.players[x.seat].heart !== i) return "只能剪放着心的那一架";
  if (c === "H" && hinted(w)) return "约束：有提示的线不能剪"; if (c === "I" && up[up.length - 1] === w) return "约束：不能剪最右边那根"; if (c === "J" && up[0] === w) return "约束：不能剪最左边那根";
  return null;
}
const targets = (s: State, seat: number) => s.stands.flatMap(x => x.seat === seat ? [] : x.wires.filter(w => !w.cut && !blockAt(s, seat, w.id)));
export interface Solo { val: number; slots: number[]; why: string | null; guess?: true }
/** 能一个人剪完的数字。带反着的线时只是猜。 */
export function solos(s: State, seat: number): Solo[] {
  const mine = leftAt(s, seat), known = mine.filter(w => !w.flip && !isBad(s, w)), flips = mine.filter(w => w.flip), out: Solo[] = [], k = ruleOf(s, seat) === "K" ? "约束：不许独剪" : null;
  const add = (val: number, list: Wire[], guess: boolean) => { const bad = list.map(w => w.flip ? null : blockOwn(s, seat, w)).find(Boolean); out.push({ val, slots: list.map(w => w.id), why: k ?? blockVal(s, seat, val, list.length === 4) ?? bad ?? null, ...(guess ? { guess: true as const } : {}) }); };
  for (const val of seq(YEL)) {
    const own = known.filter(w => valOf(w) === val), rest = total(s, val) - cutOf(s, val); if (rest !== 2 && rest !== 4) continue;
    if (own.length === rest) add(val, own, false);
    else if (flips.length && (val !== YEL || s.yellows)) for (const extra of subsets(flips, rest - own.length)) add(val, [...own, ...extra], true);
  }
  return out;
}
const subsets = <T>(l: T[], k: number): T[][] => k <= 0 || k > l.length ? [] : k === l.length ? [l] : k === 1 ? l.map(x => [x]) : [];
export const fastOf = (s: State, seat: number) => { const out: Solo[] = []; for (const val of seq(12)) { const own = leftAt(s, seat).filter(w => !w.flip && !isBad(s, w) && valOf(w) === val && !blockOwn(s, seat, w)); if (own.length >= 2) out.push({ val, slots: own.map(w => w.id), why: ruleOf(s, seat) === "K" ? "约束：不许独剪" : blockVal(s, seat, val) }); } return out; };
/** 能不能亮红线：看得见的都是红线。有反着的线就只是猜。 */
export function mayRed(s: State, seat: number) { if (s.id === 13) return false; const mine = leftAt(s, seat), seen = mine.filter(w => !w.flip); return mine.length > 0 && seen.every(w => isBad(s, w)); }
export interface Special { k: "red3" | "four" | "yellow1" | "yellow3" | "sevens" | "red1"; count: number; val?: number; must?: boolean }
/** 这关现在能做的特别动作 */
export function specials(s: State, seat: number): Special[] {
  const out: Special[] = [], mine = leftAt(s, seat), up = (v: number) => s.stands.reduce((a, x) => a + x.wires.filter(w => !w.cut && valOf(w) === v).length, 0);
  if (s.id === 13 && up(RED) === 3) out.push({ k: "red3", count: 3, must: mine.length > 0 && mine.every(w => w.c === "r") });
  if (is(s, 23, 39) && !s.goalDone) out.push({ k: "four", count: 4, val: s.goal, must: mine.length > 0 && mine.every(w => valOf(w) === s.goal || w.c === "r") });
  if (s.id === 48 && up(YEL) === 3) out.push({ k: "yellow3", count: 3, must: mine.length > 0 && mine.every(w => w.c !== "b") });
  if (s.id === 41 && s.stands.some(x => x.seat !== seat && x.wires.some(w => w.c === "y" && !w.cut))) out.push({ k: "yellow1", count: 1 });
  if (s.id === 46 && mine.length > 0 && mine.every(w => valOf(w) === 7)) out.push({ k: "sevens", count: 4, val: 7, must: true });
  if (s.chal.some(c => c.id === 1 && !c.done)) out.push({ k: "red1", count: 1 });
  return out;
}
const canDuo = (s: State, seat: number) => { const t = targets(s, seat); return t.length > 0 && leftAt(s, seat).some(w => w.flip || !isBad(s, w) && !blockOwn(s, seat, w)); };
/** 除了赌一把的指认红线，还有没有正经事能做 */
const canAct = (s: State, seat: number) => canDuo(s, seat) || solos(s, seat).some(x => !x.why) || mayRed(s, seat) || specials(s, seat).some(x => x.k !== "red1") || usable(s, seat, "9-9") === null && fastOf(s, seat).some(x => !x.why);
export type Stuck = "free" | "dial" | "dial2" | "boom";
export function stuckOf(s: State, seat: number): Stuck | null {
  if (canAct(s, seat)) return null;
  if (is(s, 9, 16, 36)) return "boom"; if (s.id === 34 && s.weak === seat && !s.cons.dead) return "dial2";
  if (is(s, 38, 44, 47, 49, 59, 63, 65, 69, 70)) return "dial"; return "free";
}
/** 自己不想剪，跳过要付代价的几关 */
export const mayPass = (s: State) => is(s, 44, 47, 49);

const GEAR_OFF: Partial<Record<number, (s: State, seat: number) => string | null>> = {
  17: (s, i) => i === s.captain ? "假情报员不能用装备" : null, 28: (s, i) => i === s.captain ? "马大哈队长不能用装备" : null,
};
/** 桌上这件装备，这个人现在能不能用 */
export function usable(s: State, seat: number, id: GearId): string | null {
  const g = s.gear.find(x => x.id === id); if (!g || g.down) return "还没翻开"; if (g.used) return "用过了"; if (!g.open) return "还没解锁"; if (s.step === "over") return "已经结束了";
  if (GEARS[id].when === "now") return "解锁时自动生效"; if (seat < 0) return "旁观的人不能用"; const off = GEAR_OFF[s.id]?.(s, seat); if (off) return off;
  if (s.id === 14 && seat === s.captain && id === "9") return "新人不能用稳定器"; const c = ruleOf(s, seat); if (c === "G") return "约束：不能用装备"; if (c === "H" && id === "4") return "约束：不能用便利贴";
  if (s.ask || !["turn", "free", "snip"].includes(s.step)) return "等这一步做完";
  if (GEARS[id].when !== "any" && !myTurn(s, seat)) return "轮到你时才能用"; if (id === "9" && s.stab) return "已经打开了"; if (id === "11" && living(s).length < 2) return "只剩你一个人了";
  if (id === "6" && s.dial >= (s.id === 68 ? s.start : s.cap)) return s.id === 68 ? "已经在起点，再退就炸了" : "引爆盘已经退到底了";
  if (id === "7" && !s.players.some(p => p.used)) return "还没人用过随身装备"; if ((id === "2" || id === "11-11") && !s.stands.some(x => x.seat !== seat && x.wires.some(w => !w.cut && free(w)))) return "没有能换的线";
  if (id === "2" && !leftAt(s, seat).some(free)) return "你没有能换的线"; if (id === "9-9" && !fastOf(s, seat).some(x => !x.why)) return "你手里没有能剪的一对";
  if (id === "3" || id === "5") return detectorWhy(s, seat, id === "5" ? 1 : 2);
  if (id === "10") { if (!canDuo(s, seat)) return "现在没有能剪的"; if (id === "10" && pairVals(s, seat).length < 2) return "你手里要有两种能剪的线"; }
  if (id === "1" || id === "12") { if (!pairsFor(s, seat, id === "12").length) return id === "12" ? "你没有挨着的两根一样的线" : "你没有挨着的两根不一样的线"; }
  if (id === "4" && !postable(s, seat).length) return "没有能放提示的蓝线"; if (id === "2-2" && !loners(s, seat).length) return "你没有单独一根的数字";
  return null;
}
const free = (w: Wire) => !w.x && !w.flip;
export const pairVals = (s: State, seat: number) => uniq(leftAt(s, seat).filter(w => !w.flip && !isBad(s, w) && !blockOwn(s, seat, w)).map(valOf));
/** 自己架上相邻、能挂等号或不等号的线 */
export function pairsFor(s: State, seat: number, eq: boolean): [number, number][] {
  return s.players[seat].stands.flatMap(i => { const l = s.stands[i].wires; return l.slice(1).flatMap((b, j): [number, number][] => { const a = l[j]; if (a.cut && b.cut || !free(a) || !free(b) || (valOf(a) === valOf(b)) !== eq || s.stands[i].links.some(k => k.a === a.id && k.b === b.id)) return []; return [[a.id, b.id]]; }); });
}
export const postable = (s: State, seat: number) => s.players[seat].stands.flatMap(i => s.stands[i].wires.filter(w => w.c === "b" && free(w) && w.v !== s.danger && !w.tags.some(t => t.k !== "not") && (!w.cut || is(s, 24, 40)) && (!is(s, 24, 40) || countOn(s.stands[i], w.v) <= 3)).map(w => w.id));
export const loners = (s: State, seat: number) => s.players[seat].stands.flatMap(i => s.stands[i].wires.filter(w => w.c === "b" && free(w) && countOn(s.stands[i], w.v) === 1 && !w.tags.some(t => t.k === "cnt")).map(w => w.id));
const countOn = (x: Stand, v: number) => x.wires.filter(w => valOf(w) === v && !w.flip).length;
/** 探测器只能报自己可剪、正面朝自己的 1–12；目标必须在队友同一架。
 * 只看公开的可指位置，不以隐藏线的数字/颜色判断是否会命中。
 */
function detectorWhy(s: State, seat: number, minTargets: number): string | null {
  if (!leftAt(s, seat).some(w => w.c === "b" && !w.flip && !isBad(s, w) && !blockOwn(s, seat, w))) return "探测器只能报自己可剪的 1～12，不能报黄线";
  const rack = s.stands.some(x => x.seat !== seat && x.wires.filter(w => free(w) && !blockAt(s, seat, w.id)).length >= minTargets);
  return rack ? null : minTargets === 1 ? "队友没有可探测的线" : "队友同一架上至少要有两根可探测的线";
}
/** 随身装备现在能不能用 */
export function skillWhy(s: State, seat: number): string | null {
  const p = s.players[seat]; if (!p) return "旁观的人不能用"; if (s.id === 27) return "这关没有随身装备"; if (s.id === 28 && seat === s.captain) return "马大哈队长没带工具"; if (s.id === 34 && !s.cons.dead) return "找出短板之前不能用";
  if (s.id === 34 && s.weak === -2) return "身份已经作废"; if (p.used && s.id !== 58) return "用过了"; if (ruleOf(s, seat) === "G") return "约束：不能用装备"; if (s.ask || !["turn", "free", "snip"].includes(s.step)) return "等这一步做完";
  if (p.role === "radar") return null; if (p.role === "walkie") return !leftAt(s, seat).some(free) || !s.stands.some(x => x.seat !== seat && x.wires.some(w => !w.cut && free(w))) ? "没有能换的线" : null;
  if (!myTurn(s, seat)) return "轮到你时才能用"; if (p.role === "double" || p.role === "triple") return detectorWhy(s, seat, 2); if (!canDuo(s, seat)) return "现在没有能剪的"; if (p.role === "xy" && pairVals(s, seat).length < 2) return "你手里要有两种能剪的线"; return null;
}
/** 限时关里谁都能动手，只是不能连着来 */
export const eligible = (s: State, seat: number) => alive(s, seat) && (seat !== s.last || living(s).length < 3);
export const myTurn = (s: State, seat: number) => seat >= 0 && !s.ask && (s.step === "turn" ? s.doer === seat && !s.acted : s.step === "free" && eligible(s, seat));

// ── 记事 ──
function ev(s: State, t: string, p: number, more: Record<string, unknown> = {}) { s.events.push({ n: ++s.seq, t, p, ...more }); if (s.events.length > 140) s.events.splice(0, s.events.length - 140); }
const spot = (s: State, id: number) => { const stand = standOf(s, id); return { stand, at: s.stands[stand]?.wires.findIndex(w => w.id === id) ?? -1, id }; };

// ── 开局 ──
export interface Opts { mission: number; captain: number; years?: number | null }
function gearPool(x: Mission) {
  const l: GearId[] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
  if (x.id >= 9 && (x.yellow[0] || x.id === 41)) l.push("Y"); if (x.id >= 55 && x.id <= 65) l.push("2-2", "3-3", "9-9", "10-10", "11-11");
  return l.filter(g => !x.ban?.includes(g));
}
export function setup(n: number, o: Opts, rnd: Rnd): State {
  const x = mission(o.mission); if (!fits(x, n)) fail(x.min ? `「${x.name}」至少要 ${x.min} 个人` : `「${x.name}」只能两个人玩`);
  const lead = [14, 17].includes(x.id) ? rnd(n) : o.captain % n, W = wiresOf(x, n);
  const s: State = {
    id: x.id, n, captain: lead, players: [], stands: [], step: "brief", ready: [], dial: x.dial === "low" ? 1 : x.dial === "high" ? n + 1 : n, start: n, cap: x.dial === "high" ? 6 : 5, gear: [], pile: shuffle(gearPool(x), rnd), deck: [],
    markers: { red: [], yellow: [] }, yellows: W.yellow[0], tokens: [0, ...seq(12).map(() => 2), 2], valid: [], nums: [], draw: [], top: null, end: 0, danger: 0, goal: 0, goalDone: false,
    cons: { cur: null, deck: [], pair: [], extra: [], off: [], dead: false }, weak: -1, accused: false, chal: [], nano: null, pool: 0, ticks: [], links: [], coffee: x.id === 69 ? 1 : 0, pairDone: false,
    turn: 0, actor: lead, doer: lead, need: null, acted: false, stab: false, next: null, last: -1, idle: 0, bet: null, swapFrom: -1, ask: null, queue: [], hist: [], result: null, events: [], seq: 0, askSeq: 0, wireSeq: 0,
  };
  for (let i = 0; i < n; i++) { const count = n === 2 || n === 3 && i === lead ? 2 : 1; s.players.push({ stands: [], role: "double", used: false, oxy: 0, cards: [], cons: null, claims: [], heart: -1 }); for (let k = 0; k < count; k++) s.players[i].stands.push(-1); }
  for (const i of ordered(s, lead)) s.players[i].stands = s.players[i].stands.map(() => s.stands.push({ seat: i, wires: [], side: [], links: [] }) - 1);
  dealWires(s, x, W, rnd);
  const deal = (k: number) => { for (let i = 0; i < k && s.pile.length; i++) s.gear.push({ id: s.pile.shift()!, open: false, used: false }); };
  if (x.gear === "radar") s.gear = [{ id: "8", open: true, used: false }]; else if (x.gear === "deck") s.deck = s.pile.splice(0, 7);
  else if (x.gear === "hidden") { deal(n); s.gear.forEach(g => { g.down = true; }); }
  else if (x.id === 71) { const y = o.years ?? 0, digits = y > 0 ? uniq(String(y).split("").map(Number)) : []; for (const d of digits.filter(d => d > 0)) { const at = s.pile.indexOf(String(d) as GearId); if (at >= 0) s.gear.push({ id: s.pile.splice(at, 1)[0], open: false, used: false }); } deal(y > 0 ? String(y).length - s.gear.length : 1); }
  else if (x.gear !== "none") deal(n);
  dealExtras(s, x, rnd);
  ev(s, "deal", lead, { id: x.id }); return s;
}
function dealWires(s: State, x: Mission, W: ReturnType<typeof wiresOf>, rnd: Rnd) {
  const make = (c: Wire["c"], v: number): Wire => ({ id: 0, c, v, tags: [] }), top = x.blueTo ?? 12, blue = seq(top).flatMap(v => [v, v, v, v].map(() => make("b", v)));
  const pick = (c: "r" | "y", [use, from]: [number, number]) => {
    const step = c === "r" ? .5 : .1, all = x.id === 46 && c === "y" ? [5, 6, 7, 8] : shuffle(seq(top - 1), rnd).slice(0, from), list = all.map(v => +(v + step).toFixed(1)).sort((a, b) => a - b);
    s.markers[c === "r" ? "red" : "yellow"] = list.map(v => ({ v, maybe: use < from })); return shuffle([...list], rnd).slice(0, use).map(v => make(c, v));
  };
  const red = pick("r", W.red), yellow = pick("y", W.yellow), seats = ordered(s, s.captain), S = s.stands, put = (i: number, w: Wire) => { S[i].wires.push(w); };
  const oneEach = (list: Wire[], to: number[]) => list.forEach((w, i) => put(to[i], w)), any = (i: number) => s.players[i].stands[rnd(s.players[i].stands.length)];
  let rest = [...blue];
  if (x.id === 13 || x.id === 48) { const l = shuffle(x.id === 13 ? red : yellow, rnd), c = s.players[s.captain].stands; oneEach(l, s.n === 2 ? [c[0], c[1], any(seats[1])] : seats.slice(0, 3).map(any)); rest.push(...(x.id === 13 ? yellow : red)); }
  else if (x.id === 41) { oneEach(shuffle(yellow, rnd), (s.n === 5 ? seats.slice(1) : seats).map(any)); rest.push(...red); }
  else if (x.id === 71) { oneEach(shuffle(yellow, rnd), S.map((_, i) => i)); rest.push(...red); }
  else if (x.id === 67) S.forEach((_, i) => { put(i, red[i * 2]); put(i, red[i * 2 + 1]); });
  else if (x.id === 35) { shuffle(rest, rnd); S.forEach((_, i) => put(i, { ...rest.pop()!, x: true })); rest.push(...red, ...yellow); }
  else rest.push(...red, ...yellow);
  shuffle(rest, rnd);
  if (x.id === 43) s.nano = { pos: 1, dir: 1, wires: rest.splice(0, s.n === 2 ? 5 : s.n === 5 ? 3 : 4) };
  // 从队长起一架一根地发；单独发过线的架子先等别人追平
  for (let i = 0; rest.length;) { const low = Math.min(...S.map(a => a.wires.length)); if (S[i].wires.length === low) put(i, rest.pop()!); i = (i + 1) % S.length; }
  if (x.id === 20) S.forEach(a => { a.wires[a.wires.length - 1].x = true; });
  const ids = shuffle(seq(S.reduce((a, b) => a + b.wires.length, 0) + (s.nano?.wires.length ?? 0)), rnd); s.wireSeq = ids.length;
  for (const w of [...S.flatMap(a => a.wires), ...(s.nano?.wires ?? [])]) w.id = ids.pop()!;
  S.forEach(sortStand);
  const flip = (list: Wire[]) => list[rnd(list.length)], end = (i: number, w: Wire, left = false) => { const l = S[i].wires; l.splice(l.indexOf(w), 1); w.flip = true; if (left) l.unshift(w); else l.push(w); };
  if (is(x, 38, 56)) for (const i of x.id === 38 ? [s.captain] : seats) { const at = any(i); end(at, flip(S[at].wires)); }
  if (x.id === 64) for (const i of seats) {
    const own = s.players[i].stands, all = own.flatMap(a => S[a].wires), a = flip(all), b = flip(all.filter(w => w !== a)), [lo, hi] = [a, b].sort((p, q) => p.v - q.v);
    for (const w of [lo, hi]) { const at = own.find(k => S[k].wires.includes(w))!; S[at].wires.splice(S[at].wires.indexOf(w), 1); w.flip = true; } S[own[0]].wires.unshift(lo); S[own[own.length - 1]].wires.push(hi);
  }
  if (x.id === 67) S.forEach(a => { a.side = a.wires.filter(w => w.c === "r").map(w => ({ k: "red" as const, v: Math.floor(w.v) })); a.side.forEach(t => { s.tokens[t.v] = Math.max(0, s.tokens[t.v] - 1); }); });
}
const sortStand = (x: Stand) => { const fix = x.wires.filter(w => w.x || w.flip); x.wires = [...x.wires.filter(w => !w.x && !w.flip).sort((a, b) => a.v - b.v), ...fix]; };
function dealExtras(s: State, x: Mission, rnd: Rnd) {
  const nums = (k = 12) => shuffle(seq(12), rnd).slice(0, k), up = (l: number[]) => l.map(v => ({ v, up: true })), cons = (l: string) => shuffle(l.split("") as ConsId[], rnd), seats = ordered(s, s.captain);
  if (is(x, 9, 16)) s.nums = up(nums(3)); if (x.id === 36) s.nums = up(nums(5)); if (x.id === 62) s.nums = up(nums(s.n).sort((a, b) => a - b)); if (is(x, 26, 47)) s.nums = up(seq(12));
  if (x.id === 11) {
    // 和红线同号的装备永远解锁不了：换一件，工具箱夹层也不会再抽到它
    s.danger = nums(1)[0]; const dead = String(s.danger); s.pile = s.pile.filter(g => g !== dead); s.gear = s.gear.map(g => g.id === dead ? { ...g, id: s.pile.shift()! } : g);
  }
  if (x.id === 12) { const l = nums(); s.gear.forEach(g => { g.lock = l.pop()!; }); }
  if (x.id === 23) s.goal = nums(1)[0]; if (x.id === 39) { const l = nums(); s.goal = l.pop()!; s.draw = l.slice(0, 8); }
  if (is(x, 15, 18, 45, 51)) s.draw = nums(); if (x.id === 15) s.top = s.draw.pop()!;
  if (x.id === 29) { s.draw = nums(); const right = (s.captain + s.n - 1) % s.n; for (const i of seats) s.players[i].cards = s.draw.splice(0, i === right ? 3 : 2).map(v => ({ v, up: true })); }
  if (is(x, 32, 37)) { s.cons.deck = cons("ABCDEFGHIJKL"); s.cons.cur = s.cons.deck.pop()!; } if (x.id === 57) s.cons.pair = cons("ABCDEFGHIJKL");
  if (x.id === 31) s.cons.deck = "ABCDE".split("") as ConsId[];
  if (x.id === 34) { const l = cons("ABCDE"); for (const p of s.players) p.cons = l.pop()!; s.weak = rnd(s.n); }
  if (x.id === 61) { const l = cons("ABCDE"); for (const p of s.players) p.cons = l.pop()!; s.cons.extra = s.n === 2 ? [{ at: s.captain, c: l.pop()! }, { at: (s.captain + 1) % 2, c: l.pop()! }] : s.n === 3 ? [{ at: s.captain, c: l.pop()! }] : []; s.cons.deck = cons("FGHIJKL"); }
  if (is(x, 55, 60)) s.chal = shuffle(seq(10), rnd).slice(0, s.n).sort((a, b) => a - b).map(id => ({ id, done: false, ...(id === 8 ? { nums: nums(2).sort((a, b) => a - b) } : {}) }));
  if (x.id === 53) s.nano = { pos: 0, dir: 1, wires: [] };
  if (x.id === 59) { s.nums = up(nums()); const pos = s.nums.findIndex(c => c.v === 7); s.nano = { pos, dir: pos < 6 ? 1 : -1, wires: [] }; }
  if (x.id === 44) s.pool = 2 * s.n; if (x.id === 49) s.players.forEach(p => { p.oxy = 9 - s.n; }); if (x.id === 63) s.players[s.captain].oxy = [14, 18, 24, 30][s.n - 2];
  if (x.id === 65) { const l = nums(); for (let i = 0; l.length; i++) s.players[seats[i % s.n]].cards.push({ v: l.pop()!, up: true }); s.players.forEach(p => p.cards.sort((a, b) => a.v - b.v)); }
}
/** 开局放提示之前要依次做的事 */
function opening(s: State) {
  const seats = ordered(s, s.captain), x = mission(s.id), q: Op[] = [], quiet = s.n === 2 && x.two?.quietCaptain;
  if (s.id === 31) for (const i of seats) q.push({ op: "chooseCons", seat: i }); if (s.id === 71) for (const i of seats) q.push({ op: "heart", seat: i, first: true });
  if (x.hint !== "none") for (const i of seats) {
    if (quiet && i === s.captain) continue;
    if (x.hint === "random" || s.id === 43 && s.n === 2 && i === s.captain) q.push({ op: "randomHint", seat: i });
    else if (x.hint === "absent") { for (const k of s.players[i].stands.length === 2 ? [0, 1] : [0, 0]) q.push({ op: "hint", seat: i, tag: "none", at: k }); }
    else if (s.id === 17 ? i === s.captain : x.hint === "fake") { for (let k = 0; k < 2; k++) q.push({ op: "hint", seat: i, tag: "not", left: 1 - k }); }
    else q.push({ op: "hint", seat: i, tag: x.hint === "parity" ? "par" : x.hint === "count" ? "cnt" : "n" });
  }
  if (s.id === 36) q.push({ op: "sideAsk", seat: s.captain }); if (s.id === 70) for (let k = 0; k < 3; k++) q.push({ op: "link", seat: seats[k % s.n] });
  q.push({ op: "begin", seat: s.captain }); s.queue = q; s.step = "setup";
}

// ── 提示 ──
const use = (s: State, v: number) => { if (s.tokens[v] <= 0) return false; s.tokens[v]--; return true; };
const back = (s: State, w: Wire) => { for (const t of w.tags) if (t.k === "n" || t.k === "not") s.tokens[t.v]++; };
/** 在这根线前面放一个真实的提示（或按这关的写法） */
function mark(s: State, id: number, seat: number, why: "setup" | "miss" | "gear", said?: number) {
  const i = standOf(s, id), x = s.stands[i], w = wireOf(s, id)!, v = valOf(w), at = spot(s, id), full = { ...at, why };
  if (noInfo(s)) return; if (w.tags.some(t => t.k === "n" && t.v === v)) return;
  const put = (t: Tag) => { if (!w.tags.some(q => q.k === t.k && q.v === t.v)) w.tags.push(t); ev(s, "hint", seat, { ...full, tag: t }); }, say = (t: Tag) => ev(s, "hint", seat, { ...full, tag: t, said: true });
  if (is(s, 21, 33) && v <= 12) return put({ k: "par", v: v % 2 }); if (is(s, 24, 40) && v <= 12) { const c = countOn(x, v), t: Tag = { k: "cnt", v: c }; return c <= 3 ? put(t) : say(t); }
  const lie = said !== undefined && (s.id === 52 || s.id === 17 && x.seat === s.captain), t: Tag = lie ? { k: "not", v: said } : { k: "n", v };
  if (lie && w.tags.some(q => q.k === "not" && q.v === said)) return;
  if (s.id === 50) { if (use(s, v)) x.side.push({ k: "n", v }); return say(t); }
  if (use(s, t.v)) put(t); else say(t);
}
const aside = (s: State, stand: number, t: Side, seat: number) => { s.stands[stand].side.push(t); ev(s, "aside", seat, { stand, tag: t }); };

// ── 引爆盘和结局 ──
function boom(s: State, why: string, seat = -1, more: Record<string, unknown> = {}) { if (s.step === "over") return; s.step = "over"; s.result = { win: false, why, ...(seat >= 0 ? { seat } : {}) }; s.ask = null; s.queue = []; ev(s, "boom", seat, { why, ...more }); }
function dial(s: State, d: number, why: string, seat: number) {
  if (s.step === "over" || !d) return; if (s.nano && s.id === 53) return nanoStep(s, -d * 2, seat);
  if (d > 0) { if (s.id === 68 && s.dial + d > s.start) { s.dial += d; ev(s, "dial", seat, { d, left: s.dial, why }); return boom(s, "back", seat); } const to = Math.min(s.cap, s.dial + d); if (to === s.dial) return; s.dial = to; }
  else s.dial = Math.max(0, s.dial + d);
  ev(s, "dial", seat, { d, left: s.dial, why }); if (s.dial <= 0) boom(s, "dial", seat);
}
function nanoStep(s: State, d: number, seat: number) { const n = s.nano!; n.pos = Math.max(0, Math.min(12, n.pos + d)); ev(s, "nano", seat, { pos: n.pos, d }); if (n.pos >= 12) boom(s, "nano", seat); }
function checkWin(s: State) { if (s.step === "over" || living(s).length || s.id === 43 && s.nano!.wires.length) return false; s.step = "over"; s.ask = null; s.queue = []; s.result = { win: true, why: "win" }; ev(s, "win", -1); return true; }

// ── 剪 ──
/** 把这些线剪掉，记下它带来的变化。后面要问人的事排进队列。 */
function snip(s: State, ids: number[], seat: number, kind: string, val: number, more: Record<string, unknown> = {}) {
  const list = ids.map(id => ({ ...spot(s, id), w: wireOf(s, id)! }));
  for (const { w } of list) { w.cut = true; back(s, w); w.tags = w.tags.filter(t => t.k === "cnt"); }
  for (const i of uniq(list.map(x => s.stands[x.stand].seat))) { const p = s.players[i], n = leftAt(s, i).filter(w => valOf(w) === val).length; if (!n) p.claims = p.claims.filter(c => c !== val); else if (p.claims.length) { const at = p.claims.indexOf(val); if (at >= 0) p.claims.splice(at, 1); } }
  ev(s, "cut", seat, { kind, val, wires: list.map(({ w, stand, at, id }) => ({ id, stand, at, c: w.c, v: w.v })), ...more });
  for (const v of uniq(list.map(x => valOf(x.w)))) if (v <= 12 && cutOf(s, v) === 4 && !s.valid.includes(v)) { s.valid.push(v); ev(s, "valid", seat, { v }); onValid(s, v, seat); }
  if (val === YEL && !s.pairDone && !is(s, 41, 48)) { s.pairDone = true; if (is(s, 22, 27)) s.queue.push({ op: "gifts" }); }
  gearCheck(s, seat); emptied(s, seat); challenges(s, seat);
}
function onValid(s: State, v: number, seat: number) {
  const drop = (l: number[]) => { const i = l.indexOf(v); if (i >= 0) l.splice(i, 1); };
  if (is(s, 18, 45, 51, 29)) drop(s.draw); if (s.id === 29) { s.players.forEach(p => { p.cards = p.cards.filter(c => c.v !== v); }); refill29(s); }
  if (s.id === 26 || s.id === 59) { const c = s.nums.find(q => q.v === v); if (c) c.up = false; if (s.id === 26) s.nums = s.nums.filter(q => q.v !== v); }
  if (s.id === 65) s.players.forEach(p => p.cards.forEach(c => { if (c.v === v) c.up = false; }));
  if (s.id === 62 && s.nums.some(c => c.v === v && c.up)) { s.nums.find(c => c.v === v)!.up = false; dial(s, 1, "goal", seat); }
  if (s.id === 57) { s.cons.cur = s.cons.pair[v - 1]; ev(s, "cons", seat, { c: s.cons.cur, v }); } if (s.id === 37) nextCons(s, seat);
  if (s.id === 15 && v === s.top) { const g = s.gear.find(q => q.down); if (g) { delete g.down; g.open = true; ev(s, "open", seat, { id: g.id, fresh: true }); } nextTop(s); }
}
function nextTop(s: State) { s.top = null; while (s.draw.length) { const v = s.draw.pop()!; if (cutOf(s, v) >= 4) continue; s.top = v; break; } if (!s.gear.some(g => g.down)) s.top = null; ev(s, "top", -1, { v: s.top }); }
function nextCons(s: State, seat: number) { s.cons.cur = s.cons.deck.pop() ?? null; ev(s, "cons", seat, { c: s.cons.cur }); }
function refill29(s: State) {
  const open = seq(12).filter(v => cutOf(s, v) < 4); if (open.length <= 1) { s.players.forEach(p => { p.cards = []; }); s.draw = []; return; }
  s.players.forEach((p, i) => { if (!alive(s, i) || p.cards.length !== 1 || s.bet?.by === i) return; while (s.draw.length) { const v = s.draw.pop()!; if (cutOf(s, v) >= 4) continue; p.cards.push({ v, up: true }); break; } });
}
/** 有人的线剪完了 */
function emptied(s: State, seat: number) {
  s.players.forEach((p, i) => {
    if (alive(s, i)) return; if (s.id === 29 && p.cards.length) { s.draw.unshift(...p.cards.map(c => c.v)); p.cards = []; } if (s.id === 49 && p.oxy) { ev(s, "oxy", i, { v: -p.oxy, lost: true }); p.oxy = 0; }
    if (s.id === 63 && p.oxy && i !== seat) { s.pool += p.oxy; p.oxy = 0; } if (s.id === 65 && i !== seat && p.cards.some(c => c.up) && !s.queue.some(q => q.op === "handOver" && q.seat === i)) s.queue.push({ op: "handOver", seat: i, last: true });
    if (s.id === 71) p.heart = -1;
  });
  if (s.id === 71) s.players.forEach((p, i) => { if (p.heart >= 0 && s.stands[p.heart].wires.every(w => w.cut)) { p.heart = p.stands.find(k => s.stands[k].wires.some(w => !w.cut)) ?? -1; if (p.heart >= 0) ev(s, "heart", i, { stand: p.heart, auto: true }); } });
}
function gearCheck(s: State, seat: number) {
  for (const g of s.gear) {
    if (g.open || g.down) continue; const [a, b] = g.id.split("-"), ok = g.id === "Y" ? cutOf(s, YEL) >= 2 : cutOf(s, +a) >= (b ? 4 : 2); if (!ok || g.lock && cutOf(s, g.lock) < 2) continue;
    g.open = true; ev(s, "open", seat, { id: g.id }); if (GEARS[g.id].when === "now") s.queue.push({ op: "instant", id: g.id, seat });
  }
}
function challenges(s: State, seat: number) {
  if (!s.chal.length) return; const turns = s.hist.filter(h => h.kind !== "red"), tail = (k: number) => { const l = turns.slice(-k); return l.length === k && l.every((h, i) => h.ok && (!i || h.turn > l[i - 1].turn)) ? l : null; };
  const runs = (l: Wire[], up: boolean) => { const out: number[] = []; let k = 0; for (const w of [...l, null]) if (w && !w.cut === up) k++; else { if (k) out.push(k); k = 0; } return out; };
  const test: Record<number, () => boolean> = {
    1: () => false, 2: () => !!tail(4)?.every(h => h.val <= 12 && h.val % 2 === 0), 3: () => s.stands.some(x => { const r = runs(x.wires, true); return r.length >= 2 && r.every(k => k === 2); }), 4: () => s.valid.length >= 3 && s.valid[0] + s.valid[1] + s.valid[2] === 18,
    5: () => !!tail(2)?.every(h => h.kind === "solo"), 6: () => s.stands.some(x => runs(x.wires, true).filter(k => k === 1).length >= 5), 7: () => { const l = tail(3); if (!l || l.some(h => h.val > 12)) return false; const d = l[1].val - l[0].val; return Math.abs(d) === 1 && l[2].val - l[1].val === d; },
    8: () => { const c = s.chal.find(q => q.id === 8)!; return s.valid.length >= 2 && s.valid.slice(0, 2).every(v => c.nums!.includes(v)); }, 9: () => s.stands.some(x => { const l = x.wires.filter(w => !w.cut && w.c === "b"); return l.length >= 6 && l.every(w => w.v % 2 === 1); }),
    10: () => s.stands.some(x => x.wires.filter(w => w.cut).length >= 7 && !x.wires[0].cut && !x.wires[x.wires.length - 1].cut),
  };
  for (const c of s.chal) { if (c.done || c.dead) continue; if (test[c.id]()) { c.done = true; ev(s, "chal", seat, { id: c.id }); dial(s, 1, "chal", seat); } else if (c.id === 4 && s.valid.length >= 3 || c.id === 8 && s.valid.length >= 1 && s.valid.slice(0, 2).some(v => !c.nums!.includes(v))) c.dead = true; }
}
/** 剪成功之后按关卡推进 */
function cutOk(s: State, seat: number, kind: Past["kind"], ids: number[], val: number, more: Record<string, unknown> = {}) {
  s.hist.push({ seat, kind, val, ok: true, turn: s.turn }); if (s.hist.length > 8) s.hist.shift(); const other = ids.some(id => { const w = wireOf(s, id)!; return w.flip && s.stands[standOf(s, id)].seat !== seat; });
  snip(s, ids, seat, kind, val, more); if (s.step === "over" || checkWin(s)) return;
  if (is(s, 56, 64) && other) dial(s, -1, "flip", seat); if (s.id === 53) nanoStep(s, s.nano!.pos === val ? -1 : 1, seat);
  if (s.id === 43 && s.nano!.pos === val && s.nano!.wires.length) s.queue.push({ op: "fromNano", seat }); if (is(s, 68, 69, 70)) { const pairs = ids.length / 2; for (let i = 0; i < pairs; i++) s.queue.push({ op: "tick", seat, v: val, four: pairs === 2 }); }
  if (s.id === 36 && s.nums.length && (s.end ? s.nums[s.nums.length - 1] : s.nums[0]).v === val) { s.nums.splice(s.end ? -1 : 0, 1); if (s.nums.length > 1) s.queue.push({ op: "sideAsk", seat }); }
}
/** 剪错了 */
function cutBad(s: State, seat: number, picks: number[], said: number) {
  s.hist.push({ seat, kind: "duo", val: said, ok: false, turn: s.turn }); if (s.hist.length > 8) s.hist.shift(); const stab = s.stab, rule = ruleOf(s, seat), owner = s.stands[standOf(s, picks[0])].seat, reds = picks.filter(id => isBad(s, wireOf(s, id)!)), mute = noInfo(s) || rule === "H" || is(s, 31, 61) && ruleOf(s, owner) === "H";
  ev(s, "miss", seat, { said, at: picks.map(id => spot(s, id)), ...(stab ? { stab } : {}) });
  if (reds.length === picks.length) { if (!stab) return boom(s, "red", seat, { at: picks.map(id => spot(s, id)) }); ev(s, "saved", seat, { at: picks.map(id => spot(s, id)) }); return; }
  if (is(s, 14, 28) && seat === s.captain) return boom(s, "rookie", seat);
  const ok = picks.filter(id => !reds.includes(id)); if (!mute) { if (picks.length === 1) mark(s, ok[0], owner, "miss", said); else s.queue.unshift({ op: "pickHint", seat: owner, slots: ok, said }); } else ev(s, "mute", owner, {});
  if (!stab) dial(s, rule === "L" ? -2 : -1, "miss", seat);
}
/** 动手之前要付的东西：数字牌、氧气、纳诺先走过去 */
function pay(s: State, seat: number, v: number, m: { cards?: number[]; to?: number }) {
  const p = s.players[seat];
  if (s.id === 26) { const c = s.nums.find(q => q.v === v); if (c) c.up = false; ev(s, "num", seat, { v }); }
  if (s.id === 47) { const all = sums(s.nums, v), l = m.cards ? all.find(q => q.includes(m.cards![0]) && q.includes(m.cards![1])) : all[0]; if (!l) fail("这两张牌凑不出来"); for (const c of s.nums) if (l!.includes(c.v)) c.up = false; ev(s, "math", seat, { a: l![0], b: l![1], v }); }
  if (s.id === 59) { const to = s.nums.findIndex(c => c.v === v); if (to !== s.nano!.pos) { s.nano!.pos = to; ev(s, "walk", seat, { pos: to, v }); } }
  if (s.id === 44) { s.pool -= breath(s, v); ev(s, "oxy", seat, { v: -breath(s, v) }); }
  if (s.id === 63) { p.oxy -= v; s.pool += v; ev(s, "oxy", seat, { v: -v }); }
  if (s.id === 49) { const mates = living(s).filter(i => i !== seat); if (mates.length && !mates.includes(m.to ?? -1)) fail("先选把氧气交给谁"); p.oxy -= v; if (mates.length) s.players[m.to!].oxy += v; ev(s, "oxy", seat, { v: -v, ...(mates.length ? { to: m.to } : {}) }); }
}

// ── 轮次 ──
function open(s: State, k: AskKind, seat: number, more: Partial<Ask> = {}) { s.ask = { id: ++s.askSeq, seat, k, ...more }; }
function begin(s: State, seat: number) {
  s.turn++; s.actor = s.doer = seat; s.acted = false; s.stab = false; s.need = null; s.accused = false; s.next = null; s.step = s.id === 10 ? "free" : "turn"; ev(s, "turn", seat, { turn: s.turn });
  if (s.id === 26 && !s.nums.some(c => c.up)) { s.nums.forEach(c => { c.up = true; }); ev(s, "refresh", seat); } if (s.id === 47 && !s.nums.some(c => c.up)) { s.nums.forEach(c => { c.up = true; }); ev(s, "refresh", seat); }
  if (s.id === 10) return; if (s.id === 29) { const by = betterFor(s, seat); if (by >= 0) s.queue.push({ op: "bet", seat: by }); }
  if (s.id === 45) { flipTop(s); s.step = "snip"; return; }
  if (is(s, 18, 51) && !leftAt(s, seat).every(w => w.c === "r")) { flipTop(s); if (s.id === 18) radar(s, seat, s.top!); const seats = s.id === 18 ? living(s).filter(i => wiresAt(s, i).some(w => !w.cut && valOf(w) === s.top)) : living(s); s.queue.push({ op: "whoAsk", seat, seats }); return; }
  s.queue.push({ op: "check", seat });
}
const betterFor = (s: State, seat: number) => { for (let k = 1; k <= s.n; k++) { const i = (seat - k + s.n * 2) % s.n; if (s.players[i].cards.length) return i; } return -1; };
function flipTop(s: State) { if (!s.draw.length) s.draw = mixed(s, seq(12).filter(v => cutOf(s, v) < 4)); s.top = s.draw.pop() ?? null; ev(s, "top", s.actor, { v: s.top }); }
let dice: Rnd = n => Math.floor(Math.random() * n);
const mixed = <T>(_s: State, l: T[]) => shuffle([...l], dice);
/** 雷达只公布每个人手里有无，不能拆分到同一人的两架。旧存档的逐架事件在公开视图中聚合。 */
export function radarSeats(e: Ev, players: Pick<Player, "stands">[]): boolean[] {
  const yes = Array.isArray(e.yes) ? e.yes : [];
  return players.map((p, i) => e.scope === "seat" ? !!yes[i] : p.stands.some(j => !!yes[j]));
}
function radar(s: State, seat: number, v: number) { ev(s, "radar", seat, { v, scope: "seat", yes: s.players.map((_, i) => wiresAt(s, i).some(w => !w.cut && free(w) && w.c === "b" && w.v === v)) }); }
/** 谁来接着走。路过队长就算过了一轮。 */
function advance(s: State) {
  if (s.step === "over" || checkWin(s)) return; const from = s.actor; s.last = s.doer; if (s.id === 45) return begin(s, s.captain); if (s.id === 10) return begin(s, from);
  let to = s.next ?? -1; if (to < 0) for (let k = 1; k <= s.n; k++) { const i = (from + k) % s.n; if (alive(s, i)) { to = i; break; } }
  if (to < 0) return boom(s, "nanoLeft"); const far = (to - from + s.n) % s.n || s.n, cap = (s.captain - from + s.n) % s.n || s.n; if (cap <= far && s.turn > 0) round(s, to); if ((s.step as Step) === "over") return; s.queue.push({ op: "begin", seat: to });
}
function round(s: State, first: number) {
  ev(s, "round", s.captain); if (s.id === 23 && !s.goalDone && s.deck.length) ev(s, "lost", s.captain, { id: s.deck.pop(), left: s.deck.length }); if (s.id === 39 && !s.goalDone && s.draw.length) { s.draw.pop(); ev(s, "lost", s.captain, { left: s.draw.length }); }
  if (s.id === 44) { s.pool = 2 * s.n; ev(s, "oxy", s.captain, { v: s.pool, full: true }); } if (s.id === 63 && s.pool) { s.players[first].oxy += s.pool; ev(s, "oxy", first, { v: s.pool }); s.pool = 0; } if (s.id === 61) s.queue.push({ op: "rotate", seat: s.captain });
}
function endTurn(s: State, how: "act" | "skip" | "coffee" = "act") {
  if (s.step === "over") return; s.acted = true; const seat = s.doer; if (how !== "skip") s.idle = 0;
  if (s.id === 29 && s.bet) s.queue.push({ op: "betShow", seat: s.actor }); if (s.id === 43) s.queue.push({ op: "nanoWalk" }); if (s.id === 59 && how === "act") s.queue.push({ op: "face", seat });
  if (s.id === 65 && how !== "coffee") s.queue.push({ op: "handOver", seat, last: !alive(s, seat) }); if (s.id === 63) s.queue.push({ op: "passOxy", seat }); if (s.id === 71) s.queue.push({ op: "heart", seat }); s.queue.push({ op: "advance" });
}
function skip(s: State, seat: number, kind: Stuck, chosen = false) {
  ev(s, "skip", seat, { kind, ...(chosen ? { chosen } : {}) }); s.idle++;
  if (kind === "boom") return boom(s, "stuck", seat);
  if (kind === "dial2") { s.cons.dead = true; ev(s, "weak", seat, { ok: false, cons: s.players[seat].cons }); s.weak = -2; dial(s, -2, "weak", seat); }
  if (kind === "dial") { if (s.stab) ev(s, "steady", seat); else dial(s, -1, "skip", seat); if (s.id === 59) { s.nano!.dir = -s.nano!.dir as 1; ev(s, "turnaround", seat, { dir: s.nano!.dir }); } }
  if (s.step === "over") return;
  if (kind === "free" && s.idle >= living(s).length) {
    s.idle = 0; if (is(s, 57, 61)) return boom(s, "idle", seat); if (s.id === 37 && s.cons.cur) { dial(s, -1, "idle", seat); if ((s.step as Step) === "over") return; nextCons(s, seat); } else if (s.id === 32 && s.cons.cur) nextCons(s, seat); else return boom(s, "idle", seat);
  }
  endTurn(s, "skip");
}
/** 没得剪时，手里还有没有能救场的东西 */
const rescue = (s: State, seat: number) => (["2", "11", "11-11"] as GearId[]).some(g => usable(s, seat, g) === null) || s.players[seat].role === "walkie" && skillWhy(s, seat) === null || s.id === 44 && usable(s, seat, "9") === null || is(s, 69, 70) && s.coffee > 0 && living(s).length > 1 || s.id === 61 && s.cons.deck.length > 0 && s.dial > 1;

const OPS: Record<string, (s: State, o: Op, rnd: Rnd) => void> = {
  begin: (s, o) => begin(s, o.seat!), advance: s => advance(s),
  check: (s, o) => {
    const i = o.seat!; if (!alive(s, i) && !canAct(s, i)) return endTurn(s, "coffee"); if (s.id === 31 && s.players[i].cons && !s.cons.off.includes(i) && !mayRed(s, i) && !canAct(s, i)) { s.cons.off.push(i); ev(s, "freed", i, { c: s.players[i].cons }); }
    if (s.id === 41 && living(s).every(q => !canAct(s, q))) { // 剩下的都是自己的黄线：让已经剪完的人替他们指
      const helper = ordered(s, i).find(q => !alive(s, q)); if (helper !== undefined) { s.actor = s.doer = helper; ev(s, "helper", helper); return; }
    }
    const k = stuckOf(s, i); if (k && !rescue(s, i)) skip(s, i, k);
  },
  hint: (s, o) => {
    const i = o.seat!, tag = o.tag as Ask["tag"], mine = s.players[i].stands.flatMap(k => s.stands[k].wires.map(w => ({ w, x: s.stands[k] }))), blue = mine.filter(({ w }) => w.c === "b" && !w.flip && w.v !== s.danger && !(s.id === 20 && w.x));
    if (tag === "none") { const own = new Set(mine.map(({ w }) => valOf(w))), said = s.players[i].stands.flatMap(k => s.stands[k].side.map(t => t.v)), vals = [...seq(12), ...(s.yellows ? [YEL] : [])].filter(v => !own.has(v) && !said.includes(v) && s.tokens[v] > 0); if (vals.length) open(s, "hint", i, { tag, vals, from: s.players[i].stands[o.at as number], left: o.left as number }); return; }
    const slots = tag === "not" ? mine.filter(({ w }) => !w.flip && !w.tags.length && w.c !== "y" && (s.id === 52 || w.c === "b")).map(({ w }) => w.id) : blue.filter(({ w, x }) => tag === "par" || (tag === "cnt" ? countOn(x, w.v) <= 3 : s.tokens[w.v] > 0)).map(({ w }) => w.id);
    if (slots.length) open(s, "hint", i, { tag, slots, ...(tag === "not" ? { vals: seq(12).filter(v => s.tokens[v] > 0), left: o.left as number } : {}) });
  },
  randomHint: (s, o, rnd) => { const bag = seq(12).flatMap(v => Array.from({ length: s.tokens[v] }, () => v)); if (bag.length) giveToken(s, o.seat!, bag[rnd(bag.length)]); },
  /** 拿到一个数字的提示，放到自己对的线前面；没有就放旁边 */
  place: (s, o) => giveToken(s, o.seat!, o.v as number),
  chooseCons: (s, o) => open(s, "cons", o.seat!, { picks: [...s.cons.deck] }),
  heart: (s, o) => { const p = s.players[o.seat!], l = p.stands.filter(k => s.stands[k].wires.some(w => !w.cut)); if (l.length < 2) { if (o.first) p.heart = l[0]; return; } open(s, "heart", o.seat!, { seats: l, must: !!o.first }); },
  sideAsk: (s, o) => open(s, "side", o.seat!), rotate: (s, o) => open(s, "rotate", o.seat!, { picks: ["stay", "left", "right"] }),
  whoAsk: (s, o) => open(s, "who", o.seat!, { seats: o.seats as number[], v: s.top! }),
  bet: (s, o) => open(s, "bet", o.seat!, { vals: s.players[o.seat!].cards.map(c => c.v) }),
  betShow: (s, o) => {
    const b = s.bet!, h = s.hist.filter(q => q.turn === s.turn && q.ok && q.kind !== "red"), hit = h.some(q => q.val === b.v); s.bet = null; ev(s, "bet", b.by, { v: b.v, hit, to: o.seat }); if (hit) dial(s, -1, "bet", b.by); if (s.step === "over") return;
    if (cutOf(s, b.v) < 4 && seq(12).filter(v => cutOf(s, v) < 4).length > 1) { if (alive(s, o.seat!)) s.players[o.seat!].cards.push({ v: b.v, up: true }); else s.draw.unshift(b.v); } refill29(s);
  },
  pickCut: (s, o) => open(s, "pickCut", o.seat!, { slots: o.slots as number[], v: o.v as number, v2: o.v2 as number }), pickHint: (s, o) => open(s, "pickHint", o.seat!, { slots: o.slots as number[], v: o.said as number }),
  gifts: s => {
    const seats = ordered(s, s.captain).filter(i => alive(s, i)); if (s.id === 22) { s.queue.unshift(...seats.map(i => ({ op: "giftAsk", seat: i }))); return; }
    const bag = seq(YEL).flatMap(v => Array.from({ length: s.tokens[v] }, () => v)), l = mixed(s, bag).slice(0, seats.length); ev(s, "line", -1, { l }); s.queue.unshift(...seats.map(i => ({ op: "lineAsk", seat: i, l })));
  },
  giftAsk: (s, o) => { let to = o.seat!; do to = (to + 1) % s.n; while (!alive(s, to)); if (to === o.seat) return; open(s, "token", o.seat!, { vals: seq(YEL).filter(v => s.tokens[v] > 0), seats: [to] }); },
  lineAsk: (s, o) => { const l = o.l as number[]; if (l.length && alive(s, o.seat!)) open(s, "token", o.seat!, { vals: [...l], seats: [o.seat!] }); },
  fromNano: (s, o, rnd) => { if (!s.nano!.wires.length) return; const w = s.nano!.wires.splice(rnd(s.nano!.wires.length), 1)[0], l = s.players[o.seat!].stands; if (l.length > 1) { s.nano!.wires.push(w); open(s, "stand", o.seat!, { seats: l }); } else insert(s, w, l[0], o.seat!); },
  nanoWalk: s => { const n = s.nano!; if (n.pos >= 12) n.dir = -1; else if (n.pos <= 1) n.dir = 1; n.pos += n.dir; ev(s, "nano", -1, { pos: n.pos, d: n.dir }); },
  face: (s, o) => { if (living(s).length) open(s, "face", o.seat!, { picks: ["left", "right"] }); },
  handOver: (s, o) => { const i = o.seat!, vals = s.players[i].cards.filter(c => c.up).map(c => c.v), seats = living(s).filter(q => q !== i); if (!vals.length || !seats.length) return; open(s, "card", i, { vals, seats, must: !!o.last }); },
  passOxy: (s, o) => { const p = s.players[o.seat!]; if (!p.oxy) return; for (let k = 1; k < s.n; k++) { const i = (o.seat! + k) % s.n; if (!alive(s, i)) continue; s.players[i].oxy += p.oxy; ev(s, "oxy", o.seat!, { v: -p.oxy, to: i }); p.oxy = 0; return; } if (!alive(s, o.seat!)) { s.pool += p.oxy; p.oxy = 0; } },
  tick: (s, o) => {
    const v = o.v as number, four = o.four as boolean; let l: string[] = [];
    if (s.id === 68) l = GRID68.flatMap(([a, b], r) => [a, b].flatMap((c, j) => c === v && !s.ticks.includes(r + ":" + j) ? [r + ":" + j] : []));
    if (s.id === 69) { const heads = reach69(s.ticks); l = GRID69.flatMap((row, r) => row.flatMap((c, j) => c === v && !s.ticks.includes(r + ":" + j) && (four || heads[r] === j) ? [r + ":" + j] : [])); } if (s.id === 70) l = open70(s, v);
    if (l.length === 1 || four || l.length > 1 && s.id === 68 && l[0].split(":")[0] === l[1].split(":")[0]) tick(s, l[0], o.seat!); else if (l.length) open(s, "cell", o.seat!, { picks: l, v });
  },
  link: (s, o) => { const l = GRID70.map((_, i) => i).filter(i => !s.links.includes(i)); if (l.length) open(s, "link", o.seat!, { picks: l.map(String) }); },
  instant: (s, o, rnd) => {
    const id = o.id as GearId, g = s.gear.find(x => x.id === id)!; if (g.used) return; g.used = true; ev(s, "use", o.seat!, { id });
    if (id === "Y") { for (let i = 0; i < 2 && s.pile.length; i++) { const n: Gear = { id: s.pile.shift()!, open: false, used: false }; s.gear.push(n); ev(s, "newGear", o.seat!, { id: n.id }); } gearCheck(s, o.seat!); }
    if (id === "3-3") { for (const x of s.gear) if (x.id !== "3-3" && GEARS[x.id].when !== "now") x.used = false; ev(s, "again", o.seat!); }
    if (id === "10-10") { const bag = s.id === 58 ? seq(12) : seq(12).flatMap(v => Array.from({ length: s.tokens[v] }, () => v)), v = bag.length ? bag[rnd(bag.length)] : 1 + rnd(12), ids = s.stands.flatMap(x => x.wires.filter(w => !w.cut && w.c === "b" && w.v === v).map(w => w.id)); if (ids.length) { snip(s, ids, o.seat!, "zap", v); checkWin(s); } else ev(s, "dud", o.seat!, { v }); }
  },
};
function tick(s: State, key: string, seat: number) {
  s.ticks.push(key); const [r, c] = key.split(":").map(Number); ev(s, "tick", seat, { key, id: s.id, r, c });
  if (s.id === 68 && s.ticks.includes(r + ":0") && s.ticks.includes(r + ":1")) { const d = GRID68[r][2]; if (d) dial(s, -d, "row", seat); }
  if (s.id === 69 && GRID69[r].every((_, j) => s.ticks.includes(r + ":" + j))) { s.coffee++; ev(s, "cup", seat, { c: s.coffee }); }
  if (s.id === 70 && GRID70[r].cells.every((_, j) => s.ticks.includes(r + ":" + j))) { const g = GRID70[r].gift; if (g === "coffee") { s.coffee++; ev(s, "cup", seat, { c: s.coffee }); } s.queue.push({ op: "link", seat }); if (g === "link") s.queue.push({ op: "link", seat }); }
}
function giveToken(s: State, seat: number, v: number) {
  const at = s.players[seat].stands.flatMap(k => s.stands[k].wires.filter(w => !w.cut && !w.flip && valOf(w) === v && v !== s.danger && !w.tags.some(t => t.k === "n")).map(w => w.id));
  if (at.length === 1) return mark(s, at[0], seat, "gear"); if (at.length) return open(s, "place", seat, { slots: at, v });
  // 线都有提示了，或者手里没有：放在旁边
  if (use(s, v)) aside(s, s.players[seat].stands[0], { k: s.players[seat].stands.some(k => s.stands[k].wires.some(w => !w.cut && valOf(w) === v)) ? "n" : "none", v }, seat);
}
/** 按大小插进这一架；带 X 和反着的线留在两头 */
function insert(s: State, w: Wire, stand: number, seat: number, quiet = false) {
  const l = s.stands[stand].wires; let at = l.findIndex(q => q.x || q.flip && l.indexOf(q) > 0 ? true : !q.flip && q.v > w.v); if (at < 0) at = l.length; l.splice(at, 0, w); if (!quiet) ev(s, "grab", seat, { to: { stand, at, id: w.id } });
}
function takeOut(s: State, id: number) { const i = standOf(s, id), x = s.stands[i], at = x.wires.findIndex(w => w.id === id), w = x.wires.splice(at, 1)[0]; x.links = x.links.filter(k => k.a !== id && k.b !== id); if (is(s, 24, 40)) w.tags = []; return { w, stand: i, at }; }

function answer(s: State, a: Ask, r: Answer, rnd: Rnd) {
  const inside = <T>(l: T[] | undefined, v: T | undefined) => { if (v === undefined || !l?.includes(v)) fail("这个选项不在里面"); return v as T; }, i = a.seat; s.ask = null;
  switch (a.k) {
    case "hint": {
      if (a.tag === "none") { const v = inside(a.vals, r.val); use(s, v); aside(s, a.from!, { k: "none", v }, i); return; }
      const id = inside(a.slots, r.slot); if (a.tag !== "not") return mark(s, id, i, "setup"); const v = inside(a.vals, r.val), w = wireOf(s, id)!; if (valOf(w) === v) fail("这一关要放假的提示，数字不能和线一样"); use(s, v); w.tags.push({ k: "not", v }); ev(s, "hint", i, { ...spot(s, id), why: "setup", tag: { k: "not", v } }); return;
    }
    case "pickCut": { const id = inside(a.slots, r.slot), p = s.queue.shift() as Op & { own: [number, number][] }, v = valOf(wireOf(s, id)!), own = p.own.find(q => q[1] === v)![0]; cutOk(s, s.doer, "duo", [id, own], v); return endTurn(s); }
    case "pickHint": { const id = inside(a.slots, r.slot); mark(s, id, i, "miss", a.v); return; }
    case "swap": {
      const mine = takeOut(s, a.from!), theirs = takeOut(s, inside(a.slots, r.slot)), by = s.stands[mine.stand].seat; insert(s, theirs.w, mine.stand, by, true); insert(s, mine.w, theirs.stand, i, true);
      ev(s, "swap", by, { q: i, a: { stand: mine.stand, at: mine.at, id: mine.w.id }, b: { stand: theirs.stand, at: theirs.at, id: theirs.w.id }, a2: spot(s, theirs.w.id), b2: spot(s, mine.w.id) });
      s.players[by].claims = s.players[by].claims.filter(v => leftAt(s, by).some(w => valOf(w) === v)); s.players[i].claims = s.players[i].claims.filter(v => leftAt(s, i).some(w => valOf(w) === v)); recheck(s); return;
    }
    case "token": { const v = inside(a.vals, r.val), to = a.seats![0]; ev(s, "gift", i, { v, to }); if (s.id === 27) for (const q of s.queue) if (q.op === "lineAsk") { const l = [...q.l as number[]]; l.splice(l.indexOf(v), 1); q.l = l; } s.queue.unshift({ op: "place", seat: to, v }); return; }
    case "place": return mark(s, inside(a.slots, r.slot), i, "gear"); case "stand": { const st = inside(a.seats, r.seat); return insert(s, s.nano!.wires.pop()!, st, i); }
    case "side": s.end = r.pick === "right" ? 1 : 0; ev(s, "side", i, { end: s.end }); return;
    case "who": { const q = inside(a.seats, r.seat); ev(s, "who", i, { q, v: a.v }); return named(s, q, a.v!); }
    case "bet": { const v = inside(a.vals, r.val), l = s.players[i].cards; l.splice(l.findIndex(c => c.v === v), 1); s.bet = { by: i, v }; ev(s, "laid", i); return; }
    case "card": { const v = inside(a.vals, r.val), q = inside(a.seats, r.seat), l = s.players[i].cards; l.splice(l.findIndex(c => c.v === v), 1); s.players[q].cards.push({ v, up: true }); s.players[q].cards.sort((x, y) => x.v - y.v); ev(s, "card", i, { v, to: q }); if (a.must && l.some(c => c.up)) boom(s, "cards", i); return; }
    case "cell": return tick(s, inside(a.picks, r.pick), i); case "link": { const k = +inside(a.picks, r.pick); s.links.push(k); ev(s, "link", i, { k }); if (!GRID70[k].cells.length) { s.coffee++; ev(s, "cup", i, { c: s.coffee }); } return; }
    case "heart": { const k = inside(a.seats, r.seat); if (s.players[i].heart !== k) { s.players[i].heart = k; ev(s, "heart", i, { stand: k, ...(a.must ? { first: true } : {}) }); } return; }
    case "cons": { const c = inside(a.picks, r.pick) as ConsId; s.players[i].cons = c; s.cons.deck = s.cons.deck.filter(x => x !== c); ev(s, "took", i, { c }); return; }
    case "rotate": { const p = inside(a.picks, r.pick); if (p === "stay") return; rotate(s, p === "left" ? 1 : -1); ev(s, "rotate", i, { d: p }); return; }
    case "face": s.nano!.dir = inside(a.picks, r.pick) === "left" ? -1 : 1; ev(s, "turnaround", i, { dir: s.nano!.dir }); return;
  }
  void rnd;
}
/** 约束顺着桌子转一位。人和人之间多出来的牌也占一个位置。 */
function rotate(s: State, d: 1 | -1) {
  const spots: { get: () => ConsId; set: (c: ConsId) => void }[] = []; for (const i of ordered(s, s.captain)) { spots.push({ get: () => s.players[i].cons!, set: c => { s.players[i].cons = c; } }); for (const e of s.cons.extra) if (e.at === i) spots.push({ get: () => e.c, set: c => { e.c = c; } }); }
  const l = spots.map(x => x.get()); spots.forEach((x, k) => x.set(l[(k - d + l.length) % l.length]));
}
/** 换过线以后，卡住的人也许又能动了；也可能反过来 */
function recheck(s: State) { if (s.step === "turn" && !s.acted && !s.queue.length) s.queue.push({ op: "check", seat: s.doer }); }
/** 被点名去剪某个数字 */
function named(s: State, q: number, v: number) {
  s.doer = q; s.need = v; const mine = leftAt(s, q); if (mine.some(w => !w.flip && valOf(w) === v)) return;
  if (s.id === 51 && mine.length && mine.every(w => w.c === "r")) return boom(s, "order", q);
  ev(s, "nothave", q, { v }); s.need = null; s.acted = true; const x = mission(s.id); void x; s.queue.push({ op: "hint", seat: q, tag: "n" }); dial(s, -1, "order", q); if (s.step !== "over") { s.idle = 0; s.queue.push({ op: "advance" }); }
}

function run(s: State, rnd: Rnd) { for (let i = 0; i < 400 && !s.ask && s.queue.length && s.step !== "over"; i++) { if (s.queue[0].op === "resolve") return; const o = s.queue.shift()!; OPS[o.op](s, o, rnd); } }

// ── 走一步 ──
export function apply(s: State, seat: number, m: Move, rnd: Rnd) {
  dice = rnd; if (s.step === "over") fail("已经结束了"); if (!m || typeof m !== "object") fail("请求格式错误");
  if (m.type === "TIMEUP") { if (s.id === 10 && s.step !== "brief") boom(s, "time"); return; }
  if (seat < 0 || seat >= s.n) fail("请先坐下"); const p = s.players[seat];
  if (m.type === "READY" || m.type === "ROLE") {
    if (s.step !== "brief") fail("已经开始了"); if (m.type === "READY") { if (!s.ready.includes(seat)) s.ready.push(seat); if (s.ready.length === s.n) { ev(s, "go", s.captain); opening(s); run(s, rnd); } return; }
    if (s.ready.includes(seat)) fail("你已经准备好了"); const l = rolesFor(s, seat); if (!l.includes(m.role)) fail("这个装备不能选"); p.role = m.role; return;
  }
  if (s.step === "brief") fail("还没开始");
  if (m.type === "ANSWER") { const a = s.ask; if (!a || a.id !== m.id || a.seat !== seat) fail("这一步已经过去了"); answer(s, a!, m.answer ?? {}, rnd); run(s, rnd); checkWin(s); return; }
  if (m.type === "FOUL") { if (s.id !== 25) fail("这关不用管"); if (seat !== s.captain) fail("由队长来判"); if (s.ask || s.step !== "turn") fail("等这一步做完"); ev(s, "foul", seat); dial(s, -1, "foul", seat); return; }
  if (s.ask) fail("等这一步做完");
  if (m.type === "SNIP") { if (s.step !== "snip") fail("现在不用抢"); if (mayRed(s, seat)) { s.actor = s.doer = seat; s.step = "turn"; reveal(s, seat); run(s, rnd); return; } if (!leftAt(s, seat).some(w => valOf(w) === s.top)) fail(`你手里没有 ${s.top}`); ev(s, "snip", seat, { v: s.top }); s.step = "turn"; named(s, seat, s.top!); run(s, rnd); return; }
  if (m.type === "NAME") { if (s.step !== "snip" || seat !== s.captain) fail("由队长点名"); if (!living(s).includes(m.seat) || s.top === null) fail("他的线剪完了"); ev(s, "who", seat, { q: m.seat, v: s.top }); s.step = "turn"; named(s, m.seat, s.top!); run(s, rnd); return; }
  if (m.type === "GEAR") { useGear(s, seat, m, rnd); run(s, rnd); checkWin(s); return; }
  if (m.type === "SKILL") { const why = skillWhy(s, seat); if (why) fail(why); if (p.role === "radar") { if (!(m.val! >= 1 && m.val! <= 12)) fail("报一个 1 到 12 的数字"); p.used = true; ev(s, "skill", seat, { role: p.role }); radar(s, seat, m.val!); } else if (p.role === "walkie") { swapAsk(s, seat, m.slot, m.seat); p.used = true; ev(s, "skill", seat, { role: p.role }); } else fail("剪线的时候一起用"); return; }
  if (m.type === "CONS") {
    if (s.id === 32) { if (seat !== s.captain) fail("由队长来换"); if (!s.cons.cur) fail("约束牌用完了"); if (s.step !== "turn" || s.acted) fail("等下一个人的回合开始"); nextCons(s, seat); recheck(s); run(s, rnd); return; }
    if (s.id === 61) { if (!s.cons.deck.length) fail("没有能换的约束了"); if (!alive(s, seat)) fail("你的线已经剪完了"); p.cons = s.cons.deck.pop()!; ev(s, "took", seat, { c: p.cons, swap: true }); dial(s, -1, "cons", seat); recheck(s); run(s, rnd); return; } fail("这关不能换约束");
  }
  if (!myTurn(s, seat)) fail("还没轮到你"); if (s.step === "free") { s.actor = s.doer = seat; s.step = "turn"; s.stab = false; }
  switch (m.type) {
    case "ACCUSE": {
      if (s.id !== 34 || s.cons.dead) fail("现在不用指认"); if (seat === s.weak) fail("短板就是你"); if (s.accused) fail("这回合已经指认过了"); if (m.seat === seat || !s.players[m.seat]) fail("指一位队友"); s.accused = true; const ok = m.seat === s.weak && s.players[m.seat].cons === m.cons; ev(s, "accuse", seat, { q: m.seat, c: m.cons, ok });
      if (ok) { s.cons.dead = true; ev(s, "weak", m.seat, { ok: true, cons: m.cons }); s.weak = -1; } else dial(s, -1, "accuse", seat); return;
    }
    case "PASS": { const k = stuckOf(s, seat); if (!k && !mayPass(s)) fail("还有能剪的，不能跳过"); skip(s, seat, k ?? "dial", !k); break; }
    case "COFFEE": { if (!is(s, 69, 70) || s.coffee < 1) fail("没有咖啡了"); if (m.seat === seat || !living(s).includes(m.seat)) fail("选一位还有线的队友"); s.coffee--; s.next = m.seat; ev(s, "coffee", seat, { q: m.seat }); endTurn(s, "coffee"); break; }
    case "RED": if (!mayRed(s, seat)) fail("手里只剩红线时才能亮"); reveal(s, seat); break;
    case "SOLO": solo(s, seat, m); break; case "SPECIAL": special(s, seat, m); break; case "CUT": duo(s, seat, m); break;
  }
  run(s, rnd); checkWin(s);
}
/** 这个人能挑的随身装备 */
export function rolesFor(s: State, seat: number): Role[] { if (s.id < 31 || s.id > 65 || is(s, 34, 58) || seat === s.captain) return ["double"]; const taken = s.players.filter((_, i) => i !== seat).map(p => p.role); return (["double", "radar", "triple", "walkie", "xy"] as Role[]).filter(r => r === "double" || !taken.includes(r) && !(r === "xy" && mission(s.id).noXy)); }
function reveal(s: State, seat: number) { const mine = leftAt(s, seat), wrong = mine.filter(w => !isBad(s, w)); if (wrong.length) { ev(s, "miss", seat, { said: RED, at: mine.map(w => spot(s, w.id)) }); return boom(s, "flip", seat); } s.hist.push({ seat, kind: "red", val: RED, ok: true, turn: s.turn }); snip(s, mine.map(w => w.id), seat, "red", RED); if (s.step !== "over" && !checkWin(s)) endTurn(s); }
function solo(s: State, seat: number, m: Move & { type: "SOLO" }) {
  const ids = uniq(m.slots ?? []), same = (a: number[], b: number[]) => a.length === b.length && a.every(x => b.includes(x)); let o: Solo | undefined;
  if (m.fast) { const why = usable(s, seat, "9-9"); if (why) fail(why); o = fastOf(s, seat).find(x => x.val === m.val && ids.length === 2 && ids.every(i => x.slots.includes(i))); } else o = solos(s, seat).find(x => x.val === m.val && same(x.slots, ids));
  if (!o) fail("要剪的必须是剩下的全部两根或四根"); if (o!.why) fail(o!.why); if (m.fast) { s.gear.find(g => g.id === "9-9")!.used = true; ev(s, "use", seat, { id: "9-9" }); }
  pay(s, seat, m.val, m); if (ids.some(id => valOf(wireOf(s, id)!) !== m.val)) { ev(s, "miss", seat, { said: m.val, at: ids.map(id => spot(s, id)) }); return boom(s, "flip", seat); }
  cutOk(s, seat, "solo", ids, m.val); if (s.step !== "over") endTurn(s);
}
function special(s: State, seat: number, m: Move & { type: "SPECIAL" }) {
  const list = specials(s, seat), o = m.red ? list.find(x => x.k === "red1") : list.find(x => x.k !== "red1"); if (!o) fail("现在不能做特别动作"); const ids = uniq(m.slots ?? []), ws = ids.map(id => wireOf(s, id)); if (ids.length !== o!.count || ws.some(w => !w || w.cut)) fail(`要指 ${o!.count} 根没剪的线`);
  if (o!.count === 1 && s.stands[standOf(s, ids[0])].seat === seat) fail("要指队友的线"); const at = ids.map(id => spot(s, id)), want = o!.k === "red3" || o!.k === "red1" ? RED : o!.k === "yellow1" || o!.k === "yellow3" ? YEL : o!.val!, ok = ws.every(w => valOf(w!) === want);
  ev(s, "point", seat, { at, k: o!.k, val: want });
  if (ok) {
    if (o!.k === "four") { s.goalDone = true; } s.hist.push({ seat, kind: "special", val: want, ok: true, turn: s.turn }); snip(s, ids, seat, "special", want); if (s.step === "over" || checkWin(s)) return;
    if (o!.k === "yellow1") dial(s, 1, "trip", seat); if (o!.k === "red1") { const c = s.chal.find(x => x.id === 1)!; c.done = true; ev(s, "chal", seat, { id: 1 }); dial(s, 1, "chal", seat); }
    if (o!.k === "four" && s.id === 23) { while (s.deck.length) { const id = s.deck.pop()!; s.gear.push({ id, open: true, used: false }); ev(s, "open", seat, { id, fresh: true }); if (GEARS[id].when === "now") s.queue.push({ op: "instant", id, seat }); } }
    if (o!.k === "four" && s.id === 39) { const seats = ordered(s, s.captain); while (s.draw.length) { const i = seats.shift()!; seats.push(i); const v = s.draw.pop()!, k = s.players[i].stands.find(q => s.stands[q].wires.some(w => !w.cut && valOf(w) === v)); if (k === undefined) { ev(s, "unused", i, { v }); continue; } if (use(s, v)) aside(s, k, { k: "n", v }, i); } }
    return endTurn(s);
  }
  s.hist.push({ seat, kind: "special", val: want, ok: false, turn: s.turn }); ev(s, "miss", seat, { said: want, at });
  if (o!.k === "yellow1" && !isBad(s, ws[0]!)) { mark(s, ids[0], s.stands[at[0].stand].seat, "miss"); dial(s, -1, "miss", seat); return endTurn(s); }
  if (o!.k === "yellow3" && !ws.every(w => isBad(s, w!))) { for (const id of ids) if (!isBad(s, wireOf(s, id)!)) mark(s, id, s.stands[standOf(s, id)].seat, "miss"); dial(s, -1, "miss", seat); return endTurn(s); }
  boom(s, o!.k === "yellow1" ? "red" : "special", seat, { at });
}
function duo(s: State, seat: number, m: Move & { type: "CUT" }) {
  const at = uniq(m.at ?? []), own = wireOf(s, m.own), p = s.players[seat], xy = !!m.xy, first = at[0], many = !!m.with; if (!own || s.stands[standOf(s, m.own)].seat !== seat) fail("先选自己手里的一根线");
  const vals = xy ? [m.val, m.val2!] : [m.val]; for (const [w, v] of xy ? [[own!, m.val], [wireOf(s, m.own2 ?? -1), m.val2]] as [Wire | undefined, number][] : [[own!, m.val]] as [Wire, number][]) {
    if (!w || s.stands[standOf(s, w.id)].seat !== seat) fail("先选自己手里的一根线"); const why = blockOwn(s, seat, w!) ?? (w!.flip ? blockVal(s, seat, v) : null); if (why) fail(why); if (w!.flip) { if (!(v >= 1 && (v <= 12 || v === YEL && s.yellows))) fail("先说这根线是几"); if (m.with || xy) fail("反着的线不能用装备剪"); } else if (valOf(w!) !== v) fail("只能报自己手里有的数字");
  }
  if (xy) { if (m.val === m.val2) fail("要报两个不一样的数字"); if (m.xy === "gear") { const why = usable(s, seat, "10"); if (why) fail(why); } else { const why = skillWhy(s, seat); if (why || p.role !== "xy") fail(why ?? "你没有这个随身装备"); } }
  const stand = standOf(s, first ?? -1); if (stand < 0) fail("要指队友的一根线"); let picks = at;
  if (m.with) {
    if (vals.includes(YEL)) fail("探测器只能报 1 到 12"); const role = m.with === "double" || m.with === "triple"; if (role) { const why = skillWhy(s, seat); if (why || p.role !== m.with) fail(why ?? "你没有这个随身装备"); } else { const why = usable(s, seat, m.with as GearId); if (why) fail(why); }
    const all = s.stands[stand].wires.filter(w => !w.cut && free(w) && !blockAt(s, seat, w.id)).map(w => w.id); if (m.with === "5") picks = all; else { const k = m.with === "double" ? 2 : 3; if (at.some(id => standOf(s, id) !== stand)) fail("要指同一个线架上的线"); if (at.length !== k && !(at.length === all.length && at.length >= 2 && k === 3)) fail(`要指 ${k} 根`); }
    if (picks.some(id => !all.includes(id))) fail("带 X 的线和反着的线，不能用探测器"); if (!picks.length) fail("这一架没有能指的线");
  } else if (at.length !== 1) fail("指一根线"); for (const id of picks) { const why = blockAt(s, seat, id); if (why) fail(why); if (xy && !free(wireOf(s, id)!) && s.id !== 56 && s.id !== 64) fail("带 X 的线不能用装备"); }
  pay(s, seat, m.val, m); if (m.with) { if (m.with === "double" || m.with === "triple") p.used = true; else s.gear.find(g => g.id === m.with)!.used = true; } if (xy) { if (m.xy === "gear") s.gear.find(g => g.id === "10")!.used = true; else p.used = true; }
  for (const v of vals) if (!own!.flip && !p.claims.includes(v)) p.claims.push(v);
  ev(s, "try", seat, { q: s.stands[stand].seat, at: picks.map(id => spot(s, id)), val: m.val, ...(xy ? { val2: m.val2 } : {}), ...(m.with ? { with: m.with } : {}), ...(xy ? { xy: m.xy } : {}), ...(own!.flip ? { blind: true } : {}) });
  const hit = picks.filter(id => vals.includes(valOf(wireOf(s, id)!)) && !isBad(s, wireOf(s, id)!));
  if (own!.flip) { const w = wireOf(s, first)!; if (valOf(own!) !== m.val || valOf(w) !== m.val) { ev(s, "miss", seat, { said: m.val, at: [spot(s, first)] }); return boom(s, "flip", seat); } cutOk(s, seat, "duo", [first, m.own], m.val); if (s.step !== "over") endTurn(s); return; }
  if (!hit.length) { cutBad(s, seat, picks, m.val); if ((s.step as Step) !== "over") endTurn(s); return; }
  const pairs: [number, number][] = [[m.own, m.val], ...(xy ? [[m.own2!, m.val2!] as [number, number]] : [])];
  if (many && picks.length > 1) { open(s, "pickCut", s.stands[stand].seat, { slots: hit, v: m.val, ...(xy ? { v2: m.val2 } : {}) }); s.acted = true; s.queue.unshift({ op: "resolve", own: pairs }); return; }
  const v = valOf(wireOf(s, hit[0])!); cutOk(s, seat, "duo", [hit[0], pairs.find(q => q[1] === v)![0]], v); if (s.step !== "over") endTurn(s);
}
function swapAsk(s: State, seat: number, slot: number | undefined, to: number | undefined) {
  const w = leftAt(s, seat).find(x => x.id === slot && free(x)); if (!w) fail("先选自己要换出去的线"); if (to === undefined || to === seat || !s.players[to]) fail("选一位队友"); const slots = leftAt(s, to!).filter(free).map(x => x.id); if (!slots.length) fail("他没有能换的线");
  ev(s, "offer", seat, { q: to, ...spot(s, w!.id) }); open(s, "swap", to!, { from: w!.id, slots });
}
function useGear(s: State, seat: number, m: Move & { type: "GEAR" }, rnd: Rnd) {
  const id = m.id, g = s.gear.find(x => x.id === id), why = usable(s, seat, id); if (!g || why) fail(why ?? "没有这件装备"); if (["3", "5", "10", "9-9"].includes(id)) fail("剪线的时候一起用"); void rnd;
  const done = (more: Record<string, unknown> = {}) => { g!.used = true; ev(s, "use", seat, { id, ...more }); };
  switch (id) {
    case "1": case "12": { const l = pairsFor(s, seat, id === "12").find(p => p.every(x => m.slots?.includes(x))); if (!l) fail(id === "12" ? "要选挨着的两根一样的线" : "要选挨着的两根不一样的线"); const st = standOf(s, l![0]); done({ stand: st }); s.stands[st].links.push({ k: id === "12" ? "eq" : "ne", a: l![0], b: l![1] }); ev(s, "tie", seat, { stand: st, k: id === "12" ? "eq" : "ne", a: l![0], b: l![1] }); break; }
    case "2": swapAsk(s, seat, m.slots?.[0], m.seat); g!.used = true; ev(s, "use", seat, { id }); break;
    case "4": if (!postable(s, seat).includes(m.slots?.[0] ?? -1)) fail("选自己一根蓝线"); done(); mark(s, m.slots![0], seat, "gear"); break;
    case "2-2": { if (!loners(s, seat).includes(m.slots?.[0] ?? -1)) fail("要选这一架上只有一根的数字"); done(); wireOf(s, m.slots![0])!.tags.push({ k: "cnt", v: 1 }); ev(s, "hint", seat, { ...spot(s, m.slots![0]), why: "gear", tag: { k: "cnt", v: 1 } }); break; }
    case "6": done(); dial(s, 1, "gear", seat); break; case "7": { const l = uniq(m.seats ?? []); if (!l.length || l.length > 2 || l.some(i => !s.players[i]?.used)) fail("选一到两位用过随身装备的人"); l.forEach(i => { s.players[i].used = false; }); done({ seats: l }); break; }
    case "8": if (!(m.val! >= 1 && m.val! <= 12)) fail("报一个 1 到 12 的数字"); done(); radar(s, seat, m.val!); break; case "9": if (s.step === "free") { s.actor = s.doer = seat; s.step = "turn"; } done(); s.stab = true; break;
    case "11": if (m.seat === seat || !living(s).includes(m.seat ?? -1)) fail("选一位还有线的队友"); done({ q: m.seat }); s.next = m.seat!; ev(s, "coffee", seat, { q: m.seat }); endTurn(s, "coffee"); break;
    case "11-11": { const w = wireOf(s, m.slots?.[0] ?? -1), from = w ? standOf(s, w.id) : -1; if (!w || w.cut || !free(w) || s.stands[from].seat === seat) fail("选队友一根没剪的线"); const to = m.stand ?? s.players[seat].stands[0]; if (!s.players[seat].stands.includes(to)) fail("选自己的线架"); const q = s.stands[from].seat; done(); const out = takeOut(s, w!.id); insert(s, out.w, to, seat, true); ev(s, "hook", seat, { q, a: { stand: out.stand, at: out.at, id: w!.id }, b: spot(s, w!.id) }); emptied(s, s.doer); recheck(s); break; }
  }
}
export { CHALLENGES };

// ── 每个人看到的局面 ──
export interface WireView { id: number; cut?: true; x?: true; flip?: true; /** 看不见就没有 */ c?: Wire["c"]; v?: number; tags: Tag[]; /** 自己的线为什么现在不能剪 */ why?: string; /** 队友的线为什么现在不能指 */ no?: string }
export interface StandView extends Omit<Stand, "wires"> { wires: WireView[] }
export interface View extends Omit<State, "stands" | "players" | "pile" | "deck" | "draw" | "queue" | "events" | "nano" | "cons" | "gear" | "ask" | "bet" | "hist" | "weak" | "askSeq" | "wireSeq" | "swapFrom"> {
  me: number; stands: StandView[]; players: (Omit<Player, "cons" | "cards"> & { cons: ConsId | null; cards: { v: number | null; up: boolean }[]; alive: boolean; skill: string | null })[];
  gear: { id: GearId | null; open: boolean; used: boolean; lock?: number; why: string | null }[]; deckLeft: number; nano: { pos: number; dir: 1 | -1; held: number } | null; cons: { cur: ConsId | null; left: number; pair: ConsId[]; extra: { at: number; c: ConsId }[]; off: number[]; dead: boolean };
  ask: Ask | null; asking: { seat: number; k: AskKind; v?: number } | null; bet: number | null; betVal: number | null; events: Ev[]; weak: boolean; roles: Role[];
  can: { turn: boolean; solos: Solo[]; fast: Solo[]; red: boolean; specials: Special[]; pass: Stuck | null; stuck: Stuck | null; snip: boolean; name: boolean; cons: boolean; accuse: boolean; coffee: boolean; foul: boolean; rule: ConsId | null } | null;
}
export function viewFor(s: State, me: number): View {
  const over = s.step === "over", turn = myTurn(s, me), dark = s.id === 50 && s.step !== "brief" && !over, seen = me >= 0;
  const { pile: _p, deck, draw, queue: _q, events, nano, cons, gear, ask, bet, hist: _h, weak, askSeq: _a, wireSeq: _w, swapFrom: _s, stands, players, ...rest } = s;
  const hideCons = s.id === 34 && !s.cons.dead && !over, stuck = turn ? stuckOf(s, me) : null;
  return {
    ...rest, me, valid: dark ? [] : s.valid, markers: dark || s.id === 67 && !over ? { red: [], yellow: [] } : s.markers,
    stands: stands.map(x => ({ ...x, wires: x.wires.map(w => {
      const show = over || w.cut || seen && (x.seat === me) !== !!w.flip, own = x.seat === me, base: WireView = { id: w.id, tags: w.tags, ...(w.cut ? { cut: true as const } : {}), ...(w.x ? { x: true as const } : {}), ...(w.flip ? { flip: true as const } : {}), ...(show ? { c: w.c, v: w.v } : {}) };
      if (!seen || w.cut || over) return base; if (own) { const why = blockOwn(s, me, w); if (why) base.why = why; } else { const no = blockAt(s, me, w.id); if (no) base.no = no; } return base;
    }) })),
    players: players.map((p, i) => ({ ...p, cons: hideCons && i !== me ? null : p.cons, cards: s.id === 29 && i !== me && !over ? p.cards.map(() => ({ v: null, up: false })) : p.cards, alive: alive(s, i), skill: i === me ? skillWhy(s, i) : null })),
    gear: gear.map(g => ({ id: g.down ? null : g.id, open: g.open, used: g.used, ...(g.lock ? { lock: g.lock } : {}), why: g.down ? "还没翻开" : usable(s, me, g.id) })), deckLeft: s.id === 23 ? deck.length : draw.length,
    nano: nano && { pos: nano.pos, dir: nano.dir, held: nano.wires.length }, cons: { cur: cons.cur, left: cons.deck.length, pair: cons.pair, extra: cons.extra, off: cons.off, dead: cons.dead },
    ask: ask && ask.seat === me ? ask : null, asking: ask && { seat: ask.seat, k: ask.k, ...(ask.v !== undefined && ask.k !== "pickHint" ? { v: ask.v } : {}) }, bet: bet?.by ?? null, betVal: bet && bet.by === me ? bet.v : null, events: events.map(e => e.t === "radar" ? { n: e.n, t: e.t, p: e.p, v: e.v, scope: "seat", yes: radarSeats(e, players) } : e), weak: seen && weak === me && !cons.dead, roles: seen && s.step === "brief" ? rolesFor(s, me) : [], goal: s.id === 23 && s.step === "setup" ? 0 : s.goal,
    can: !seen || over || s.step === "brief" ? null : { turn, solos: turn ? solos(s, me) : [], fast: turn && usable(s, me, "9-9") === null ? fastOf(s, me) : [], red: turn && mayRed(s, me), specials: turn ? specials(s, me) : [], stuck, pass: turn ? stuck ?? (mayPass(s) ? "dial" : null) : null, snip: s.step === "snip" && alive(s, me) && (mayRed(s, me) || leftAt(s, me).some(w => valOf(w) === s.top)), name: s.step === "snip" && me === s.captain, cons: s.id === 32 && me === s.captain && s.step === "turn" && !s.acted && !s.ask && !!s.cons.cur || s.id === 61 && alive(s, me) && !s.ask && s.step === "turn" && s.cons.deck.length > 0, accuse: s.id === 34 && turn && !s.cons.dead && !s.accused && s.weak !== me, coffee: turn && is(s, 69, 70) && s.coffee > 0 && living(s).length > 1, foul: s.id === 25 && me === s.captain && s.step === "turn" && !s.ask, rule: ruleOf(s, me) },
  };
}
/** 在等谁：开场看任务、抢着剪、限时关会同时等好几个人 */
export function waiting(s: State): number[] {
  if (s.step === "over") return []; if (s.step === "brief") return seq(s.n, 0).filter(i => !s.ready.includes(i)); if (s.ask) return [s.ask.seat]; if (s.step === "snip") return living(s); if (s.step === "free") return living(s).filter(i => eligible(s, i)); return [s.doer];
}
