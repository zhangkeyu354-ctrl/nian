// 神秘导语的自制合作地图：按原版照片量出来的「有多险」去排，让诅咒、陷阱和宝藏混在一起（2026-12-25，玩家反馈原来的太简单）。
// 用法：npx tsx scripts/landmarks-art/maps.ts [easy|standard] [种子]       生成 54 张和验证路线，写到 /tmp/ld-<玩法>.json
//       npx tsx scripts/landmarks-art/maps.ts report                       只量现在的地图，和原版比
// 原版的格局一张都不动，也不照抄：新图转、翻以后和任何一张至少差 MIN_DIFF 格。
import { writeFileSync } from "node:fs";
import { NEAR, SIZE, TURNS } from "../../packages/landmarks/src/hex.ts";
import { MAPS, SAMPLES } from "../../packages/landmarks/src/maps.ts";

type Coop = "easy" | "standard";
const COUNT: Record<Coop, string> = { easy: "cccagggttttwwwx", standard: "cccccaggggttttttwwwwx" };
const MIN_DIFF = 13, WATER = 7, STOCK = 32 - 3 - WATER;
let seed = 1; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const int = (n: number) => Math.floor(rnd() * n), avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const DIST = NEAR.map((_, from) => { const d = Array<number>(SIZE).fill(99), q = [from]; d[from] = 0; for (const x of q) for (const n of NEAR[x]) if (d[n] === 99) { d[n] = d[x] + 1; q.push(n); } return d; });
const TRIANGLES = NEAR.flatMap((l, a) => l.flatMap(b => b > a ? NEAR[b].filter(c => c > b && l.includes(c)).map(c => [a, b, c]) : []));

/** 一张图有多险。每项后面是「差多少算差一档」。 */
const SCALE = { 宝藏挨着诅咒: .2, 每份宝藏旁的诅咒: .25, 每份宝藏旁的诅咒和陷阱: .3, 诅咒离最近的宝藏: .3, 落单的诅咒: .7, 出发格旁的险: .9, 出发到宝藏: .3, 出发格旁的宝藏: .5, 出发到出口: .7, 诅咒抱团: .4, 宝藏抱团: .3, 宝藏旁的水: .3 };
type Shape = Record<keyof typeof SCALE, number>;
function shape(m: string | string[]): Shape {
  const at: Record<string, number[]> = { s: [], g: [], c: [], t: [], w: [], x: [], a: [], ".": [] }; for (let i = 0; i < SIZE; i++) at[m[i]].push(i);
  const near = (i: number, k: string) => { let n = 0; for (const j of NEAR[i]) if (k.includes(m[j])) n++; return n; }, home = (i: number) => Math.min(...at.s.map(s => DIST[i][s]));
  return { 宝藏挨着诅咒: avg(at.g.map(i => near(i, "c") ? 1 : 0)), 每份宝藏旁的诅咒: avg(at.g.map(i => near(i, "c"))), 每份宝藏旁的诅咒和陷阱: avg(at.g.map(i => near(i, "ct"))),
    诅咒离最近的宝藏: avg(at.c.map(i => Math.min(...at.g.map(g => DIST[i][g])))), 落单的诅咒: at.c.filter(i => !near(i, "g")).length, 出发格旁的险: [...at.c, ...at.t].filter(i => home(i) === 1).length,
    出发到宝藏: avg(at.g.map(home)), 出发格旁的宝藏: at.g.filter(i => home(i) === 1).length, 出发到出口: home(at.x[0]), 诅咒抱团: avg(at.c.map(i => near(i, "c"))), 宝藏抱团: avg(at.g.map(i => near(i, "g"))), 宝藏旁的水: avg(at.g.map(i => near(i, "w"))) };
}
/** 至少要做到的：入门 1 份、标准 2 份宝藏挨着诅咒，落单的诅咒不能多。 */
const floor = (mode: Coop, s: Shape) => mode === "easy" ? s.宝藏挨着诅咒 > .3 && s.落单的诅咒 <= 2 : s.宝藏挨着诅咒 >= .5 && s.落单的诅咒 <= 3;

/** 找一条不踩诅咒和陷阱、拿满宝藏再离岛的路。 */
function route(m: string): number[] | null {
  const all = Array.from(m).filter(c => c === "g").length, exit = m.indexOf("x");
  type N = { on: Set<number>; path: number[]; water: number; stock: number; gold: number };
  let beam: N[] = [{ on: new Set(Array.from(m).flatMap((c, i) => c === "s" ? [i] : [])), path: [], water: WATER, stock: STOCK, gold: 0 }];
  for (let step = 0; step < 20 && beam.length; step++) {
    const next = new Map<string, { n: N; v: number }>();
    for (const b of beam) for (const c of new Set([...b.on].flatMap(i => NEAR[i]))) {
      if (b.on.has(c) || "ct".includes(m[c]) || c === exit && b.gold < all) continue;
      if (c === exit) return [...b.path, c];
      let water = b.water - 1, stock = b.stock; if (m[c] === "w") { const add = Math.min(stock, WATER - water); water += add; stock -= add; } if (!water) continue;
      const on = new Set(b.on).add(c), gold = b.gold + (m[c] === "g" ? 1 : 0), key = [...on].sort((x, y) => x - y).join(), to = (i: number) => Math.min(...[...on].map(o => DIST[o][i]));
      const left = Array.from(m).flatMap((k, i) => k === "g" && !on.has(i) ? [to(i)] : []), v = gold * 6 + water - (left.length ? Math.min(...left) * 2 + avg(left) : to(exit) * 2) + (m[c] === "w" ? -1 : 0);
      if (!next.has(key) || next.get(key)!.v < v) next.set(key, { n: { on, path: [...b.path, c], water, stock, gold }, v });
    }
    beam = [...next.values()].sort((x, y) => y.v - x.v).slice(0, 150).map(x => x.n);
  }
  return null;
}

/** 模拟对局：向导照地图挑下一格，探险者六成半猜中，猜错就放到同一个旧词旁边的别的格子。返回离岛、拿满、撞两个诅咒的比例。 */
function play(m: string, games: number) {
  const all = Array.from(m).filter(c => c === "g").length, exit = m.indexOf("x"); let out = 0, full = 0, cursed = 0;
  for (let k = 0; k < games; k++) {
    const on = Array.from(m, c => c === "s"); let water = WATER, cap = WATER, stock = STOCK, gold = 0, curse = 0, charm = 0;
    for (;;) {
      const debt = curse > charm, cost = (i: number) => m[i] === "c" ? 30 : m[i] === "t" ? 5 : m[i] === "w" ? .8 : 1;
      const d = Array<number>(SIZE).fill(1e9), from = Array<number>(SIZE).fill(-1), steps = Array<number>(SIZE).fill(0), done = new Set<number>(); on.forEach((o, i) => { if (o) d[i] = 0; });
      for (;;) { let u = -1; for (let i = 0; i < SIZE; i++) if (!done.has(i) && d[i] < 1e9 && (u < 0 || d[i] < d[u])) u = i; if (u < 0) break; done.add(u); if (u === exit) continue; for (const n of NEAR[u]) if (!on[n] && d[u] + cost(n) < d[n]) { d[n] = d[u] + cost(n); from[n] = u; steps[n] = steps[u] + 1; } }
      const pick = (kind: string) => { let b = -1; for (let i = 0; i < SIZE; i++) if (!on[i] && m[i] === kind && (b < 0 || d[i] < d[b])) b = i; return b; }, g = pick("g"), w = pick("w"), a = pick("a");
      let goal = debt ? a : gold < all ? g : exit; const slack = water - (goal >= 0 ? steps[goal] : 0);
      if (goal !== exit && slack < 2) goal = !debt && gold > 0 && steps[exit] >= water - 1 ? exit : w >= 0 && steps[w] <= water ? w : gold > 0 && !debt ? exit : goal;
      if (goal < 0) goal = exit; let aim = goal; while (from[aim] >= 0 && !on[from[aim]]) aim = from[aim];
      const refs = NEAR[aim].filter(n => on[n]), ref = refs[int(refs.length)], others = NEAR[ref].filter(n => !on[n] && n !== aim), put = rnd() < .65 || !others.length ? aim : others[int(others.length)];
      water--; on[put] = true; const c = m[put];
      if (c === "g") gold++; if (c === "a") charm++; if (c === "c") curse++; if (c === "w") { const add = Math.max(0, Math.min(stock, cap - water)); water += add; stock -= add; } if (c === "t") { cap--; if (water) { water--; stock++; } }
      if (curse > 1) { cursed++; break; } if (c === "x") { if (gold && curse <= charm) { out++; if (gold === all) full++; } break; } if (!water) break;
    }
  }
  return { 离岛: out / games, 拿满: full / games, 撞两个诅咒: cursed / games };
}
const differ = (a: string, b: string) => Math.min(...TURNS.map(t => t.reduce((n, from, i) => n + (a[i] !== b[from] ? 1 : 0), 0)));

function report(mode: Coop) {
  const line = (list: readonly string[]) => { const s = list.map(shape), p = list.map(m => play(m, 400)); return { ...Object.fromEntries(Object.keys(SCALE).map(k => [k, avg(s.map(x => x[k as keyof Shape])).toFixed(2)])), ...Object.fromEntries(Object.keys(p[0]).map(k => [k, avg(p.map(x => x[k as "离岛"])).toFixed(2)])) }; };
  console.log(mode); console.table({ 自制: line(MAPS[mode]), 原版: line(SAMPLES[mode]) });
}
function make(mode: Coop) {
  const models = SAMPLES[mode].map(m => ({ shape: shape(m), win: play(m, 1500).离岛 })), done: { map: string; path: number[] }[] = [], keys = Object.keys(SCALE) as (keyof Shape)[];
  for (let i = 0; done.length < 54; i++) {
    const want = models[i % models.length], gap = (s: Shape) => keys.reduce((n, k) => n + ((s[k] - want.shape[k]) / SCALE[k]) ** 2, 0) + (floor(mode, s) ? 0 : 12);
    const cells = Array<string>(SIZE).fill("."); for (const c of TRIANGLES[int(TRIANGLES.length)]) cells[c] = "s";
    const free = cells.flatMap((c, k) => c === "." ? [k] : []); for (const k of COUNT[mode]) cells[free.splice(int(free.length), 1)[0]] = k;
    let now = gap(shape(cells)); const spots = cells.flatMap((c, k) => c === "s" ? [] : [k]);
    for (let step = 0, heat = 6; step < 5000; step++, heat *= .999) {
      const a = spots[int(spots.length)], b = spots[int(spots.length)]; if (cells[a] === cells[b]) continue;
      [cells[a], cells[b]] = [cells[b], cells[a]]; const then = gap(shape(cells)); if (then <= now || rnd() < Math.exp((now - then) / heat)) now = then; else [cells[a], cells[b]] = [cells[b], cells[a]];
    }
    const map = cells.join(""); if (now > 6 || !floor(mode, shape(map)) || [...SAMPLES[mode], ...done.map(d => d.map)].some(o => differ(map, o) < MIN_DIFF)) continue;
    if (Math.abs(play(map, 600).离岛 - want.win) > .12) continue;
    const path = route(map); if (path) done.push({ map, path });
    if (i > 3000) throw Error(`只凑到 ${done.length} 张`);
  }
  writeFileSync(`/tmp/ld-${mode}.json`, JSON.stringify({ maps: done.map(d => d.map), routes: done.map(d => d.path) })); console.log(mode, "54 张好了");
}
const what = process.argv[2] ?? "report"; seed = Number(process.argv[3] ?? 20261225);
if (what === "report") { report("easy"); report("standard"); } else make(what as Coop);
