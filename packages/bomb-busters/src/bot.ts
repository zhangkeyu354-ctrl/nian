/** 电脑玩家。只看这个座位自己能看到的局面，不碰底牌。 */
import { blockVal, GRID68, GRID70, mission, pairsFor, radarSeats, RED, sums, wiresOf, YEL, type Answer, type Ask, type ConsId, type GearId, type Move, type Rnd, type StandView, type State, type View, type WireView } from "./engine.ts";

/** 一根线可能是什么：key 是排序用的数，val 是报出来的数（13 黄、14 红） */
interface Kind { key: number; val: number; left: number; odds: number }
const C = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1], [1, 4, 6, 4, 1]];
const seq = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const valOf = (w: { c?: string; v?: number }) => w.c === undefined ? 0 : w.c === "b" ? w.v! : w.c === "y" ? YEL : RED;
const tagged = (w: WireView) => w.c === undefined ? w.tags.find(t => t.k === "n")?.v : undefined;

/** 还藏着的线各有几根 */
function kinds(v: View): Kind[] {
  const x = mission(v.id), use = wiresOf(x, v.n), seen = v.stands.flatMap(s => s.wires).filter(w => w.c !== undefined), hush = v.stands.flatMap(s => s.wires).map(tagged).filter(t => t !== undefined);
  const out: Kind[] = seq(x.blueTo ?? 12).map(val => ({ key: val, val, left: Math.max(0, 4 - seen.filter(w => w.c === "b" && w.v === val).length - hush.filter(t => t === val).length), odds: 1 }));
  const extra = (c: "r" | "y", list: { v: number }[], [n]: [number, number]) => {
    const step = c === "r" ? .5 : .1, all = list.length ? list.map(m => m.v) : v.id === 41 || v.id === 50 || v.id === 67 || n ? seq(11).map(i => +(i + step).toFixed(1)) : [], gone = seen.filter(w => w.c === c), rest = all.filter(k => !gone.some(w => w.v === k)), left = n - gone.length; if (!n || left <= 0 || !rest.length) return;
    const p = Math.min(.96, left / rest.length); for (const key of rest) out.push({ key, val: c === "r" ? RED : YEL, left: 1, odds: left >= rest.length ? 1 : p / (1 - p) });
  };
  extra("r", v.markers.red, use.red); extra("y", v.markers.yellow, use.yellow); return out.sort((a, b) => a.key - b.key);
}
export interface Read { /** p[i][数字] 这一架第 i 根是这个数字的可能 */ p: number[][]; /** 指这几根，至少有一根是 v 的可能 */ any: (at: number[], v: number) => number }
/** 一架线的可能性：按大小排好的线，从左到右数一遍所有排法 */
export function readStand(v: View, s: StandView, all = kinds(v), more: { at: number; val: number } | null = null): Read {
  const L = s.wires, line = L.map((_, i) => i).filter(i => !L[i].x && !L[i].flip), p = L.map(() => Array(15).fill(0) as number[]), pool = all.reduce((a, k) => a + k.left * k.odds, 0) || 1, owner = v.players[s.seat], single = owner.stands.length === 1;
  const none = new Set(owner.stands.flatMap(i => v.stands[i].side.filter(t => t.k === "none").map(t => t.v))), redAt = s.side.filter(t => t.k === "red").map(t => t.v + .5), no = new Set<number>(), yes = new Set<number>();
  // 雷达的「没有」适用于整个人；「有」不能推到双架中的任一架。
  for (let i = v.events.length - 1, cut = new Set<number>(); i >= 0; i--) { const e = v.events[i]; if (["swap", "hook", "grab", "deal"].includes(e.t)) break; if (e.t === "cut" && (e.wires as { stand: number }[]).some(w => v.stands[w.stand]?.seat === s.seat)) cut.add(e.val as number); if (e.t === "radar") { const n = e.v as number; if (!radarSeats(e, v.players)[s.seat]) no.add(n); else if (single && !cut.has(n)) yes.add(n); } }
  if (single) for (const c of owner.claims) yes.add(c);
  const fixed = L.map((w, i) => w.c !== undefined ? { key: w.v } : more?.at === i ? { val: more.val } : tagged(w) ? { val: tagged(w) } : null);
  L.forEach((w, i) => { if (w.c !== undefined) p[i][valOf(w)] = 1; else if (!line.includes(i)) for (const k of all) if (!(w.x && v.id === 35 && k.val > 12)) p[i][k.val] += k.left * k.odds / pool; });
  const n = line.length, V = [...all]; for (const f of fixed) if (f) { if (f.key !== undefined && !V.some(k => k.key === f.key)) V.push({ key: f.key, val: f.key % 1 === 0 ? f.key : 0, left: 0, odds: 1 }); if (f.val !== undefined && !V.some(k => k.val === f.val)) V.push({ key: f.val, val: f.val, left: 0, odds: 1 }); } V.sort((a, b) => a.key - b.key);
  const link = s.links.map(k => ({ k: k.k, a: line.indexOf(L.findIndex(w => w.id === k.a)) }));
  const weigh = (k: Kind, from: number, count: number, ban: Set<number> | null, ban2: number, soft: boolean) => {
    let free = 0; for (let i = from; i < from + count; i++) { const at = line[i], w = L[at], f = fixed[at]; if (f) { if (f.key !== undefined ? f.key !== k.key : f.val !== k.val) return 0; } else { free++; if (none.has(k.val) || no.has(k.val)) return 0; if (redAt.length && k.val === RED && !redAt.includes(k.key)) return 0; if (!soft) for (const t of w.tags) if (t.k === "not" && t.v === k.val || t.k === "par" && (k.val > 12 || k.val % 2 !== t.v) || t.k === "cnt" && (t.v !== count || k.val > 12)) return 0; if (ban && ban2 === k.val && ban.has(at)) return 0; } }
    if (!soft) { for (const l of link) { const a = l.a >= from && l.a < from + count, b = l.a + 1 >= from && l.a + 1 < from + count; if (l.k === "eq" ? a !== b : a && b) return 0; } if (!count && yes.has(k.val) && k.val <= 12) return .02; }
    return free > k.left ? 0 : (C[k.left] ?? C[4])[free] * k.odds ** free;
  };
  const pass = (ban: Set<number> | null, ban2: number, soft: boolean) => {
    const F = [Array(n + 1).fill(0) as number[]]; F[0][0] = 1;
    V.forEach((k, vi) => { const row = Array(n + 1).fill(0) as number[]; for (let i = 0; i <= n; i++) if (F[vi][i]) for (let c = 0; c <= 4 && i + c <= n; c++) { const w = weigh(k, i, c, ban, ban2, soft); if (w) row[i + c] += F[vi][i] * w; } F.push(row); }); return F;
  };
  let soft = false, F = pass(null, 0, false); if (!F[V.length][n]) { soft = true; F = pass(null, 0, true); } const Z = F[V.length][n];
  if (Z) {
    let B = Array(n + 1).fill(0) as number[]; B[n] = 1;
    for (let vi = V.length - 1; vi >= 0; vi--) { const row = Array(n + 1).fill(0) as number[]; for (let i = 0; i <= n; i++) for (let c = 0; c <= 4 && i + c <= n; c++) { if (!B[i + c]) continue; const w = weigh(V[vi], i, c, null, 0, soft); if (!w) continue; row[i] += w * B[i + c]; const m = F[vi][i] * w * B[i + c] / Z; if (m) for (let q = i; q < i + c; q++) if (L[line[q]].c === undefined) p[line[q]][V[vi].val] += m; } B = row; }
  } else for (const i of line) if (L[i].c === undefined) { const f = fixed[i]; if (f?.val) p[i][f.val] = 1; else for (const k of all) p[i][k.val] += k.left * k.odds / pool; }
  return { p, any: (at, val) => { if (!Z) return 1 - at.reduce((a, i) => a * (1 - p[i][val]), 1); if (at.some(i => fixed[i]?.val === val)) return 1; return Math.max(0, 1 - pass(new Set(at), val, soft)[V.length][n] / Z); } };
}

type Try = { m: Move; score: number; p: number };
const isBad = (v: View, val: number) => val === RED || !!v.danger && val === v.danger;
const extras = (v: View, val: number, ): { cards?: number[]; to?: number } => {
  if (v.id === 47) { const left = (gone: number[]) => { const nums = v.nums.map(c => gone.includes(c.v) ? { ...c, up: false } : c); return seq(12).filter(x => sums(nums, x).length).length; }; return { cards: best(sums(v.nums, val), c => left(c)) }; } if (v.id !== 49) return {};
  const mates = v.players.flatMap((p, i) => i !== v.me && p.alive ? [i] : []); return mates.length ? { to: mates.reduce((a, b) => v.players[b].oxy < v.players[a].oxy ? b : a) } : {};
};
/** 按现在的局面，把能剪的都算一遍，好的排前面 */
export function rank(v: View, tools: boolean): Try[] {
  const me = v.players[v.me], K = kinds(v), memo = new Map<number, Read>(), read = (i: number) => { let r = memo.get(i); if (!r) memo.set(i, r = readStand(v, v.stands[i], K)); return r; }, out: Try[] = [];
  const mine = me.stands.flatMap(i => v.stands[i].wires.map((w, at) => ({ w, at, i })).filter(x => !x.w.cut)), miss = v.stab ? .1 : v.id === 53 ? 12 - v.nano!.pos <= 2 ? 5 : .6 : v.dial <= 1 ? 5 : v.dial === 2 ? 1 : .55, dead = v.stab ? .1 : 12, rookie = (v.id === 14 || v.id === 28) && v.me === v.captain ? 12 : miss;
  const vals = [...new Set(mine.filter(x => !x.w.flip && !x.w.why && !isBad(v, valOf(x.w))).map(x => valOf(x.w)))], own = (val: number) => mine.find(x => !x.w.flip && !x.w.why && valOf(x.w) === val)!.w.id, hintVal = (val: number) => mine.filter(x => valOf(x.w) === val).length;
  const spots = v.stands.flatMap((s, i) => s.seat === v.me ? [] : s.wires.map((w, at) => ({ w, at, i })).filter(x => !x.w.cut && !x.w.no));
  for (const x of spots) {
    const p = read(x.i).p[x.at], sure = valOf(x.w), red = sure ? +isBad(v, sure) : p[RED] + (v.danger ? p[v.danger] : 0), flipFine = x.w.flip ? .3 : 0;
    for (const val of vals) { const q = sure ? +(sure === val) : p[val]; out.push({ m: { type: "CUT", own: own(val), val, at: [x.w.id], ...extras(v, val) }, p: q, score: q - (1 - q - red) * rookie - red * dead + (hintVal(val) === 1 ? .02 : 0) - flipFine + (v.nano && v.id === 53 && v.nano.pos === val ? q * .5 : 0) }); }
  }
  // 自己看不见的那根：要两边都对
  for (const b of mine.filter(x => x.w.flip)) { const p = read(b.i).p[b.at]; if (!b.w.why) for (const x of spots) { const q = read(x.i).p[x.at], sure = valOf(x.w); for (const val of [...seq(12), ...(v.yellows ? [YEL] : [])]) { const both = p[val] * (sure ? +(sure === val) : q[val]); if (both > .02 && v.can && !quickBlock(v, val)) out.push({ m: { type: "CUT", own: b.w.id, val, at: [x.w.id], ...extras(v, val) }, p: both, score: both - (1 - both) * 12 }); } } if (v.can?.red) out.push({ m: { type: "RED" }, p: p[RED], score: p[RED] - (1 - p[RED]) * 12 }); }
  for (const s of v.can?.solos ?? []) { if (s.why) continue; const p = s.guess ? s.slots.reduce((a, id) => { const x = mine.find(q => q.w.id === id)!; return x.w.flip ? a * read(x.i).p[x.at][s.val] : a; }, 1) : 1; out.push({ m: { type: "SOLO", slots: s.slots, val: s.val, ...extras(v, s.val) }, p, score: s.guess ? p - (1 - p) * 12 : 1.05 + (v.id === 53 ? (v.nano!.pos === s.val ? .5 : -.1) + (s.slots.length === 4 ? .3 : 0) : 0) }); }
  for (const s of v.can?.fast ?? []) if (!s.why) out.push({ m: { type: "SOLO", slots: s.slots.slice(0, 2), val: s.val, fast: true, ...extras(v, s.val) }, p: 1, score: tools ? .8 : -8 });
  if (v.can?.red && !mine.some(x => x.w.flip)) out.push({ m: { type: "RED" }, p: 1, score: 1.2 });
  for (const s of v.can?.specials ?? []) {
    const want = s.k === "red3" || s.k === "red1" ? RED : s.k === "yellow1" || s.k === "yellow3" ? YEL : s.val!, list = v.stands.flatMap((st, i) => st.wires.map((w, at) => ({ w, i, at, p: w.cut || s.count === 1 && st.seat === v.me ? 0 : w.c !== undefined ? +(valOf(w) === want) : read(i).p[at][want] }))).filter(x => x.p > 0).sort((a, b) => b.p - a.p), top = list.slice(0, s.count); if (top.length < s.count) continue;
    const p = top.reduce((a, x) => a * x.p, 1), soft = s.k === "yellow3" || s.k === "yellow1"; if (s.k === "red1" && p < .97) continue; out.push({ m: { type: "SPECIAL", slots: top.map(x => x.w.id), ...(s.k === "red1" ? { red: true } : {}) }, p, score: s.must ? 3 : p + .1 - (1 - p) * (soft ? miss : 12) });
  }
  if (tools) {
    const by: { with: "double" | "3" | "5" | "triple"; k: number; cost: number }[] = []; if (!me.skill && (me.role === "double" || me.role === "triple")) by.push({ with: me.role, k: me.role === "double" ? 2 : 3, cost: v.id === 58 ? 0 : .12 }); for (const id of ["3", "5"] as const) if (v.gear.some(g => g.id === id && !g.why)) by.push({ with: id, k: id === "3" ? 3 : 99, cost: .2 });
    for (const t of by) for (const [i, s] of v.stands.entries()) {
      if (s.seat === v.me) continue; const at = s.wires.flatMap((w, k) => !w.cut && !w.x && !w.flip && !w.no ? [k] : []); if (at.length < Math.min(t.k, 2) || t.with === "double" && at.length < 2) continue; const r = read(i);
      for (const val of vals) { if (val > 12) continue; const pick = t.k > 9 ? at : [...at].sort((a, b) => r.p[b][val] - r.p[a][val]).slice(0, t.k); if (t.k < 9 && r.p[pick[0]][val] < .12) continue; const p = r.any(pick, val), red = pick.reduce((a, k) => a * (r.p[k][RED] + (v.danger ? r.p[k][v.danger] : 0)), 1); out.push({ m: { type: "CUT", own: own(val), val, at: pick.map(k => s.wires[k].id), with: t.with, ...extras(v, val) }, p, score: p - (1 - p) * rookie - red * dead - t.cost }); }
    }
    const xy = !me.skill && me.role === "xy" ? "role" as const : v.gear.some(g => g.id === "10" && !g.why) ? "gear" as const : null;
    if (xy) for (const x of spots) { if (x.w.x || x.w.flip) continue; const p = read(x.i).p[x.at], [a, b] = vals.filter(q => q <= 12).sort((q, r) => p[r] - p[q]); if (!b) continue; const q = p[a] + p[b], red = p[RED] + (v.danger ? p[v.danger] : 0); out.push({ m: { type: "CUT", own: own(a), val: a, own2: own(b), val2: b, at: [x.w.id], xy }, p: q, score: q - (1 - q - red) * rookie - red * dead - .15 }); }
  }
  // 走钢丝：先想好剪完会让引爆盘走到哪里
  if (v.id === 68) for (const o of out) if (o.m.type === "CUT" || o.m.type === "SOLO") { const l = cells68(v, o.m.val); if (l.length) { const f = o.m.type === "SOLO" && o.m.slots.length === 4 ? l.reduce((a, k) => a + rope(v, k), 0) : Math.max(...l.map(k => rope(v, k))); o.score += f < -50 ? -11 * o.p : f * .3 * o.p; } }
  return out.sort((a, b) => b.score - a.score);
}
const cells68 = (v: View, val: number) => GRID68.flatMap(([a, b], r) => [a, b].flatMap((c, j) => c === val && !v.ticks.includes(r + ":" + j) ? [r + ":" + j] : []));
/** 划这一格有多好：别冲过头，也别退过起点，停在中间最安全 */
function rope(v: View, k: string) { const [r, c] = k.split(":").map(Number), d = GRID68[r][2], mid = Math.max(1.5, v.start * .6); if (r === 6 || !v.ticks.includes(r + ":" + (1 - c))) return d < 0 ? -.15 : 0; const to = v.dial - d; return to <= 0 || to > v.start ? -99 : Math.abs(v.dial - mid) - Math.abs(to - mid); }
/** 有多想现在动手（0 到 1）。谁都能动手的关，电脑按这个决定抢得快还是慢 */
export const eager = (v: View) => { const l = rank(v.step === "snip" ? { ...v, need: v.top } : v, false); if (v.can?.red) return 1; return Math.max(0, Math.min(1, v.step === "snip" ? l.find(x => x.m.type === "CUT" || x.m.type === "SOLO" ? x.m.val === v.top : false)?.p ?? 0 : l[0]?.p ?? 0)); };
/** 自己看不见的线，报这个数字这关让不让 */
const quickBlock = (v: View, val: number) => !!blockVal(v as unknown as State, v.me, val);

const best = <T>(l: T[], f: (x: T) => number, rnd?: Rnd) => { let out = l[0], top = -Infinity; for (const x of l) { const y = f(x) + (rnd ? rnd(1000) / 1e6 : 0); if (y > top) { top = y; out = x; } } return out; };
/** 站在队友那边看，这根线放了提示以后，整架能猜中多少 */
function clear(v: View, slot: number): number {
  const i = v.stands.findIndex(s => s.wires.some(w => w.id === slot)), s = v.stands[i], at = s.wires.findIndex(w => w.id === slot), blind: StandView = { ...s, wires: s.wires.map(w => w.cut ? w : { ...w, c: undefined, v: undefined }) }, eye = { ...v, stands: v.stands.map((x, k) => k === i ? blind : { ...x, wires: x.wires.map(w => w.cut ? w : { ...w, c: undefined, v: undefined }) }) } as View;
  const r = readStand(eye, blind, undefined, { at, val: valOf(s.wires[at]) }); return s.wires.reduce((a, w, k) => a + (w.cut ? 0 : r.p[k][valOf(w)] ** 2), 0);
}
function reply(v: View, a: Ask, rnd: Rnd): Answer {
  const any = <T>(l: T[]) => l[rnd(l.length)], me = v.players[v.me], mine = me.stands.flatMap(i => v.stands[i].wires.filter(w => !w.cut)), have = (n: number) => mine.filter(w => valOf(w) === n).length, wire = (id: number) => mine.find(w => w.id === id), mates = (l: number[]) => l.filter(i => i !== v.me);
  const holds = (seat: number, n: number) => seat === v.me ? +(have(n) > 0) : 1 - v.players[seat].stands.reduce((p, i) => { const s = v.stands[i], at = s.wires.flatMap((w, k) => w.cut ? [] : [k]); return p * (1 - (at.length ? readStand(v, s).any(at, n) : 0)); }, 1);
  switch (a.k) {
    case "hint": if (a.tag === "none") return { val: any(a.vals!) }; if (a.tag === "not") { const slot = any(a.slots!), val = valOf(wire(slot)!), l = a.vals!.filter(x => x !== val); return { slot, val: best(l, x => -Math.abs(x - Math.min(12, wire(slot)!.v ?? 6)) - +(x === val), rnd) }; } return { slot: best(a.slots!, id => clear(v, id), rnd) };
    case "pickCut": case "pickHint": return { slot: a.slots!.find(id => wire(id)?.tags.some(t => t.k === "n")) ?? best(a.slots!, id => -have(valOf(wire(id)!)), rnd) };
    case "place": return { slot: best(a.slots!, id => clear(v, id), rnd) }; case "swap": return { slot: best(a.slots!, id => valOf(wire(id)!) === RED ? -9 : -have(valOf(wire(id)!)) - wire(id)!.tags.length, rnd) };
    case "token": return { val: best(a.vals!, x => a.seats![0] === v.me ? have(x) && !mine.some(w => valOf(w) === x && w.tags.length) ? 5 - have(x) : 0 : have(x) + (x === YEL ? .5 : 0), rnd) };
    case "stand": return { seat: best(a.seats!, i => -v.stands[i].wires.length) }; case "side": { const l = v.nums; return { pick: have(l[0].v) >= have(l[l.length - 1].v) ? "left" : "right" }; }
    case "who": return { seat: have(a.v!) ? v.me : best(mates(a.seats!), i => holds(i, a.v!), rnd) }; case "bet": return { val: best(a.vals!, x => -v.stands.reduce((n, s) => n + s.wires.filter(w => w.cut && valOf(w) === x).length, 0) - have(x), rnd) };
    case "card": { const val = best(a.vals!, x => -have(x), rnd); return { val, seat: best(a.seats!, i => holds(i, val) - v.players[i].cards.filter(c => c.up).length * .05, rnd) }; }
    case "cell": { if (v.id !== 68) return { pick: any(a.picks!) }; return { pick: best(a.picks!, k => rope(v, k), rnd) }; }
    case "link": return { pick: best(a.picks!, k => (GRID70[+k].gift ? 1.5 : 0) + GRID70[+k].cells.reduce((n, c) => n + Math.min(1, have(c)), 0) + (GRID70[+k].cells.length ? 0 : -1), rnd) };
    case "heart": return { seat: a.seats!.includes(me.heart) ? me.heart : any(a.seats!) }; case "cons": return { pick: best(a.picks!, c => mine.filter(w => fitsCons(c as ConsId, valOf(w))).length, rnd) }; case "rotate": return { pick: "stay" };
    case "face": { const at = v.nano!.pos, count = (d: number) => v.nums.reduce((n, c, i) => n + (c.up && (i - at) * d >= 0 ? 1 : 0), 0); return { pick: count(1) >= count(-1) ? "right" : "left" }; }
  }
}
const fitsCons = (c: ConsId, x: number) => { return c === "A" ? x % 2 === 0 : c === "B" ? x % 2 === 1 : c === "C" ? x <= 6 : c === "D" ? x >= 7 && x <= 12 : x >= 4 && x <= 9; };

/** 电脑走一步。plain：只用最普通的走法，不动装备（替真人代走时用）。 */
export function botMove(v: View, rnd: Rnd, plain = false): Move | null {
  if (v.me < 0 || v.step === "over") return null; const me = v.players[v.me];
  if (v.step === "brief") { if (v.ready.includes(v.me)) return null; if (!plain && me.role === "double" && v.roles.length > 1 && rnd(3)) return { type: "ROLE", role: v.roles[1 + rnd(v.roles.length - 1)] }; return { type: "READY" }; }
  if (v.ask) return { type: "ANSWER", id: v.ask.id, answer: reply(v, v.ask, rnd) }; if (v.asking || !v.can) return null;
  if (v.step === "snip") return v.can.snip ? { type: "SNIP" } : v.can.name && v.top !== null ? { type: "NAME", seat: best(v.players.flatMap((p, i) => p.alive && i !== v.me ? [i] : []), i => 1 - v.players[i].stands.reduce((p, k) => { const s = v.stands[k], at = s.wires.flatMap((w, q) => w.cut ? [] : [q]); return p * (1 - (at.length ? readStand(v, s).any(at, v.top!) : 0)); }, 1), rnd) } : null;
  if (!v.can.turn) return null; const ready = (id: GearId) => !plain && v.gear.some(g => g.id === id && !g.why);
  if (ready("6") && v.dial <= 2 && v.id !== 68) return { type: "GEAR", id: "6" };
  const list = rank(v, !plain), top = list[0], hard = !top || top.p < .72;
  if (v.stab && top) return top.m;
  const calm = me.stands.flatMap(i => v.stands[i].wires.filter(w => !w.cut && w.c === "b" && !w.x && !w.flip && w.v !== v.danger && !w.tags.length));
  if (!plain && !v.stab && ready("4") && calm.length > 2) return { type: "GEAR", id: "4", slots: [best(v.id === 24 || v.id === 40 ? calm.filter(w => me.stands.some(i => v.stands[i].wires.includes(w) && v.stands[i].wires.filter(q => valOf(q) === w.v).length < 4)) : calm, w => clear(v, w.id), rnd)?.id ?? -1] };
  if (!plain && !v.stab) for (const id of ["1", "12"] as const) if (ready(id)) { const l = pairsFor(v as unknown as State, v.me, id === "12").filter(q => q.every(x => { const w = me.stands.flatMap(i => v.stands[i].wires).find(y => y.id === x)!; return !w.cut && w.c === "b" && !w.tags.length; })); if (l.length) return { type: "GEAR", id, slots: l[rnd(l.length)] }; }
  if (!plain && hard) {
    const want = top?.m.type === "CUT" ? top.m.val : 0;
    if (want > 0 && want <= 12 && !v.events.slice(-30).some(e => e.t === "radar" && e.v === want)) { if (ready("8")) return { type: "GEAR", id: "8", val: want }; if (me.role === "radar" && !me.skill) return { type: "SKILL", val: want }; }
    if (ready("9") && top && top.m.type !== "SPECIAL" && !(top.m.type === "CUT" && top.m.with)) return { type: "GEAR", id: "9" };
    if (ready("7") && me.used) return { type: "GEAR", id: "7", seats: [v.me, ...v.players.flatMap((p, i) => p.used && i !== v.me ? [i] : [])].slice(0, 2) };
  }
  if (top && (v.can.pass === null || top.score > (v.dial <= 1 ? -5.5 : -1.1))) return top.m;
  if (!plain && v.can.stuck) {
    const mates = v.players.flatMap((p, i) => p.alive && i !== v.me ? [i] : []); if (mates.length) { if (v.can.coffee) return { type: "COFFEE", seat: mates[rnd(mates.length)] }; if (ready("11")) return { type: "GEAR", id: "11", seat: mates[rnd(mates.length)] }; }
    if (v.can.cons && v.id === 61 && v.dial > 1) return { type: "CONS" };
  }
  if (v.can.pass) return { type: "PASS" }; return top?.m ?? null;
}
/** 倒计时到点时替人走的一步：不动装备。 */
export const safeMove = (v: View, rnd: Rnd): Move | null => botMove(v, rnd, true) ?? (v.step === "snip" && v.can?.name ? { type: "NAME", seat: best(v.players.flatMap((p, i) => p.alive ? [i] : []), () => rnd(100)) } : null);
