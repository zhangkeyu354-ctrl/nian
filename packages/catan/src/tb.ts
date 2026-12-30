import { ANG, CORNERS, DIRS, MAPS, other, shuffle, spiral, topo, YIELD, type Board, type Hex, type Port, type Res, type Terrain } from "./board.ts";
import { actor, builtAt, checkRoads, checkWin, finish, has, isRes, left, open, pay, produce, rate, roadSpots, say, settleSpots, steal, sum, T, zero, type Five, type Rng, type State } from "./engine.ts";
/** 商人与蛮族：四个小变化（好心强盗、卡坦港口、事件牌、两人卡坦）和五个剧本。规则照官方 2025 版规则书（v6.250701），出处见 docs/catan/规则核对表.md */
export type TbId = "TB1" | "TB2" | "TB3" | "TB4" | "TB5";
/** 事件牌 */
export type Ev = "day" | "calm" | "conflict" | "quake" | "plague" | "good" | "help" | "year" | "robber" | "flee" | "joust" | "trade";
export const EVENTS: readonly [Ev, number][] = [["conflict", 3], ...[3, 4, 5, 5, 6, 6, 8, 8, 8, 8, 9, 9, 9, 10, 10, 11].map(n => ["day", n] as [Ev, number]), ["calm", 9], ["calm", 12], ["plague", 6], ["plague", 8], ["good", 6], ["quake", 6], ["help", 10], ["help", 11], ["year", 2], ...Array.from({ length: 6 }, () => ["robber", 7] as [Ev, number]), ["flee", 4], ["flee", 4], ["joust", 5], ["trade", 5]];
/** 蛮族来袭的发展牌：受封、快马骑士、擒获、策反 */
export type War = "levy" | "swift" | "seize" | "turn";
/** 货物：0 大理石 1 玻璃 2 工具 3 沙子 */
export type Good = 0 | 1 | 2 | 3;
export const GOODS = ["大理石", "玻璃", "工具", "沙子"] as const;
/** 三种货场各收什么、给什么 */
export const DEPOT = { K: { want: [0, 1], give: [2, 3] }, Q: { want: [2], give: [0, 3] }, Z: { want: [3], give: [1, 2] } } as const;
type Depot = keyof typeof DEPOT;
/** 马车每一级：几点移动力、赶蛮族最少要掷几点（0 是赶不了）、送一件货得几枚金币 */
export const CART = [{ mp: 4, beat: 0, gold: 1 }, { mp: 5, beat: 6, gold: 2 }, { mp: 6, beat: 5, gold: 3 }, { mp: 7, beat: 4, gold: 4 }, { mp: 7, beat: 3, gold: 5 }] as const;
export const REFIT: readonly Five[] = [[1, 0, 1, 0, 1], [1, 0, 1, 0, 1], [2, 0, 1, 0, 1], [2, 0, 1, 0, 1]];
export const BRIDGE: Five = [1, 2, 0, 0, 0], MEND: Five = [1, 1, 0, 0, 0];
/** 花几条鱼能做什么 */
export const CATCH = { away: 2, steal: 3, take: 4, road: 5, dev: 7 } as const;
export type Deal = keyof typeof CATCH;
export const SPANS = 3, RIDERS = 6;
export interface Rider { e: number; by: number; /** 哪一回合动过 */ at: number }
export interface Wagon { e: number; from: number; to: number; t: number }
export type TbAsk = { p: number; b: number } & ({ k: "boon" } | { k: "rob"; ps: number[] } | { k: "quake" } | { k: "give"; to: number } | { k: "help"; ps: number[] } | { k: "swap" } | { k: "repay"; n: number } | { k: "bid" } | { k: "site"; n: number } | { k: "lay"; skip?: number } | { k: "levy"; by: number; card: War } | { k: "seize" } | { k: "turn"; n: number } | { k: "oust"; e: number });
export interface Realm {
  id: TbId | null; robin: boolean; harbor: boolean; /** 最强港口在谁手上 */ strong: number | null;
  /** 事件牌堆（EVENTS 的序号，-1 是新年）；null 是掷骰子 */ deck: number[] | null; card: number | null; num: number | null; plague: boolean; broken: number[];
  /** 两人卡坦 */ two: boolean; tok: number[]; rolls: number; prev: number; spent: boolean; sold: boolean; mate: ("road" | "settle")[]; after: State["phase"];
  gold: number[]; buys: number; built: boolean;
  seed: number; /** 捕鱼 */ grounds: { es: number[]; n: number }[]; fish: number[][]; pile: number[]; dump: number[]; boot: number | null; swapped: boolean;
  /** 河流 */ river: number[]; sites: number[]; spans: number[];
  /** 商队 */ wagons: Wagon[]; stock: number; starts: { v: number; e: number }[]; bids: number[]; picks: Record<number, number>;
  /** 蛮族来袭 */ men: number[]; shore: number[]; supply: number; riders: Rider[]; cap: number[]; war: War[]; spent2: War[]; late: boolean;
  /** 运货 */ foes: number[]; at: number[]; lv: number[]; load: (Good | null)[]; stacks: Record<Depot, Good[]>; sent: number[]; mp: number; fed: boolean; swift: number; tried: number[];
  asks: TbAsk[]; next: "produce" | "main" | "finish" | "lay";
}
export type TbMove =
  | { type: "TELL"; r?: Res; p?: number; e?: number; h?: number; hs?: number[]; to?: number[]; cs?: Five; n?: number } | { type: "FISH"; what: Deal; p?: number; r?: Res } | { type: "BOOT"; p: number } | { type: "BRIDGE"; e: number } | { type: "COIN"; r: Res } | { type: "MINT"; give: Res }
  | { type: "MEND"; e: number } | { type: "MATE"; by: number; e?: number; v?: number } | { type: "SELL" } | { type: "SPEND"; what: "force" | "robber"; from?: number; to?: number } | { type: "RIDE"; from: number; to: number } | { type: "FOE"; from: number; to: number }
  | { type: "REFIT" } | { type: "SWIFT" } | { type: "DRIVE"; v: number } | { type: "FEED" } | { type: "BEAT"; e: number };
export type TbNews =
  | { k: "event"; card: Ev; n: number; fresh?: boolean } | { k: "boon"; p: number; r: Res } | { k: "pass"; p: number; to: number; r?: Res } | { k: "quake"; p: number; e: number } | { k: "mend"; e: number } | { k: "strong"; from: number | null; n: number }
  | { k: "token"; p: number; n: number } | { k: "force"; p: number; n: number } | { k: "repay"; to: number; cs?: Five } | { k: "sell" } | { k: "mate"; q: number; e?: number; v?: number }
  | { k: "fish"; list: { p: number; n: number; boot?: boolean; cs?: number[]; v: number }[] } | { k: "feast"; what: Deal; n: number; p?: number; r?: Res } | { k: "boot"; to: number }
  | { k: "coins"; p: number; n: number; v?: number; e?: number } | { k: "bridge"; e: number } | { k: "coin"; r: Res } | { k: "mint"; give: Res; n: number }
  | { k: "bid"; p: number; cs: Five } | { k: "vote"; bids: number[]; w: number; site?: number } | { k: "wagon"; e: number; from: number; to: number; left: number }
  | { k: "land"; list: { d: [number, number]; hs: number[] }[]; /** 哪块地凑满 3 个蛮族、刚被占住 */ fall?: number } | { k: "levy"; card: War; e?: number; h?: number; q?: number; moves?: [number, number][]; none?: boolean } | { k: "ride"; from: number; to: number; path: number[]; far: boolean; q: number }
  | { k: "expel"; h: number; men: number; es: { e: number; by: number }[]; got: number[]; rolls: (number[] | null)[]; gold: number[]; d: number; lost: number[] }
  | { k: "foe"; from: number; to: number } | { k: "refit"; n: number } | { k: "swift" } | { k: "drive"; path: number[]; gold: number } | { k: "feed" } | { k: "beat"; e: number; d: number; ok: boolean } | { k: "deliver"; h: number; good: Good | null; gold: number; load: Good | null };
const no = (m: string): never => { throw Error(m); };
const id = (s: Pick<State, "tb">) => s.tb?.id ?? null;

/* ───────── 地图 ───────── */
/** 5–6 人的海框和基础版那张拼法不同，照 R7 每页的图 */
const RIM = { small: MAPS.small.ports, big: "0.0.W:3;0.1.NW:M;0.2.NE:3;1.3.E:P;4.4.E:3;6.2.E:P;6.1.SE:W;6.0.SW:3;5.0.W:H;3.0.W:3;2.0.NW:F", huge: "0.0.W:3;0.1.NW:M;0.3.NE:3;1.4.E:P;4.5.E:3;6.3.E:P;6.2.SE:W;6.0.SW:3;5.0.W:H;3.0.W:3;2.0.NW:F" };
type Plan = { rows: string; pool: string; inner?: string; rim: keyof typeof RIM; rivers?: string[]; grounds?: string; ns?: number[]; foes?: string; chips?: "small" | "big" };
/** 字母：V 随机（外圈），I 随机（里圈），其余是固定地块；带数字的数字也固定。地形字母同 board.ts */
const PLAN: Record<TbId, [Plan, Plan]> = {
  TB1: [{ rows: "V V V/V I I V/V I I I V/V I I V/V V V", pool: "HHHWWWWPPPPFFFFMMM", inner: "L", rim: "small", grounds: "0.0.NE+0.1.NW;0.0.W+1.0.NW;1.3.E+2.4.NE;2.4.SE+3.3.E;3.0.SW+4.0.W;4.0.SE+4.1.SW", ns: [4, 5, 6, 8, 9, 10] },
    { rows: "V V V/V I I V/V I I I V/V I I I I V/V I I I V/V I I V/V V V", pool: "HHHHHWWWWWWPPPPPPFFFFFFMMMMM", inner: "LL", rim: "big", grounds: "0.1.NE+0.2.NW;0.2.E+1.3.NE;2.4.E+3.5.NE;4.4.SE+5.3.E;6.0.SE+6.1.SW;5.0.SW+6.0.W;3.0.SW+4.0.W;2.0.W+3.0.NW", ns: [4, 5, 5, 6, 8, 9, 9, 10] }],
  TB2: [{ rows: "V V V/M V M V/V H V H V/V P V B/V B V", pool: "HWWWWPPFFFFM", rim: "small", rivers: ["1.0 2.1 3.1 4.1.SW", "1.2 2.3 3.3.E"] }, { rows: "V B V/V H V V/V M V V V/V M V M P P/V H V V V/V P V V/V B V", pool: "HHHWWWWWWPPPFFFFFFMM", rim: "big", rivers: ["2.1 1.1 0.1.NW", "3.1 4.1 5.1 6.1.SW", "3.3 3.4 3.5.NE"] }],
  TB3: [{ rows: "V V V/V V V V/V V O V V/V V V V/V V V", pool: "HHHWWWWPPPPFFFFMMM", rim: "small" }, { rows: "V V V/V V V V/V O V V V/V V V V V V/V V V O V/V V V V/V V V", pool: "HHHHHWWWWWWPPPPPPFFFFFFMMMMM", rim: "big" }],
  TB4: [{ rows: "V3 V8 D/V9 I4 I5 V10/V12 I6 I10 I8 V11/V4 I9 I3 V5/K V6 V2", pool: "HHWWPPPFFM", inner: "HWPFFMM", rim: "small" }, { rows: "V12 V9 V3/V4 I5 I10 V8/V5 I11 I6 I3 D/K I8 I10 I4 I6 K/D I3 I8 I11 V9/V6 I4 I9 V10/V2 V5 V11", pool: "HHHWWWPPFFMM", inner: "HHWWPPPFFFFMMM", rim: "big" }],
  TB5: [{ rows: "V V Q/V V V V/K V V V V/V V V V/V V Z", pool: "HHHWWWWPPPFFFMMM", rim: "small", foes: "0.1.SE;2.1.SW;3.2.E" }, { rows: "Q V6 V10 Z/V4 D V3 V12 V8/V3 V5 V10 V5 V9 V11/Z V8 V12 K V2 V6 Q/V11 V9 V4 V9 V5 V3/V6 V2 V11 D V4/Q V10 V8 Z", pool: "HHHHHWWWWWWPPPPPPFFFFFFMMMMM", rim: "huge", foes: "0.2.SE;3.1.SW;5.3.E" }],
};
/** 运货图上被堵住的三条外边 */
const BLOCK: Record<string, string> = { "3Q0.2": "NW NE E", "3K2.0": "NW W SW", "3Z4.2": "E SE SW", "5Q0.0": "W NW NE", "5Z6.3": "E SE SW" };
export interface TbBoard { board: Board; grounds: Realm["grounds"]; river: number[]; sites: number[]; starts: Realm["starts"]; shore: number[]; foes: number[] }
export function makeTb(k: TbId, n: number, r: Rng): TbBoard {
  const big = n > 4, plan = PLAN[k][big ? 1 : 0], rows = plan.rows.split("/").map(x => x.split(" ")), w = Math.max(...rows.map(x => x.length)), hexes: Hex[] = [], at = new Map<string, number>(), ring: number[] = [], core: number[] = [];
  rows.forEach((row, y) => row.forEach((c, x) => { const i = hexes.length; at.set(y + "." + x, i); (c[0] === "V" ? ring : c[0] === "I" ? core : []).push(i); hexes.push({ x: w - row.length + 2 * x, y, t: c[0] === "V" || c[0] === "I" ? "D" : c[0] as Terrain, n: Number(c.slice(1)) || 0 }); }));
  if (k === "TB5") hexes.forEach((h, i) => { if (!"KQZ".includes(h.t)) return; const pos = [...at].find(q => q[1] === i)![0], bar = (BLOCK[(big ? 5 : 3) + h.t + pos] ?? "").split(" ").filter(Boolean).map(d => DIRS.indexOf(d)); h.bar = bar; h.sp = [0, 1, 2, 3, 4, 5].filter(c => !(bar.includes(c) && bar.includes((c + 5) % 6))); });
  // 里圈单独一叠的（湖、蛮族来袭）先放里圈，剩下的混在一起
  const pool = [...plan.pool] as Terrain[]; if (k === "TB1") { const all = shuffle(pool, r), lakes = [...plan.inner!] as Terrain[], need = core.length - lakes.length, mid = shuffle([...lakes, ...all.splice(0, need)], r); core.forEach((i, j) => { hexes[i].t = mid[j]; }); ring.forEach((i, j) => { hexes[i].t = all[j]; }); } else { shuffle(pool, r); ring.forEach((i, j) => { hexes[i].t = pool[j]; }); const mid = shuffle([...plan.inner ?? ""] as Terrain[], r); core.forEach((i, j) => { hexes[i].t = mid[j]; }); }
  if (!hexes.some(h => h.n)) { const drop = k === "TB2" && !big ? [2] : k === "TB5" ? [2, 12] : [], chips = MAPS[big ? "big" : "small"].chips.filter(x => !drop.includes(x)); for (const i of spiral(hexes, r)) if (YIELD[hexes[i].t] !== null) hexes[i].n = chips.shift()!; if (k === "TB2" && !big) hexes.find(h => h.n === 12)!.n2 = 2; }
  if (k === "TB1") { const lakes = hexes.filter(h => h.t === "L"); lakes.forEach((h, i) => { h.ns = i ? [4, 10] : [2, 3, 11, 12]; }); }
  const t = topo(hexes), edge = (p: string) => { const [y, x, d] = p.split("."); return t.he[at.get(y + "." + x)!][DIRS.indexOf(d)]; }, rim = RIM[plan.rim].split(";").map(p => p.split(":")), kinds = shuffle(rim.map(p => (p[1] === "3" ? -1 : YIELD[p[1] as Terrain]) as Port["t"]), r), ports: Port[] = rim.map((p, i) => ({ e: edge(p[0]), t: kinds[i], d: ANG[DIRS.indexOf(p[0].split(".")[2])] }));
  const ns = shuffle([...plan.ns ?? []], r), grounds = (plan.grounds ?? "").split(";").filter(Boolean).map((g, i) => ({ es: g.split("+").map(edge), n: ns[i] })), river: number[] = [], sites: number[] = [];
  for (const line of plan.rivers ?? []) { const hs = line.split(" ").map(p => p.split(".").slice(0, 2).join(".")).map(p => at.get(p)!); river.push(...hs); hs.slice(1).forEach((h, i) => sites.push(t.he[h].find(e => t.he[hs[i]].includes(e))!)); sites.push(edge(line.split(" ").at(-1)!)); }
  const starts = hexes.flatMap((h, i) => h.t === "O" ? [1, 3, 5].map(c => { const v = t.hv[i][c]; return { v, e: t.verts[v].es.find(e => !t.edges[e].hs.includes(i))! }; }) : []);
  const coast = hexes.flatMap((h, i) => h.n && t.he[i].some(e => t.edges[e].hs.length < 2) ? [i] : []), a = (i: number) => Math.atan2((hexes[i].y - (rows.length - 1) / 2) * Math.sqrt(3), hexes[i].x - (w - 1)), from = big ? at.get("2.0")! : at.get("3.0")!, turn = (i: number) => (a(i) - a(from) + 4 * Math.PI) % (2 * Math.PI);
  const shore = k === "TB4" ? coast.sort((x, y) => turn(x) - turn(y)) : [], foes = (plan.foes ?? "").split(";").filter(Boolean).map(edge);
  const home = k === "TB2" ? hexes.flatMap((h, i) => h.t === "B" ? [i] : []) : []; return { board: { hexes, ports, robber: home.length ? home[r(home.length)] : -1 }, grounds, river, sites, starts, shore, foes };
}
/** 事件牌堆：先放 5 张，新年压在上面，其余再压上去。数组末尾是牌堆顶 */
export const stackEvents = (r: Rng) => { const a = shuffle(EVENTS.map((_, i) => i), r); return [...a.slice(0, 5), -1, ...a.slice(5)]; };
export const warDeck = (r: Rng): War[] => shuffle([...Array(14).fill("levy"), ...Array(4).fill("swift"), ...Array(4).fill("seize"), ...Array(4).fill("turn")] as War[], r);
export function realm(n: number, k: TbId | null, o: { robin?: boolean; harbor?: boolean; cards?: boolean }, m: TbBoard | null, r: Rng): Realm {
  const each = <X,>(x: X) => Array.from({ length: n }, () => x), two = n === 2, big = n > 4, fish = k === "TB1" ? shuffle([...Array(big ? 15 : 11).fill(1), ...Array(big ? 15 : 10).fill(2), ...Array(big ? 13 : 8).fill(3), 0] as number[], r) : [], hold: number[][] = Array.from({ length: n }, () => []);
  if (k === "TB1" && two) for (const h of hold) for (const x of [1, 1, 2, 2, 3]) { fish.splice(fish.indexOf(x), 1); h.push(x); }
  const men = m ? m.board.hexes.map((h, i) => k === "TB4" && m.shore.includes(i) && (h.n === 2 || h.n === 12) ? 1 : 0) : [], pack = (g: readonly number[]) => shuffle(g.flatMap(x => Array(big ? 9 : 6).fill(x) as Good[]), r);
  return { id: k, robin: !!o.robin, harbor: !!o.harbor, strong: null, deck: o.cards ? stackEvents(r) : null, card: null, num: null, plague: false, broken: [], two, tok: each(two && k !== "TB1" ? 5 : 0), rolls: 0, prev: 0, spent: false, sold: false, mate: [], after: "main", gold: each(k === "TB5" ? 5 : 0), buys: 0, built: false,
    seed: r(1 << 30) + 1, grounds: m?.grounds ?? [], fish: hold, pile: fish, dump: [], boot: null, swapped: false, river: m?.river ?? [], sites: m?.sites ?? [], spans: [], wagons: [], stock: k === "TB3" ? big ? 33 : 22 : 0, starts: m?.starts ?? [], bids: each(0), picks: {},
    men, shore: m?.shore ?? [], supply: k === "TB4" ? (big ? 48 : 36) - sum(men) : 0, riders: [], cap: each(0), war: k === "TB4" ? warDeck(r) : [], spent2: [], late: false, foes: m?.foes ?? [], at: each(-1), lv: each(0), load: each(null), stacks: k === "TB5" ? { K: pack(DEPOT.K.give), Q: pack(DEPOT.Q.give), Z: pack(DEPOT.Z.give) } : { K: [], Q: [], Z: [] }, sent: each(0), mp: 0, fed: false, swift: 0, tried: [], asks: [], next: "main" };
}

/* ───────── 看局面 ───────── */
export const rich = (t: Realm) => { const m = Math.max(...t.gold), a = t.gold.flatMap((n, i) => n === m ? [i] : []); return t.id === "TB2" && a.length === 1 ? a[0] : null; };
export const poor = (t: Realm, p: number) => t.id === "TB2" && t.gold[p] === Math.min(...t.gold);
/** 三个蛮族占住的地 */
export const lost = (s: Pick<State, "tb">, h: number) => (s.tb?.men[h] ?? 0) >= 3;
/** 四周只剩被占的地：房子倒下，不算分、港口也用不了 */
export const fallen = (s: Pick<State, "tb" | "board">, v: number) => id(s) === "TB4" && T(s).verts[v].hs.every(h => lost(s, h));
export const between = (s: Pick<State, "tb" | "board">, v: number) => T(s).verts[v].es.filter(e => s.tb!.wagons.some(w => w.e === e)).length > 1;
/** 剧本和小变化给的分 */
export function perks(s: Pick<State, "tb" | "board" | "builds">, p: number) {
  const t = s.tb; if (!t) return 0; let n = t.strong === p ? 2 : 0; switch (t.id) {
    case "TB2": n += (rich(t) === p ? 1 : 0) - (poor(t, p) ? 2 : 0); break; case "TB3": n += s.builds.filter(b => b.by === p && between(s, b.v)).length; break;
    case "TB4": n += Math.floor(t.cap[p] / 2) - sum(s.builds.filter(b => b.by === p && fallen(s, b.v)).map(b => b.city ? 2 : 1)); break; case "TB5": n += t.sent[p] + (t.lv[p] === 4 ? 1 : 0); break; } return n;
}
export const portPts = (s: State, p: number) => { const t = T(s), vs = new Set(s.board.ports.flatMap(q => [t.edges[q.e].a, t.edges[q.e].b])); return sum(s.builds.filter(b => b.by === p && vs.has(b.v) && !fallen(s, b.v)).map(b => b.city ? 2 : 1)); };
/** 最强港口：先到 3 分的拿，别人要超过才能抢走 */
export function checkPorts(s: State) { const t = s.tb; if (!t?.harbor) return; const n = s.players.map((_, i) => portPts(s, i)), top = Math.max(...n), old = t.strong; if (top < 3 || old !== null && n[old] >= top) return; const who = n.indexOf(top); if (n.lastIndexOf(top) !== who || who === old) return; t.strong = who; say(s, who, { k: "strong", from: old, n: top }); }
/** 不能铺路的边：河上的架桥位、运货图被堵住的边 */
export const barred = (s: Pick<State, "tb" | "board">, e: number) => { const t = s.tb; if (!t?.id) return false; if (t.id === "TB2") return t.sites.includes(e); return t.id === "TB5" && blockedEdges(s).has(e); };
const walls = new WeakMap<object, Set<number>>();
export function blockedEdges(s: Pick<State, "board">): Set<number> { let x = walls.get(s.board.hexes); if (!x) { const t = T(s); x = new Set(s.board.hexes.flatMap((h, i) => (h.bar ?? []).map(d => t.he[i][d]))); walls.set(s.board.hexes, x); } return x; }
/** 这条边现在能不能动工（损坏的路没修好、挨着被占的地都不行） */
export const roadOk = (s: State, p: number, e: number) => !s.tb || !barred(s, e) && !T(s).edges[e].hs.some(h => lost(s, h)) && !s.tb.broken.some(x => s.roads[x] === p);
export function settleOk(s: State, v: number) { const t = s.tb; if (!t) return true; const x = T(s).verts[v]; if (x.mid) return false; if (t.id === "TB5" && x.es.every(e => barred(s, e))) return false; return !x.hs.some(h => lost(s, h)) && !x.es.some(e => t.broken.includes(e)); }
/** 能架桥的位置：连着自己的路或房子，中间不隔别人的房子 */
export function bridgeSpots(s: State, p: number): number[] { const t = s.tb, T0 = T(s); if (!t || t.id !== "TB2" || t.spans.filter(e => s.roads[e] === p).length >= SPANS || t.broken.some(x => s.roads[x] === p)) return []; return t.sites.filter(e => s.roads[e] === undefined && [T0.edges[e].a, T0.edges[e].b].some(v => { const b = builtAt(s, v); return b ? b.by === p : T0.verts[v].es.some(q => s.roads[q] === p); })); }
/** 商队能接在哪：绿洲的起点，或者最前头那辆车的前面 */
export function wagonSpots(s: State, skip?: number): Wagon[] {
  const t = s.tb!, T0 = T(s), used = new Set(t.wagons.map(w => w.e)), gone = new Set(t.wagons.map(w => w.from)), out = new Map<number, Wagon>(); if (t.stock <= 0) return [];
  t.starts.forEach((q, i) => { if (!used.has(q.e) && !gone.has(q.v) && i !== skip) out.set(q.e, { e: q.e, from: q.v, to: other(T0.edges[q.e], q.v), t: i }); });
  for (const w of t.wagons) if (!gone.has(w.to) && w.t !== skip) for (const e of T0.verts[w.to].es) if (!used.has(e) && !out.has(e)) out.set(e, { e, from: w.to, to: other(T0.edges[e], w.to), t: w.t });
  return [...out.values()];
}
const castles = (s: State) => s.board.hexes.flatMap((h, i) => h.t === "K" ? [i] : []);
export const castleEdges = (s: State) => id(s) === "TB4" ? castles(s).flatMap(h => T(s).he[h]) : [];
const stands = (s: State, e: number) => s.tb!.riders.some(k => k.e === e);
export const levySpots = (s: State, card: War) => (card === "levy" ? castleEdges(s) : T(s).edges.map((_, i) => i)).filter(e => !stands(s, e));
/** 骑士沿着边走：3 条以内白走，4、5 条要 1 张小麦 */
export function rideSpots(s: State, from: number): Map<number, { d: number; back: number }> {
  const t = T(s), seen = new Map([[from, { d: 0, back: -1 }]]), q = [from]; for (const e of q) { const d = seen.get(e)!.d; if (d >= 5) continue; for (const v of [t.edges[e].a, t.edges[e].b]) for (const x of t.verts[v].es) if (!seen.has(x)) { seen.set(x, { d: d + 1, back: e }); q.push(x); } }
  const ban = new Set(castleEdges(s)); return new Map([...seen].filter(([e]) => e !== from && !ban.has(e) && !stands(s, e)).map(([e, x]) => [e, x] as const).concat([...seen].filter(([e]) => e !== from && (ban.has(e) || stands(s, e))).map(([e, x]) => [e, { d: 99, back: x.back }] as const)));
}
const pathTo = (m: Map<number, { back: number }>, from: number, to: number) => { const out = [to]; while (out[0] !== from) out.unshift(m.get(out[0])!.back); return out; };
export const freeRiders = (s: State, p: number) => s.tb!.riders.filter(k => (k.by === p && !s.tb!.late || k.by >= s.n) && k.at !== s.tick);
/** 马车能到哪：同样到得了时先省金币，再省移动力 */
export function driveSpots(s: State, p: number): Map<number, { mp: number; gold: number; path: number[] }> {
  const t = s.tb!, T0 = T(s), out = new Map<number, { mp: number; gold: number; path: number[] }>(), from = t.at[p]; if (from < 0 || t.mp <= 0) return out;
  const cost = (e: number) => { const by = s.roads[e], own = by === p, r = by !== undefined; return { mp: (r && !t.broken.includes(e) ? 1 : 2) + (t.foes.includes(e) ? 2 : 0), gold: r && !own ? 1 : 0 }; }, layer: Map<number, { gold: number; path: number[] }>[] = Array.from({ length: t.mp + 1 }, () => new Map()); layer[0].set(from, { gold: 0, path: [from] });
  for (let m = 0; m <= t.mp; m++) for (const [v, a] of layer[m]) { const old = out.get(v); if (v !== from && (!old || a.gold < old.gold)) out.set(v, { mp: m, gold: a.gold, path: a.path }); if (v !== from && T0.verts[v].mid) continue; for (const e of T0.verts[v].es) { if (barred(s, e)) continue; const c = cost(e), x = other(T0.edges[e], v), k = m + c.mp, g = a.gold + c.gold; if (k > t.mp || g > t.gold[p] || a.path.includes(x)) continue; const b = layer[k].get(x); if (!b || g < b.gold) layer[k].set(x, { gold: g, path: [...a.path, x] }); } }
  return out;
}
/** 马车旁边还没赶过的蛮族 */
export const beatSpots = (s: State, p: number) => { const t = s.tb!; return t.at[p] < 0 || !CART[t.lv[p]].beat || T(s).verts[t.at[p]].mid ? [] : T(s).verts[t.at[p]].es.filter(e => t.foes.includes(e) && !t.tried.includes(e)); };
export const foeSpots = (s: State, bare = false) => T(s).edges.flatMap((_, e) => !barred(s, e) && !s.tb!.foes.includes(e) && !(bare && s.roads[e] !== undefined) ? [e] : []);
/** 做一件事要几条鱼：两人局落后的人少一条 */
export const priceOf = (s: State, p: number, k: Deal) => CATCH[k] - (s.tb!.two && open(s, p) < open(s, 1 - p) ? 1 : 0);
/** 付 n 条鱼：先挑浪费最少的，一样省就多用几片 */
export function payFish(hand: readonly number[], n: number): number[] | null { let best: number[] | null = null; for (let m = 1; m < 1 << hand.length; m++) { const is = hand.flatMap((_, i) => m >> i & 1 ? [i] : []), k = sum(is.map(i => hand[i])); if (k < n) continue; const b = best ? sum(best.map(i => hand[i])) : 99; if (k < b || k === b && is.length > best!.length) best = is; } return best; }
export const fishOn = (s: State, v: number, n?: number) => { const t = T(s); let k = 0; for (const g of s.tb!.grounds) if ((n === undefined || g.n === n) && g.es.some(e => t.edges[e].a === v || t.edges[e].b === v)) k++; for (const h of t.verts[v].hs) { const x = s.board.hexes[h]; if (x.t === "L" && h !== s.board.robber && (n === undefined || x.ns!.includes(n))) k++; } return k; };
export const mateSpots = (s: State, what: "road" | "settle") => { const f = what === "road" ? roadSpots : settleSpots; return [2, 3].map(q => ({ q, at: f(s, q) })).filter(x => x.at.length); };
export const spendCost = (s: State, p: number) => open(s, p) <= open(s, 1 - p) ? 1 : 2;
/** 强盗回家的地方：沙漠，河流剧本是沼泽，没有就离岛 */
export const denOf = (s: State) => s.board.hexes.flatMap((h, i) => h.t === "D" || id(s) === "TB2" && h.t === "B" ? [i] : []);

/* ───────── 过程 ───────── */
/** 换人时清掉这一回合的记号 */
export function dawn(s: State) { const t = s.tb; if (!t) return; Object.assign(t, { rolls: 0, prev: 0, spent: false, sold: false, buys: 0, built: false, swapped: false, late: false, mp: 0, fed: false, swift: 0, tried: [], mate: [], bids: t.bids.map(() => 0), picks: {}, plague: false }); }
const coins = (s: State, p: number, n: number, at: { v?: number; e?: number } = {}) => { if (!n || p >= s.n) return; s.tb!.gold[p] += n; say(s, actor(s), { k: "coins", p, n, ...at }); };
const token = (s: State, p: number, n: number) => { if (!n) return; s.tb!.tok[p] += n; say(s, actor(s), { k: "token", p, n }); };
/** 放好一座村庄之后（开局也算） */
export function settled(s: State, p: number, v: number, start: boolean, r: Rng) {
  const t = s.tb; if (!t) return; const T0 = T(s), hs = T0.verts[v].hs; if (t.id === "TB2" && hs.some(h => t.river.includes(h))) coins(s, p, 1, { v });
  if (t.two && t.id !== "TB1" && p < s.n) { const kinds = hs.map(h => s.board.hexes[h].t); token(s, p, (kinds.some(k => k === "D" || k === "B") ? 2 : 0) + (T0.verts[v].es.some(e => T0.edges[e].hs.length < 2) ? 1 : 0) + (t.id === "TB5" && kinds.some(k => "KQZ".includes(k)) ? 1 : 0)); }
  if (start) { if (s.step >= s.n) { if (t.id === "TB5") t.at[p] = v; if (t.id === "TB1" && !t.two && fishOn(s, v)) fishing(s, [{ p, v, n: 1 }]); } checkPorts(s); return; } raised(s, r);
}
/** 盖好一座房子（村庄或城市）之后 */
export function raised(s: State, r: Rng) { const t = s.tb; if (!t) return; t.built = true; checkPorts(s); if (t.id === "TB4") invade(s, r); }
export function paved(s: State, p: number, e: number) { const t = s.tb; if (t?.id === "TB2" && T(s).edges[e].hs.some(h => t.river.includes(h))) coins(s, p, 1, { e }); }
/** 两人局：自己盖一样，就替中立的一家也盖一样 */
export function mating(s: State, what?: "road" | "settle") {
  const t = s.tb; if (!t?.two || s.phase === "over") return; if (what) t.mate.push(what); if (s.phase !== "mate") t.after = s.phase;
  while (t.mate.length) { if (mateSpots(s, t.mate[0]).length) { s.phase = "mate"; return; } if (t.mate[0] === "settle") t.mate[0] = "road"; else t.mate.shift(); } if (s.phase === "mate") s.phase = t.after;
}
function invade(s: State, r: Rng) {
  const t = s.tb!, list: { d: [number, number]; hs: number[] }[] = [], seen = [7]; for (let i = 0; i < 3 && t.supply > 0; i++) { let d: [number, number]; do d = [r(6) + 1, r(6) + 1]; while (seen.includes(d[0] + d[1])); seen.push(d[0] + d[1]); const hs = t.shore.filter(h => s.board.hexes[h].n === d[0] + d[1] && t.men[h] < 3).slice(0, t.supply); for (const h of hs) { t.men[h]++; t.supply--; } list.push({ d, hs }); }
  const fall = list.flatMap(x => x.hs).find(h => t.men[h] === 3); say(s, actor(s), { k: "land", list, ...(fall === undefined ? {} : { fall }) }); checkPorts(s);
}
/** 掷骰子（或翻事件牌）。两人局一回合要做两次 */
export function tbRoll(s: State, p: number, r: Rng) {
  const t = s.tb!; t.rolls++; s.phase = s.back = t.two && t.rolls < 2 ? "roll" : "main"; if (t.deck) return flip(s, p, r); let d: [number, number]; do d = [r(6) + 1, r(6) + 1]; while (t.id === "TB5" && s.n < 5 && (d[0] + d[1] === 2 || d[0] + d[1] === 12) || t.two && t.rolls === 2 && d[0] + d[1] === t.prev);
  const n = d[0] + d[1]; t.num = null; t.prev = n; s.dice = d; s.rolls[n]++; say(s, p, { k: "roll", d }); produce(s, p);
}
function flip(s: State, p: number, r: Rng) {
  const t = s.tb!; let i = t.deck!.pop()!, fresh = false; if (i < 0) { t.deck = stackEvents(r); i = t.deck.pop()!; fresh = true; } const [card, n] = EVENTS[i]; t.card = i; t.num = n; s.dice = null; s.rolls[n]++; say(s, p, { k: "event", card, n, ...(fresh ? { fresh } : {}) });
  const all = s.players.map((_, i) => i), top = (f: (i: number) => number) => { const m = Math.max(...all.map(f)); return m > 0 ? all.filter(i => f(i) === m) : []; }, boon = (ps: number[]) => ps.forEach(i => t.asks.push({ p: i, b: 0, k: "boon" })), rob = (q: number) => { const ps = all.filter(i => i !== q && sum(s.players[i].res)); if (ps.length) t.asks.push({ p: q, b: 0, k: "rob", ps }); };
  t.next = "produce"; switch (card) {
    case "calm": { const T0 = T(s), vs = new Set(s.board.ports.flatMap(q => [T0.edges[q.e].a, T0.edges[q.e].b])); boon(top(i => s.builds.filter(b => b.by === i && vs.has(b.v) && !fallen(s, b.v)).length)); break; } case "year": boon(all); break; case "joust": boon(top(i => s.players[i].knights)); break;
    case "conflict": { if (t.id !== "TB4" && s.army !== null) { rob(s.army); break; } const a = top(i => t.id === "TB4" ? t.riders.filter(k => k.by === i).length : s.players[i].knights); if (a.length === 1) rob(a[0]); break; } case "trade": if (s.longest !== null && s.longest < s.n) rob(s.longest); break;
    case "quake": for (const q of all) { const es = quakeable(s, q); if (es.length === 1) shake(s, q, es[0]); else if (es.length) t.asks.push({ p: q, b: 0, k: "quake" }); } break; case "plague": t.plague = true; break;
    case "good": for (const q of all) if (sum(s.players[q].res)) t.asks.push({ p: q, b: 0, k: "give", to: (q + 1) % s.n }); break; case "help": { const m = Math.max(...all.map(i => open(s, i))), ps = all.filter(i => open(s, i) < m); if (ps.length) for (const q of all) if (open(s, q) === m && sum(s.players[q].res)) t.asks.push({ p: q, b: 0, k: "help", ps }); break; }
    case "flee": if (t.id !== "TB4" && t.id !== "TB5") { const from = s.board.robber, to = s.board.hexes.findIndex(h => h.t === "D"); if (from !== to) { s.board.robber = to; say(s, p, { k: "robber", h: to, from }); } } }
  tbPump(s, r);
}
export const quakeable = (s: State, p: number) => Object.keys(s.roads).map(Number).filter(e => s.roads[e] === p && !s.tb!.spans.includes(e) && !s.tb!.broken.includes(e));
const shake = (s: State, p: number, e: number) => { s.tb!.broken.push(e); say(s, actor(s), { k: "quake", p, e }); };
export const tbAsking = (s: State) => { const a = s.tb!.asks, b = Math.min(...a.map(x => x.b)); return a.filter(x => x.b === b); };
export function tbPump(s: State, r: Rng) {
  const t = s.tb!; if (s.phase === "over") return; if (!s.bank.some(n => n)) t.asks = t.asks.filter(a => a.k !== "boon"); if (t.asks.length) { t.asks.sort((a, b) => a.b - b.b); s.phase = "ask"; return; } if (s.phase === "ask") s.phase = s.back; const n = t.next; t.next = "main";
  if (n === "produce") produce(s, actor(s)); else if (n === "finish") finish(s, actor(s), r); else checkWin(s);
}
/** 鱼获：从当前玩家开始一片一片摸；最多留 7 片 */
export function fishing(s: State, want: { p: number; v: number; n: number }[]) {
  const t = s.tb!, list: { p: number; n: number; boot?: boolean; cs?: number[]; v: number }[] = []; for (let k = 0; k < s.n; k++) { const p = (actor(s) + k) % s.n, mine = want.filter(w => w.p === p); for (const w of mine) { const cs: number[] = []; let boot = false; for (let i = 0; i < w.n; i++) { if (t.fish[p].length >= 7) { if (!t.asks.some(a => a.p === p && a.k === "swap")) t.asks.push({ p, b: 0, k: "swap" }); break; } const x = draw(s); if (x === null) break; if (x === 0) { t.boot = p; boot = true; } else { t.fish[p].push(x); cs.push(x); } } if (cs.length || boot) list.push({ p, v: w.v, n: cs.length, cs, ...(boot ? { boot } : {}) }); } }
  if (list.length) say(s, actor(s), { k: "fish", list });
}
function draw(s: State): number | null { const t = s.tb!; if (!t.pile.length) { t.pile = t.dump; t.dump = []; const a = t.pile; let h = t.seed; for (let i = a.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) & 0x7fffffff; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } t.seed = h; } return t.pile.pop() ?? null; }
/** 掷出 n 时的鱼获 */
export function fishFor(s: State, n: number) { const t = s.tb; if (t?.id !== "TB1") return; fishing(s, s.builds.flatMap(b => { const k = b.by < s.n ? fishOn(s, b.v, n) : 0; return k ? [{ p: b.by, v: b.v, n: k * (b.city ? 2 : 1) }] : []; })); if (t.asks.length) { t.next = "main"; s.phase = "ask"; } }
/** 有金币的剧本，交易里第 6 格是金币 */
export const purse = (s: State, p: number): Five => s.ep ? [...s.players[p].res, s.ep.gold[p]] as Five : id(s) && s.tb!.id !== "TB1" && s.tb!.id !== "TB3" ? [...s.players[p].res, s.tb!.gold[p]] as Five : s.players[p].res;
export function handOver(s: State, from: number, to: number, cs: Five) { const g = s.tb?.id || s.ep ? cs[5] ?? 0 : 0, box = (s.ep ?? s.tb)!; (s.tb?.id || s.ep ? cs.slice(0, 5) : cs).forEach((n, i) => { s.players[from].res[i] -= n; s.players[to].res[i] += n; }); if (g) { box.gold[from] -= g; box.gold[to] += g; } }
/** 按了「结束回合」：先走剧本自己的收尾。返回 true 就是还没完 */
export function dusk(s: State, p: number, r: Rng): boolean {
  const t = s.tb; if (!t) return false;
  if (t.id === "TB3" && t.built && wagonSpots(s).length) { t.bids = t.bids.map(() => 0); t.picks = {}; for (let k = 0; k < s.n; k++) { const q = (p + k) % s.n; if (s.players[q].res[2] + s.players[q].res[3]) t.asks.push({ p: q, b: k, k: "bid" }); } t.built = false; t.next = "lay"; s.phase = "ask"; if (!t.asks.length) tally(s, r); return true; }
  if (t.id === "TB4") { if (freeRiders(s, p).length) { s.phase = "ride"; return true; } expel(s, r); return s.win !== null; }
  if (t.id === "TB5") { setOut(s, p); return true; } return false;
}
const setOut = (s: State, p: number) => { const t = s.tb!; s.phase = "cart"; t.mp = CART[t.lv[p]].mp; t.fed = false; };
/** 投票结束：看看谁说了算 */
function tally(s: State, r: Rng) {
  const t = s.tb!, by = actor(s), all = sum(t.bids), top = Math.max(...t.bids), lead = t.bids.flatMap((n, i) => n === top ? [i] : []), lay = (p: number, b = 0) => t.asks.push({ p, b, k: "lay" }), done = (w: number, site?: number) => say(s, by, { k: "vote", bids: [...t.bids], w, ...(site === undefined ? {} : { site }) }); t.next = "finish";
  if (t.two) { if (lead.length === 1) { done(lead[0]); lay(lead[0], 0); lay(lead[0], 1); } else { done(by); lay(by, 0); lay(1 - by, 1); } tbPump(s, r); return; }
  if (!all) { done(by); lay(by); } else if (top * 2 > all) { done(lead[0]); lay(lead[0]); } else if (!Object.keys(t.picks).length) { t.bids.forEach((n, i) => { if (n) t.asks.push({ p: i, b: 0, k: "site", n }); }); t.next = "lay"; }
  else { const at = new Map<number, number>(); for (const [p, e] of Object.entries(t.picks)) at.set(e, (at.get(e) ?? 0) + t.bids[+p]); const m = Math.max(...at.values()), es = [...at].filter(x => x[1] === m).map(x => x[0]); if (es.length === 1) { done(-1, es[0]); hitch(s, wagonSpots(s).find(w => w.e === es[0])!); } else { const w = lead.length === 1 ? lead[0] : by; done(w); lay(w); } }
  tbPump(s, r);
}
function hitch(s: State, w: Wagon) { const t = s.tb!; t.wagons.push(w); t.stock--; say(s, actor(s), { k: "wagon", e: w.e, from: w.from, to: w.to, left: t.stock }); checkRoads(s); checkWin(s); }
/** 骑士走完，顺着海岸一格一格看能不能赶走蛮族 */
function expel(s: State, r: Rng) {
  const t = s.tb!, T0 = T(s), by = actor(s); for (const h of t.shore) {
    const men = t.men[h], here = t.riders.filter(k => T0.he[h].includes(k.e)); if (!men || here.length <= men) continue; const es = here.map(k => ({ e: k.e, by: k.by })), who = [...new Set(here.map(k => k.by))].sort((a, b) => (a - by + s.n) % s.n - (b - by + s.n) % s.n), size = s.n + (t.two ? 1 : 0), got = Array(size).fill(0) as number[], gold = Array(s.n).fill(0) as number[], rolls: (number[] | null)[] = Array(size).fill(null), miss = new Set<number>();
    const cast = (ps: number[]) => { const v = new Map(ps.map(q => [q, [] as number[]])); let left = ps; while (left.length > 1 || !v.get(ps[0])!.length) { for (const q of left) v.get(q)!.push(q >= s.n ? 3 : r(6) + 1 + r(6) + 1); const key = (q: number) => v.get(q)!.join("."), same = left.filter(q => left.some(x => x !== q && key(x) === key(q))); if (v.get(ps[0])!.length > 9) break; left = same; if (!left.length) break; } for (const q of ps) rolls[q] = v.get(q)!; return [...ps].sort((a, b) => { const x = v.get(a)!, y = v.get(b)!; for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0); return 0; }); };
    if (who.length === 1) got[who[0]] = men; else if (men >= who.length) { for (const q of who) got[q]++; const rest = men - who.length; if (rest) { const k = (q: number) => here.filter(x => x.by === q).length, m = Math.max(...who.map(k)), best = who.filter(q => k(q) === m); if (best.length === 1) got[best[0]] += rest; else { const o = cast(best); got[o[0]] += rest; for (const q of o.slice(1)) miss.add(q); } } } else { const o = cast(who); o.forEach((q, i) => { if (i < men) got[q]++; else miss.add(q); }); }
    const d = r(6) + 1, pair = d === 1 || d === 6 ? [5, 2] : d === 2 || d === 5 ? [0, 3] : [1, 4], out = here.filter(k => k.by < s.n && pair.some(i => T0.he[h][i] === k.e)); for (const q of miss) if (q < s.n) gold[q] += t.two ? 2 : 3; for (const k of out) gold[k.by] += t.two ? 2 : 3; if (t.two) for (const q of [...miss, ...out.map(k => k.by)]) if (q < s.n) t.tok[q]++;
    t.riders = t.riders.filter(k => !out.includes(k)); t.men[h] = 0; got.forEach((n, i) => { if (i < s.n) t.cap[i] += n; }); gold.forEach((n, i) => { t.gold[i] += n; }); if (t.two) t.supply += got[2] ?? 0; say(s, by, { k: "expel", h, men, es, got, rolls, gold, d, lost: out.map(k => k.e) });
  } checkPorts(s); checkWin(s);
}
/** 蛮族来袭：买到就打出 */
export function warCard(s: State, p: number, r: Rng) {
  const t = s.tb!; for (let k = 0; k < 60; k++) {
    if (!t.war.length) { t.war = shuffle(t.spent2, r); t.spent2 = []; } const card = t.war.pop(); if (!card) return; t.spent2.push(card);
    if (card === "levy" || card === "swift") { if (t.riders.filter(x => x.by === p).length >= RIDERS || !levySpots(s, card).length) { say(s, p, { k: "levy", card, none: true }); return; } say(s, p, { k: "levy", card }); t.asks.push({ p, b: 0, k: "levy", by: p, card }); }
    else if (card === "seize") { if (!t.men.some(n => n)) { say(s, p, { k: "levy", card, none: true }); continue; } say(s, p, { k: "levy", card }); t.asks.push({ p, b: 0, k: "seize" }); }
    else { say(s, p, { k: "levy", card }); coins(s, p, 2); const n = turnMoves(s); if (n) t.asks.push({ p, b: 0, k: "turn", n }); }
    t.next = "main"; tbPump(s, r); return;
  }
}
/** 策反最多能挪几个 */
const turnMoves = (s: State) => { const t = s.tb!, src = t.shore.filter(h => t.men[h]).length + t.supply, open = t.shore.filter(h => t.men[h] < 3).length; for (const n of [2, 1]) if (src >= n && open >= n && (open > n || t.shore.some(h => t.men[h] >= 3) || t.shore.filter(h => t.men[h]).length < n)) return n; return 0; };
const one = (s: State, p: number, r: Res | undefined): Res => { if (!isRes(r) || r! > 4 || !s.players[p].res[r!]) no("选一张自己的资源"); return r!; };
function tell(s: State, p: number, m: Extract<TbMove, { type: "TELL" }>, r: Rng) {
  const t = s.tb!, a = s.phase === "ask" ? tbAsking(s).find(x => x.p === p) : undefined; if (!a) return void no("现在不用回话"); const by = actor(s), me = s.players[p], drop = () => { t.asks.splice(t.asks.indexOf(a), 1); s.asks++; };
  switch (a.k) {
    case "boon": if (!isRes(m.r) || m.r! > 4 || !s.bank[m.r!]) no("选一种还有的资源"); me.res[m.r!]++; me.got[m.r!]++; s.bank[m.r!]--; say(s, by, { k: "boon", p, r: m.r! }); break;
    case "rob": { if (!a.ps.includes(m.p!)) no("选一个有资源牌的人"); const back = s.back, ph = s.phase; steal(s, p, m.p!, r); s.back = back; s.phase = ph; break; }
    case "quake": if (!quakeable(s, p).includes(m.e!)) no("选一条自己的路"); shake(s, p, m.e!); break;
    case "give": case "help": { const to = a.k === "give" ? a.to : m.p!, x = one(s, p, m.r); if (a.k === "help" && !a.ps.includes(to)) no("要给分数比你低的人"); me.res[x]--; s.players[to].res[x]++; say(s, by, { k: "pass", p, to, r: x }); break; }
    case "swap": { if (m.n === undefined || m.n < 0) break; const i = t.fish[p].indexOf(m.n); if (i < 0) no("没有这片鱼"); t.dump.push(t.fish[p].splice(i, 1)[0]); t.swapped = true; const x = draw(s); if (x === 0) t.boot = p; else if (x !== null) t.fish[p].push(x); say(s, by, { k: "fish", list: [{ p, v: -1, n: x ? 1 : 0, cs: x ? [x] : [], ...(x === 0 ? { boot: true } : {}) }] }); break; }
    case "repay": { const cs = m.cs; if (!Array.isArray(cs) || cs.length !== 5 || !cs.every(n => Number.isInteger(n) && n >= 0) || sum(cs) !== a.n) return void no(`要正好给 ${a.n} 张`); if (!has(me.res, cs)) no("没有这么多"); const to = 1 - p; cs.forEach((n, i) => { me.res[i] -= n; s.players[to].res[i] += n; }); say(s, by, { k: "repay", to, cs: [...cs] as Five }); break; }
    case "bid": { const cs = m.cs ?? zero(); if (!Array.isArray(cs) || cs.length !== 5 || !cs.every(n => Number.isInteger(n) && n >= 0) || cs[0] || cs[1] || cs[4]) no("只能用羊毛和小麦投票"); if (!has(me.res, cs)) no("没有这么多"); if (sum(cs)) pay(s, p, cs); t.bids[p] = sum(cs); say(s, by, { k: "bid", p, cs: [...cs] as Five }); break; }
    case "site": if (!wagonSpots(s).some(w => w.e === m.e)) no("商队接不到这里"); t.picks[p] = m.e!; break;
    case "lay": { const w = wagonSpots(s, a.skip).find(w => w.e === m.e); if (!w) return void no("商队接不到这里"); drop(); const next = t.asks.find(x => x.k === "lay"); hitch(s, w); if (s.win !== null) return; if (next?.k === "lay") { if (wagonSpots(s, w.t).length) next.skip = w.t; else if (!wagonSpots(s).length) t.asks = []; } tbPump(s, r); return; }
    case "levy": { if (!levySpots(s, a.card).includes(m.e!)) no(a.card === "levy" ? "骑士要放在城堡四周的空边上" : "这条边上已经有骑士了"); const first = !t.riders.length; t.riders.push({ e: m.e!, by: a.by, at: -1 }); say(s, by, { k: "levy", card: a.card, e: m.e!, q: a.by }); if (t.two && first && levySpots(s, a.card).length) t.asks.push({ p, b: 1, k: "levy", by: 2, card: a.card }); break; }
    case "seize": if (!t.men[m.h!]) no("选一块有蛮族的地"); t.men[m.h!]--; t.cap[p]++; say(s, by, { k: "levy", card: "seize", h: m.h! }); checkPorts(s); break;
    case "turn": { const from = m.hs ?? [], to = m.to ?? [], src = t.shore.filter(h => t.men[h]); if (from.length !== a.n || to.length !== a.n || new Set(to).size !== a.n) return void no(`要挪 ${a.n} 个蛮族，去 ${a.n} 块不同的地`); const real = from.filter(h => h >= 0); if (new Set(real).size !== real.length || real.some(h => !src.includes(h))) no("要从不同的地各挪一个"); if (real.length < Math.min(a.n, src.length)) no("岛上的蛮族够用时，不能从备用的里拿"); if (from.length - real.length > t.supply) no("备用的蛮族不够了"); if (to.some(h => !t.shore.includes(h) || t.men[h] >= 3 || real.includes(h))) no("要去另外的、还没被占的岸边地块"); for (const h of from) if (h < 0) t.supply--; else t.men[h]--; for (const h of to) t.men[h]++; say(s, by, { k: "levy", card: "turn", moves: from.map((h, i) => [h, to[i]] as [number, number]) }); checkPorts(s); break; }
    case "oust": if (!foeSpots(s).includes(m.e!) || m.e === a.e) no("选一条没有蛮族的边"); t.foes[t.foes.indexOf(a.e)] = m.e!; say(s, by, { k: "foe", from: a.e, to: m.e! }); drop(); s.phase = "cart"; return;
  }
  drop(); if (!t.asks.length && t.next === "lay") { tally(s, r); return; } tbPump(s, r);
}
const mustRide = (s: State, p: number) => { const home = castleEdges(s); return s.tb!.riders.some(k => k.by === p && home.includes(k.e) && [...rideSpots(s, k.e).values()].some(x => x.d <= 3)); };
/** 蛮族来袭、运货的收尾阶段按「结束」 */
export function dusk2(s: State, p: number, r: Rng) {
  const t = s.tb!; if (s.phase === "ride") { if (mustRide(s, p)) no("城堡边上的骑士这回合一定要出发"); expel(s, r); if (s.win === null) finish(s, p, r); return; }
  if (t.swift > 0) { t.swift--; setOut(s, p); return; } finish(s, p, r);
}
export function tbMove(s: State, p: number, m: TbMove, r: Rng) {
  const t = s.tb; if (!t) return void no("这一局没有这个操作"); if (m.type === "TELL") { tell(s, p, m, r); return; } const me = s.players[p], main = () => { if (s.phase !== "main") no(s.phase === "roll" ? "先掷骰子" : "现在不能这样做"); if (s.free) no("先把免费的路铺完"); s.offer = null; };
  switch (m.type) {
    case "FISH": { main(); if (t.id !== "TB1" || !Object.hasOwn(CATCH, m.what)) no("没有这个操作"); const n = priceOf(s, p, m.what), is = payFish(t.fish[p], n); if (!is) return void no(`要 ${n} 条鱼`); if (m.what === "away" && s.board.robber < 0) no("强盗不在岛上"); if (m.what === "steal" && (m.p === undefined || m.p === p || !s.players[m.p] || !sum(s.players[m.p].res))) no("选一个有资源牌的人"); if (m.what === "take" && (!isRes(m.r) || m.r! > 4 || !s.bank[m.r!])) no("选一种还有的资源"); if (m.what === "road" && !roadSpots(s, p).length) no("没有能铺路的地方"); if (m.what === "dev" && !s.deck.length) no("发展牌卖完了");
      for (const i of [...is].sort((a, b) => b - a)) t.dump.push(t.fish[p].splice(i, 1)[0]); say(s, p, { k: "feast", what: m.what, n, ...(m.what === "steal" ? { p: m.p } : m.what === "take" ? { r: m.r } : {}) });
      if (m.what === "away") { const from = s.board.robber; s.board.robber = -1; say(s, p, { k: "robber", h: -1, from }); } else if (m.what === "steal") { s.back = "main"; steal(s, p, m.p!, r); } else if (m.what === "take") { me.res[m.r!]++; me.got[m.r!]++; s.bank[m.r!]--; } else if (m.what === "road") s.free = 1; else { const k = s.deck.pop()!; me.dev.push({ k, t: s.tick }); say(s, p, { k: "buy", card: k }); } checkWin(s); return; }
    case "BOOT": main(); if (t.boot !== p) no("旧靴子不在你手上"); if (m.p === p || !s.players[m.p] || open(s, m.p) < open(s, p)) no("只能给分数不比你低的人"); t.boot = m.p; say(s, p, { k: "boot", to: m.p }); checkWin(s); return;
    case "BRIDGE": main(); if (!bridgeSpots(s, p).includes(m.e)) no("桥要架在河口，连着自己的路或房子"); pay(s, p, BRIDGE); s.roads[m.e] = p; t.spans.push(m.e); say(s, p, { k: "bridge", e: m.e }); coins(s, p, 3, { e: m.e }); checkRoads(s); checkWin(s); return;
    case "COIN": main(); if (!goldy(t)) no("这个剧本没有金币"); if (t.buys >= 2) no("一回合最多买两次"); if (t.gold[p] < 2) no("要 2 枚金币"); if (!isRes(m.r) || m.r > 4 || !s.bank[m.r]) no("选一种还有的资源"); t.gold[p] -= 2; t.buys++; me.res[m.r]++; s.bank[m.r]--; say(s, p, { k: "coin", r: m.r }); checkWin(s); return;
    case "MINT": { main(); if (!goldy(t)) no("这个剧本没有金币"); if (!isRes(m.give) || m.give > 4) no("选一种资源"); const n = rate(s, p, m.give); if (me.res[m.give] < n) no(`要 ${n} 张才能换`); me.res[m.give] -= n; s.bank[m.give] += n; t.gold[p]++; say(s, p, { k: "mint", give: m.give, n }); checkWin(s); return; }
    case "MEND": main(); if (!t.broken.includes(m.e) || s.roads[m.e] !== p) no("选一条自己损坏的路"); pay(s, p, MEND); t.broken = t.broken.filter(e => e !== m.e); say(s, p, { k: "mend", e: m.e }); return;
    case "MATE": { if (s.phase !== "mate") no("现在不用替中立的人盖"); const what = t.mate[0], x = mateSpots(s, what).find(q => q.q === m.by), at = what === "road" ? m.e : m.v; if (!x || at === undefined || !x.at.includes(at)) no("中立的人不能盖在这里"); t.mate.shift(); if (what === "road") s.roads[at!] = m.by; else s.builds.push({ v: at!, by: m.by, city: false }); say(s, p, { k: "mate", q: m.by, ...(what === "road" ? { e: at } : { v: at }) }); if (what === "settle" && t.id === "TB4") invade(s, r); checkRoads(s); mating(s); checkWin(s); return; }
    case "SELL": main(); if (!t.two || t.id === "TB1" || t.id === "TB4") no("没有这个操作"); if (t.sold) no("一回合只能换一次"); if (!me.knights) no("面前没有骑士牌"); me.knights--; t.sold = true; say(s, p, { k: "sell" }); token(s, p, 2); if (s.army !== null) { const n = s.players.map(q => q.knights), top = Math.max(...n), old = s.army; if (n[old] < 3 || n[old] < top) { s.army = top >= 3 && n.filter(x => x === top).length === 1 ? n.indexOf(top) : null; if (s.army !== null) say(s, s.army, { k: "army", from: old, n: top }); } } checkWin(s); return;
    case "SPEND": { if (s.phase !== "roll" && s.phase !== "main" || s.free) no("现在不能用交易标记"); if (!t.two || t.id === "TB1") no("没有这个操作"); if (t.spent) no("一回合只能用一次"); const c = spendCost(s, p), q = 1 - p; if (t.tok[p] < c) no(`要 ${c} 个交易标记`); const you = s.players[q], take = Math.min(2, sum(you.res));
      if (m.what === "force") { if (!take) no("对方没有手牌"); if (sum(me.res) + take < 2) no("你拿不出两张牌还他"); t.tok[p] -= c; t.spent = true; s.offer = null; for (let i = 0; i < take; i++) { const pool = you.res.flatMap((n, x) => Array(n).fill(x) as Res[]), x = pool[r(pool.length)]; you.res[x]--; me.res[x]++; } say(s, p, { k: "force", p: q, n: take }); t.asks.push({ p, b: 0, k: "repay", n: 2 }); s.back = s.phase as "roll"; t.next = "main"; tbPump(s, r); return; }
      if (t.id === "TB4") { if (!t.men[m.from!]) no("选一块有蛮族的地"); if (!t.shore.includes(m.to!) || m.to === m.from || t.men[m.to!] >= 3) no("要去另一块还没被占的岸边地"); t.men[m.from!]--; t.men[m.to!]++; } else if (t.id === "TB5") { const i = t.foes.indexOf(m.from!); if (i < 0) no("选一个蛮族"); if (!foeSpots(s, true).includes(m.to!)) no("要去没有路也没有蛮族的边"); t.foes[i] = m.to!; } else { const den = denOf(s), to = m.to !== undefined && den.includes(m.to) ? m.to : den[0] ?? -1; if (s.board.robber === to || s.board.robber < 0) no("强盗已经在那里了"); m.from = s.board.robber; m.to = to; s.board.robber = to; }
      t.tok[p] -= c; t.spent = true; s.offer = null; say(s, p, t.id === "TB4" ? { k: "levy", card: "turn", moves: [[m.from!, m.to!]] } : t.id === "TB5" ? { k: "foe", from: m.from!, to: m.to! } : { k: "robber", h: m.to!, from: m.from! }); checkPorts(s); checkWin(s); return; }
    case "RIDE": { if (s.phase !== "ride") no("回合收尾时才能动骑士"); const k = freeRiders(s, p).find(k => k.e === m.from); if (!k) return void no("这个骑士这回合动过了"); if (k.by >= s.n && mustRide(s, p)) no("先动自己在城堡边上的骑士"); const map = rideSpots(s, k.e), x = map.get(m.to); if (!x || x.d > 5) return void no("骑士到不了那里"); const far = x.d > 3; if (far) pay(s, p, [0, 0, 0, 1, 0], "走 4、5 条边要 1 张小麦"); const path = pathTo(map, k.e, m.to), from = k.e; if (k.by >= s.n) t.late = true; k.e = m.to; k.at = s.tick; say(s, p, { k: "ride", from, to: m.to, path, far, q: k.by }); return; }
    case "FOE": { if (t.id !== "TB5" || s.phase !== "robber") no("现在不用移动蛮族"); const i = t.foes.indexOf(m.from); if (i < 0) no("选一个蛮族"); if (!foeSpots(s).includes(m.to)) no("选一条没有蛮族的边"); t.foes[i] = m.to; say(s, p, { k: "foe", from: m.from, to: m.to }); const q = s.roads[m.to]; if (q !== undefined && q !== p && q < s.n && sum(s.players[q].res)) steal(s, p, q, r); else s.phase = s.back; checkWin(s); return; }
    case "REFIT": main(); if (t.id !== "TB5") no("没有这个操作"); if (t.lv[p] >= 4) no("马车已经升到顶了"); pay(s, p, REFIT[t.lv[p]]); t.lv[p]++; say(s, p, { k: "refit", n: t.lv[p] }); checkWin(s); return;
    case "SWIFT": { main(); if (s.played) no("一回合只能用一张发展牌"); const i = me.dev.findIndex(d => d.k === "swift" && d.t !== s.tick); if (i < 0) no("这张牌刚买，下回合才能用"); me.dev.splice(i, 1); s.played = true; t.swift++; say(s, p, { k: "swift" }); return; }
    case "FEED": if (s.phase !== "cart") no("赶车的时候才能喂"); if (t.fed) no("这一趟已经喂过了"); pay(s, p, [0, 0, 0, 1, 0], "要 1 张小麦"); t.fed = true; t.mp += 2; say(s, p, { k: "feed" }); return;
    case "BEAT": { if (s.phase !== "cart") no("赶车的时候才能赶蛮族"); if (!beatSpots(s, p).includes(m.e)) no("马车旁边没有能赶的蛮族"); const d = r(6) + 1, ok = d >= CART[t.lv[p]].beat; t.tried.push(m.e); say(s, p, { k: "beat", e: m.e, d, ok }); if (ok) { t.asks.push({ p, b: 0, k: "oust", e: m.e }); s.phase = "ask"; } return; }
    case "DRIVE": {
      if (s.phase !== "cart") no("回合收尾时才能赶车"); const x = driveSpots(s, p).get(m.v); if (!x) return void no("移动力不够，或者金币不够付过路费"); const T0 = T(s); let mid = 0; x.path.slice(1).forEach((v, i) => { const e = T0.verts[v].es.find(e => other(T0.edges[e], v) === x.path[i])!, q = s.roads[e]; if (q === undefined || q === p) return; t.gold[p]--; if (q < s.n) t.gold[q]++; else mid++; }); if (mid && t.two) t.gold[1 - p] += Math.floor(mid / 2);
      t.mp -= x.mp; t.at[p] = m.v; say(s, p, { k: "drive", path: x.path, gold: x.gold }); if (!T0.verts[m.v].mid) return; const h = T0.verts[m.v].hs[0], kind = s.board.hexes[h].t as Depot, got = t.load[p], ok = got !== null && (DEPOT[kind].want as readonly number[]).includes(got), gold = ok ? CART[t.lv[p]].gold : 0; if (ok) { t.sent[p]++; t.gold[p] += gold; t.load[p] = null; } if (t.load[p] === null) t.load[p] = t.stacks[kind].pop() ?? null; t.mp = 0;
      say(s, p, { k: "deliver", h, good: ok ? got : null, gold, load: got !== null && !ok ? null : t.load[p] }); checkWin(s); if (s.win === null) dusk2(s, p, r); return;
    }
  }
}
export const goldy = (t: Realm) => t.id === "TB2" || t.id === "TB4" || t.id === "TB5";
/** 给每个人看的部分：别人的鱼只看得到片数，牌堆只看得到张数 */
export function tbView(s: State, me: number) {
  const { fish, pile, dump, deck, war, seed: _s, spent2: _, stacks, asks: _a, ...t } = s.tb!, on = me >= 0 && me < s.n, act = on && actor(s) === me && s.win === null, now = s.phase === "ask" ? tbAsking(s) : [], ask = now.find(a => a.p === me) ?? null, free = act && s.phase === "main" && !s.free;
  return { ...t, /** 货场正中的停车点是哪块地 */ pads: Object.fromEntries(T(s).verts.flatMap((q, i) => q.mid ? [[i, q.hs[0]]] : [])) as Record<number, number>, fish: fish.map(f => f.length), mine: on ? fish[me] : [], pile: pile.length, dump: dump.length, deck: deck?.length ?? null, warLeft: war.length, stacks: { K: stacks.K.length, Q: stacks.Q.length, Z: stacks.Z.length }, rich: rich(s.tb!), poor: s.players.map((_, i) => poor(s.tb!, i)), ports: t.harbor ? s.players.map((_, i) => portPts(s, i)) : null, asks: now.map(a => ({ p: a.p, k: a.k })), ask,
    fallen: t.id === "TB4" ? s.builds.filter(b => fallen(s, b.v)).map(b => b.v) : [], bridge: free ? bridgeSpots(s, me) : [], mates: act && s.phase === "mate" ? { what: t.mate[0], list: mateSpots(s, t.mate[0]) } : null, cost: act && t.two && t.id !== "TB1" ? spendCost(s, me) : null, price: on && t.id === "TB1" ? Object.fromEntries((Object.keys(CATCH) as Deal[]).map(k => [k, priceOf(s, me, k)])) as Record<Deal, number> : null,
    pick: ask?.k === "quake" ? quakeable(s, me) : ask?.k === "site" ? wagonSpots(s).map(w => w.e) : ask?.k === "lay" ? wagonSpots(s, ask.skip).map(w => w.e) : ask?.k === "levy" ? levySpots(s, ask.card) : ask?.k === "oust" ? foeSpots(s).filter(e => e !== ask.e) : ask?.k === "seize" ? t.shore.filter(h => t.men[h]) : [],
    ride: act && s.phase === "ride" ? freeRiders(s, me).map(k => ({ e: k.e, by: k.by, must: castleEdges(s).includes(k.e), to: Object.fromEntries([...rideSpots(s, k.e)].filter(x => x[1].d <= 5).map(([e, x]) => [e, x.d])) as Record<number, number> })) : [], drive: act && s.phase === "cart" ? Object.fromEntries([...driveSpots(s, me)].map(([v, x]) => [v, { mp: x.mp, gold: x.gold }])) as Record<number, { mp: number; gold: number }> : {}, beat: act && s.phase === "cart" ? beatSpots(s, me) : [], foe: act && t.id === "TB5" && s.phase === "robber" ? foeSpots(s) : [], bare: act && t.two && t.id === "TB5" && (s.phase === "main" || s.phase === "roll") ? foeSpots(s, true) : [], den: act && t.two ? denOf(s) : [] };
}
export function tbVeil<Q extends { by: number; k: string }>(q: Q, me: number): Q {
  const x = q as unknown as { by: number } & TbNews; if (x.k === "fish") return { ...q, list: x.list.map(a => a.p === me ? a : { ...a, cs: undefined }) }; if (x.k === "pass" && x.p !== me && x.to !== me) return { ...q, r: undefined }; if (x.k === "repay" && x.by !== me && x.to !== me) return { ...q, cs: undefined }; return q;
}
export { CORNERS };
