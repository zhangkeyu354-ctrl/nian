import { ANG, makeBoard, starts, other, RES, shuffle, topo, YIELD, type Board, type Port, type Res, type Terrain, type Topo } from "./board.ts";
import { aqueduct, asking, court, courtView, fame, foe, holds, knightAt, knightMove, pump, reply, rollAll, veil, type Court, type KnightMove, type KnightNews } from "./knights.ts";
import { isLand, makeSea, SCENE, WONDER, type Chip, type MapId, type Sea, type Wonder } from "./sea.ts";
import { barred, checkPorts, dawn, dusk, dusk2, fishFor, handOver, lost, fallen, makeTb, mating, paved, perks, purse, raised, realm, roadOk, settled, settleOk, tbAsking, tbMove, tbRoll, tbVeil, tbView, warCard, type Realm, type TbId, type TbMove, type TbNews } from "./tb.ts";
import { epDawn, epDusk, epHarvest, epMove, epPlace, epRoadOk, epScore, epSiteOk, epStart, epStartRoads, epStartSpots, EP_COST, firstCrop, makeEp, toCorsair, upgradable, epView, type EpId, type EpMove, type EpNews, type Expedition } from "./ep.ts";
/** 卡坦岛基础版规则（3–4 人，5–6 人用「双人行动」）。纯函数，不看时间、不看网络。 */
export type Rng = (n: number) => number;
export type Dev = "knight" | "roads" | "plenty" | "mono" | "vp" | "swift";
export type Phase = "setup" | "roll" | "discard" | "robber" | "steal" | "gold" | "port" | "main" | "ask" | "mate" | "ride" | "cart" | "sail" | "pirate" | "over";
/** 五种资源；城市与骑士后面再接三种商品 */
export type Five = [number, number, number, number, number, ...number[]];
export interface Opts { random: boolean; goal: number; map?: MapId; /** 城市与骑士 */ ck?: boolean; /** 商人与蛮族的小变化：好心强盗、卡坦港口、事件牌 */ robin?: boolean; harbor?: boolean; cards?: boolean }
export interface Player { res: Five; dev: { k: Dev; t: number }[]; knights: number; /** 掷骰一共领过多少张，结算时看 */ got: Five; stolen: number; lost: number }
export interface Offer { id: number; by: number; give: Five; want: Five; ans: (null | "yes" | "no" | { give: Five; want: Five })[] }
export interface Build { v: number; by: number; city: boolean; /** 被蛮族打回村庄、又没有村庄棋子可换：城市放倒当村庄用，要先升它 */ tip?: boolean }
export type News = { id: number; by: number } & (
  | { k: "open" } | { k: "place"; builds: Build[]; roads: Record<number, number>; ships?: Record<number, number> } | { k: "turn"; pair?: boolean } | { k: "roll"; d: [number, number]; ev?: Court["ev"]; barb?: number } | { k: "gain"; list: { p: number; h: number; v: number; r: Res; n: number }[]; short?: Res[]; start?: boolean }
  | { k: "road"; e: number; free?: boolean } | { k: "settle"; v: number; free?: boolean; city?: boolean } | { k: "city"; v: number } | { k: "buy"; card?: Dev } | { k: "dev"; card: Dev; r?: Res[]; take?: number[] }
  | { k: "discard"; cs: Five } | { k: "robber"; h: number; from: number } | { k: "steal"; to: number; r?: Res } | { k: "bank"; give: Five; get: Five } | { k: "trade"; to: number; give: Five; get: Five } | { k: "offer"; give: Five; want: Five }
  | { k: "longest"; from: number | null; n: number } | { k: "army"; from: number | null; n: number } | { k: "win" }
  // 航海家
  | { k: "ship"; e: number; free?: boolean } | { k: "sail"; from: number; e: number } | { k: "reveal"; h: number; t: Terrain; n: number; r?: Res } | { k: "pick"; cs: Five } | { k: "pirate"; h: number; from: number }
  | { k: "isle"; v: number; n: number } | { k: "chip"; e: number; what: "vp" | "dev" | "port"; t?: Port["t"] } | { k: "port"; e: number; t: Port["t"] } | { k: "cloth"; list: { p: number; v: number; n: number }[]; tie?: boolean } | { k: "lift"; to: number }
  | { k: "fleet"; path: number[]; d: number; hits: { p: number; war: number; cs: Five | null }[] } | { k: "war"; e: number } | { k: "raid"; d: number; war: number; lost: number[]; left: number } | { k: "wonder"; w: Wonder } | { k: "level"; w: Wonder; n: number }
  | KnightNews | TbNews | EpNews);
/** 航海家多出来的状态。基础版没有这一块 */
export interface Voyage {
  sea: Sea; ships: Record<number, number>; /** 海盗船：-1 泊在海框，null 不用海盗 */ pirate: number | null; /** 这回合造的船不能移动 */ fresh: number[]; sailed: boolean;
  /** 还要从金矿领几张 */ gold: number[]; /** 领完金矿或放好港口之后接着做什么 */ after: Phase; hold: boolean;
  /** 岛屿和标记得的分、已经算过的岛 */ bonus: number[]; been: number[][]; chips: Record<number, Chip>; stash: Dev[]; fog: { t: Terrain[]; n: number[] };
  /** 等着放的港口；新世界开局轮流放的那一叠 */ held: { p: number; t: Port["t"] }[]; quay: Port["t"][];
  /** 布匹 */ cloth: number[]; stock: number[]; pile: number; ties: number[][];
  /** 海盗群岛：战船、远征的那条航线（从主岛往外排）、堡垒还剩几个巢穴 */ war: number[]; line: { root: number; es: number[] }[]; lairs: number[];
  /** 奇观：谁占了、盖到第几级 */ wonders: Partial<Record<Wonder, { p: number; n: number }>>; /** 这次能偷布 */ lift: boolean;
}
export interface State {
  board: Board; n: number; opts: Opts; players: Player[]; roads: Record<number, number>; builds: Build[]; bank: Five; deck: Dev[]; phase: Phase; back: "roll" | "main"; turn: number; pair: number | null; tick: number; round: number;
  /** 摆放阶段：第几手、刚放下的村庄 */ step: number; last: number | null; first: number;
  dice: [number, number] | null; free: number; played: boolean; discard: number[]; victims: number[]; offer: Offer | null; offers: number; longest: number | null; army: number | null; len: number[]; win: number | null; news: News[]; seq: number; asks: number; rolls: number[]; sv?: Voyage; ck?: Court; tb?: Realm; ep?: Expedition; /** 免费的那条只能铺路还是只能造船 */ only?: "road" | "ship";
}
export type Move =
  | { type: "SETTLE"; v: number } | { type: "ROAD"; e: number } | { type: "CITY"; v: number } | { type: "BUY" } | { type: "ROLL" } | { type: "END" }
  | { type: "KNIGHT" } | { type: "ROADS" } | { type: "PLENTY"; r: [Res, Res] } | { type: "MONO"; r: Res } | { type: "ROBBER"; h: number } | { type: "STEAL"; p: number } | { type: "DISCARD"; cs: Five }
  | { type: "BANK"; give: Res; get: Res } | { type: "OFFER"; give: Five; want: Five } | { type: "ANSWER"; id: number; yes: boolean; counter?: { give: Five; want: Five } } | { type: "DEAL"; id: number; p: number } | { type: "CANCEL" }
  | { type: "SHIP"; e: number } | { type: "SAIL"; from: number; e: number } | { type: "PIRATE"; h: number } | { type: "PICK"; cs: Five } | { type: "PORT"; e: number } | { type: "LIFT"; p: number } | { type: "CLAIM"; w: Wonder } | { type: "LEVEL" } | KnightMove | TbMove | EpMove;
const no = (m: string): never => { throw Error(m); };
export const COST = { road: [1, 1, 0, 0, 0] as Five, settle: [1, 1, 1, 1, 0] as Five, city: [0, 0, 0, 2, 3] as Five, dev: [0, 0, 1, 1, 1] as Five, ship: [1, 0, 1, 0, 0] as Five, wall: [0, 2, 0, 0, 0] as Five, recruit: [0, 0, 1, 0, 1] as Five, activate: [0, 0, 0, 1, 0] as Five };
export const LIMIT = { road: 15, settle: 5, city: 4, ship: 15 };
export const zero = (n = 5): Five => Array(n).fill(0) as Five;
export const sum = (a: readonly number[]) => a.reduce((n, x) => n + x, 0);
export const has = (a: readonly number[], b: readonly number[]) => b.every((n, i) => a[i] >= n);
const add = (a: Five, b: readonly number[], k = 1) => { for (let i = 0; i < b.length; i++) a[i] += b[i] * k; };
export const actor = (s: State) => s.pair ?? s.turn;
export const T = (s: Pick<State, "board">): Topo => topo(s.board.hexes);
export const builtAt = (s: Pick<State, "builds">, v: number) => s.builds.find(b => b.v === v);
const count = (s: Pick<State, "builds">, p: number, city: boolean) => s.builds.filter(b => b.by === p && (b.city || !!b.tip) === city).length;
const roadsOf = (s: Pick<State, "roads">, p: number) => Object.keys(s.roads).map(Number).filter(e => s.roads[e] === p);
const shipsOf = (s: Pick<State, "sv">, p: number) => s.sv ? Object.keys(s.sv.ships).map(Number).filter(e => s.sv!.ships[e] === p) : [];
/** 海盗群岛里，还没夺回的堡垒压着自己的一座村庄 */
export const left = (s: Pick<State, "builds" | "roads" | "sv" | "tb">, p: number) => ({ road: LIMIT.road - roadsOf(s, p).length + (s.tb ? s.tb.spans.filter(e => s.roads[e] === p).length : 0), settle: LIMIT.settle - count(s, p, false) - (s.sv?.lairs[p] ? 1 : 0), city: LIMIT.city - count(s, p, true), ship: s.sv ? LIMIT.ship - shipsOf(s, p).length : 0 });
export const open = (s: Pick<State, "board" | "builds" | "longest" | "army" | "sv" | "ck" | "tb" | "ep">, p: number) => s.builds.reduce((n, b) => n + (b.by !== p ? 0 : b.city ? 2 : 1), 0) + fame(s, p) + perks(s, p) + epScore(s, p) + (s.longest === p ? 2 : 0) + (s.army === p ? 2 : 0) + (s.sv ? s.sv.bonus[p] + Math.floor(s.sv.cloth[p] / 2) : 0);
export const score = (s: State, p: number) => open(s, p) + s.players[p].dev.filter(d => d.k === "vp").length;
export function rate(s: Pick<State, "board" | "builds" | "ck" | "tb" | "ep">, p: number, r: Res) { if (s.ep) return 3; const t = T(s), c = s.ck; if (c && (c.fleet === r || r > 4 && c.level[p][1] >= 3 || c.merchant?.by === p && YIELD[s.board.hexes[c.merchant.h].t] === r)) return 2; let n = 4; for (const q of s.board.ports) { const e = t.edges[q.e]; if (s.builds.some(b => b.by === p && (b.v === e.a || b.v === e.b) && !fallen(s, b.v))) { if (q.t === r) return 2; if (q.t === -1) n = 3; } } return n; }
const landEdge = (s: Pick<State, "board">, t: Topo, e: number) => t.edges[e].hs.some(h => isLand(s.board.hexes[h].t));
/** 靠海的边：旁边有海格，或者挨着四周的海框 */
const seaEdge = (s: Pick<State, "board">, t: Topo, e: number) => t.edges[e].hs.length < 2 || t.edges[e].hs.some(h => s.board.hexes[h].t === "S");
export const taken = (s: Pick<State, "roads" | "sv">, e: number) => s.roads[e] !== undefined || s.sv?.ships[e] !== undefined;
/** 能铺路的边 */
export function roadSpots(s: State, p: number): number[] {
  const t = T(s); if (s.sv) return seaRoads(s, p, t); if (s.ep && s.phase === "setup") return epStartRoads(s); if (s.phase === "setup") return s.last === null ? [] : t.verts[s.last].es.filter(e => s.roads[e] === undefined && !barred(s, e)); if (left(s, p).road <= 0) return [];
  return t.edges.flatMap((e, i) => { if (s.roads[i] !== undefined || !roadOk(s, p, i) || s.ep && !epRoadOk(s, p, i)) return []; const ok = [e.a, e.b].some(v => { const b = builtAt(s, v); return b ? b.by === p : !foe(s, v, p) && t.verts[v].es.some(q => s.roads[q] === p); }); return ok ? [i] : []; });
}
const seaRoads = (s: State, p: number, t: Topo) => { if (s.phase === "setup") return s.last === null ? [] : t.verts[s.last].es.filter(e => !taken(s, e) && landEdge(s, t, e)); if (left(s, p).road <= 0 || s.only === "ship") return []; return t.edges.flatMap((e, i) => !taken(s, i) && landEdge(s, t, i) && [e.a, e.b].some(v => { const b = builtAt(s, v); return b ? b.by === p : !foe(s, v, p) && t.verts[v].es.some(q => s.roads[q] === p); }) ? [i] : []); };
/** 能放船的边。except 是正要挪走的那条，当它已经不在 */
export function shipSpots(s: State, p: number, except = -1): number[] {
  const w = s.sv; if (!w) return []; const t = T(s), by = (e: number) => e === except ? undefined : w.ships[e], calm = (e: number) => w.pirate === null || w.pirate < 0 || !t.edges[e].hs.includes(w.pirate), free = (e: number) => e !== except && s.roads[e] === undefined && by(e) === undefined && seaEdge(s, t, e) && calm(e);
  if (s.phase === "setup") return s.last === null ? [] : t.verts[s.last].es.filter(free); if (except < 0 && (left(s, p).ship <= 0 || s.only === "road")) return [];
  const all = t.edges.flatMap((e, i) => free(i) && [e.a, e.b].some(v => { const b = builtAt(s, v); return b ? b.by === p : !foe(s, v, p) && t.verts[v].es.some(q => by(q) === p); }) ? [i] : []); if (w.sea.id !== "SF7") return all;
  const next = new Set(course(s, p, except)); return all.filter(e => next.has(e) || homeCoast(s, t, e));
}
/** 海盗群岛：主岛岸边的边，可以随意开航线 */
const homeCoast = (s: State, t: Topo, e: number) => t.edges[e].hs.some(h => s.sv!.sea.isle[h] >= 0 && s.sv!.sea.isle[h] === homeIsle(s, t));
const homeIsle = (s: State, t: Topo) => s.sv!.sea.isle[t.verts[s.sv!.sea.east[0].v].hs.find(h => isLand(s.board.hexes[h].t))!];
/** 海盗群岛的远征线从 root 出发走到哪个顶点了，沿途经过哪些 */
export function track(s: State, p: number, es = s.sv!.line[p].es): number[] { const t = T(s); let v = s.sv!.line[p].root; const out = [v]; for (const e of es) { v = other(t.edges[e], v); out.push(v); } return out; }
/** 远征线下一段能放哪：不分叉，走最短的路，先到自己的登陆点，再到自己的堡垒 */
export function course(s: State, p: number, except = -1): number[] {
  const w = s.sv!, t = T(s), es = w.line[p].es.filter(e => e !== except), path = es.length ? track(s, p, es) : [], beach = w.sea.beach[p], fort = w.sea.forts[p]; if (path.includes(fort) || !es.length && !w.lairs[p]) return [];
  const goal = path.includes(beach) ? fort : beach, d = new Map([[goal, 0]]), q = [goal];
  for (const v of q) for (const e of t.verts[v].es) { const x = other(t.edges[e], v); if (d.has(x) || !seaEdge(s, t, e) || s.roads[e] !== undefined || e !== except && w.ships[e] !== undefined) continue; const b = builtAt(s, x), mine = path[path.length - 1] === x || !es.length && (b?.by === p || t.verts[x].es.some(k => k !== except && w.ships[k] === p)); if ((b && b.by !== p || w.sea.forts.some((f, i) => f === x && i !== p)) && !mine) continue; d.set(x, d.get(v)! + 1); if (!mine) q.push(x); }
  const step = (v: number) => t.verts[v].es.filter(e => { const x = other(t.edges[e], v); return d.has(v) && d.has(x) && d.get(x)! < d.get(v)! && w.ships[e] === undefined; });
  if (es.length) return step(path[path.length - 1]);
  return [...d.keys()].filter(v => { const b = builtAt(s, v); return b ? b.by === p : t.verts[v].es.some(k => k !== except && w.ships[k] === p); }).flatMap(step);
}
/** 能挪动的船：有一头空着（没连自己的船、建筑或已通商的村落），不是这回合造的，也不挨着海盗 */
export function looseShips(s: State, p: number): number[] {
  const w = s.sv; if (!w || w.sailed || s.phase !== "main" || s.free) return []; const t = T(s);
  return shipsOf(s, p).filter(e => !w.fresh.includes(e) && !(w.pirate !== null && w.pirate >= 0 && t.edges[e].hs.includes(w.pirate)) && [t.edges[e].a, t.edges[e].b].every(v => knightAt(s, v)?.by !== p || t.verts[v].es.some(q => q !== e && (w.ships[q] === p || s.roads[q] === p))) && [t.edges[e].a, t.edges[e].b].some(v => builtAt(s, v)?.by !== p && knightAt(s, v)?.by !== p && !t.verts[v].es.some(q => q !== e && w.ships[q] === p) && !w.sea.towns.some((x, i) => x.v === v && w.ties[p].includes(i))));
}
/** 自己的沿海建筑旁能放港口的边：港口之间至少隔一条边 */
export function portSpots(s: State, p: number): number[] {
  const t = T(s), full = new Set(s.board.ports.flatMap(q => [t.edges[q.e].a, t.edges[q.e].b])); return t.edges.flatMap((e, i) => landEdge(s, t, i) && seaEdge(s, t, i) && !full.has(e.a) && !full.has(e.b) && (s.sv?.quay.length || [e.a, e.b].some(v => builtAt(s, v)?.by === p)) ? [i] : []);
}
/** 好心强盗：不去只有 2 分的人家门口 */
const kind = (s: State, h: number) => !s.tb?.robin || !T(s).hv[h].some(v => { const b = builtAt(s, v); return !!b && b.by < s.n && open(s, b.by) <= 2; });
/** 强盗、海盗能去的地方；-1 是把海盗放回海框 */
export function thiefSpots(s: State, p: number): { robber: number[]; pirate: number[] } {
  const w = s.sv, hs = s.board.hexes; if (s.tb?.robin && !hs.some((h, i) => i !== s.board.robber && isLand(h.t) && (!w?.sea.numbered || h.n) && kind(s, i))) return { robber: hs.flatMap((h, i) => h.t === "D" || s.tb!.id === "TB2" && h.t === "B" ? [i] : []), pirate: [] }; return { robber: s.ck?.hunt === "pirate" ? [] : hs.flatMap((h, i) => i !== s.board.robber && isLand(h.t) && (!w?.sea.numbered || h.n) && kind(s, i) ? [i] : []), pirate: !w || s.ck?.hunt === "robber" || w.pirate === null || w.sea.id === "SF7" || w.sea.id === "SF6" && !w.ties[p].length ? [] : [...(w.pirate >= 0 ? [-1] : []), ...hs.flatMap((h, i) => h.t === "S" && i !== w.pirate ? [i] : [])] };
}
export function settleSpots(s: State, p: number): number[] {
  const t = T(s), setup = s.phase === "setup"; if (setup && s.ep) return epStartSpots(s); if (setup ? s.last !== null : left(s, p).settle <= 0) return [];
  return t.verts.flatMap((v, i) => builtAt(s, i) || knightAt(s, i) || v.vs.some(q => builtAt(s, q)) || !setup && !v.es.some(e => s.roads[e] === p || s.sv?.ships[e] === p) || s.sv && !seaSettle(s, p, i, setup) || !settleOk(s, i) || s.ep && !epSiteOk(s, p, i) ? [] : [i]);
}
function seaSettle(s: State, p: number, v: number, setup: boolean) {
  const w = s.sv!, t = T(s), hs = t.verts[v].hs.map(h => s.board.hexes[h]); if (!hs.some(h => isLand(h.t))) return false; if (setup && w.sea.start && !w.sea.start.includes(v)) return false; if (w.sea.numbered && !hs.some(h => h.n && isLand(h.t))) return false;
  if (w.sea.id === "SF7") { const home = homeIsle(s, t); if (!t.verts[v].hs.some(h => w.sea.isle[h] === home)) return !setup && v === w.sea.beach[p] && w.line[p].es.length > 0 && track(s, p).includes(v); } return true;
}
export const citySpots = (s: State, p: number) => { if (s.ep) return upgradable(s, p); const tip = s.builds.filter(b => b.by === p && b.tip); return tip.length ? tip.map(b => b.v) : left(s, p).city <= 0 ? [] : s.builds.filter(b => b.by === p && !b.city && !(s.tb && T(s).verts[b.v].hs.some(h => lost(s, h)))).map(b => b.v); };
/** 最长的一条路：同一段不走两次，被别人的房子截断 */
export function longest(s: Pick<State, "board" | "roads" | "builds" | "sv" | "ck" | "tb">, p: number): number[] {
  if (s.sv) return seaLongest(s, p); const t = T(s), mine = roadsOf(s, p), used = new Set<number>(); let best: number[] = [], top = -1; const path: number[] = [];
  const walk = (v: number) => { const k = milesOf(s, path); if (k > top) { top = k; best = [...path]; } const b = builtAt(s, v); if ((b && b.by !== p || foe(s, v, p)) && path.length) return; for (const e of t.verts[v].es) if (s.roads[e] === p && !used.has(e)) { used.add(e); path.push(e); walk(other(t.edges[e], v)); path.pop(); used.delete(e); } };
  for (const v of new Set(mine.flatMap(e => [t.edges[e].a, t.edges[e].b]))) walk(v); return best;
}
/** 一条路算几段：商队剧本里，和商队同一条边的路算两段 */
export const milesOf = (s: Pick<State, "tb">, path: number[]) => path.length + (s.tb?.wagons.length ? path.filter(e => s.tb!.wagons.some(w => w.e === e)).length : 0);
/** 路和船只有在自己的建筑那里才接得上 */
function seaLongest(s: Pick<State, "board" | "roads" | "builds" | "sv" | "ck" | "tb">, p: number): number[] {
  const t = T(s), w = s.sv!, kind = (e: number) => s.roads[e] === p ? 1 : w.ships[e] === p ? 2 : 0, mine = [...roadsOf(s, p), ...shipsOf(s, p)], used = new Set<number>(), path: number[] = []; let best: number[] = [];
  const walk = (v: number, from: number) => { if (path.length > best.length) best = [...path]; const b = builtAt(s, v); if ((b && b.by !== p || foe(s, v, p)) && path.length) return; for (const e of t.verts[v].es) { const k = kind(e); if (!k || used.has(e) || from && k !== from && b?.by !== p) continue; used.add(e); path.push(e); walk(other(t.edges[e], v), k); path.pop(); used.delete(e); } };
  for (const v of new Set(mine.flatMap(e => [t.edges[e].a, t.edges[e].b]))) walk(v, 0); return best;
}
type Plain = News extends infer N ? N extends News ? Omit<N, "id" | "by"> : never : never;
export function say(s: State, by: number, x: Plain) { s.news.push({ id: ++s.seq, by, ...x } as News); if (s.news.length > 60) s.news.splice(0, s.news.length - 60); }
export function checkRoads(s: State) {
  s.len = s.len.map((_, p) => milesOf(s, longest(s, p))); if (s.sv && (s.sv.sea.id === "SF6" || s.sv.sea.id === "SF7") || s.tb?.id === "TB5" || s.ep) return; const max = Math.max(...s.len), old = s.longest; let next: number | null;
  if (max < 5) next = null; else { const top = s.len.flatMap((n, p) => n === max ? [p] : []); next = old !== null && top.includes(old) ? old : top.length === 1 ? top[0] : null; }
  if (next !== old) { s.longest = next; say(s, next ?? old!, { k: "longest", from: next === null ? null : old, n: next === null ? 0 : max }); }
}
/** 够不够赢：大多是分数，海盗群岛还要夺回堡垒，奇观看盖到第几级 */
function reached(s: State, p: number) {
  const w = s.sv, n = score(s, p) - (s.tb?.boot === p ? 1 : 0); if (w?.sea.id === "SF7") return n >= s.opts.goal && w.lairs[p] === 0; if (w?.sea.id === "SF8") { const mine = levelOf(s, p), top = Math.max(0, ...s.players.map((_, i) => i === p ? 0 : levelOf(s, i))); return mine >= 4 || n >= s.opts.goal && mine > top; } return n >= s.opts.goal;
}
export const levelOf = (s: Pick<State, "sv">, p: number) => Object.values(s.sv?.wonders ?? {}).find(x => x.p === p)?.n ?? 0;
/** 这座奇观的前提满足了没有 */
export function wonderOk(s: State, p: number, k: Wonder) {
  const w = s.sv!, t = T(s), on = (vs: number[]) => s.builds.some(b => b.by === p && vs.includes(b.v)), city = s.builds.filter(b => b.by === p && b.city);
  switch (k) { case "castle": return city.length > 0 && score(s, p) >= 6; case "monument": return s.len[p] >= 5 && city.some(b => s.board.ports.some(q => t.edges[q.e].a === b.v || t.edges[q.e].b === b.v)); case "bridge": return on(w.sea.bridge); case "wall": return on(w.sea.wall); case "light": return on(w.sea.light); default: return city.length >= 2; }
}
export const wonderList = (n: number): Wonder[] => n > 4 ? ["castle", "monument", "bridge", "wall", "theater", "light", "library"] : ["castle", "monument", "bridge", "wall", "theater"];
export function checkWin(s: State) { const p = actor(s); if (!["setup", "port", "gold", "ask"].includes(s.phase) && s.win === null && reached(s, p)) { s.win = p; s.phase = "over"; s.offer = null; say(s, p, { k: "win" }); } }
export function setup(n: number, opts: Opts, r: Rng): State {
  if (opts.map?.startsWith("EP")) return epSetup(n, opts, r); if (opts.map?.startsWith("TB") || n === 2) return tbSetup(n, opts, r); if (opts.map && opts.map !== "base") return seaSetup(n, opts, r);
  const big = n > 4, board = makeBoard(big ? "big" : opts.ck ? "knights" : "small", opts.random, r), deck: Dev[] = shuffle([...Array(big ? 20 : 14).fill("knight"), ...Array(5).fill("vp"), ...(["roads", "plenty", "mono"] as Dev[]).flatMap(k => Array(big ? 3 : 2).fill(k))], r), first = r(n), c = big ? 24 : 19;
  const s: State = { board, n, opts, players: Array.from({ length: n }, () => ({ res: zero(), dev: [], knights: 0, got: zero(), stolen: 0, lost: 0 })), roads: {}, builds: [], bank: [c, c, c, c, c], deck, phase: "setup", back: "main", turn: first, pair: null, tick: 1, round: 0, step: 0, last: null, first, dice: null, free: 0, played: false, discard: [], victims: [], offer: null, offers: 0, longest: null, army: null, len: Array(n).fill(0), win: null, news: [], seq: 0, asks: 1, rolls: Array(13).fill(0) };
  if (opts.ck) enlist(s, r); vary(s, null, null, r); say(s, first, { k: "open" }); if (opts.random || opts.ck) return s;
  // 固定图：村庄和路照规则书摆好，直接领开局资源。5 人时没人用的那个颜色只摆村庄、不摆路，占着位置（by 等于人数，不属于任何人）
  const t = T(s), all = starts(big ? "big" : "small"); all.slice(0, big ? 6 : n).forEach((two, p) => two.forEach(q => { s.builds.push({ v: q.v, by: p, city: false }); if (p < n) s.roads[q.e] = p; }));
  checkRoads(s); say(s, first, { k: "place", builds: s.builds.map(b => ({ ...b })), roads: { ...s.roads } });
  const list = all.slice(0, n).flatMap((two, p) => t.verts[two[1].v].hs.flatMap(h => { const q = YIELD[board.hexes[h].t]; return q === null ? [] : [{ p, h, v: two[1].v, r: q, n: 1 }]; }));
  gain(s, list); say(s, first, { k: "gain", list, start: true }); s.step = 2 * n; begin(s, first); return s;
}
/** 换上城市与骑士那一套：加商品、不用发展牌、强盗先不上岛 */
function enlist(s: State, r: Rng) { s.opts = { ...s.opts, goal: s.sv ? s.opts.goal + 2 : 13 }; s.deck = []; const g = s.n > 4 ? 18 : 12; s.bank.push(g, g, g); for (const p of s.players) { p.res = zero(8); p.got = zero(8); } s.ck = court(s.n, { robber: s.board.robber, pirate: s.sv?.pirate ?? null }, r); s.board.robber = -1; if (s.sv && s.sv.pirate !== null) s.sv.pirate = -1; }
/** 换上商人与蛮族：剧本或小变化有一样就算 */
function vary(s: State, id: TbId | null, m: ReturnType<typeof makeTb> | null, r: Rng) { const o = s.opts; if (!id && !o.robin && !o.harbor && !o.cards && s.n > 2) return; s.tb = realm(s.n, id, o, m, r); if (o.harbor) s.opts = { ...s.opts, goal: s.opts.goal + 1 }; }
/** 商人与蛮族的五个剧本，和两人卡坦 */
function tbSetup(n: number, o: Opts, r: Rng): State {
  const id = o.map?.startsWith("TB") ? o.map as TbId : null, m = id ? makeTb(id, n, r) : null, c = n > 4 ? 24 : 19, first = r(n), big = n > 4, deck: Dev[] = id === "TB4" ? [] : id === "TB5" ? shuffle([...Array(big ? 22 : 16).fill("knight"), ...Array(big ? 6 : 3).fill("roads"), ...Array(big ? 6 : 3).fill("swift"), ...Array(3).fill("vp")] as Dev[], r) : cardsFor(n, r);
  const s: State = { board: m?.board ?? makeBoard("small", true, r), n, opts: { ...o, random: true, ck: false, goal: id ? SCENE[id].goal : o.goal }, players: Array.from({ length: n }, () => ({ res: zero(), dev: [], knights: 0, got: zero(), stolen: 0, lost: 0 })), roads: {}, builds: [], bank: [c, c, c, c, c], deck, phase: "setup", back: "main", turn: first, pair: null, tick: 1, round: 0, step: 0, last: null, first, dice: null, free: 0, played: false, discard: [], victims: [], offer: null, offers: 0, longest: null, army: null, len: Array(n === 2 ? 4 : n).fill(0), win: null, news: [], seq: 0, asks: 1, rolls: Array(13).fill(0) };
  vary(s, id, m, r); say(s, first, { k: "open" });
  // 两人卡坦：两家中立的人各先摆一座村庄，没有路
  if (n === 2) { const t = T(s), at = (x: number, y: number, c: number) => t.hv[s.board.hexes.findIndex(h => h.x === x && h.y === y)][c]; s.builds.push({ v: at(4, 0, 3), by: 2, city: false }, { v: at(4, 4, 0), by: 3, city: false }); say(s, first, { k: "place", builds: s.builds.map(b => ({ ...b })), roads: {} }); } return s;
}
const cardsFor = (n: number, r: Rng, vp = true): Dev[] => { const big = n > 4; return shuffle([...Array(big ? 20 : 14).fill("knight"), ...Array(vp ? 5 : 0).fill("vp"), ...(["roads", "plenty", "mono"] as Dev[]).flatMap(k => Array(big ? 3 : 2).fill(k))], r); };
function seaSetup(n: number, o: Opts, r: Rng): State {
  const id = o.map!, m = makeSea(id, n, o.random, r), c = n > 4 ? 24 : 19, first = r(n), opts: Opts = { ...o, goal: SCENE[id].goal, random: o.random && SCENE[id].vary }, no0 = () => Array(n).fill(0) as number[];
  // 海盗群岛：3 人拿掉得分牌；4 人起得分牌当骑士用
  let deck = cardsFor(n, r, id !== "SF7" || n > 3); if (id === "SF7") deck = deck.map(k => k === "vp" ? "knight" : k); const stash = id === "SF5" ? deck.splice(deck.length - Object.values(m.chips).filter(x => x.k === "dev").length) : [];
  const sv: Voyage = { sea: m.sea, ships: {}, pirate: m.pirate, fresh: [], sailed: false, gold: no0(), after: "main", hold: false, bonus: no0(), been: Array.from({ length: n }, () => []), chips: m.chips, stash, fog: m.fog, held: [], quay: m.quay, cloth: no0(), stock: m.sea.towns.map(() => 5), pile: m.sea.towns.length ? 10 : 0, ties: Array.from({ length: n }, () => []), war: [], line: Array.from({ length: n }, () => ({ root: -1, es: [] })), lairs: m.sea.forts.map(() => 3), wonders: {}, lift: false };
  const s: State = { board: m.board, n, opts, players: Array.from({ length: n }, () => ({ res: zero(), dev: [], knights: 0, got: zero(), stolen: 0, lost: 0 })), roads: {}, builds: [], bank: [c, c, c, c, c], deck, phase: "setup", back: "main", turn: first, pair: null, tick: 1, round: 0, step: 0, last: null, first, dice: null, free: 0, played: false, discard: [], victims: [], offer: null, offers: 0, longest: null, army: null, len: no0(), win: null, news: [], seq: 0, asks: 1, rolls: Array(13).fill(0), sv };
  if (o.ck) enlist(s, r); vary(s, null, null, r);
  say(s, first, { k: "open" }); if (m.sea.east.length) { m.sea.east.forEach((q, p) => { s.builds.push({ v: q.v, by: p, city: false }); sv.ships[q.e] = p; }); checkRoads(s); say(s, first, { k: "place", builds: s.builds.map(b => ({ ...b })), roads: {}, ships: { ...sv.ships } }); }
  if (sv.quay.length) s.phase = "port"; return s;
}
/** 探险家与海盗：没有发展牌、强盗、最长道路和港口 */
function epSetup(n: number, o: Opts, r: Rng): State {
  const id = o.map as EpId; if (id === "EP1" && n > 4) no("「陆地在望」最多 4 人"); const m = makeEp(id, n, r), c = n > 4 ? 24 : 19, first = r(n);
  const s: State = { board: m.board, n, opts: { ...o, random: id !== "EP1", ck: false, robin: false, harbor: false, cards: false, goal: SCENE[id].goal }, players: Array.from({ length: n }, () => ({ res: zero(), dev: [], knights: 0, got: zero(), stolen: 0, lost: 0 })), roads: {}, builds: [], bank: [c, c, c, c, c], deck: [], phase: "setup", back: "main", turn: first, pair: null, tick: 1, round: 0, step: 0, last: null, first, dice: null, free: 0, played: false, discard: [], victims: [], offer: null, offers: 0, longest: null, army: null, len: Array(n).fill(0), win: null, news: [], seq: 0, asks: 1, rolls: Array(13).fill(0), ep: m.ep };
  say(s, first, { k: "open" }); if (epStart(s, m)) epReady(s); return s;
}
function epReady(s: State) { const list = firstCrop(s); gain(s, list); say(s, s.first, { k: "gain", list, start: true }); begin(s, s.first); }
/** 开局一共摆几轮村庄 */
const rounds = (s: State) => s.sv?.sea.id === "SF6" ? 3 : 2;
/** 金矿欠着的牌：先让大家挑，挑完再接着走 */
function askGold(s: State) { const w = s.sv; if (!w || !w.gold.some(n => n)) return false; const rest = sum(s.bank); w.gold = w.gold.map(n => Math.min(n, rest)); if (!rest) { w.gold = w.gold.map(() => 0); return false; } if (s.phase !== "gold") w.after = s.phase; s.phase = "gold"; return true; }
/** 迷雾：船或路的一头碰到还没揭开的格子就翻开。翻到有产出的地领 1 张，翻到海什么都没有 */
function explore(s: State, p: number, e: number) {
  const w = s.sv!, t = T(s); if (!w.fog.t.length) return; for (const v of [t.edges[e].a, t.edges[e].b]) for (const h of t.verts[v].hs) { const x = s.board.hexes[h]; if (x.t !== "X" || !w.fog.t.length) continue; x.t = w.fog.t.pop()!; x.n = x.t === "S" || x.t === "D" ? 0 : w.fog.n.pop() ?? 0; const r = YIELD[x.t]; const ok = r !== null && s.bank[r] > 0; if (ok) { s.players[p].res[r]++; s.players[p].got[r]++; s.bank[r]--; } if (x.t === "G") w.gold[p]++; say(s, p, { k: "reveal", h, t: x.t, n: x.n, ...(ok ? { r } : {}) }); }
}
/** 有港口等着放、又放得下，就停下来放 */
function askPort(s: State, p: number) { const w = s.sv!; if (s.phase === "over" || s.phase === "port" || !w.held.some(q => q.p === p) || !portSpots(s, p).length) return; if (s.phase !== "gold") w.after = s.phase; s.phase = "port"; }
/** 船到了一条新的边上：揭雾、拿标记、通商、记远征线 */
function arrive(s: State, p: number, e: number) {
  const w = s.sv!, t = T(s), ends = [t.edges[e].a, t.edges[e].b];
  if (w.sea.id === "SF7") { const l = w.line[p], next = course2(s, p, e); if (next !== null) { if (!l.es.length) l.root = next; l.es.push(e); } }
  explore(s, p, e);
  const c = w.chips[e]; if (c) { delete w.chips[e]; if (c.k === "vp") w.bonus[p]++; else if (c.k === "dev") { const k = w.stash.pop(); if (k) s.players[p].dev.push({ k, t: s.tick }); } else w.held.push({ p, t: c.t }); say(s, p, { k: "chip", e, what: c.k, ...(c.k === "port" ? { t: c.t } : {}) }); }
  w.sea.towns.forEach((q, i) => { if (!ends.includes(q.v) || w.ties[p].includes(i)) return; w.ties[p].push(i); const n = w.stock[i] ? 1 : 0; w.stock[i] -= n; w.cloth[p] += n; say(s, p, { k: "cloth", list: [{ p, v: q.v, n }], tie: true }); });
}
/** 这条船是不是远征线的下一段（离开主岛岸边的第一段也算）；是就给出它从哪个顶点接出去 */
function course2(s: State, p: number, e: number): number | null {
  const w = s.sv!, t = T(s), l = w.line[p], a = t.edges[e]; if (l.es.length) { const tip = track(s, p).at(-1)!; return a.a === tip || a.b === tip ? tip : null; } if (homeCoast(s, t, e)) return null; const mine = (v: number) => builtAt(s, v)?.by === p || t.verts[v].es.some(q => q !== e && w.ships[q] === p); return mine(a.a) ? a.a : a.b;
}
/** 盖好村庄之后：第一次登上一座岛给分；手上的港口也许放得下了 */
function landfall(s: State, p: number, v: number, start: boolean) {
  const w = s.sv!, t = T(s), n = SCENE[w.sea.id].isle; for (const h of t.verts[v].hs) { const k = w.sea.isle[h]; if (k < 0 || w.been[p].includes(k) || !isLand(s.board.hexes[h].t)) continue; w.been[p].push(k); if (!start && n) { w.bonus[p] += n; say(s, p, { k: "isle", v, n }); } } if (!start) askPort(s, p);
}
const inLine = (s: State, p: number) => { const w = s.sv!, t = T(s), seen = new Set<number>(), vs = w.line[p].es.length ? [w.line[p].root] : []; for (const v of vs) for (const e of t.verts[v].es) if (w.ships[e] === p && !seen.has(e)) { seen.add(e); vs.push(other(t.edges[e], v)); } return w.war.filter(e => seen.has(e)).length; };
/** 下一条要改成战船的船：离主岛上那座起始村庄最近的普通船，先顺着远征线排 */
export function nextWar(s: State, p: number): number | null {
  const w = s.sv!, t = T(s), l = w.line[p], q: number[] = [], seen = new Set<number>(), order: number[] = [];
  if (l.es.length) { // 从远征线的起点倒着找回最近的自己的建筑，得到整条航线
    const from = new Map<number, number>([[l.root, -1]]), bs = [l.root]; let home = -1; for (const v of bs) { if (builtAt(s, v)?.by === p) { home = v; break; } for (const e of t.verts[v].es) { const x = other(t.edges[e], v); if (w.ships[e] === p && !l.es.includes(e) && !from.has(x)) { from.set(x, e); bs.push(x); } } } for (let v = home; v >= 0 && v !== l.root;) { const e = from.get(v)!; order.push(e); v = other(t.edges[e], v); } order.push(...l.es);
  }
  q.push(w.sea.east[p].v); for (const v of q) for (const e of t.verts[v].es) if (w.ships[e] === p && !seen.has(e)) { seen.add(e); order.push(e); q.push(other(t.edges[e], v)); } return order.find(e => !w.war.includes(e)) ?? shipsOf(s, p).find(e => !w.war.includes(e)) ?? null;
}
/** 海盗船队：按两颗骰子里小的那颗走，停下来就打旁边的建筑 */
function fleet(s: State, p: number, d: number, r: Rng) {
  const w = s.sv!; if (w.pirate === null) return; const at = w.sea.cycle.indexOf(w.pirate), path = Array.from({ length: d }, (_, i) => w.sea.cycle[(at + 1 + i) % w.sea.cycle.length]), h = path[d - 1], t = T(s); w.pirate = h; const hits: { p: number; war: number; cs: Five | null }[] = [];
  if (!w.sea.calm.includes(h)) for (let k = 0; k < s.n; k++) { const q = (p + k) % s.n; if (!t.hv[h].some(v => builtAt(s, v)?.by === q)) continue; const war = w.war.filter(e => w.ships[e] === q).length; let cs: Five | null = null; if (war > d) w.gold[q]++; else if (war < d) { cs = zero(); const me = s.players[q]; for (let i = 1 + count(s, q, true); i > 0 && sum(me.res); i--) { const pool = me.res.flatMap((n, x) => Array(n).fill(x) as Res[]), x = pool[r(pool.length)]; me.res[x]--; s.bank[x]++; me.lost++; cs[x]++; } } hits.push({ p: q, war, cs }); }
  say(s, p, { k: "fleet", path, d, hits });
}
/** 行动结束时，航线到了自己的堡垒就自动攻打 */
function raid(s: State, p: number, r: Rng) {
  const w = s.sv!; if (w.sea.id !== "SF7" || !w.lairs[p] || !w.line[p].es.length || track(s, p).at(-1) !== w.sea.forts[p]) return; const d = r(6) + 1, war = inLine(s, p), lost: number[] = [];
  if (war > d) { w.lairs[p]--; if (!w.lairs[p]) s.builds.push({ v: w.sea.forts[p], by: p, city: false }); } else for (let i = war < d ? 2 : 1; i > 0 && w.line[p].es.length; i--) { const e = w.line[p].es.pop()!; delete w.ships[e]; w.war = w.war.filter(x => x !== e); lost.push(e); }
  say(s, p, { k: "raid", d, war, lost, left: w.lairs[p] }); if (w.lairs.every(n => !n)) w.pirate = null; checkWin(s);
}
/** 有城市时另给哪种商品：森林出纸、牧场出布、山地出钱币 */
const GOOD: Partial<Record<Res, Res>> = { 0: 5, 2: 6, 4: 7 };
/** 掷出 total 时谁领什么；不够分的那种谁都不领，除非只有一个人要 */
export function harvest(s: State, total: number) {
  const t = T(s), list: { p: number; h: number; v: number; r: Res; n: number }[] = [], short: Res[] = [];
  s.board.hexes.forEach((h, i) => { const r = YIELD[h.t]; if (h.n !== total && h.n2 !== total || i === s.board.robber || r === null || lost(s, i)) return; for (const v of t.hv[i]) { const b = builtAt(s, v); if (!b || b.by >= s.n) continue; const good = s.ck && b.city ? GOOD[r] : undefined; list.push({ p: b.by, h: i, v, r, n: b.city && good === undefined && !s.tb?.plague && !s.ep ? 2 : 1 }); if (good !== undefined) list.push({ p: b.by, h: i, v, r: good, n: 1 }); } });
  for (let r = 0 as Res; r < s.bank.length; r++) { const mine = list.filter(x => x.r === r), need = sum(mine.map(x => x.n)); if (need <= s.bank[r]) continue; short.push(r); let rest = new Set(mine.map(x => x.p)).size === 1 ? s.bank[r] : 0; for (const x of mine) { x.n = Math.min(x.n, rest); rest -= x.n; } }
  return { list: list.filter(x => x.n), short };
}
/** 金矿和布匹村落的产出 */
function seaHarvest(s: State, p: number, total: number) {
  const w = s.sv!, t = T(s); s.board.hexes.forEach((h, i) => { if (h.t !== "G" || h.n !== total || i === s.board.robber) return; for (const v of t.hv[i]) { const b = builtAt(s, v); if (b && b.by < s.n) w.gold[b.by] += b.city ? 2 : 1; } });
  const list: { p: number; v: number; n: number }[] = []; w.sea.towns.forEach((q, i) => { if (q.n !== total || !w.stock[i]) return; for (let k = 0; k < s.n; k++) { const x = (p + k) % s.n; if (!w.ties[x].includes(i)) continue; if (w.stock[i]) w.stock[i]--; else if (w.pile) w.pile--; else continue; w.cloth[x]++; list.push({ p: x, v: q.v, n: 1 }); } }); if (list.length) say(s, p, { k: "cloth", list });
}
function gain(s: State, list: ReturnType<typeof harvest>["list"]) { for (const x of list) { s.players[x.p].res[x.r] += x.n; s.players[x.p].got[x.r] += x.n; s.bank[x.r] -= x.n; } }
export function pay(s: State, p: number, c: Five, bad = "资源不够") { if (!has(s.players[p].res, c)) no(bad); add(s.players[p].res, c, -1); add(s.bank, c); }
function clothOver(s: State) { const w = s.sv; if (w?.sea.id !== "SF6" || w.stock.filter(n => !n).length < 5) return false; const order = Array.from({ length: s.n }, (_, i) => (s.turn + i) % s.n), best = order.reduce((a, b) => score(s, b) - score(s, a) || w.cloth[b] - w.cloth[a] ? (score(s, b) - score(s, a) || w.cloth[b] - w.cloth[a]) > 0 ? b : a : a); s.win = best; s.phase = "over"; s.offer = null; say(s, best, { k: "win" }); return true; }
function fresh(s: State) { delete s.only; if (s.ck) { s.ck.fleet = null; s.ck.harbor = []; s.ck.hunt = null; } }
function begin(s: State, p: number) { fresh(s); dawn(s); s.turn = p; epDawn(s); if (s.sv) { s.sv.fresh = []; s.sv.sailed = false; } s.pair = null; s.phase = "roll"; s.dice = null; s.played = false; s.free = 0; s.offer = null; s.tick++; if (p === s.first) s.round++; say(s, p, { k: "turn" }); checkWin(s); }
function toRobber(s: State) {
  if (s.ep) { toCorsair(s, "main"); return; }
  if (s.ck) { s.ck.hunt = null; if (!s.ck.raids) { s.phase = s.back; return; } }
  if (s.sv?.sea.id !== "SF7" && s.tb?.id !== "TB4") { s.phase = "robber"; return; } // 海盗群岛没有强盗：直接选一个人偷一张
  const p = actor(s); s.victims = s.players.flatMap((q, i) => i !== p && sum(q.res) ? [i] : []); if (s.sv) s.sv.lift = false; s.phase = s.victims.length ? "steal" : s.back;
}
function use(s: State, p: number, k: Dev) {
  if (s.phase !== "roll" && s.phase !== "main") no("现在不能用发展牌"); if (s.free) no("先把路铺完"); if (s.played) no("一回合只能用一张发展牌"); const i = s.players[p].dev.findIndex(d => d.k === k && d.t !== s.tick); if (i < 0) no("这张牌刚买，下回合才能用"); s.players[p].dev.splice(i, 1); s.played = true; s.offer = null;
}
const five = (a: unknown): a is Five => Array.isArray(a) && (a.length === 5 || a.length === 6 || a.length === 8) && a.every(n => Number.isInteger(n) && n >= 0 && n <= 30);
export const isRes = (r: unknown): r is Res => Number.isInteger(r) && (r as number) >= 0 && (r as number) < 8;
function swapOk(give: Five, want: Five) { if (!five(give) || !five(want)) no("交易内容不对"); if (!sum(give) || !sum(want)) no("两边都要拿出东西"); if (give.some((n, i) => n && want[i])) no("不能用同一种资源换同一种"); }
/** 现在在等哪些人 */
export function waiting(s: State): number[] { return s.phase === "over" ? [] : s.phase === "gold" ? s.sv!.gold.flatMap((n, i) => n ? [i] : []) : s.phase === "discard" ? s.discard : s.phase === "ask" ? (s.tb?.asks.length ? tbAsking(s) : asking(s)).map(a => a.p) : [actor(s)]; }
export function apply(s: State, p: number, m: Move, r: Rng) {
  if (s.phase === "over") no("这一局已经结束"); if (!Number.isInteger(p) || p < 0 || p >= s.n) no("请先坐下"); const me = s.players[p], t = T(s);
  if (m.type === "DISCARD") {
    if (s.phase !== "discard" || !s.discard.includes(p)) no("现在不用弃牌"); if (!five(m.cs)) no("要正好弃一半"); /* 用金币的剧本，页面上选牌多一格金币；金币不是手牌，不参加弃牌 */ const cs = m.cs.slice(0, me.res.length) as Five; if (sum(cs) !== Math.floor(sum(me.res) / 2)) no("要正好弃一半"); if (!has(me.res, cs)) no("没有这么多");
    add(me.res, cs, -1); add(s.bank, cs); me.lost += sum(cs); s.discard = s.discard.filter(x => x !== p); say(s, p, { k: "discard", cs }); if (!s.discard.length) toRobber(s); s.asks++; return;
  }
  if (m.type === "ANSWER") {
    const o = s.offer; if (!o || o.id !== m.id) return void no("这笔交易已经撤了"); if (p === o.by) no("等别人回话"); if (m.counter) { const c = m.counter; swapOk(c.give, c.want); if (!has(purse(s, p), c.want)) no("你没有这么多"); o.ans[p] = { give: [...c.give], want: [...c.want] }; } else { if (m.yes && !has(purse(s, p), o.want)) no("你没有这么多"); o.ans[p] = m.yes ? "yes" : "no"; } return;
  }
  if (m.type === "PICK") {
    const w = s.sv; if (!w || s.phase !== "gold" || !w.gold[p]) return void no("现在不用挑资源"); if (!five(m.cs) || sum(m.cs) !== w.gold[p]) no(`要正好挑 ${w.gold[p]} 张`); if (sum(m.cs.slice(5))) no("金矿只出资源"); if (!has(s.bank, m.cs)) no("银行没有这么多"); add(me.res, m.cs); add(me.got, m.cs); add(s.bank, m.cs, -1); w.gold[p] = 0; s.asks++; say(s, p, { k: "pick", cs: [...m.cs] });
    s.phase = w.after; if (askGold(s)) return; if (w.hold) { w.hold = false; produce(s, actor(s)); return; } if (s.phase === "main" || s.phase === "roll") askPort(s, actor(s)); checkWin(s); return;
  }
  if (m.type === "REPLY") { if (!s.ck) no("没有这个操作"); reply(s, p, m, r); return; }
  if (m.type === "TELL") { tbMove(s, p, m, r); return; }
  if (p !== actor(s)) no("还没轮到你"); if (s.phase === "ask") no("等大家选完"); if (s.phase === "discard") no("等大家弃完牌"); if (s.phase === "gold") no("等大家从金矿挑完"); if (s.phase === "port" && m.type !== "PORT") no("先把港口放好"); s.asks++;
  const main = () => { if (s.phase !== "main") no(s.phase === "roll" ? "先掷骰子" : "现在不能这样做"); if (s.free) no("先把免费的路铺完"); };
  if (s.ep && s.phase === "setup") { if (epPlace(s, p, m)) epReady(s); return; }
  switch (m.type) {
    case "SETTLE": {
      if (!settleSpots(s, p).includes(m.v)) { if (s.phase !== "setup" && left(s, p).settle <= 0) no("村庄用完了，先升级一座"); no("这里不能盖村庄"); }
      if (s.phase === "setup") { const big = (!!s.ck || s.tb?.id === "TB4" || s.tb?.id === "TB5") && s.step >= s.n; s.builds.push({ v: m.v, by: p, city: big }); s.last = m.v; say(s, p, { k: "settle", v: m.v, free: true, ...(big ? { city: true } : {}) }); if (s.sv) landfall(s, p, m.v, true); settled(s, p, m.v, true, r); return; }
      main(); pay(s, p, COST.settle); s.builds.push({ v: m.v, by: p, city: false }); s.offer = null; say(s, p, { k: "settle", v: m.v }); if (s.sv) landfall(s, p, m.v, false); checkRoads(s); settled(s, p, m.v, false, r); mating(s, "settle"); checkWin(s); return;
    }
    case "ROAD": {
      if (!roadSpots(s, p).includes(m.e)) no(s.phase !== "setup" && left(s, p).road <= 0 ? "路用完了" : "这里不能铺路");
      if (s.phase === "setup") {
        s.roads[m.e] = p; say(s, p, { k: "road", e: m.e, free: true }); if (s.sv) explore(s, p, m.e); paved(s, p, m.e); placed(s, p); return;
      }
      const free = s.free > 0; if (free) { if (s.phase !== "main" && s.phase !== "roll") no("现在不能铺路"); s.free--; } else { main(); pay(s, p, COST.road); }
      s.roads[m.e] = p; s.offer = null; say(s, p, { k: "road", e: m.e, ...(free ? { free: true } : {}) }); if (s.sv) explore(s, p, m.e); if (s.free && !roadSpots(s, p).length && !shipSpots(s, p).length) s.free = 0; if (!s.free) delete s.only; checkRoads(s); paved(s, p, m.e); mating(s, "road"); checkWin(s); askGold(s); return;
    }
    case "SHIP": {
      const w = s.sv; if (!w) return void no("这一局没有船"); if (!shipSpots(s, p).includes(m.e)) no(s.phase !== "setup" && left(s, p).ship <= 0 ? "船用完了" : "这里不能放船"); if (s.phase === "setup") { w.ships[m.e] = p; say(s, p, { k: "ship", e: m.e, free: true }); arrive(s, p, m.e); placed(s, p); return; }
      const free = s.free > 0; if (free) { if (s.phase !== "main" && s.phase !== "roll") no("现在不能造船"); s.free--; } else { main(); pay(s, p, COST.ship); }
      w.ships[m.e] = p; w.fresh.push(m.e); s.offer = null; say(s, p, { k: "ship", e: m.e, ...(free ? { free: true } : {}) }); arrive(s, p, m.e); if (s.free && !roadSpots(s, p).length && !shipSpots(s, p).length) s.free = 0; if (!s.free) delete s.only; checkRoads(s); checkWin(s); if (!askGold(s)) askPort(s, p); return;
    }
    case "SAIL": {
      main(); const w = s.sv; if (!w) return void no("这一局没有船"); if (w.sailed) no("一回合只能移动一条船"); if (!looseShips(s, p).includes(m.from)) no("这条船现在不能动"); if (!shipSpots(s, p, m.from).includes(m.e)) no("不能移到这里");
      const l = w.line[p]; if (l.es.at(-1) === m.from) l.es.pop(); delete w.ships[m.from]; w.ships[m.e] = p; w.war = w.war.map(e => e === m.from ? m.e : e); w.sailed = true; s.offer = null; say(s, p, { k: "sail", from: m.from, e: m.e }); arrive(s, p, m.e); checkRoads(s); checkWin(s); if (!askGold(s)) askPort(s, p); return;
    }
    case "PORT": {
      const w = s.sv; if (!w || s.phase !== "port") return void no("现在没有港口要放"); if (!portSpots(s, p).includes(m.e)) no("港口要放在岸边，和别的港口至少隔一条边"); const hs = t.edges[m.e].hs, h = hs.find(q => isLand(s.board.hexes[q].t))!, start = w.quay.length > 0, k = start ? w.quay.pop()! : w.held.splice(w.held.findIndex(q => q.p === p), 1)[0].t;
      s.board.ports.push({ e: m.e, t: k, d: ANG[t.he[h].indexOf(m.e)] }); say(s, p, { k: "port", e: m.e, t: k });
      if (start) { s.turn = (s.turn + 1) % s.n; if (!w.quay.length || !portSpots(s, p).length) { w.quay = []; s.turn = s.first; s.phase = "setup"; } return; } s.phase = w.after; askPort(s, p); checkWin(s); return;
    }
    case "CLAIM": { main(); const w = s.sv; if (w?.sea.id !== "SF8") return void no("这一局没有奇观"); if (!wonderList(s.n).includes(m.w)) no("没有这座奇观"); if (w.wonders[m.w]) no("已经有人在盖这座奇观"); if (Object.values(w.wonders).some(x => x.p === p)) no("一人只能盖一座奇观"); if (!wonderOk(s, p, m.w)) no("要先" + WONDER[m.w].need); w.wonders[m.w] = { p, n: 0 }; say(s, p, { k: "wonder", w: m.w }); return; }
    case "LEVEL": { main(); const x = Object.entries(s.sv?.wonders ?? {}).find(q => q[1].p === p); if (!x) return void no("先选一座奇观"); pay(s, p, WONDER[x[0] as Wonder].cost); x[1].n++; s.offer = null; say(s, p, { k: "level", w: x[0] as Wonder, n: x[1].n }); checkWin(s); return; }
    case "PIRATE": {
      const w = s.sv; if (!w || s.phase !== "robber") return void no("现在不用移动海盗"); if (!thiefSpots(s, p).pirate.includes(m.h)) no(w.sea.id === "SF6" && !w.ties[p].length ? "要先和一个村落通商才能动海盗" : "海盗要换到另一块海上"); const from = w.pirate!; w.pirate = m.h; say(s, p, { k: "pirate", h: m.h, from });
      s.victims = m.h < 0 ? [] : [...new Set(t.he[m.h].flatMap(e => { const q = w.ships[e]; return q !== undefined && q !== p && (sum(s.players[q].res) || w.cloth[q]) ? [q] : []; }))]; w.lift = s.victims.some(q => w.cloth[q] > 0); if (!s.victims.length) s.phase = s.back; else if (s.victims.length === 1 && !w.lift) steal(s, p, s.victims[0], r); else s.phase = "steal"; return;
    }
    case "LIFT": { const w = s.sv; if (!w || s.phase !== "steal" || !w.lift || !s.victims.includes(m.p) || !w.cloth[m.p]) return void no("不能偷这个人的布"); w.cloth[m.p]--; w.cloth[p]++; w.lift = false; s.victims = []; s.phase = s.back; say(s, p, { k: "lift", to: m.p }); checkWin(s); return; }
    case "CITY": { main(); if (!citySpots(s, p).includes(m.v)) no(s.builds.some(b => b.by === p && b.tip) ? "先把放倒的那座城市升回来" : left(s, p).city <= 0 ? "城市用完了" : "只能升级自己的村庄"); pay(s, p, s.ep ? EP_COST.harbor : COST.city); if (s.ep) { builtAt(s, m.v)!.city = true; s.ep.quay[m.v] = []; s.offer = null; say(s, p, { k: "quay", v: m.v }); checkWin(s); return; } { const b = builtAt(s, m.v)!; b.city = true; delete b.tip; } s.offer = null; say(s, p, { k: "city", v: m.v }); raised(s, r); checkWin(s); return; }
    case "BUY": { main(); if (s.ck || s.ep) no("这一局没有发展牌"); if (s.tb?.id === "TB4") { pay(s, p, COST.dev); s.offer = null; warCard(s, p, r); return; } if (!s.deck.length) no("发展牌卖完了"); pay(s, p, COST.dev); const k = s.deck.pop()!; me.dev.push({ k, t: s.tick }); s.offer = null; say(s, p, { k: "buy", card: k }); checkWin(s); return; }
    case "ROLL": {
      if (s.phase !== "roll") no("这回合已经掷过了"); if (s.free) no("先把免费的路铺完"); if (s.ck) { rollAll(s, p, r); return; } if (s.tb && (s.tb.id || s.tb.deck || s.tb.two)) { tbRoll(s, p, r); if (s.sv && s.tb.num !== null && s.sv.sea.id === "SF7") askGold(s); return; } const d: [number, number] = [r(6) + 1, r(6) + 1], n = d[0] + d[1]; s.dice = d; s.rolls[n]++; say(s, p, { k: "roll", d }); s.phase = "main"; s.back = "main";
      if (s.sv?.sea.id === "SF7") { fleet(s, p, Math.min(d[0], d[1]), r); if (askGold(s)) { s.sv.hold = true; return; } } produce(s, p); return;
    }
    case "KNIGHT": { if (s.sv?.sea.id === "SF7") { const e = nextWar(s, p); if (e === null) return void no("没有能改成战船的船"); use(s, p, "knight"); me.knights++; s.sv.war.push(e); say(s, p, { k: "dev", card: "knight" }); say(s, p, { k: "war", e }); return; } const back = s.phase; use(s, p, "knight"); s.back = back as "roll" | "main"; me.knights++; say(s, p, { k: "dev", card: "knight" }); if (me.knights >= 3 && s.army !== p && (s.army === null || me.knights > s.players[s.army].knights)) { const from = s.army; s.army = p; say(s, p, { k: "army", from, n: me.knights }); } toRobber(s); checkWin(s); return; }
    case "ROADS": { if (!roadSpots(s, p).length && !shipSpots(s, p).length) no("没有能铺路的地方"); use(s, p, "roads"); s.free = Math.min(2, left(s, p).road + left(s, p).ship); say(s, p, { k: "dev", card: "roads" }); return; }
    case "PLENTY": { if (!Array.isArray(m.r) || m.r.length !== 2 || !m.r.every(isRes)) no("选两张资源"); const w = zero(); for (const q of m.r) w[q]++; if (!has(s.bank, w)) no("银行没有这么多"); use(s, p, "plenty"); add(me.res, w); add(s.bank, w, -1); say(s, p, { k: "dev", card: "plenty", r: [...m.r] }); return; }
    case "MONO": { if (!isRes(m.r)) no("选一种资源"); use(s, p, "mono"); const take = s.players.map((q, i) => i === p ? 0 : q.res[m.r]); s.players.forEach((q, i) => { if (i !== p) { q.lost += q.res[m.r]; q.res[m.r] = 0; } }); me.res[m.r] += sum(take); me.stolen += sum(take); say(s, p, { k: "dev", card: "mono", r: [m.r], take }); return; }
    case "ROBBER": {
      if (s.phase !== "robber" || s.tb?.id === "TB5") no("现在不用移动强盗"); if (!Number.isInteger(m.h) || !s.board.hexes[m.h]) no("选一块地"); if (m.h === s.board.robber) no("强盗要换个地方"); if ((s.sv || s.tb?.robin) && !thiefSpots(s, p).robber.includes(m.h)) no(s.tb?.robin ? "好心强盗不去只有 2 分的人家" : "强盗不能去那里"); if (s.sv) s.sv.lift = false; const from = s.board.robber; s.board.robber = m.h; say(s, p, { k: "robber", h: m.h, from });
      s.victims = [...new Set(t.hv[m.h].flatMap(v => { const b = builtAt(s, v); return b && b.by !== p && b.by < s.n && sum(s.players[b.by].res) && !(s.tb?.robin && open(s, b.by) <= 2) ? [b.by] : []; }))]; if (!s.victims.length) s.phase = s.back; else if (s.victims.length === 1) steal(s, p, s.victims[0], r); else s.phase = "steal"; return;
    }
    case "STEAL": if (s.phase !== "steal" || !s.victims.includes(m.p)) no("不能偷这个人"); if (!sum(s.players[m.p].res)) no("他没有资源牌"); if (s.sv) s.sv.lift = false; steal(s, p, m.p, r); return;
    case "BANK": { main(); if (!isRes(m.give) || !isRes(m.get) || m.give === m.get || m.give >= s.bank.length || m.get >= s.bank.length) no("选两种不同的资源"); const k = rate(s, p, m.give); if (me.res[m.give] < k) no(`要 ${k} 张${RES[m.give]}才能换`); if (!s.bank[m.get]) no(`银行没有${RES[m.get]}了`); const give = zero(s.bank.length), get = zero(s.bank.length); give[m.give] = k; get[m.get] = 1; add(me.res, give, -1); add(s.bank, give); add(me.res, get); add(s.bank, get, -1); s.offer = null; say(s, p, { k: "bank", give, get }); return; }
    case "OFFER": { main(); if (s.pair !== null) no("副行动只能和银行换"); swapOk(m.give, m.want); if (!has(purse(s, p), m.give)) no("你没有这么多"); s.offer = { id: ++s.offers, by: p, give: [...m.give], want: [...m.want], ans: Array(s.n).fill(null) }; say(s, p, { k: "offer", give: [...m.give], want: [...m.want] }); return; }
    case "DEAL": {
      main(); const o = s.offer; if (!o || o.id !== m.id) return void no("这笔交易已经撤了"); const a = o.ans[m.p]; if (!a || a === "no") return void no("对方还没答应"); const give = a === "yes" ? o.give : a.give, get = a === "yes" ? o.want : a.want, you = s.players[m.p];
      if (!has(purse(s, p), give)) no("你没有这么多"); if (!has(purse(s, m.p), get)) no("对方已经没有这么多了"); if (s.tb?.id || s.ep) { handOver(s, p, m.p, give); handOver(s, m.p, p, get); } else { add(me.res, give, -1); add(you.res, give); add(you.res, get, -1); add(me.res, get); } s.offer = null; say(s, p, { k: "trade", to: m.p, give: [...give], get: [...get] }); checkWin(s); return;
    }
    case "CANCEL": s.offer = null; return;
    case "END": {
      if (s.ep) { if (s.phase !== "main" && s.phase !== "sail") no(s.phase === "roll" ? "先掷骰子" : "先把手上的事做完"); epDusk(s, p, r); return; }
      if (s.phase === "ride" || s.phase === "cart") { dusk2(s, p, r); return; } main(); s.offer = null; const c = s.ck; if (c && c.cards[p].length > 4) { c.asks.push({ p, b: 0, k: "toss", n: c.cards[p].length - 4 }); c.next = "end"; pump(s, r); return; } if (dusk(s, p, r)) return; finish(s, p, r); return;
    }
    case "RECRUIT": case "PROMOTE": case "ACTIVATE": case "WALL": case "MARCH": case "CHASE": case "IMPROVE": case "HARBOR": case "CARD": if (!s.ck) no("这一局没有骑士"); knightMove(s, p, m, r); return;
    default: if (s.ep) { epMove(s, p, m as EpMove, r); return; } if (!s.tb) no("没有这个操作"); tbMove(s, p, m as TbMove, r);
  }
}
/** 回合收尾，交给下一个人 */
export function finish(s: State, p: number, r: Rng) {
  if (s.sv) { raid(s, p, r); if (s.win !== null) return; s.sv.fresh = []; s.sv.sailed = false; } if (s.pair === null && s.n > 4) { s.pair = (s.turn + 3) % s.n; fresh(s); dawn(s); epDawn(s); s.played = false; s.tick++; say(s, s.pair, { k: "turn", pair: true }); checkWin(s); return; } if (clothOver(s)) return; begin(s, (s.turn + 1) % s.n);
}
/** 掷完骰子（海盗群岛先打完仗）：7 就弃牌、赶强盗；别的数字就领资源 */
export function produce(s: State, p: number) {
  const n = s.tb?.num ?? s.dice![0] + s.dice![1]; if (n === 7) { s.discard = s.players.flatMap((q, i) => sum(q.res) > holds(s, i) ? [i] : []); if (s.discard.length) s.phase = "discard"; else toRobber(s); return; }
  const { list, short } = harvest(s, n); gain(s, list); say(s, p, { k: "gain", list, ...(short.length ? { short } : {}) }); if (s.sv) { seaHarvest(s, p, n); } if (s.ep) epHarvest(s, n, new Set(list.map(x => x.p))); if (s.tb) { s.tb.plague = false; fishFor(s, n); if (s.phase === "ask") return; } if (s.ck) aqueduct(s, new Set([...list.map(x => x.p), ...(s.sv?.gold ?? []).flatMap((k, i) => k ? [i] : [])])); if (!askGold(s)) checkWin(s);
}
/** 开局放完一座村庄和它的路或船：最后一轮领资源，换下一个人 */
function placed(s: State, p: number) {
  const t = T(s), k = rounds(s), gold = s.sv && s.step >= (k - 1) * s.n ? t.verts[s.last!].hs.filter(h => s.board.hexes[h].t === "G").length : 0;
  if (s.step >= (k - 1) * s.n) { const list = t.verts[s.last!].hs.flatMap(h => { const q = YIELD[s.board.hexes[h].t]; return q === null || lost(s, h) ? [] : [{ p, h, v: s.last!, r: q, n: 1 }]; }); gain(s, list); say(s, p, { k: "gain", list, start: true }); }
  if (s.sv) s.sv.gold[p] += gold; s.last = null; checkRoads(s); s.step++; if (s.step === k * s.n) { begin(s, s.first); } else { const i = s.step % s.n; s.turn = (s.first + (Math.floor(s.step / s.n) % 2 ? s.n - 1 - i : i)) % s.n; } askGold(s);
}
export function steal(s: State, p: number, q: number, r: Rng) { const you = s.players[q], pool = you.res.flatMap((n, i) => Array(n).fill(i) as Res[]), x = pool[r(pool.length)]; you.res[x]--; you.lost++; s.players[p].res[x]++; s.players[p].stolen++; s.victims = []; s.phase = s.back; say(s, p, { k: "steal", to: q, r: x }); }
export interface Seat { cards: number; dev: number; knights: number; open: number; roads: number; left: ReturnType<typeof left> }
export interface View {
  board: Board; n: number; opts: Opts; me: number; phase: Phase; turn: number; pair: number | null; tick: number; round: number; step: number; last: number | null; first: number; asks: number; roads: Record<number, number>; builds: Build[]; bank: Five; deck: number; dice: State["dice"]; free: number; played: boolean;
  seats: Seat[]; res: Five | null; hand: { k: Dev; fresh: boolean }[]; discard: number[]; victims: number[]; offer: Offer | null; longest: number | null; army: number | null; win: number | null; news: News[]; seq: number; wait: number[];
  spots: { road: number[]; settle: number[]; city: number[]; ship?: number[]; loose?: number[]; port?: number[]; thief?: { robber: number[]; pirate: number[] } } | null; ck?: ReturnType<typeof courtView>; only?: "road" | "ship"; tb?: ReturnType<typeof tbView>; ep?: ReturnType<typeof epView>; sv?: Omit<Voyage, "stash" | "fog"> & { fog: number; level: number[]; raid: number[]; claim: Wonder[]; nextWar: number | null }; rates: number[] | null; end: { score: number[]; vp: number[]; got: Five[]; stolen: number[]; lost: number[]; rolls: number[] } | null;
}
function seaView(s: State, me: number): NonNullable<View["sv"]> { const { stash: _, fog, ...w } = s.sv!, on = me >= 0 && me < s.n; return { ...w, quay: w.quay.slice(-1), fog: fog.t.length, level: s.players.map((_, i) => levelOf(s, i)), raid: w.sea.id === "SF7" ? s.players.map((_, i) => inLine(s, i)) : [], claim: on && w.sea.id === "SF8" ? wonderList(s.n).filter(k => !w.wonders[k] && wonderOk(s, me, k)) : [], nextWar: on && w.sea.id === "SF7" ? nextWar(s, me) : null }; }
export function viewFor(s: State, me: number): View {
  const on = me >= 0 && me < s.n, mine = on && s.win === null && waiting(s).includes(me), over = s.win !== null;
  const hide = (q: News): News => (q.k === "steal" || q.k === "rob") && me !== q.by && me !== q.to ? { ...q, r: undefined } : q.k === "buy" && me !== q.by ? { ...q, card: undefined } : veil(tbVeil(q, me), me);
  return {
    board: s.board, n: s.n, opts: s.opts, me, phase: s.phase, turn: s.turn, pair: s.pair, tick: s.tick, round: s.round, step: s.step, last: s.last, first: s.first, asks: s.asks, roads: s.roads, builds: s.builds, bank: s.bank, deck: s.deck.length, dice: s.dice, free: s.free, played: s.played,
    seats: s.players.map((p, i) => ({ cards: sum(p.res), dev: p.dev.length, knights: p.knights, open: open(s, i), roads: s.len[i], left: left(s, i) })), res: on ? s.players[me].res : null, hand: on ? s.players[me].dev.map(d => ({ k: d.k, fresh: d.t === s.tick })) : [], discard: s.discard, victims: s.victims, offer: s.offer, longest: s.longest, army: s.army, win: s.win, news: s.news.map(hide), seq: s.seq, wait: waiting(s), ...(s.sv ? { sv: seaView(s, me) } : {}), ...(s.ck ? { ck: courtView(s, me) } : {}), ...(s.tb ? { tb: tbView(s, me) } : {}), ...(s.ep ? { ep: epView(s, me) } : {}), ...(s.only ? { only: s.only } : {}),
    spots: mine ? { road: roadSpots(s, me), settle: settleSpots(s, me), city: s.phase === "setup" ? [] : citySpots(s, me), ...(s.sv ? { ship: shipSpots(s, me), loose: looseShips(s, me), port: s.phase === "port" ? portSpots(s, me) : [] } : {}), ...(s.sv || s.tb?.robin ? { thief: thiefSpots(s, me) } : {}) } : null, rates: on ? (s.bank.map((_, i) => i) as Res[]).map(r => rate(s, me, r)) : null,
    end: over ? { score: s.players.map((_, i) => score(s, i)), vp: s.players.map(p => p.dev.filter(d => d.k === "vp").length), got: s.players.map(p => p.got), stolen: s.players.map(p => p.stolen), lost: s.players.map(p => p.lost), rolls: s.rolls } : null,
  };
}
