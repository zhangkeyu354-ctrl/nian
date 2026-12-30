import { ANG, CORNERS, DIRS, MAPS, shuffle, spiral, topo, YIELD, type Board, type Hex, type Port, type Terrain } from "./board.ts";
import { SEA_MAPS } from "./sea-maps.ts";
/** 航海家：八个剧本和「新世界」的开局摆放。规则出处见 docs/catan/规则核对表.md。 */
export type MapId = "base" | "SF1" | "SF2" | "SF3" | "SF4" | "SF5" | "SF6" | "SF7" | "SF8" | "SF9" | "TB1" | "TB2" | "TB3" | "TB4" | "TB5" | "EP1" | "EP2" | "EP3" | "EP4" | "EP5";
export const SCENE: Record<MapId, { name: string; goal: number; /** 每登上一座新岛加几分 */ isle: number; /** 官方规则书有没有写变化摆法 */ vary: boolean }> = {
  base: { name: "卡坦岛", goal: 10, isle: 0, vary: true },
  SF1: { name: "驶向新海岸", goal: 14, isle: 2, vary: true }, SF2: { name: "四座岛屿", goal: 13, isle: 2, vary: true }, SF3: { name: "迷雾群岛", goal: 12, isle: 0, vary: true }, SF4: { name: "穿越沙漠", goal: 14, isle: 2, vary: true },
  SF5: { name: "被遗忘的部落", goal: 13, isle: 0, vary: true }, SF6: { name: "卡坦的布匹", goal: 14, isle: 0, vary: true }, SF7: { name: "海盗群岛", goal: 10, isle: 0, vary: false }, SF8: { name: "卡坦奇观", goal: 10, isle: 1, vary: true }, SF9: { name: "新世界", goal: 12, isle: 1, vary: true },
  TB1: { name: "卡坦渔夫", goal: 10, isle: 0, vary: true }, TB2: { name: "卡坦河流", goal: 10, isle: 0, vary: true }, TB3: { name: "商队", goal: 12, isle: 0, vary: true }, TB4: { name: "蛮族来袭", goal: 12, isle: 0, vary: true }, TB5: { name: "商人与蛮族", goal: 13, isle: 0, vary: true },
  EP1: { name: "陆地在望", goal: 8, isle: 0, vary: false }, EP2: { name: "海盗巢穴", goal: 12, isle: 0, vary: true }, EP3: { name: "为卡坦捕鱼", goal: 15, isle: 0, vary: true }, EP4: { name: "为卡坦运香料", goal: 15, isle: 0, vary: true }, EP5: { name: "探险家与海盗", goal: 17, isle: 0, vary: true },
};
export const MAP_IDS = Object.keys(SCENE) as MapId[];
/** 官方说明里能和城市与骑士合玩的图 */
/** 商人与蛮族的三样小变化能不能用在这张图上：规则书只写了港口能和城市与骑士合玩；商人与蛮族没有强盗，用不上好心强盗 */
export const canVary = (k: "robin" | "harbor" | "cards", map: MapId, ck = false) => !map.startsWith("SF") && !map.startsWith("EP") && (k === "harbor" || !ck && (k === "cards" || map !== "TB5"));
/** 最少几个人：航海家和城市与骑士没有两人玩法 */
export const least = (map: MapId, ck = false) => ck || map.startsWith("SF") ? 3 : 2;
/** 最多几个人：「陆地在望」没有 5–6 人的图 */
export const most = (map: MapId) => map === "EP1" ? 4 : 6;
/** 先到几分赢 */
export const goalOf = (o: { map?: MapId; goal: number; ck?: boolean; harbor?: boolean }) => { const m = o.map ?? "base", g = m === "base" ? o.ck ? 13 : o.goal : SCENE[m].goal + (o.ck ? 2 : 0); return g + (o.harbor ? 1 : 0); };
export const CK_MAPS: readonly MapId[] = ["base", "SF1", "SF4"];
type Rng = (n: number) => number;
/** 一张图开局后不变的东西 */
export interface Sea {
  id: MapId;
  /** 每块地属于哪座岛（或沙漠隔开的地带），海、迷雾和不算岛的沙漠是 -1 */ isle: number[];
  /** 开局能落脚的顶点；null 是哪里都行 */ start: number[] | null;
  /** 村庄和强盗只能放在有数字的地块 */ numbered: boolean;
  /** 海盗船泊在海框上时画在哪里（格子坐标） */ dock: { x: number; y: number } | null;
  /** 布匹村落：顶点和数字 */ towns: { v: number; n: number }[];
  /** 海盗船队绕的圈 */ cycle: number[]; calm: number[];
  /** 每个座位的海盗堡垒、登陆点，和主岛上固定的第一座村庄 */ forts: number[]; beach: number[]; east: { v: number; e: number }[];
  /** 奇观的标记点 */ wall: number[]; bridge: number[]; light: number[]; cross: number[];
}
export type Chip = { k: "vp" } | { k: "dev" } | { k: "port"; t: Port["t"] };
export interface SeaSetup { board: Board; sea: Sea; pirate: number | null; chips: Record<number, Chip>; fog: { t: Terrain[]; n: number[] }; quay: Port["t"][] }
export const isLand = (t: Terrain) => t !== "S" && t !== "X" && t !== "I" && t !== "C";
const STEP = [[2, 0], [1, -1], [-1, -1], [-2, 0], [-1, 1], [1, 1]];
export const nextTo = (hexes: Hex[], i: number) => STEP.flatMap(([dx, dy]) => { const k = hexes.findIndex(h => h.x === hexes[i].x + dx && h.y === hexes[i].y + dy); return k < 0 ? [] : [k]; });
/** 陆地连成一片的分一组，大的在前 */
function parts(hexes: Hex[], land = (i: number) => isLand(hexes[i].t)) {
  const seen = new Set<number>(), out: number[][] = []; hexes.forEach((_, i) => { if (seen.has(i) || !land(i)) return; const q = [i]; seen.add(i); for (const a of q) for (const b of nextTo(hexes, a)) if (!seen.has(b) && land(b)) { seen.add(b); q.push(b); } out.push(q); }); return out.sort((a, b) => b.length - a.length);
}
const pool = (o: Record<string, number>) => Object.entries(o).flatMap(([k, n]) => Array(n).fill(k) as string[]);
const red = (n: number) => n === 6 || n === 8;
/** 把一组地块的地形和数字各自洗一遍，直到合规 */
function mix(hexes: Hex[], cells: number[], r: Rng, o: { redTouch?: boolean; goldRed?: boolean; low?: boolean; soft?: number[]; plain?: number[] }) {
  const ts = cells.map(i => hexes[i].t), ns = cells.flatMap(i => hexes[i].n ? [hexes[i].n] : []), near = new Map(cells.map(i => [i, nextTo(hexes, i)]));
  const bad = (i: number) => { const h = hexes[i]; if (!h.n) return false; return red(h.n) && (!o.redTouch && near.get(i)!.some(k => red(hexes[k].n)) || !o.goldRed && h.t === "G" || !!o.plain?.includes(i)) || !!o.low && (h.t === "W" || h.t === "P") && [2, 3, 11, 12].includes(h.n) || !!o.soft?.includes(i) && [5, 6, 8, 9].includes(h.n); };
  for (let k = 0; k < 40; k++) {
    shuffle(ts, r); shuffle(ns, r); const q = [...ns]; cells.forEach((i, j) => { hexes[i].t = ts[j]; hexes[i].n = ts[j] === "D" ? 0 : q.shift()!; });
    // 照规则书的办法：不合规的数字和别处的黑色数字对换
    for (let g = 0; g < 400; g++) { const w = cells.filter(bad); if (!w.length) return; const a = w[r(w.length)], c = cells.filter(i => hexes[i].n), b = c[r(c.length)], before = w.length; [hexes[a].n, hexes[b].n] = [hexes[b].n, hexes[a].n]; if (cells.filter(bad).length > before) [hexes[a].n, hexes[b].n] = [hexes[b].n, hexes[a].n]; }
  }
  throw Error("地图摆不出来");
}
/** 开局用哪张图：有的按 3 人、4 人分开，有的 3–4 人同一张 */
export const mapKey = (id: MapId, n: number) => { const k = id + "_" + (n > 4 ? "56" : n); return k in SEA_MAPS ? k : id + "_34"; };
/** 新世界的零件数（规则书 R2 第 20 页、R3 第 12 页） */
const NEW = {
  small: { t: { S: 19, H: 4, W: 5, P: 5, F: 5, M: 4 }, n: { 2: 1, 3: 3, 4: 3, 5: 3, 6: 2, 8: 2, 9: 3, 10: 3, 11: 2, 12: 1 } },
  big: { t: { S: 21, G: 4, H: 7, W: 7, P: 7, F: 7, M: 7, D: 3 }, n: { 2: 2, 3: 3, 4: 4, 5: 5, 6: 5, 8: 5, 9: 5, 10: 4, 11: 4, 12: 2 } },
} as const;
/** 港口标记：3–4 人用航海家的 5 个专港加若干三换一；5–6 人多一个羊毛港 */
const kinds = (n: number, count: number): Port["t"][] => { const two = (n > 4 && count > 9 ? [0, 1, 2, 2, 3, 4] : [0, 1, 2, 3, 4]) as Port["t"][]; return [...two, ...Array(Math.max(0, count - two.length)).fill(-1)]; };
export function makeSea(id: MapId, n: number, random: boolean, r: Rng): SeaSetup {
  const fresh = id === "SF9", m = fresh ? { rows: SEA_MAPS[n > 4 ? "SF4_56" : "SF1_4"].rows, ports: "", robber: "", pirate: "bottom_frame(near6.1/6.2)" } as (typeof SEA_MAPS)[string] : SEA_MAPS[mapKey(id, n)], rows = m.rows.map(x => x.split(" ")), w = Math.max(...rows.map(x => x.length)), hexes: Hex[] = [], at = new Map<string, number>();
  rows.forEach((row, y) => row.forEach((k, c) => { if (k === "~") return; at.set(y + "." + c, hexes.length); hexes.push({ x: w - row.length + 2 * c, y, t: (k[0] === "?" ? "X" : k[0]) as Terrain, n: Number(k.slice(1)) || 0 }); }));
  const T = topo(hexes), H = (p: string) => { const [y, c] = p.split("."); return at.get(y + "." + c)!; }, V = (p: string) => T.hv[H(p)][CORNERS.indexOf(p.split(".")[2])], E = (p: string) => T.he[H(p)][DIRS.indexOf(p.split(".")[2])];
  const all = hexes.map((_, i) => i), open = () => all.filter(i => isLand(hexes[i].t));
  if (fresh) { const g = NEW[n > 4 ? "big" : "small"]; const t = shuffle(pool(g.t), r) as Terrain[]; hexes.forEach((h, i) => { h.t = t[i]; h.n = 0; }); const num = shuffle(pool(g.n).map(Number), r); for (const i of open()) if (hexes[i].t !== "D") hexes[i].n = num.shift()!; mix(hexes, open(), r, {}); }
  // 5–6 人的「驶向新海岸」：主岛按基础版 5–6 人的变化摆法
  const mid = all.filter(i => hexes[i].t === ("V" as Terrain));
  if (mid.length) { const t = shuffle([...MAPS.big.rows.join(" ").matchAll(/[A-Z]/g)].map(q => q[0] as Terrain), r), chips = [...MAPS.big.chips]; mid.forEach((i, j) => { hexes[i].t = t[j]; }); for (const j of spiral(mid.map(i => hexes[i]), r)) if (hexes[mid[j]].t !== "D") hexes[mid[j]].n = chips.shift()!; }
  const numbered = id === "SF5" || id === "SF6", cut = (m.strip ?? []).map(q => q.map(H)), split = new Set(cut.flat());
  // 分岛：沙漠地带自己不算岛，但把另一头隔成单独的一块
  const groups = [...parts(hexes, i => isLand(hexes[i].t) && !split.has(i) && !(id === "SF4" && hexes[i].t === "D")), ...cut], isle = all.map(i => groups.findIndex(g => g.includes(i)));
  const main = groups[0], vary = random && SCENE[id].vary && !fresh;
  if (vary) {
    if (id === "SF1") { if (!mid.length) mix(hexes, main, r, { goldRed: true }); mix(hexes, groups.slice(1).flat(), r, { goldRed: true }); } else if (id === "SF2") mix(hexes, open(), r, { low: true }); else if (id === "SF3") mix(hexes, open(), r, { redTouch: true });
    else if (id === "SF4") { mix(hexes, main, r, {}); mix(hexes, groups.slice(1).flat(), r, {}); } else if (id === "SF5") mix(hexes, all.filter(i => hexes[i].n), r, { soft: n > 4 ? [] : ["2.5", "3.6", "4.5"].map(H) }); else if (id === "SF6") mix(hexes, all.filter(i => hexes[i].n), r, {});
    else if (id === "SF8") { const land = main.filter(i => hexes[i].t !== "D"); mix(hexes, land, r, { plain: land.filter(i => nextTo(hexes, i).some(k => hexes[k].t === "D")) }); }
  }
  const spots = m.ports ? m.ports.split(";").map(p => { const [pos, t] = p.split(":"); return { e: E(pos), t: (t === "3" ? -1 : t === "?" ? null : YIELD[t as Terrain]) as Port["t"] | null, d: ANG[DIRS.indexOf(pos.split(".")[2])] }; }) : [];
  const blank = spots.some(p => p.t === null), types = blank ? shuffle(kinds(n, spots.length), r) : random && SCENE[id].vary ? shuffle(spots.map(p => p.t!), r) : spots.map(p => p.t!);
  let ports: Port[] = spots.map((p, i) => ({ ...p, t: types[i] })); const chips: Record<number, Chip> = {};
  if (id === "SF5") { for (const p of ports) chips[p.e] = { k: "port", t: p.t }; ports = []; for (const p of m.vp!) chips[E(p)] = { k: "vp" }; for (const p of m.dev!) chips[E(p)] = { k: "dev" }; }
  const only = (g: number[]) => [...new Set(g.flatMap(i => T.hv[i]))], marks = m.marks ?? {}, mark = (k: string) => (marks[k] ?? []).map(V), wall = mark("wall"), bridge = mark("bridge"), light = mark("lighthouse"), cross = [...mark("bridgeX"), ...mark("lighthouseX")];
  const east = (m.east ?? []).map(p => { const [v, e] = p.split("/"); return { v: V(v), e: E(e) }; });
  let start: number[] | null = null; const taken = new Set([...wall, ...bridge, ...light, ...cross]);
  if (id === "SF1" || id === "SF4" || id === "SF8") start = only(main).filter(v => !taken.has(v)); if (numbered) start = only(all.filter(i => hexes[i].n)); if (id === "SF7") start = only(groups.find(g => g.some(i => T.hv[i].includes(east[0].v)))!);
  // 强盗：图上指定的地块；写「沙漠」的任选一块；变化摆法照规则书放在数字 12 上
  const pick = (a: number[]) => a[r(a.length)], tw = all.filter(i => hexes[i].n === 12), ds = all.filter(i => hexes[i].t === "D"); let robber = -1;
  if (id !== "SF7") { const fix = m.robber && m.robber !== "D" ? H(m.robber) : -1, sand = id === "SF1" ? ds.filter(i => main.includes(i)) : ds; robber = fresh || vary && fix >= 0 && hexes[fix].t !== "D" && !(id === "SF1" && n > 3) ? pick(tw) : fix >= 0 && !vary ? fix : pick(sand); }
  // 海盗：在海格上，或者泊在四周的海框
  let pirate: number | null = null, dock: Sea["dock"] = null; const wide = rows[3].length;
  if (id !== "SF8") { const fr = /near(\d)\.(\d)/.exec(m.pirate); if (!fr && at.has(m.pirate)) pirate = H(m.pirate); else { pirate = -1; const [y, c] = (fr ? fr[1] + "." + fr[2] : m.pirate).split(".").map(Number); dock = fr ? { x: w - rows[y].length + 2 * c + 1, y: y ? 7 : -1 } : { x: w - wide + 2 * c, y }; } }
  if (id !== "SF7" && id !== "SF8" && !dock) dock = { x: w - wide + 2 * (wide - 1), y: 3 };
  return {
    board: { hexes, ports, robber }, pirate, chips, fog: { t: m.fogT ? shuffle(pool(m.fogT), r) as Terrain[] : [], n: m.fogN ? shuffle(pool(m.fogN).map(Number), r) : [] }, quay: fresh ? shuffle(kinds(n, n > 4 ? 11 : 10), r) : [],
    sea: { id, isle, start, numbered, dock, towns: Object.entries(m.villages ?? {}).map(([p, k]) => ({ v: V(p), n: k })), cycle: (m.cycle ?? []).map(H), calm: (m.calm ?? []).map(H), forts: (m.forts ?? []).map(V).slice(0, n), beach: (m.beach ?? []).map(V).slice(0, n), east: east.slice(0, n), wall, bridge, light, cross },
  };
}
/** 奇观：每一级都付同样的五张 */
export type Wonder = "castle" | "monument" | "bridge" | "wall" | "theater" | "light" | "library";
export const WONDER: Record<Wonder, { name: string; cost: [number, number, number, number, number]; need: string }> = {
  castle: { name: "城堡", cost: [0, 1, 0, 1, 3], need: "有 1 座城市，并且至少 6 分" }, monument: { name: "纪念碑", cost: [0, 0, 0, 3, 2], need: "有 1 座靠港口的城市，并且有连续 5 段以上的路线" }, bridge: { name: "大桥", cost: [3, 0, 1, 1, 0], need: "有村庄或城市盖在大桥标记上" },
  wall: { name: "长城", cost: [1, 3, 0, 1, 0], need: "有村庄或城市盖在长城标记上" }, theater: { name: "剧院", cost: [1, 1, 3, 0, 0], need: "有 2 座城市" }, light: { name: "大灯塔", cost: [3, 0, 1, 1, 0], need: "有村庄或城市盖在灯塔标记上" }, library: { name: "大图书馆", cost: [1, 1, 3, 0, 0], need: "有 2 座城市" },
};
