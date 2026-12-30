import { CORNERS, DIRS, RES, shuffle, topo, YIELD, type Board, type Hex, type Res, type Terrain } from "./board.ts";
import { actor, builtAt, checkWin, finish, isRes, left, pay, say, sum, T, type Five, type Rng, type State } from "./engine.ts";
import { EP_MAPS } from "./ep-maps.ts";
/** 探险家与海盗：五个剧本共用一套船运、探索和任务。规则出处见 docs/catan/规则核对表.md。 */
export type EpId = "EP1" | "EP2" | "EP3" | "EP4" | "EP5";
export type Cargo = "settler" | "crew" | "fish" | "spice";
export type Quest = "lair" | "fish" | "spice";
/** 香料村落的三种本领：快航、赶海盗、换金币 */
export type Skill = "swift" | "guard" | "gold";
export const QUESTS: Record<EpId, Quest[]> = { EP1: [], EP2: ["lair"], EP3: ["lair", "fish"], EP4: ["fish", "spice"], EP5: ["lair", "fish", "spice"] };
/** 任务轨每一格值几分 */
export const TRACK: Record<Quest, number[]> = { lair: [0, 1, 1, 2, 2, 2, 3, 3], fish: [0, 1, 1, 2, 2, 2, 3, 3], spice: [0, 1, 1, 2, 2, 3, 3] };
export const BULK: Record<Cargo, number> = { settler: 2, fish: 2, crew: 1, spice: 1 };
export const EP_COST = { harbor: [0, 0, 0, 2, 2] as Five, ship: [1, 0, 1, 0, 0] as Five, settler: [1, 1, 1, 1, 0] as Five, crew: [0, 0, 1, 0, 1] as Five };
export const EP_LIMIT = { ship: 3, settler: 2, crew: 9, harbor: 4 };
export const MP = 4, HOLD = 2;
/** 巢穴标记背面的数字。旧版实物六枚；2025 版能直接看到的是 2、3、8，其余 CHECK_REQUIRED。5–6 人扩展多 9、10 两枚（2025 版实物图） */
const DENS = [2, 3, 5, 6, 8, 11], DENS56 = [9, 10];
export interface Boat { id: number; by: number; e: number; load: Cargo[]; /** 这回合还剩几步；-1 是还没动 */ mp: number; /** 这回合付过羊毛、付过过路费、试着赶过海盗 */ wool: boolean; toll: boolean; tried: boolean }
export interface Lair { h: number; men: number[]; /** 打下来了没有，打下来那回合的 tick */ won: number | null }
export interface Farm { h: number; skill: Skill; sacks: number; men: number[] }
interface Fog { t: Terrain[]; n: number[]; skill: Skill[]; shoal: number[] }
type Step = { p: number; k: "harbor" | "settle" | "road" | "ship"; by?: number };
export interface Expedition {
  id: EpId; gold: number[]; boats: Boat[]; next: number; /** 港湾村里放着什么 */ quay: Record<number, Cargo[]>; lairs: Lair[]; farms: Farm[]; dens: number[];
  /** 鱼群：哪块地、几点、现在有没有鱼 */ shoals: { h: number; n: number; fish: boolean }[]; corsair: { by: number; h: number } | null; /** 赶海盗、掷 7 之后回到哪个阶段 */ back: "main" | "sail";
  track: Record<Quest, number[]>; lead: Record<Quest, number | null>; fog: [Fog, Fog]; /** 盖着的地是鹦鹉区还是大雁区 */ side: Record<number, 0 | 1>; /** 起始岛上的地 */ home: number[]; council: number | null; docks: number[];
  /** 这回合：两金币换资源几次、一张换一金币几次、撒过网没有、正在走的船 */ buys: number; quick: number; cast: boolean; now: number | null; todo: Step[];
}
export type EpMove =
  | { type: "LAUNCH"; e: number; scrap?: number } | { type: "HIRE"; what: "settler" | "crew"; v?: number; id?: number; toss?: boolean } | { type: "VOYAGE"; id: number; e: number } | { type: "WOOL"; id: number } | { type: "SHIFT"; id: number; v: number; ship: Cargo[] }
  | { type: "LAND"; id: number; h: number; n: number } | { type: "EMBARK"; id: number; h: number; n: number } | { type: "FOUND"; id: number; v: number } | { type: "CAST" } | { type: "HAUL"; id: number; h: number } | { type: "SELLOFF"; id: number } | { type: "HUNT"; id: number }
  | { type: "CORSAIR"; h: number } | { type: "ROB"; p: number } | { type: "QUICK"; give: Res } | { type: "COIN"; r: Res } | { type: "MINT"; give: Res };
export type EpNews =
  | { k: "quay"; v: number; free?: boolean } | { k: "launch"; e: number; b: number; free?: boolean; scrap?: number } | { k: "hire"; what: "settler" | "crew"; v?: number; b?: number } | { k: "voyage"; b: number; path: number[]; toll?: boolean } | { k: "wool"; b: number }
  | { k: "find"; b?: number; h: number; t: Terrain; n: number; r?: Res; gold?: number; skill?: Skill } | { k: "shift"; b: number; v: number; ship: Cargo[]; quay: Cargo[] } | { k: "land2"; b: number; h: number; n: number; sack?: boolean; skill?: Skill } | { k: "embark"; b: number; h: number; n: number }
  | { k: "found"; b: number; v: number } | { k: "cast"; d: number; h: number | null } | { k: "haul"; b: number; h: number } | { k: "council"; b: number; what: "fish" | "spice"; n: number; at: number } | { k: "hunt"; b: number; d: number; ok: boolean }
  | { k: "corsair"; h: number; from: number | null; whose: number | null; fish?: boolean } | { k: "rob"; to: number; r?: Res; gold?: boolean } | { k: "income"; list: { p: number; n: number; h?: number; v?: number }[] } | { k: "conquer"; h: number; n: number; list: { p: number; men: number; d: number[]; at: number }[]; hero: number } | { k: "lead"; q: Quest; from: number | null } | { k: "quick"; give: Res };
const no = (m: string): never => { throw Error(m); };
const wet = (t: Terrain) => t === "S" || t === "I" || t === "C";
export const bulk = (l: readonly Cargo[]) => l.reduce((n, c) => n + BULK[c], 0);
/** 货物排个序，好比较也好显示 */
const ORDER: Cargo[] = ["settler", "fish", "crew", "spice"], tidy = (l: readonly Cargo[]) => [...l].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

/* ───────── 地图 ───────── */
/** 第一个剧本的固定开局，按红、蓝、白、橙：村庄、路、港湾村、船 */
const FIXED = [["5.0.SE", "6.0.NE", "0.1.S", "0.1.SE"], ["0.0.S", "0.0.SE", "5.1.SE", "6.1.NE"], ["3.1.SW", "3.1.SW", "3.2.S", "3.2.SE"], ["2.0.SW", "2.0.SW", "2.1.SE", "3.2.NE"]] as const;
export interface EpBoard { board: Board; ep: Expedition; at: Map<string, number> }
export function makeEp(id: EpId, n: number, r: Rng): EpBoard {
  const big = n > 4, m = EP_MAPS[id + (big ? "_56" : "")], rows = m.rows.split("/").map(x => x.split(" ")), W = Math.max(...m.w), hexes: Hex[] = [], at = new Map<string, number>(), side: Record<number, 0 | 1> = {}, home: number[] = [], land = shuffle([...m.land] as Terrain[], r); let council: number | null = null;
  rows.forEach((row, y) => row.forEach((c, x) => {
    const i = hexes.length; at.set(y + "." + x, i); const k = c[0]; let t = k as Terrain; if (k === "V") t = land.pop()!; else if (k === "A" || k === "B") { t = "X"; side[i] = k === "A" ? 0 : 1; } if (t === "C") council = i; if (!"SCAB".includes(k)) home.push(i); hexes.push({ x: W - m.w[y] + 2 * x, y, t, n: Number(c.slice(1)) || 0 });
  }));
  const fog = ([0, 1] as const).map(k => ({ t: shuffle([...m.hide[k]] as Terrain[], r), n: shuffle([...m.num[k]], r), skill: shuffle(["swift", "guard", "gold"] as Skill[], r), shoal: shuffle(k ? [4, 5, 6] : [1, 2, 3], r) })) as [Fog, Fog], t = topo(hexes), each = () => Array(n).fill(0) as number[];
  // 绿点：起始岛东岸每一行最靠东那块地的右上角、右下角
  const docks = [...new Set(rows.flatMap((row, y) => { const x = row.findLastIndex(c => !"SCAB".includes(c[0])), h = at.get(y + "." + x)!; return [t.hv[h][1], t.hv[h][2]]; }))];
  const ep: Expedition = { id, gold: Array(n).fill(2), boats: [], next: 1, quay: {}, lairs: [], farms: [], dens: shuffle([...DENS, ...(big ? DENS56 : [])], r), shoals: [], corsair: null, back: "main", track: { lair: each(), fish: each(), spice: each() }, lead: { lair: null, fish: null, spice: null }, fog, side, home, council, docks, buys: 0, quick: 0, cast: false, now: null, todo: [] };
  return { board: { hexes, ports: [], robber: -1 }, ep, at };
}
/** 开局：第一个剧本照图摆好；其余先港湾村、再倒着放村庄、最后路和船 */
export function epStart(s: State, m: EpBoard) {
  const e = m.ep, t = T(s), n = s.n, first = s.first, seat = (i: number) => (first + i) % n;
  if (e.id === "EP1") {
    const V = (p: string) => { const [y, x, c] = p.split("."); return t.hv[m.at.get(y + "." + x)!][CORNERS.indexOf(c)]; }, E = (p: string) => { const [y, x, c] = p.split("."); return t.he[m.at.get(y + "." + x)!][DIRS.indexOf(c)]; };
    FIXED.forEach(([v, road, h, ship], p) => { if (p >= n && n !== 2) return; s.builds.push({ v: V(v), by: p, city: false }, { v: V(h), by: p, city: true }); s.roads[E(road)] = p; e.quay[V(h)] = []; if (p < n) e.boats.push({ id: e.next++, by: p, e: E(ship), load: ["settler"], mp: -1, wool: false, toll: false, tried: false }); });
    say(s, first, { k: "place", builds: s.builds.map(b => ({ ...b })), roads: { ...s.roads } }); return true;
  }
  for (let i = 0; i < n; i++) e.todo.push({ p: seat(i), k: "harbor" }); if (n === 2) e.todo.push({ p: seat(0), k: "harbor", by: 2 }, { p: seat(1), k: "harbor", by: 3 });
  for (let i = n - 1; i >= 0; i--) e.todo.push({ p: seat(i), k: "settle" }); if (n === 2) e.todo.push({ p: seat(1), k: "settle", by: 3 }, { p: seat(0), k: "settle", by: 2 });
  for (let i = 0; i < n; i++) e.todo.push({ p: seat(i), k: "road" }, { p: seat(i), k: "ship" }); s.turn = e.todo[0].p; return false;
}
/** 普通村庄旁边每块地领一张 */
export const firstCrop = (s: State) => { const t = T(s); return s.builds.filter(b => !b.city && b.by < s.n).flatMap(b => t.verts[b.v].hs.flatMap(h => { const q = YIELD[s.board.hexes[h].t]; return q === null ? [] : [{ p: b.by, h, v: b.v, r: q, n: 1 }]; })); };

/* ───────── 能放哪、能走哪 ───────── */
const hx = (s: Pick<State, "board">, h: number) => s.board.hexes[h].t;
/** 旁边还有没揭开的地 */
export const foggy = (s: Pick<State, "board">, v: number) => T(s).verts[v].hs.filter(h => hx(s, h) === "X");
/** 船能待的边：挨着海（或海框），两边都揭开了 */
export const seaway = (s: Pick<State, "board">, e: number) => { const hs = T(s).edges[e].hs; return (hs.length < 2 || hs.some(h => wet(hx(s, h)))) && !hs.some(h => hx(s, h) === "X"); };
/** 巢穴没打下来、香料村落没落过脚，就不能在边上盖 */
const shut = (s: State, p: number, hs: number[]) => { const e = s.ep!; return hs.some(h => hx(s, h) === "G" && e.lairs.some(l => l.h === h && l.won === null) || hx(s, h) === "N" && !e.farms.find(f => f.h === h)?.men[p]); };
const ground = (s: State, hs: number[]) => hs.some(h => !wet(hx(s, h)) && hx(s, h) !== "X") && !hs.some(h => hx(s, h) === "X");
export const epRoadOk = (s: State, p: number, e: number) => { const hs = T(s).edges[e].hs; return ground(s, hs) && !shut(s, p, hs); };
export const epSiteOk = (s: State, p: number, v: number) => { const hs = T(s).verts[v].hs; return ground(s, hs) && !shut(s, p, hs); };
export const coastal = (s: Pick<State, "board">, v: number) => T(s).verts[v].es.some(e => seaway(s, e));
export const step = (s: State) => s.ep?.todo[0] ?? null;
const roomy = (s: State, v: number) => !builtAt(s, v) && !T(s).verts[v].vs.some(q => builtAt(s, q));
/** 摆放阶段能点的顶点 */
export function epStartSpots(s: State): number[] { const e = s.ep!, k = step(s); if (!k) return []; const t = T(s); if (k.k === "harbor") return e.docks.filter(v => roomy(s, v)); if (k.k === "settle") return [...new Set(e.home.flatMap(h => t.hv[h]))].filter(v => roomy(s, v)); return []; }
const mineAt = (s: State, p: number, city: boolean) => s.builds.filter(b => b.by === p && b.city === city);
export function epStartRoads(s: State): number[] { const k = step(s); if (k?.k !== "road") return []; return mineAt(s, k.p, false).flatMap(b => T(s).verts[b.v].es.filter(e => s.roads[e] === undefined && epRoadOk(s, k.p, e))); }
const boatsOn = (s: State, e: number) => s.ep!.boats.filter(b => b.e === e).length;
/** 新船放在自己港湾村旁边的空水道上 */
export function launchSpots(s: State, p: number): number[] { const k = step(s), t = T(s); if (s.phase === "setup" ? k?.k !== "ship" || k.p !== p : s.phase !== "main") return []; return [...new Set(mineAt(s, p, true).flatMap(b => t.verts[b.v].es.filter(e => seaway(s, e) && s.roads[e] === undefined && !boatsOn(s, e))))]; }
export const upgradable = (s: State, p: number) => mineAt(s, p, true).length >= EP_LIMIT.harbor ? [] : mineAt(s, p, false).filter(b => coastal(s, b.v)).map(b => b.v);
export const skills = (s: Pick<State, "ep">, p: number, k: Skill) => s.ep?.farms.filter(f => f.skill === k && f.men[p]).length ?? 0;
/** 赶海盗掷几点算成功：平时 6；鹦鹉区的村落加 5，大雁区的加 4；两个都有是 4、5、6 */
export const guardOn = (s: Pick<State, "ep">, p: number) => [6, ...s.ep!.farms.filter(f => f.skill === "guard" && f.men[p]).map(f => s.ep!.side[f.h] ? 4 : 5)].sort();
const ends = (s: Pick<State, "board">, e: number) => { const q = T(s).edges[e]; return [q.a, q.b]; };
const touches = (s: Pick<State, "board">, b: Pick<Boat, "e">, h: number) => ends(s, b.e).some(v => T(s).hv[h].includes(v));
export const full = (s: State, p: number) => MP + skills(s, p, "swift");
const nearPirate = (s: State, p: number, e: number) => { const c = s.ep!.corsair; return !!c && c.by !== p && T(s).he[c.h].includes(e); };
export interface Way { d: number; path: number[]; toll: boolean }
/** 这条船现在能开到哪些边：走几步、沿途的边、要不要交过路费。能不交就不交 */
export function reach(s: State, b: Boat, mp = b.mp < 0 ? full(s, b.by) : b.mp): Map<number, Way> {
  const e = s.ep!, t = T(s), out = new Map<number, Way>(), run = (toll: boolean) => {
    if (toll && !e.gold[b.by] && !b.toll) return; if (!toll && nearPirate(s, b.by, b.e) && !b.toll) return; const seen = new Map<number, Way>([[b.e, { d: 0, path: [b.e], toll: false }]]), q = [b.e];
    for (const x of q) { const w = seen.get(x)!; if (w.d >= mp || w.d > 0 && ends(s, x).some(v => foggy(s, v).length)) continue; for (const v of ends(s, x)) for (const y of t.verts[v].es) { if (seen.has(y) || !seaway(s, y) || !toll && !b.toll && nearPirate(s, b.by, y)) continue; seen.set(y, { d: w.d + 1, path: [...w.path, y], toll }); q.push(y); } }
    for (const [k, w] of seen) if (w.d && !out.has(k) && boatsOn(s, k) < 2) out.set(k, { ...w, toll: toll && !b.toll });
  }; run(false); run(true); return out;
}
/** 船边上自己的港湾村 */
export const quaysBy = (s: State, b: Boat) => ends(s, b.e).filter(v => { const q = builtAt(s, v); return q?.by === b.by && q.city; });
/** 船头船尾能盖村庄的地方 */
export const foundSpots = (s: State, b: Boat) => !b.load.includes("settler") || left(s, b.by).settle <= 0 ? [] : ends(s, b.e).filter(v => roomy(s, v) && epSiteOk(s, b.by, v));
/** 能放船员上去的巢穴、香料村落 */
export function crewSpots(s: State, b: Boat): { h: number; max: number }[] {
  const n = b.load.filter(c => c === "crew").length, e = s.ep!; if (!n) return []; return [...e.lairs.filter(l => l.won === null && sum(l.men) < 3 && touches(s, b, l.h)).map(l => ({ h: l.h, max: Math.min(n, 3 - sum(l.men)) })), ...e.farms.filter(f => !f.men[b.by] && touches(s, b, f.h)).map(f => ({ h: f.h, max: 1 }))];
}
export const embarkSpots = (s: State, b: Boat) => s.ep!.lairs.filter(l => l.won !== null && l.won !== s.tick && l.men[b.by] && touches(s, b, l.h) && bulk(b.load) < HOLD).map(l => ({ h: l.h, max: Math.min(l.men[b.by], HOLD - bulk(b.load)) }));
export const haulSpots = (s: State, b: Boat) => s.ep!.shoals.filter(q => q.fish && touches(s, b, q.h) && !b.load.length).map(q => q.h);
/** 停在议会岛的船锚边上（正北、正南两个角） */
export const atCouncil = (s: State, b: Boat) => { const c = s.ep!.council; return c !== null && ends(s, b.e).some(v => v === T(s).hv[c][0] || v === T(s).hv[c][3]); };
/** 能赶海盗的船：这回合没动过、没试过、有一头挨着海盗那块海 */
export const huntable = (s: State, b: Boat) => { const c = s.ep!.corsair; return !!c && c.by !== b.by && b.mp < 0 && !b.tried && touches(s, b, c.h); };
/** 海盗船能去的海：揭开了的、不挨着起始岛、不是议会岛，也不是现在这块 */
export function corsairSpots(s: State): number[] { const e = s.ep!, t = T(s), shore = new Set(e.home.flatMap(h => t.hv[h])); return s.board.hexes.flatMap((h, i) => (h.t === "S" || h.t === "I") && i !== e.corsair?.h && !t.hv[i].some(v => shore.has(v)) ? [i] : []); }
const crewsOut = (s: State, p: number) => { const e = s.ep!; return [...e.boats.filter(b => b.by === p).map(b => b.load), ...mineAt(s, p, true).map(b => e.quay[b.v] ?? [])].flat().filter(c => c === "crew").length + sum(e.lairs.map(l => l.men[p])) + sum(e.farms.map(f => f.men[p])); };
const settlersOut = (s: State, p: number) => [...s.ep!.boats.filter(b => b.by === p).map(b => b.load), ...mineAt(s, p, true).map(b => s.ep!.quay[b.v] ?? [])].flat().filter(c => c === "settler").length;
export const spare = (s: State, p: number) => ({ ship: EP_LIMIT.ship - s.ep!.boats.filter(b => b.by === p).length, settler: EP_LIMIT.settler - settlersOut(s, p), crew: s.ep!.id === "EP1" ? 0 : EP_LIMIT.crew - crewsOut(s, p) });
/** 拓荒者、船员能放进哪些港湾村和船。full 是要先扔掉东西才放得下 */
export function berths(s: State, p: number, what: "settler" | "crew"): { v?: number; id?: number; full: boolean }[] {
  const e = s.ep!; if (spare(s, p)[what] <= 0) return []; const hs = mineAt(s, p, true), all = [...hs.map(b => ({ v: b.v, load: e.quay[b.v] ?? [] })), ...e.boats.filter(b => b.by === p && quaysBy(s, b).length).map(b => ({ id: b.id, load: b.load }))], ok = all.filter(x => HOLD - bulk(x.load) >= BULK[what]);
  return ok.length ? ok.map(({ load: _, ...x }) => ({ ...x, full: false })) : all.map(({ load: _, ...x }) => ({ ...x, full: true }));
}
export const epScore = (s: Pick<State, "ep">, p: number) => { const e = s.ep; return e ? QUESTS[e.id].reduce((n, q) => n + TRACK[q][e.track[q][p]] + (e.lead[q] === p ? 1 : 0), 0) : 0; };

/* ───────── 做事 ───────── */
const cash = (s: State, p: number, n: number) => { s.ep!.gold[p] += n; };
/** 任务往前走一格。走得最远的人拿 1 分标记；打平时先到的人留着 */
function advance(s: State, p: number, q: Quest, n = 1, quiet = false) {
  const e = s.ep!, a = e.track[q]; a[p] = Math.min(TRACK[q].length - 1, a[p] + n); const l = e.lead[q]; if (l !== p && a[p] > 0 && (l === null || a[p] > a[l])) { e.lead[q] = p; if (!quiet) say(s, p, { k: "lead", q, from: l }); }
}
/** 船到了没揭开的地旁边：翻开，领一张那种资源，没有对应资源就领 2 金币，这条船这回合不能再动 */
function discover(s: State, b: Boat) {
  const e = s.ep!, hs = [...new Set(ends(s, b.e).flatMap(v => foggy(s, v)))]; if (!hs.length) return; b.mp = 0;
  for (const h of hs) {
    const x = s.board.hexes[h], f = e.fog[e.side[h]], p = b.by; x.t = f.t.pop()!; let skill: Skill | undefined; const r = YIELD[x.t], ok = r !== null && s.bank[r] > 0;
    if (r !== null) x.n = f.n.pop()!; else if (x.t === "G") e.lairs.push({ h, men: Array(s.n).fill(0), won: null }); else if (x.t === "N") { skill = f.skill.pop()!; e.farms.push({ h, skill, sacks: s.n, men: Array(s.n).fill(0) }); } else if (x.t === "I") e.shoals.push({ h, n: f.shoal.pop()!, fish: false });
    if (ok) { s.players[p].res[r]++; s.players[p].got[r]++; s.bank[r]--; } else cash(s, p, 2); say(s, p, { k: "find", b: b.id, h, t: x.t, n: x.t === "I" ? e.shoals.at(-1)!.n : x.n, ...(ok ? { r } : { gold: 2 }), ...(skill ? { skill } : {}) });
  }
}
export function epDawn(s: State) { const e = s.ep; if (!e) return; Object.assign(e, { buys: 0, quick: 0, cast: false, now: null }); for (const b of e.boats) { b.mp = -1; b.wool = b.toll = b.tried = false; } }
/** 金矿和没领到东西的人的补偿：每人每回合没领到任何东西就拿 1 金币 */
export function epHarvest(s: State, n: number, got: Set<number>) {
  const e = s.ep!, t = T(s), list: { p: number; n: number; h?: number; v?: number }[] = []; s.board.hexes.forEach((h, i) => { if (h.t !== "G" || h.n !== n) return; for (const v of t.hv[i]) { const b = builtAt(s, v); if (b && b.by < s.n) { list.push({ p: b.by, n: 2, h: i, v }); got.add(b.by); } } });
  for (let p = 0; p < s.n; p++) if (!got.has(p)) list.push({ p, n: 1 }); for (const x of list) cash(s, x.p, x.n); if (list.length) say(s, actor(s), { k: "income", list });
}
/** 掷出 7、赶走海盗之后，把自己的海盗船放上去；第一个剧本没有海盗 */
export function toCorsair(s: State, back: "main" | "sail") { const e = s.ep!; e.back = back; s.phase = e.id === "EP1" || !corsairSpots(s).length ? back : "pirate"; }
/** 移动阶段结束时，站满三个船员的巢穴一起打 */
function conquer(s: State, r: Rng) {
  const e = s.ep!; for (const l of e.lairs) {
    if (l.won !== null || sum(l.men) < 3) continue; const a = actor(s), who = Array.from({ length: s.n }, (_, i) => (a + i) % s.n).filter(p => l.men[p]);
    const rolls = new Map(who.map(p => [p, [r(6) + 1]])), total = (p: number) => rolls.get(p)!.at(-1)! + l.men[p]; let top = who; for (;;) { const m = Math.max(...top.map(total)); top = top.filter(p => total(p) === m); const k = Math.max(...top.map(p => l.men[p])); top = top.filter(p => l.men[p] === k); if (top.length < 2) break; for (const p of top) rolls.get(p)!.push(r(6) + 1); }
    const hero = top[0], list = who.map(p => ({ p, men: l.men[p], d: rolls.get(p)!, at: Math.min(TRACK.lair.length - 1, e.track.lair[p] + (p === hero ? 2 : 1)) })); l.men[hero]--; l.won = s.tick; const n = e.dens.pop()!; s.board.hexes[l.h].n = n; say(s, hero, { k: "conquer", h: l.h, n, list, hero }); const was = e.lead.lair; for (const p of who) { cash(s, p, 2); advance(s, p, "lair", 1, true); } advance(s, hero, "lair", 1, true); /* 头衔只报最后归谁 */ if (e.lead.lair !== was) say(s, e.lead.lair!, { k: "lead", q: "lair", from: was });
  }
}
/** 上一步摆完了，轮到下一步；全摆完就领开局资源 */
function onward(s: State): boolean { const e = s.ep!; e.todo.shift(); s.step++; while (e.todo.length) { const k = e.todo[0]; if (k.k === "road" && !epStartRoads(s).length) { e.todo.shift(); continue; } s.turn = k.p; return false; } return true; }
/** 摆放阶段的一步。都摆完了返回真 */
export function epPlace(s: State, p: number, m: { type: string; v?: number; e?: number }): boolean {
  const e = s.ep!, k = step(s); if (!k || k.p !== p) return !!no("还没轮到你");
  if (m.type === "SETTLE" && (k.k === "harbor" || k.k === "settle")) { if (!epStartSpots(s).includes(m.v!)) no(k.k === "harbor" ? "港湾村要放在绿色标记上" : "村庄要放在起始岛上"); const by = k.by ?? p, city = k.k === "harbor"; s.builds.push({ v: m.v!, by, city }); if (city) { e.quay[m.v!] = []; say(s, by, { k: "quay", v: m.v!, free: true }); } else say(s, by, { k: "settle", v: m.v!, free: true }); return onward(s); }
  if (m.type === "ROAD" && k.k === "road") { if (!epStartRoads(s).includes(m.e!)) no("路要接着自己的村庄"); s.roads[m.e!] = p; say(s, p, { k: "road", e: m.e!, free: true }); return onward(s); }
  if (m.type === "LAUNCH" && k.k === "ship") { if (!launchSpots(s, p).includes(m.e!)) no("船要放在自己的港湾村旁边"); const id = e.next++; e.boats.push({ id, by: p, e: m.e!, load: ["settler"], mp: -1, wool: false, toll: false, tried: false }); say(s, p, { k: "launch", e: m.e!, b: id, free: true }); return onward(s); }
  return !!no(k.k === "harbor" ? "先放港湾村" : k.k === "settle" ? "先放村庄" : k.k === "road" ? "先放一条路" : "先放一条船");
}
/** 行动阶段结束进移动阶段；移动阶段结束先打巢穴，再换人 */
export function epDusk(s: State, p: number, r: Rng) {
  const e = s.ep!; s.offer = null; if (s.phase === "main") { s.phase = "sail"; e.now = null; if (e.boats.some(b => b.by === p)) return; } conquer(s, r); s.phase = "main"; checkWin(s); if ((s.phase as string) !== "over") finish(s, p, r);
}
const cargo = (a: unknown): a is Cargo[] => Array.isArray(a) && a.length <= 2 && a.every(c => ORDER.includes(c as Cargo));
export function epMove(s: State, p: number, m: EpMove, r: Rng) {
  const e = s.ep!, me = s.players[p], t = T(s), main = () => { if (s.phase !== "main") no(s.phase === "roll" ? "先掷骰子" : s.phase === "sail" ? "移动阶段不能再建造和交易" : "现在不能这样做"); }, sail = () => { if (s.phase !== "sail") no(s.phase === "main" ? "先结束行动阶段，再开船" : "现在不能开船"); };
  const boat = (id: number) => { const b = e.boats.find(x => x.id === id && x.by === p); if (!b) no("没有这条船"); return b!; }, done = () => { s.offer = null; checkWin(s); };
  switch (m.type) {
    case "LAUNCH": {
      main(); if (!launchSpots(s, p).includes(m.e)) no("船要放在自己港湾村旁边的空水道上"); let scrap: number | undefined; if (spare(s, p).ship <= 0) { if (m.scrap === undefined) no("三条船都在海上，要先撤回一条"); const b = boat(m.scrap!); if (b.e === m.e) no("换一条船撤回"); scrap = b.id; }
      pay(s, p, EP_COST.ship); if (scrap !== undefined) e.boats = e.boats.filter(b => b.id !== scrap); const b: Boat = { id: e.next++, by: p, e: m.e, load: [], mp: -1, wool: false, toll: false, tried: false }; e.boats.push(b); say(s, p, { k: "launch", e: m.e, b: b.id, ...(scrap !== undefined ? { scrap } : {}) }); discover(s, b); done(); return;
    }
    case "HIRE": {
      main(); if (m.what !== "settler" && m.what !== "crew") no("只能招拓荒者或船员"); if (spare(s, p)[m.what] <= 0) no(m.what === "crew" ? e.id === "EP1" ? "这个剧本没有船员" : "船员都派出去了" : "两个拓荒者都在外面"); const spot = berths(s, p, m.what).find(x => m.v !== undefined ? x.v === m.v : x.id === m.id && m.id !== undefined); if (!spot) return void no("要放进自己的港湾村，或者停在港湾村旁边的船");
      if (spot.full && !m.toss) no("船和港湾村都满了，要先腾地方"); pay(s, p, EP_COST[m.what]); const b = spot.id === undefined ? null : boat(spot.id); let load = tidy(b ? b.load : e.quay[spot.v!] ?? []); while (HOLD - bulk(load) < BULK[m.what]) load = load.slice(0, -1); load = tidy([...load, m.what]); if (b) b.load = load; else e.quay[spot.v!] = load; say(s, p, { k: "hire", what: m.what, ...(b ? { b: b.id } : { v: spot.v }) }); done(); return;
    }
    case "WOOL": { sail(); const b = boat(m.id); if (b.wool) no("这条船已经加过速了"); if (b.mp === 0 && ends(s, b.e).length && e.now !== b.id) no("这条船已经走完了"); if (b.mp === 0) no("这条船这回合不能再动"); pay(s, p, [0, 0, 1, 0, 0], "要 1 张羊毛"); b.wool = true; if (b.mp < 0) b.mp = full(s, p); b.mp += 2; begin(s, b); say(s, p, { k: "wool", b: b.id }); return; }
    case "VOYAGE": {
      sail(); const b = boat(m.id), w = reach(s, b).get(m.e); if (!w) return void no(b.mp === 0 ? "这条船这回合走完了" : "开不到那里"); if (w.toll) { if (e.gold[p] < 1) no("过海盗的海要交 1 枚金币"); e.gold[p]--; b.toll = true; } begin(s, b); b.mp = (b.mp < 0 ? full(s, p) : b.mp) - w.d; b.e = m.e; say(s, p, { k: "voyage", b: b.id, path: w.path, ...(w.toll ? { toll: true } : {}) }); discover(s, b); done(); return;
    }
    case "SHIFT": {
      sail(); const b = boat(m.id); if (!quaysBy(s, b).includes(m.v)) no("船要停在自己的港湾村旁边"); if (!cargo(m.ship) || bulk(m.ship) > HOLD) no("船装不下"); const pool = [...b.load, ...(e.quay[m.v] ?? [])]; for (const c of m.ship) { const i = pool.indexOf(c); if (i < 0) no("没有这么多东西"); pool.splice(i, 1); } if (bulk(pool) > HOLD) no("港湾村放不下"); b.load = tidy(m.ship); e.quay[m.v] = tidy(pool); say(s, p, { k: "shift", b: b.id, v: m.v, ship: [...b.load], quay: [...e.quay[m.v]] }); return;
    }
    case "LAND": {
      sail(); const b = boat(m.id), q = crewSpots(s, b).find(x => x.h === m.h); if (!q || !Number.isInteger(m.n) || m.n < 1 || m.n > q.max) return void no("不能把船员放在那里"); for (let i = 0; i < m.n; i++) b.load.splice(b.load.indexOf("crew"), 1); const l = e.lairs.find(x => x.h === m.h), f = e.farms.find(x => x.h === m.h);
      if (l) { l.men[p] += m.n; say(s, p, { k: "land2", b: b.id, h: m.h, n: m.n }); } else if (f) { f.men[p] = 1; const sack = f.sacks > 0; if (sack) { f.sacks--; b.load = tidy([...b.load, "spice"]); } if (f.skill === "swift") for (const x of e.boats) if (x.by === p && x.mp > 0) x.mp++; say(s, p, { k: "land2", b: b.id, h: m.h, n: 1, sack, skill: f.skill }); } return;
    }
    case "EMBARK": { sail(); const b = boat(m.id), q = embarkSpots(s, b).find(x => x.h === m.h); if (!q || !Number.isInteger(m.n) || m.n < 1 || m.n > q.max) return void no("现在不能接船员上船"); e.lairs.find(x => x.h === m.h)!.men[p] -= m.n; b.load = tidy([...b.load, ...Array<Cargo>(m.n).fill("crew")]); say(s, p, { k: "embark", b: b.id, h: m.h, n: m.n }); return; }
    case "FOUND": { sail(); const b = boat(m.id); if (!foundSpots(s, b).includes(m.v)) no(!b.load.includes("settler") ? "船上没有拓荒者" : left(s, p).settle <= 0 ? "村庄用完了" : "这里不能盖村庄"); e.boats = e.boats.filter(x => x !== b); if (e.now === b.id) e.now = null; s.builds.push({ v: m.v, by: p, city: false }); say(s, p, { k: "found", b: b.id, v: m.v }); done(); return; }
    case "CAST": { sail(); if (e.cast) no("这回合已经找过鱼了"); if (!e.shoals.length) no("还没发现鱼群"); e.cast = true; const d = r(6) + 1, q = e.shoals.find(x => x.n === d), out = e.shoals.filter(x => x.fish).length + e.boats.filter(b => b.load.includes("fish")).length + Object.values(e.quay).filter(l => l.includes("fish")).length, ok = !!q && !q.fish && e.corsair?.h !== q.h && out < (s.n > 4 ? 8 : 6); if (ok) q.fish = true; say(s, p, { k: "cast", d, h: ok ? q.h : null }); return; }
    case "HAUL": { sail(); const b = boat(m.id); if (!haulSpots(s, b).includes(m.h)) no("船要空着、停在有鱼的鱼群旁边"); e.shoals.find(x => x.h === m.h)!.fish = false; b.load = ["fish"]; say(s, p, { k: "haul", b: b.id, h: m.h }); return; }
    case "SELLOFF": { sail(); const b = boat(m.id); if (!atCouncil(s, b)) no("船要停在议会岛的船锚旁边"); const what = b.load.includes("fish") ? "fish" : b.load.includes("spice") ? "spice" : null; if (!what) return void no("船上没有鱼，也没有香料"); const n = b.load.filter(c => c === what).length; b.load = b.load.filter(c => c !== what); const a = e.track[what]; say(s, p, { k: "council", b: b.id, what, n, at: Math.min(TRACK[what].length - 1, a[p] + n) }); advance(s, p, what, n); done(); return; }
    case "HUNT": { sail(); const b = boat(m.id); if (!huntable(s, b)) no("这条船现在赶不了海盗"); b.tried = true; const d = r(6) + 1, ok = guardOn(s, p).includes(d); say(s, p, { k: "hunt", b: b.id, d, ok }); if (ok) { const c = e.corsair!; e.corsair = { by: -1, h: c.h }; toCorsair(s, "sail"); } return; }
    case "CORSAIR": {
      if (s.phase !== "pirate") no("现在不用放海盗船"); if (!corsairSpots(s).includes(m.h)) no("海盗船不能放在那里"); const c = e.corsair, q = e.shoals.find(x => x.h === m.h), fish = !!q?.fish; e.corsair = { by: p, h: m.h }; if (q) q.fish = false; say(s, p, { k: "corsair", h: m.h, from: c?.h ?? null, whose: c ? c.by : null, ...(fish ? { fish } : {}) });
      s.victims = [...new Set(e.boats.filter(b => b.by !== p && t.he[m.h].includes(b.e) && (sum(s.players[b.by].res) || e.gold[b.by])).map(b => b.by))]; if (!s.victims.length) s.phase = e.back; else if (s.victims.length === 1) rob(s, p, s.victims[0], r); else s.phase = "steal"; return;
    }
    case "ROB": if (s.phase !== "steal" || !s.victims.includes(m.p)) no("不能抢这个人"); rob(s, p, m.p, r); return;
    case "QUICK": main(); if (e.quick >= skills(s, p, "gold")) no(skills(s, p, "gold") ? "这回合用过了" : "要先在会换金币的香料村落放一个船员"); if (!isRes(m.give) || m.give > 4 || !me.res[m.give]) no("选一种你有的资源"); me.res[m.give]--; s.bank[m.give]++; e.quick++; cash(s, p, 1); say(s, p, { k: "quick", give: m.give }); done(); return;
    case "COIN": main(); if (e.buys >= 2) no("一回合最多买两次"); if (e.gold[p] < 2) no("要 2 枚金币"); if (!isRes(m.r) || m.r > 4 || !s.bank[m.r]) no("选一种还有的资源"); e.gold[p] -= 2; e.buys++; me.res[m.r]++; s.bank[m.r]--; say(s, p, { k: "coin", r: m.r }); done(); return;
    case "MINT": main(); if (!isRes(m.give) || m.give > 4) no("选一种资源"); if (me.res[m.give] < 3) no(`要 3 张${RES[m.give]}才能换`); me.res[m.give] -= 3; s.bank[m.give] += 3; cash(s, p, 1); say(s, p, { k: "mint", give: m.give, n: 3 }); done(); return;
    default: no("没有这个操作");
  }
}
/** 一条船开始动，前一条就算走完了 */
function begin(s: State, b: Boat) { const e = s.ep!; if (e.now !== null && e.now !== b.id) { const o = e.boats.find(x => x.id === e.now); if (o) o.mp = 0; } e.now = b.id; }
function rob(s: State, p: number, q: number, r: Rng) {
  const e = s.ep!, you = s.players[q], pool = you.res.flatMap((n, i) => Array(n).fill(i) as Res[]); s.victims = []; s.phase = e.back; if (pool.length) { const x = pool[r(pool.length)]; you.res[x]--; you.lost++; s.players[p].res[x]++; s.players[p].stolen++; say(s, p, { k: "rob", to: q, r: x }); } else { e.gold[q]--; e.gold[p]++; say(s, p, { k: "rob", to: q, gold: true }); }
}
export function epView(s: State, me: number) {
  const { fog, dens, todo, ...e } = s.ep!, act = me >= 0 && me < s.n && actor(s) === me && s.win === null, sail = act && s.phase === "sail";
  return { ...e, fog: fog.map(f => f.t.length), dens: dens.length, todo: todo.slice(0, 1), start: act && s.phase === "setup" ? { site: epStartSpots(s), road: epStartRoads(s), ship: launchSpots(s, me) } : null, spare: s.players.map((_, i) => spare(s, i)), points: s.players.map((_, i) => epScore(s, i)), speed: s.players.map((_, i) => full(s, i)), guard: s.players.map((_, i) => guardOn(s, i)), quicks: s.players.map((_, i) => skills(s, i, "gold")),
    launch: act && s.phase === "main" ? launchSpots(s, me) : [], berth: act && s.phase === "main" ? { settler: berths(s, me, "settler"), crew: berths(s, me, "crew") } : null, corsairs: act && s.phase === "pirate" ? corsairSpots(s) : [],
    todoBoats: sail ? e.boats.filter(b => b.by === me).map(b => ({ id: b.id, go: Object.fromEntries([...reach(s, b)].map(([k, w]) => [k, { d: w.d, toll: w.toll, path: w.path }])) as Record<number, Way>, quays: quaysBy(s, b), found: foundSpots(s, b), crew: crewSpots(s, b), embark: embarkSpots(s, b), haul: haulSpots(s, b), council: atCouncil(s, b) && b.load.some(c => c === "fish" || c === "spice"), hunt: huntable(s, b) })) : [] };
}
