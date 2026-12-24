// 直接交手的八款小游戏的裁判。联机时由服务器开一张桌子，每个人只交自己的选择；每一步都是整数，方便核对。
// 纯数据，不碰画面；电脑和掉线的人由 autoTable 代出。
import { mindScores } from "./engine.ts";
import type { MiniId } from "./content.ts";

export type TableGame = "betray" | "minor" | "kick" | "rps" | "chest" | "liar" | "pass" | "tug";
export const TABLE_GAMES: readonly MiniId[] = ["betray", "minor", "kick", "rps", "chest", "liar", "pass", "tug"];
export const isTable = (g: MiniId): g is TableGame => TABLE_GAMES.includes(g);
export const MINOR_PAIRS: [string, string][] = [["火锅", "烧烤"], ["猫", "狗"], ["咸豆花", "甜豆花"], ["山里", "海边"], ["早起", "熬夜"]];

/** 每一步的结果，画面照着它演。 */
export type Note =
  | { k: "round"; pick: Record<number, number>; got: Record<number, number> }
  | { k: "kick"; by: number; to: number; shot: number; dive: number; goal: boolean }
  | { k: "rps"; say: Record<number, number>; real: Record<number, number>; win: number }
  | { k: "open"; p: number; i: number; v: number } | { k: "stop"; p: number; n: number }
  | { k: "call"; p: number; by: number; n: number; f: number; real: number; lose: number }
  | { k: "bang"; p: number };
export interface Table {
  g: TableGame; seats: number[]; /** 第几步，画面用来认新旧 */ no: number; round: number; at: number; sum: Record<number, number>; pick: Record<number, number>; notes: Note[]; over: boolean;
  /** 少数派：三道题 */ ask?: number[]; /** 石头剪刀布：放过的话 */ say?: Record<number, number> | null;
  /** 开箱：每个箱子里是什么（没开的对玩家是空的）、谁停了 */ box?: (number | null)[]; seen?: boolean[]; stop?: Record<number, 0 | 1 | 2>;
  /** 吹牛：每人几颗、点数（别人的看不到）、现在报到几个几、谁报的 */ dice?: Record<number, number>; hand?: Record<number, number[]>; bid?: { n: number; f: number; by: number };
  /** 炸弹：谁拿着、从什么时候拿的、什么时候炸 */ since?: number; fuse?: number; hold?: number; /** 拔河：绳子往第一个人那边是正的 */ rope?: number; end?: number; cool?: Record<number, number>; /** 每人下次最早什么时候能点 */ next?: Record<number, number>; /** 还有多久开始，只在开场那几秒有 */ wait?: number;
}
const R = Math.random, ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1)), shuffle = <X>(l: X[]) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = ri(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const have = (t: Table, f: number, l = t.seats) => l.reduce((a, p) => a + t.hand![p].filter((x) => x === f).length, 0);
export const liarTotal = (t: Table) => t.seats.reduce((a, p) => a + t.dice![p], 0);
const deal = (t: Table) => { t.hand = Object.fromEntries(t.seats.map((p) => [p, Array.from({ length: t.dice![p] }, () => ri(1, 6)).sort()])); t.bid = { n: 0, f: 0, by: -1 }; };
/** 拔河多长、多远算赢、点对点错各动多少 */
export const TUG = { ms: 15000, far: 110, good: 13, bad: 5, cool: 180, /** 绿区多宽 */ half: 0.34 };
/** 开始后 run 毫秒箭头在哪（-1 到 1），越来越快；每次路过绿区大约 0.2 秒，后面 0.14 秒 */
export const tugAt = (run: number) => Math.sin(Math.max(0, run) * (0.0034 + Math.max(0, run) / 20e6));

export function openTable(g: TableGame, seats: number[], now: number): Table {
  const t: Table = { g, seats: [...seats], no: 0, round: 0, at: ri(0, seats.length - 1), sum: Object.fromEntries(seats.map((p) => [p, 0])), pick: {}, notes: [], over: false };
  if (g === "minor") t.ask = shuffle([0, 1, 2, 3, 4]).slice(0, 3); if (g === "rps") t.say = null;
  if (g === "chest") { t.box = shuffle(seats.length > 4 ? [-1, -1, -1, -1, -1, 1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 8] : [-1, -1, -1, 1, 2, 2, 3, 3, 4, 5, 6, 8]); t.seen = t.box.map(() => false); t.stop = Object.fromEntries(seats.map((p) => [p, 0])); }
  if (g === "liar") { t.dice = Object.fromEntries(seats.map((p) => [p, 3])); deal(t); }
  if (g === "pass") { t.since = now; t.fuse = now + 9000 + R() * 11000; t.hold = 700 + R() * 1700; }
  if (g === "tug") { t.rope = 0; t.end = now + TUG.ms; t.cool = {}; t.next = {}; }
  return t;
}
/** 现在等谁。炸弹和拔河是抢时间的，不等人。 */
export function tableWaits(t: Table): number[] {
  if (t.over) return []; if (t.g === "pass" || t.g === "tug") return []; if (t.g === "chest" || t.g === "liar") return [t.seats[t.at]]; return t.seats.filter((p) => !(p in t.pick));
}
const note = (t: Table, n: Note) => { t.notes.push(n); };
/** 出一步。不合法就返回一句话，桌子不变。 */
export function playTable(t: Table, p: number, x: unknown, now: number): string | null {
  if (t.over) return "这场已经比完了"; if (!t.seats.includes(p)) return "你没有参加这一场"; if (!Number.isInteger(x)) return "选一个"; const v = x as number, bad = "不能这样选";
  if (t.g === "pass") { if (t.seats[t.at] !== p) return "炸弹不在你手里"; if (now - t.since! < 200) return "太快了"; toss(t, now); return null; }
  if (t.g === "tug") { /* 网络一卡，几下会挤在一起到，所以攒着的时间最多补 0.6 秒 */ const n = (t.next ??= {}), from = Math.max(n[p] ?? 0, now - 600); if (from > now) return "太快了"; n[p] = from + TUG.cool; t.cool![p] = now; const d = v === 1 ? TUG.good : -TUG.bad; t.rope! += p === t.seats[0] ? d : -d; t.no++; if (Math.abs(t.rope!) >= TUG.far) finishTug(t); return null; }
  if (!tableWaits(t).includes(p)) return "等一下别人";
  switch (t.g) {
    case "betray": case "minor": if (v !== 0 && v !== 1) return bad; t.pick[p] = v; if (tableWaits(t).length) break; { const got = mindScores(t.g, t.pick); for (const q of t.seats) t.sum[q] += got[q]; note(t, { k: "round", pick: t.pick, got }); t.pick = {}; if (++t.round >= (t.g === "betray" ? 4 : 3)) t.over = true; } break;
    case "kick": if (v < 0 || v > 2) return bad; t.pick[p] = v; if (tableWaits(t).length) break; {
      const by = t.seats[t.round % 2], to = t.seats[1 - t.round % 2], goal = t.pick[by] !== t.pick[to]; if (goal) t.sum[by]++; note(t, { k: "kick", by, to, shot: t.pick[by], dive: t.pick[to], goal }); t.pick = {}; const k = ++t.round, [a, b] = t.seats, left = (s: 0 | 1) => 3 - Math.ceil((k - s) / 2);
      t.over = k < 6 ? t.sum[a] > t.sum[b] + left(1) || t.sum[b] > t.sum[a] + left(0) : k >= 10 || (k % 2 === 0 && t.sum[a] !== t.sum[b]);
    } break;
    case "rps": if (v < 0 || v > (t.say ? 2 : 3)) return bad; t.pick[p] = v; if (tableWaits(t).length) break; if (!t.say) { t.say = t.pick; t.pick = {}; } else {
      const [a, b] = t.seats, d = (t.pick[b] - t.pick[a] + 3) % 3, win = d === 1 ? a : d === 2 ? b : -1; if (win >= 0) t.sum[win]++; note(t, { k: "rps", say: t.say, real: t.pick, win }); t.say = null; t.pick = {}; t.over = ++t.round >= 9 || Math.max(t.sum[a], t.sum[b]) >= 2;
    } break;
    case "chest": {
      if (v === 99) { if (!t.sum[p]) return "先开一个再收手"; t.stop![p] = 2; note(t, { k: "stop", p, n: t.sum[p] }); }
      else { if (!(v >= 0 && v < t.box!.length) || t.seen![v]) return "这个箱子开过了"; t.seen![v] = true; const w = t.box![v]!; if (w < 0) { t.stop![p] = 1; t.sum[p] = 0; } else t.sum[p] += w; note(t, { k: "open", p, i: v, v: w }); }
      t.over = t.seats.every((q) => t.stop![q]) || !t.box!.some((w, i) => !t.seen![i] && w! > 0); if (!t.over) do t.at = (t.at + 1) % t.seats.length; while (t.stop![t.seats[t.at]]); break;
    }
    case "liar": {
      const b = t.bid!; if (v === 0) {
        if (!b.n) return "你先报"; const real = have(t, b.f), lose = real >= b.n ? p : b.by; note(t, { k: "call", p, by: b.by, n: b.n, f: b.f, real, lose }); t.dice![lose]--; t.at = t.seats.indexOf(lose); if (++t.round >= 3) t.over = true; else { while (!t.dice![t.seats[t.at]]) t.at = (t.at + 1) % t.seats.length; deal(t); } if (t.over) for (const q of t.seats) t.sum[q] = t.dice![q]; break;
      }
      const n = Math.floor(v / 10), f = v % 10; if (f < 1 || f > 6 || n < 1 || n > liarTotal(t) || !(n > b.n || (n === b.n && f > b.f))) return "要报得比上家大"; t.bid = { n, f, by: p }; do t.at = (t.at + 1) % t.seats.length; while (!t.dice![t.seats[t.at]]); break;
    }
  }
  t.no++; return null;
}
function toss(t: Table, now: number) { const p = t.seats[t.at]; t.sum[p] += now - t.since!; let k = t.at; while (k === t.at) k = ri(0, t.seats.length - 1); t.at = k; t.since = now; t.hold = 500 + R() * 1900; t.no++; }
function finishTug(t: Table) { const r = Math.round(Math.max(-TUG.far, Math.min(TUG.far, t.rope!))); t.rope = r; t.sum = { [t.seats[0]]: r, [t.seats[1]]: -r }; t.over = true; t.no++; }
/** 时间往前走：炸弹会炸，电脑会传、会拉。auto 是由电脑代出的人。有变化就返回 true。 */
export function tickTable(t: Table, now: number, auto: (p: number) => boolean): boolean {
  if (t.over) return false;
  if (t.g === "pass") {
    if (now >= t.fuse!) { const p = t.seats[t.at]; for (const q of t.seats) t.sum[q] = Math.round((q === p ? 0 : t.sum[q]) / 100); note(t, { k: "bang", p }); t.over = true; t.no++; return true; }
    if (auto(t.seats[t.at]) && now - t.since! >= t.hold!) { toss(t, now); return true; } return false;
  }
  if (t.g === "tug") { if (now >= t.end!) { finishTug(t); return true; } let did = false; for (const p of t.seats) if (!t.over && auto(p) && now - (t.cool![p] ?? now - 500) >= 900 + (t.no * 137) % 500) { playTable(t, p, +(R() < 0.74), now); did = true; } return did; }
  return false;
}
/** 电脑或者掉线的人出什么。 */
export function autoTable(t: Table, p: number): number {
  switch (t.g) {
    case "betray": { const l = t.notes.at(-1), foe = t.seats.find((q) => q !== p)!; return l?.k === "round" && R() < 0.75 ? l.pick[foe] : +(R() < 0.65); }
    case "minor": return ri(0, 1); case "kick": return ri(0, 2); case "rps": return t.say ? (t.say[p] < 3 && R() < 0.45 ? t.say[p] : ri(0, 2)) : ri(0, 2);
    case "chest": { const o = t.box!.map((_, i) => i).filter((i) => !t.seen![i]), risk = o.filter((i) => t.box![i]! < 0).length / o.length, top = Math.max(0, ...t.seats.filter((q) => q !== p).map((q) => t.sum[q])), alone = t.seats.every((q) => q === p || t.stop![q]), n = t.sum[p]; return n && ((alone && n > top) || risk * n > (1 - risk) * 3.6 * (0.7 + R() * 0.7)) ? 99 : o[ri(0, o.length - 1)]; }
    case "liar": {
      const { n, f } = t.bid!, total = liarTotal(t), mine = (x: number) => have(t, x, [p]), rest = total - t.dice![p]; if (n && (n >= total || n - mine(f) > rest / 6 + 0.7 + R() * 1.1)) return 0;
      const best = [1, 2, 3, 4, 5, 6].map((x) => [mine(x) + R() * 0.5, x]).sort((a, b) => b[0] - a[0])[0][1], c = [[Math.max(n, 1), best], [n + 1, best]].find(([a, b]) => a <= total && (a > n || (a === n && b > f))); return c ? c[0] * 10 + c[1] : 0;
    }
    default: return 1;
  }
}
/** 给第 p 个人看的样子；-1 是旁观。别人还没亮出来的都遮住，时间换成“还有多久”。 */
export function peekTable(t: Table, p: number, now: number): Table {
  const o = structuredClone(t), hide = (r: Record<number, number>) => { for (const q in r) if (+q !== p) r[q] = -1; }; hide(o.pick); if (o.box) o.box = o.box.map((v, i) => (o.seen![i] || o.over ? v : null)); if (o.hand) for (const q of o.seats) if (q !== p) o.hand[q] = [];
  delete o.fuse; delete o.hold; delete o.cool; delete o.next; if (o.since !== undefined) o.since = now - o.since; if (o.end !== undefined) o.end = o.end - now; return o;
}
/** 比完以后每人的成绩，直接交给规则引擎。 */
export const tableScores = (t: Table) => ({ ...t.sum });
