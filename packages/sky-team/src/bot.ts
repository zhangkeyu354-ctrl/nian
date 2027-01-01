/** 电脑同伴。只用自己看得见的东西：自己的骰子和台面，不看对方的点数。 */
import { ALARMS, BLACK, blue, COFFEE, danger, dieAt, end, FUEL_IDLE, glide, has, ICE, LAST, landing, must, nextIntern, noGear, orange, other, quota, reach, sc, silenced, spotsOf, stops, stuck, TOKEN, waiting, why, windNow, type Kind, type Move, type Perk, type Seat, type State } from "./engine.ts";

const DEAD = -900;
/** 各项权重，用模拟对局调出来的 */
export const W: Record<string, number> = { late: 60, slow: 14, fast: 5, dice: 7, tilt: 4, radio: 24, here: 34, next: 14, gear: 21, flap: 23, brake: 20, cup: 7, focus: 11, ice: 24, train: 26, fuel: 1, push: 26, rush: 42, two: 1, bad: 120, re: 60, solo: 1, tiltgo: 45, hint: 20 };
/** 还要飞几格、还有几轮能飞 */
const rest = (s: State) => ({ far: end(s) - s.pos, left: LAST - s.alt });
/** 这一轮前进 go 格有多好 */
function goScore(s: State, go: number, axis: number, clean: boolean): number {
  const { far, left } = rest(s), S = sc(s), to = far - go; if (to < 0) return DEAD; if (to > 2 * (left - 1)) return DEAD + to;
  for (let i = 0; i < go; i++) { const tilt = S.track[s.pos + i][2]; if (tilt && !tilt.includes(axis)) return DEAD; if (s.planes[s.pos + i] > (clean && !i ? 1 : 0)) return DEAD; }
  const room = left - 1 + (orange(s) < 10 ? W.two : 0) * Math.min(1, left - 1), wish = far / left, cell = S.track[s.pos + go]; let v = -W.late * Math.max(0, to - room) - W.slow * Math.max(0, wish - go) - W.fast * Math.max(0, go - Math.ceil(wish)); v -= (cell[1] ?? 0) * W.dice + (cell[3] ?? 0) * 6; if (cell[4]) v -= 3; if (go && s.planes[s.pos + go]) v -= 4; return v;
}
function axisScore(s: State, a: number): number {
  if (Math.abs(a) >= 3) return DEAD; if (landing(s)) return a ? -500 - Math.abs(a) * 10 : 30; const S = sc(s), left = LAST - s.alt; let v = -(a * a) * (left <= 1 ? 9 : W.tilt);
  const tilt = S.track[s.pos][2]; if (tilt && !tilt.includes(a) && (!s.speed || glide(S))) v -= glide(S) ? 800 : W.tiltgo + (rest(s).far / Math.max(1, left)) * 40; if (s.speed) { const t = S.track[s.pos][2]; if (t && !t.includes(a)) v -= 10; } return v;
}
/** 对方有 m 颗看不见的骰子，能挑一颗最合适的：期望能拿到多少分 */
function best(m: number, f: (v: number) => number, cups = 0): number {
  const l = [1, 2, 3, 4, 5, 6].map(v => { let b = f(v); for (let c = 1; c <= cups; c++) for (const w of [v - c, v + c]) if (w >= 1 && w <= 6) b = Math.max(b, f(w) - W.cup * c); return b; }).sort((a, b) => a - b); let out = 0; m = Math.max(1, m); for (let i = 0; i < 6; i++) out += l[i] * (((i + 1) / 6) ** m - (i / 6) ** m); return out;
}
const free = (s: State, p: Seat) => { const need = must(s, p).filter(x => !s.spots[x]).length; return Math.max(1, Math.min(2.5 * W.solo, s.hands[p].length + s.aside[p] - (4 - quota(s)) - need + 1)); };
function speedScore(s: State, sum: number, clean: boolean, axis: number): number {
  const all = sum + windNow(s); if (landing(s)) { const top = stops(s); return top && all <= top ? 40 : -520 - (all - top) * 12; } const go = all <= blue(s) ? 0 : all <= orange(s) ? 1 : 2; return goScore(s, go, axis, clean);
}
/** 同伴能不能替我清掉眼前这一架 */
const helper = (s: State, p: Seat) => s.planes[s.pos] === 1 && (p === 0 ? !s.spots.radio1 || !s.spots.radio2 : !s.spots.radio0);
export function value(s: State, p: Seat, at: string, v: number, kind: Kind, deep = true): number {
  const S = sc(s), i = Number(at.slice(-1)), left = LAST - s.alt + 1; if (at.startsWith("alarm")) { const g = ALARMS[i].stops, use = g === "gear" ? s.gear.some(x => !x) : g === "flap" ? s.flaps.some(x => !x) : g === "brake" ? s.brake < 3 : g === "focus" ? s.coffee < 3 && left > 1 : s.planes.some(Boolean); return use ? g === "focus" ? 9 : 26 + 40 / left : 0; }
  if (silenced(s, at)) return -2; const group = at.replace(/[AB]?\d*$/, "");
  switch (group) {
    case "axis": { const o = s.spots[p || at === "axis1" ? "axis0" : "axis1"], sign = at === "axis1" ? 1 : -1; if (o) return axisScore(s, s.axis + sign * (v - o.v)); return best(free(s, other(p)), w => axisScore(s, s.axis + sign * (v - w)), s.coffee); }
    case "engine": {
      const o = s.spots[at === "engine0" ? "engine1" : "engine0"], ax = s.spots.axis0 && s.spots.axis1 ? s.axis : bestTilt(s), leak = has(S, "leak"), burn = (w: number) => leak ? -(Math.abs(v - w) + 1) * fuelWeight(s) + (s.fuel - Math.abs(v - w) - 1 < 0 ? DEAD : 0) : 0;
      const same = (w: number) => s.cfg.perks.includes("master") && v === w ? 9 : 0; if (o) return speedScore(s, v + o.v, false, ax) + burn(o.v) + same(o.v); return best(free(s, other(p)), w => speedScore(s, v + w, helper(s, p), ax) + burn(w) + same(w), s.coffee);
    }
    case "radio": { const to = s.pos + v - 1; if (to > end(s) || !s.planes[to]) return -1; const n = s.planes.reduce((a, b) => a + b, 0), near = to - s.pos; return W.radio + Math.min(40, n * 9 / left) + (near === 0 ? W.here : near === 1 ? W.next : 0) + (left === 1 ? 300 : left === 2 ? 40 : 0); }
    case "gear": return s.gear[i] ? 0 : pressure(s.gear.filter(x => !x).length, left, W.gear);
    case "flap": return s.flaps[i] ? 0 : pressure(s.flaps.filter(x => !x).length, left, W.flap);
    case "brake": return s.brake > i ? 0 : i < 2 ? pressure(2 - s.brake, left, W.brake) : left === 1 && s.speed ? 0 : 12 + 26 / left;
    case "ice": { const twin = s.spots[at.replace(/([AB])/, x => x === "A" ? "B" : "A")], n = ICE.length - s.brake; if (twin) return pressure(n, left, 60) + 30; const mine = s.hands[p].filter(d => d.v === v).length; return pressure(n, left, at.includes("A") ? W.ice : W.ice - 4) * (mine > 1 && p === 0 ? 1.4 : .8) - (s.hands[other(p)].length ? 0 : 30); }
    case "focus": return s.coffee >= COFFEE ? 0 : left === 1 ? 2 : W.focus + (left < 4 ? 5 : 0);
    case "fuel": { const ends = s.fuel - v; return ends < 0 ? DEAD : (FUEL_IDLE - v) * fuelWeight(s) * W.fuel; }
    case "train": { const k = nextIntern(s, i as Seat), n = s.interns.filter(Boolean).length; let use = 0; if (deep && k >= 0) for (const x of spotsOf(s.cfg.id)) if (x.id !== at && !why(s, p, x.id, s.interns[k], "token")) use = Math.max(use, Math.min(60, value(s, p, x.id, s.interns[k], "token", false))); return pressure(n, left, W.train) + use * .75; }
  } return 0;
}
const pressure = (n: number, left: number, base: number) => base + (n >= left * 1.4 ? W.rush : n >= left ? W.push : 12 * n / left) + (left <= 1 ? 200 : 0);
const fuelWeight = (s: State) => { const S = sc(s), left = LAST - s.alt + 1, per = s.fuel / left; return has(S, "leak") ? per < 2 ? 14 : per < 3.4 ? 7 : 3 : per < 1.5 ? 16 : per < 3.5 ? 12 : per < 6 ? 6 : 1; };
/** 还没调姿态时，假定能调到这一格准许的样子 */
const bestTilt = (s: State) => { const t = sc(s).track[s.pos][2]; return !t || t.includes(s.axis) ? s.axis : t.reduce((a, b) => Math.abs(b - s.axis) < Math.abs(a - s.axis) ? b : a); };

interface Plan { total: number; list: { die: number; at: string; v: number; gain: number }[] }
/** 把手里的骰子一起排一遍，看怎么分最划算 */
export function plan(s: State, p: Seat, dice = s.hands[p]): Plan {
  const need = must(s, p).filter(x => !s.spots[x]), slots = spotsOf(s.cfg.id), rows = dice.map(d => { const l: Plan["list"] = []; const cups = new Map<string, Plan["list"][number]>(); for (const x of slots) for (const v of reach(s, { v: d.v, kind: "die" })) { if (why(s, p, x.id, v, "die")) continue; const cost = Math.abs(v - d.v), gain = value(s, p, x.id, v, "die") - cost * (LAST === s.alt ? 1 : W.cup), key = x.id + (cost ? "c" : ""), old = cups.get(key); if (!old || gain > old.gain) cups.set(key, { die: d.id, at: x.id, v, gain }); } l.push(...cups.values()); l.sort((a, b) => b.gain - a.gain); return l.filter((x, i) => i < 6 || need.includes(x.at)); });
  let top: Plan = { total: -Infinity, list: [] }; const used = new Set<string>(), now: Plan["list"] = [], spare = s.aside[p] + dice.length - (4 - quota(s));
  const go = (i: number, sum: number, cups: number) => {
    if (i === rows.length) { const miss = need.filter(x => !used.has(x)).length, later = s.aside[p]; const total = sum - Math.max(0, miss - later) * 2000 - Math.min(miss, later) * 12; if (total > top.total) top = { total, list: [...now] }; return; }
    if (4 - quota(s) && now.length < spare) { /* 滑翔时每人留一颗 */ } const d = dice[i]; if (quota(s) < 4 || !rows[i].length) go(i + 1, sum - (rows[i].length ? now.length + rows.length - i - 1 < spare ? 5000 : 0 : 0), cups);
    for (const x of rows[i]) { const same = x.at.replace(/\d$/, ""), rep = ["focus", "radio"].includes(same); if (used.has(x.at)) continue; const c = Math.abs(x.v - d.v); if (c > cups) continue; if (same === "focus" && used.has("focus" + (Number(x.at.slice(-1)) - 1)) === false && x.at !== first(s, "focus")) continue; let g = x.gain; if (rep && same === "radio" && [...now].some(y => y.at.startsWith("radio") && y.v === x.v && s.planes[s.pos + x.v - 1] < 2)) g = -1; used.add(x.at); now.push({ ...x, gain: g }); go(i + 1, sum + g, cups - c); now.pop(); used.delete(x.at); }
  };
  go(0, 0, s.coffee); return top;
}
const first = (s: State, g: string) => [0, 1, 2].map(i => g + i).find(x => !s.spots[x]);
/** 同一套排法里先放哪一颗 */
function urgency(s: State, p: Seat, x: Plan["list"][number]): number {
  const o = x.at.startsWith("axis") ? s.spots["axis" + other(p)] : x.at.startsWith("engine") ? s.spots["engine" + other(p)] : null, here = s.planes[s.pos] > 0, tilt = sc(s).track[s.pos][2], fits = !tilt || tilt.includes(s.axis);
  if (x.at.startsWith("radio")) return x.gain > 0 ? s.pos + x.v - 1 === s.pos ? 95 : 48 : 1; if (x.at.startsWith("axis")) return o ? 80 : 62;
  if (x.at.startsWith("engine")) { if (o && x.gain < DEAD / 2) return 0; if (landing(s)) return o ? 40 : 20; return o ? s.spots.axis0 && s.spots.axis1 ? 70 : fits ? 58 : 12 : here ? 44 : 60; }
  if (x.at.startsWith("ice")) return s.spots[x.at.replace(/([AB])/, y => y === "A" ? "B" : "A")] ? 85 : 72; if (x.at.startsWith("brake")) return landing(s) ? 75 : 40; if (x.at.startsWith("alarm")) return 82; if (x.at.startsWith("train")) return 64; if (x.at === "fuel") return 50; if (x.at.startsWith("focus")) return 55; return 42;
}
const strongest = (l: Perk[], s: Pick<State, "cfg">) => l.filter(p => !s.cfg.perks.includes(p));
/** 电脑帮忙挑能力时的顺序 */
export const PERK_ORDER: Perk[] = ["sync", "team", "control", "master", "antic", "adapt"];
export const suggest = (s: Pick<State, "cfg">) => strongest(PERK_ORDER, s);

export function decide(s: State, p: Seat): Move | null {
  if (!waiting(s).includes(p)) return null; const has2 = (k: Perk) => s.cfg.perks.includes(k);
  switch (s.step) {
    case "talk": return { type: "READY" };
    case "antic": { const now = plan(s, p).total; let pick: number | null = null, top = 6; for (const d of s.hands[p]) { const avg = expect(s, p, [d.id]) - now; if (avg > top) { top = avg; pick = d.id; } } return { type: "ANTIC", die: pick }; }
    case "reroll": { const l = s.hands[p], sets = subsets(l.map(d => d.id)); let top = plan(s, p).total + 4, dice: number[] = []; for (const x of sets) { const v = expect(s, p, x); if (v > top) { top = v; dice = x; } } if (s.ask!.back === "black" && p === 1 && value(s, 1, "focus0", s.black!, "black") >= 0 && bestSolo(s, 1, BLACK).gain < 12) dice = [...dice, BLACK]; return { type: "PICK", dice }; }
    case "swap": { const l = plan(s, p).list, d = [...s.hands[p]].sort((a, b) => (l.find(x => x.die === a.id)?.gain ?? -9) - (l.find(x => x.die === b.id)?.gain ?? -9))[0]; return d ? { type: "SWAP", die: d.id } : { type: "SWAP_BACK" }; }
    case "token": case "black": { const id = s.step === "token" ? TOKEN : BLACK; if (stuck(s, p)) return { type: "PASS", die: id }; const x = bestSolo(s, p, id); return { type: "PLACE", die: id, at: x.at, v: x.v }; }
    case "turn": {
      if (stuck(s, p)) return { type: "PASS", die: s.hands[p][0].id }; const pl = plan(s, p), bad = pl.total < -W.bad;
      if (bad || pl.total < 25 && s.alt >= 5) { if (has2("adapt") && !s.used.flip[p]) for (const d of s.hands[p]) if (plan(s, p, s.hands[p].map(x => x === d ? { ...x, v: 7 - x.v } : x)).total > pl.total + 60) return { type: "FLIP", die: d.id }; if (bad && s.rerolls && s.hands[p].length > 1 && expect(s, p, s.hands[p].map(d => d.id)) > pl.total + W.re) return { type: "REROLL" }; }
      const l = [...pl.list].sort((a, b) => urgency(s, p, b) - urgency(s, p, a)); for (const x of l) { const m = { type: "PLACE" as const, die: x.die, at: x.at, v: x.v }; if (!/^(axis|engine|fuel)/.test(x.at) || !danger(s, p, m)) return m; } if (l[0]) return { type: "PLACE", die: l[0].die, at: l[0].at, v: l[0].v }; const d = s.hands[p][0], x = bestSolo(s, p, d.id); return { type: "PLACE", die: d.id, at: x.at, v: x.v };
    }
  } return null;
}
function bestSolo(s: State, p: Seat, id: number): { at: string; v: number; gain: number } {
  const d = dieAt(s, p, id)!; let top = { at: "", v: d.v, gain: -Infinity }; for (const x of spotsOf(s.cfg.id)) for (const v of reach(s, d)) { if (why(s, p, x.id, v, d.kind)) continue; let gain = value(s, id === BLACK && /(axis|engine)0/.test(x.id) ? 0 : p, x.id, v, d.kind) - 7 * Math.abs(v - d.v); if (/axis|engine/.test(x.id)) gain -= 25; if (gain > top.gain) top = { at: x.id, v, gain }; } return top;
}
/** 重掷这几颗以后大概能排出多好：固定抽几组点数算平均，同一局面每次算出来都一样 */
const TRY = [[1, 4, 6, 3], [2, 5, 1, 6], [3, 6, 2, 1], [4, 1, 5, 2], [5, 2, 3, 4], [6, 3, 4, 5]];
function expect(s: State, p: Seat, ids: number[]): number { let t = 0; for (const r of TRY) t += Math.max(-700, plan(s, p, s.hands[p].map(d => { const i = ids.indexOf(d.id); return i < 0 ? d : { id: d.id, v: r[i] }; })).total); return t / TRY.length; }
const subsets = (l: number[]) => Array.from({ length: (1 << l.length) - 1 }, (_, m) => l.filter((_, i) => m + 1 >> i & 1));
/** 掷骰前电脑会说的话：这一轮它想往前飞几格，还有最急的那件事 */
export function advise(s: State): ("stay" | "go1" | "go2" | "here" | "level" | "alarm" | "brake" | "low")[] {
  const out: ReturnType<typeof advise> = []; if (landing(s)) return s.axis ? ["level", "low"] : ["low"]; if (!glide(sc(s))) { const l = [0, 1, 2].map(g => goScore(s, g, bestTilt(s), true)); out.push((["stay", "go1", "go2"] as const)[l.indexOf(Math.max(...l))]); }
  if (s.planes[s.pos]) out.push("here"); else if (s.alarms.some(a => a.s === "on")) out.push("alarm"); else if (Math.abs(s.axis) === 2) out.push("level"); else if (s.alt >= 4 && !stops(s)) out.push("brake"); return out;
}
