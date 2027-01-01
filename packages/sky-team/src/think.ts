/** 电脑同伴想得深一点的那一步：猜几种对方手里的骰子，把这一轮剩下的飞完，看哪种走法以后更容易落地。只用自己看得见的东西。 */
import { alarmSet, apply, dieAt, landing, must, options, quota, stuck, TOKEN, BLACK, waiting, type Move, type Rng, type Seat, type State } from "./engine.ts";
import { value } from "./bot.ts";
import { chance } from "./sense.ts";
type Place = Extract<Move, { type: "PLACE" }>;
/** 粗略排个序：每颗骰子每个位置值多少，再扣掉「轴线和引擎以后就没有合适骰子了」的损失 */
export function rough(s: State, p: Seat): { m: Place; g: number }[] {
  const ids = s.step === "token" ? [TOKEN] : s.step === "black" ? [BLACK] : s.hands[p].map(d => d.id), need = must(s, p).filter(x => !s.spots[x]), spare = s.hands[p].length + s.aside[p] - (4 - quota(s)), tight = s.step === "turn" && spare <= need.length, l: { m: Place; g: number }[] = [], seen = new Set<string>(), here = s.planes[s.pos] > 0, last = landing(s), cup = last ? 1 : 6;
  const memo = new Map<string, number>(), worth = (at: string, v: number) => { const k = at + v; let g = memo.get(k); if (g === undefined) memo.set(k, g = value(s, p, at, v, "die")); return g; };
  const fit = (at: string, v: number) => { let g = -Infinity; for (let w = Math.max(1, v - s.coffee); w <= Math.min(6, v + s.coffee); w++) g = Math.max(g, worth(at, w) - Math.abs(w - v) * cup); return g; };
  /** 手里剩这几颗时，必放的位置最好能放成什么样 */
  const keep = (vs: number[], spots: string[]): number => { if (!spots.length) return 0; const [a, b] = spots, extra = s.aside[p] ? -20 : -2500; if (!vs.length) return extra * spots.length; let top = extra * spots.length; for (let i = 0; i < vs.length; i++) { const x = fit(a, vs[i]); if (!b) { top = Math.max(top, x); continue; } let y = extra; for (let j = 0; j < vs.length; j++) if (j !== i) y = Math.max(y, fit(b, vs[j])); top = Math.max(top, x + y); } return top; };
  const hand = s.hands[p].map(d => d.v), base = need.length ? keep(hand, need) : 0;
  for (const id of ids) { const d = dieAt(s, p, id)!, mine = s.step === "turn" ? s.hands[p].filter(x => x.id !== id).map(x => x.v) : hand; for (const o of options(s, p, id)) {
    const g0 = o.at.replace(/\d$/, ""), k = (g0 === "focus" || g0 === "radio" ? g0 : o.at) + ":" + d.v + ">" + o.v; if (seen.has(k)) continue; seen.add(k); if (tight && !need.includes(o.at)) continue; const cost = Math.abs(o.v - d.v); if (cost && g0 === "focus") continue; const own = d.kind === "die" ? worth(o.at, o.v) : value(s, p, o.at, o.v, d.kind); let g = own - cost * cup + keep(mine, need.filter(x => x !== o.at)) - base;
    // 先做不等人的事，再定姿态，最后才推油门
    if (o.at.startsWith("axis")) g += s.spots["axis" + (1 - p)] ? 30 : 16; else if (o.at.startsWith("engine")) g += last ? -10 : s.spots["engine" + (1 - p)] ? here ? -8 : 18 : here ? -30 : 2; else if (g0 === "radio" && s.pos + o.v - 1 === s.pos && here) g += 25; else if (g0.startsWith("brake") && last) g += 20; l.push({ m: { type: "PLACE", die: id, at: o.at, v: o.v }, g }); } }
  return l.sort((a, b) => b.g - a.g);
}
export function quick(s: State, p: Seat): Move {
  if (s.step === "talk") return { type: "READY" }; if (s.step === "antic") return { type: "ANTIC", die: null }; if (s.step === "swap") return { type: "SWAP_BACK" };
  if (s.step === "reroll") { const need = 3.4; return { type: "PICK", dice: s.hands[p].filter(d => landing(s) ? d.v > need : rough({ ...s, step: "turn" }, p).filter(x => x.m.die === d.id)[0]?.g < 14).map(d => d.id) }; }
  if (stuck(s, p)) return { type: "PASS", die: s.step === "token" ? TOKEN : s.step === "black" ? BLACK : s.hands[p][0].id }; const l = rough(s, p); if (!l.length) { const id = s.step === "token" ? TOKEN : s.step === "black" ? BLACK : s.hands[p].find(d => options(s, p, d.id).length)!.id, o = options(s, p, id)[0]; return { type: "PLACE", die: id, at: o.at, v: o.v }; } return l[0].m;
}
/** 把这一轮飞完，估一估以后能不能落地 */
function out(s: State, rng: Rng): number { const alt = s.alt; for (let k = 0; k < 40 && s.step !== "over" && s.alt === alt; k++) { const p = waiting(s)[0]; apply(s, p, quick(s, p), rng); } return s.result ? s.result.win ? 1 : 0 : chance(s); }
export const mix = (seed: number): Rng => { let a = seed | 0; return n => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); }; };
const deal = (s: State, p: Seat, rng: Rng) => { const t = structuredClone(s); for (const d of t.hands[1 - p]) d.v = rng(6) + 1;
  // 没翻开的警报、同伴挑了哪颗来换，自己看不见，也要猜一个
  const rest = alarmSet(t.cfg.id).filter(n => !t.alarms.some(a => a.n === n)); for (const a of t.alarms) if (!a.n) a.n = rest.splice(rng(rest.length), 1)[0];
  const pick = t.ask?.pick; if (pick?.[1 - p] === -1) pick[1 - p] = t.hands[1 - p][rng(t.hands[1 - p].length)]?.id ?? null; return t; };
/** 几种走法各试 n 次，同一次用同样的骰子，挑平均最好的 */
export function weigh(s: State, p: Seat, list: Move[], n: number, seed = s.seq * 7919 + p): { m: Move; v: number }[] { return list.map(m => { let t = 0; for (let i = 0; i < n; i++) { const r = mix(seed + i * 104729), x = deal(s, p, r); try { apply(x, p, m, r); } catch { return { m, v: -1 }; } t += out(x, r); } return { m, v: t / n }; }).sort((a, b) => b.v - a.v); }
export function think(s: State, p: Seat, n = 10, wide = 7): Move {
  if (s.step === "talk") return { type: "READY" }; const list: Move[] = [];
  if (["turn", "token", "black"].includes(s.step)) { if (stuck(s, p)) return quick(s, p); const l = rough(s, p), seen = new Set<string>(); for (const x of l) { const k = x.m.at.replace(/\d$/, ""); if (list.length < wide || !seen.has(k)) list.push(x.m); seen.add(k); if (list.length >= wide + 3) break; } if (s.step === "turn") { if (s.rerolls && s.hands[p].length > 1) list.push({ type: "REROLL" }); if (s.cfg.perks.includes("adapt") && !s.used.flip[p]) for (const d of s.hands[p]) list.push({ type: "FLIP", die: d.id }); } }
  else if (s.step === "antic") { list.push({ type: "ANTIC", die: null }, ...s.hands[p].map(d => ({ type: "ANTIC" as const, die: d.id }))); }
  else if (s.step === "reroll") { const l = s.hands[p].map(d => d.id); for (let m = 0; m < 1 << l.length; m++) list.push({ type: "PICK", dice: l.filter((_, i) => m >> i & 1) }); }
  else if (s.step === "swap") { list.push({ type: "SWAP_BACK" }, ...s.hands[p].map(d => ({ type: "SWAP" as const, die: d.id }))); }
  if (!list.length) return quick(s, p); if (list.length === 1) return list[0]; const l = weigh(s, p, list, Math.max(3, Math.round(n / 2))).slice(0, 4); return weigh(s, p, l.map(x => x.m), n, s.seq * 31 + 5)[0].m;
}
