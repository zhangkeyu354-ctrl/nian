import { FACTORIES, drawMany, drawTile, emit, must, pickBest, range, rankResults, rand, shuffle, sum, uniq, type AzCore, type AzLevel } from "./common.ts";

/* 砖的编号：0 蓝 1 黄 2 红 3 黑 4 青白 5 百搭；地板线里的 -1 是先手标记 */
export const JOKER = 5, FIRST = -1, FLOOR = 5;
export type BaseWall = "color" | "gray" | "crystal" | "crystal2";
export type BaseFactory = "none" | "choc" | "gift18" | "rainbow" | "big";
export interface BaseConfig { wall: BaseWall; factory: BaseFactory; joker: boolean; double: boolean }
export const BASE_DEFAULT: BaseConfig = { wall: "color", factory: "none", joker: false, double: false };

/** 哪些模块不能一起开；返回原因，null 表示可以。 */
export function baseConflict(c: BaseConfig): string | null {
  if (c.joker && c.wall !== "color") return "百搭砖只能配彩色墙面";
  if (c.joker && c.factory !== "none") return "百搭砖要单独开，不能配特殊工厂";
  if (c.joker && c.double) return "百搭砖要单独开，不能配翻倍色标";
  if (c.double && (c.wall === "crystal" || c.wall === "crystal2")) return "翻倍色标不能配水晶镶嵌";
  if (c.double && c.factory !== "none" && c.factory !== "gift18") return "翻倍色标只能配 2018 赠品工厂";
  return null;
}
export function normalizeBase(raw: unknown): BaseConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<BaseConfig>;
  const c: BaseConfig = {
    wall: r.wall && ["color", "gray", "crystal", "crystal2"].includes(r.wall) ? r.wall : "color",
    factory: r.factory && ["none", "choc", "gift18", "rainbow", "big"].includes(r.factory) ? r.factory : "none",
    joker: r.joker === true, double: r.double === true,
  };
  const bad = baseConflict(c);
  must(!bad, bad ?? "");
  return c;
}

export const wallColor = (r: number, c: number) => (c - r + 5) % 5;
export const colOf = (r: number, color: number) => (color + r) % 5;
const LOCK1: Record<string, number> = { "0,3": 3, "1,0": 4, "2,2": 1, "3,4": 0, "4,1": 2 };
const LOCK2: Record<string, number> = { "1,1": 0, "1,3": 2, "2,2": 4, "3,1": 3, "3,3": 1 };
/** 印了颜色的格子（水晶两面）；没有就是 undefined */
export const lockAt = (wall: BaseWall, r: number, c: number): number | undefined =>
  wall === "crystal" ? LOCK1[r + "," + c] : wall === "crystal2" ? LOCK2[r + "," + c] : undefined;
export const floorCosts = (wall: BaseWall) => wall === "crystal" || wall === "crystal2" ? [1, 0, 1, 2, 1, 2, 3] : [1, 1, 2, 2, 2, 3, 3];
export const endBonus = (wall: BaseWall) => wall === "crystal2" ? { row: 3, col: 10, set: 12 } : { row: 2, col: 7, set: 10 };

/** 特殊工厂：plus 多一块、pull 从左右拿、stay 剩砖留下、split 剩砖分左右、guard 挡一块地板砖、rainbow、big */
export type FactoryKind = "" | "plus" | "pull" | "stay" | "split" | "guard" | "rainbow" | "big";
export interface Factory { id: number; tiles: number[]; kind: FactoryKind; color?: number; gone?: boolean }
export interface Line { c: number | null; n: number; j: number }
export interface BasePlayer {
  score: number; lines: Line[]; wall: (number | null)[][]; floor: number[];
  /** 贴墙阶段正在处理第几行；5 表示已经贴完 */
  row: number; done: boolean; usedDouble: boolean;
  /** 挡砖工厂：-1 空着能挡一块；>=0 已经挡住的砖 */
  guard: number | null;
}
export interface BaseState extends AzCore {
  edition: "base"; config: BaseConfig; bag: number[]; lid: number[];
  factories: Factory[]; center: number[]; centerFirst: boolean;
  step: "take" | "lay"; turn: number; first: number; nextFirst: number;
  players: BasePlayer[]; doubles: boolean[];
  /** 连续几轮没有任何人贴墙；自由墙面可能把自己堵死 */
  idle?: number; laid?: boolean;
}
export type BaseAction =
  | { t: "take"; from: number; color: number; line: number; j?: boolean; split?: Record<number, "L" | "R"> }
  | { t: "rainbow"; from: number; lines: Record<number, number> }
  | { t: "lay"; col: number; x2?: boolean };

const cap = (r: number) => r + 1;
export const lineFull = (l: Line, r: number) => l.n + l.j >= cap(r);
export const count = (tiles: number[], c: number) => tiles.filter(t => t === c).length;

export function createBase(ids: string[], raw: unknown, seed: number): BaseState {
  const config = normalizeBase(raw), n = ids.length;
  must(n >= 2 && n <= 4, "花砖物语需要 2 到 4 人");
  const out = config.joker ? (n === 2 ? 1 : 2) : 0;
  const s: BaseState = {
    edition: "base", phase: "playing", ids, round: 0, seed: seed >>> 0, stage: 0, events: [], eventNo: 0, config,
    bag: [...range(5).map(() => 20 - out), config.joker ? (n === 2 ? 5 : 10) : 0], lid: [0, 0, 0, 0, 0, 0],
    factories: [], center: [], centerFirst: true, step: "take", turn: 0, first: 0, nextFirst: 0, doubles: range(5).map(() => config.double),
    players: ids.map(() => ({ score: 0, lines: range(5).map(() => ({ c: null, n: 0, j: 0 })), wall: range(5).map(() => range(5).map(() => null)), floor: [], row: 5, done: true, usedDouble: false, guard: null })),
  };
  s.first = s.nextFirst = Math.floor(rand(s) * n);
  setup(s);
  return s;
}

const CHOC: Pick<Factory, "id" | "kind" | "color">[] = [
  { id: 0, kind: "plus" }, { id: 1, kind: "stay" }, { id: 2, kind: "split" }, { id: 3, kind: "guard" },
  ...range(5).map(c => ({ id: 4 + c, kind: "pull" as const, color: c })),
];
function setup(s: BaseState) {
  s.round++; s.step = "take"; s.turn = s.first; s.centerFirst = true; s.center = [];
  const n = FACTORIES[s.ids.length], kind = s.config.factory;
  if (kind === "choc") {
    const plates = shuffle(s, CHOC.map(p => ({ ...p }))).slice(0, n), gold = new Set(shuffle(s, range(n)).slice(0, s.ids.length));
    s.factories = plates.map((p, i) => ({ id: p.id, tiles: [], kind: gold.has(i) ? p.kind : "", ...(gold.has(i) && p.color !== undefined ? { color: p.color } : {}) }));
  } else {
    s.factories = range(n).map(i => ({ id: i, tiles: [], kind: "" }));
    if (kind === "gift18") { s.factories[0].kind = "stay"; s.factories[Math.ceil(n / 2)].kind = "split"; }
    if (kind === "rainbow" || kind === "big") s.factories[0].kind = kind;
  }
  for (const f of s.factories) f.tiles = drawMany(s, f.kind === "big" ? 6 : 4);
  for (const f of s.factories) if (f.kind === "plus") { const t = drawTile(s); if (t !== null) f.tiles.push(t); }
  s.factories.forEach((f, i) => {
    if (f.kind !== "pull") return;
    for (const k of uniq([(i + n - 1) % n, (i + 1) % n])) {
      const at = s.factories[k].tiles.indexOf(f.color!);
      if (at >= 0) { s.factories[k].tiles.splice(at, 1); f.tiles.push(f.color!); }
    }
  });
  emit(s, "deal", { round: s.round, first: s.first });
  s.stage++;
  if (!s.factories.some(f => f.tiles.length)) finish(s);
}

/** 能不能把这种颜色放进这一行；返回不能的原因 */
export function lineBlock(p: BasePlayer, r: number, color: number): string | null {
  const l = p.lines[r];
  if (lineFull(l, r)) return "这一行已经满了";
  if (color === JOKER) return null;
  if (l.c !== null && l.c !== color) return "这一行是别的颜色";
  if (p.wall[r].includes(color)) return "这行墙上已经有这种颜色";
  return null;
}
/** 彩墙上百搭占住的格子也算占用 */
export function colorBlock(s: { config: BaseConfig }, p: BasePlayer, r: number, color: number): string | null {
  const why = lineBlock(p, r, color);
  if (why || color === JOKER) return why;
  if (s.config.wall === "color" && p.wall[r][colOf(r, color)] !== null) return "这行墙上的这个位置已经贴了";
  return null;
}
export function factoryBlock(s: Pick<BaseState, "factories">, i: number): string | null {
  const f = s.factories[i];
  if (!f || !f.tiles.length) return "这里没有砖";
  if (f.kind === "big" && s.factories.some((o, k) => k !== i && o.tiles.length)) return "别的工厂还有砖时，不能拿大工厂";
  return null;
}
/** 左右两边最近的工厂；被拿到面前挡砖的那块已经不在桌上，跳过它 */
export function neighbours(s: Pick<BaseState, "factories">, i: number) {
  const n = s.factories.length, walk = (d: number) => { let k = (i + d + n) % n; while (s.factories[k].gone) k = (k + d + n) % n; return k; };
  return { L: walk(-1), R: walk(1) };
}

function toFloor(s: BaseState, p: BasePlayer, tile: number) {
  if (tile !== FIRST && p.guard === -1) { p.guard = tile; return; }
  if (p.floor.length < 7) p.floor.push(tile);
  else if (tile !== FIRST) s.lid[tile]++;
}
function putInLine(s: BaseState, p: BasePlayer, r: number, color: number, n: number) {
  let dropped = 0;
  for (let i = 0; i < n; i++) {
    const l = p.lines[r];
    if (r === FLOOR || !l || lineFull(l, r)) { toFloor(s, p, color); dropped++; continue; }
    if (color === JOKER) l.j++; else { l.c = color; l.n++; }
  }
  return dropped;
}

export function waitingBase(s: BaseState): number[] {
  if (s.phase === "ended") return [];
  if (s.step === "take" || s.config.double) return [s.turn];
  return range(s.ids.length).filter(i => !s.players[i].done);
}

export function applyBase(s: BaseState, seat: number, a: BaseAction) {
  must(waitingBase(s).includes(seat), "还没轮到你");
  const p = s.players[seat];
  if (a.t === "lay") {
    must(s.step === "lay", "现在不是贴墙的时候");
    const r = p.row, cols = layCols(s, p, r);
    must(cols.includes(a.col), "不能贴在这里");
    if (a.x2) must(canDouble(s, p, r), "这种颜色的翻倍色标用不了");
    lay(s, seat, r, a.col, !!a.x2);
    p.row++;
    s.stage++;
    if (s.config.double) nextDoubleTurn(s, true); else settle(s, seat);
    if (s.players.every(q => q.done)) endRound(s);
    return;
  }
  must(s.step === "take", "现在是贴墙的时候");
  if (a.t === "rainbow") {
    const f = s.factories[a.from];
    must(f?.kind === "rainbow" && !factoryBlock(s, a.from), "这里不能这样拿");
    const colors = uniq(f.tiles), rest = [...f.tiles];
    must(a.lines && typeof a.lines === "object" && colors.every(c => Number.isInteger(a.lines[c]) && a.lines[c] >= 0 && a.lines[c] <= FLOOR), "每块砖都要选一个去处");
    // 先在副本上试放，全部合法才动真的
    const trial = structuredClone(p);
    for (const c of colors) { const r = a.lines[c]; if (r === FLOOR) continue; const why = colorBlock(s, trial, r, c); must(!why, why ?? ""); trial.lines[r].c = c; trial.lines[r].n++; }
    let dropped = 0;
    for (const c of colors) { rest.splice(rest.indexOf(c), 1); dropped += putInLine(s, p, a.lines[c], c, 1); }
    f.tiles = []; s.center.push(...rest);
    emit(s, "take", { seat, from: a.from, rainbow: colors.map(c => [c, a.lines[c]]), rest, dropped });
    return nextTurn(s);
  }
  must(a.t === "take", "无效操作");
  const center = a.from === -1;
  const pool = center ? s.center : s.factories[a.from]?.tiles;
  if (!center) { const why = factoryBlock(s, a.from); must(!why, why ?? ""); must(s.factories[a.from].kind !== "rainbow", "彩虹工厂要每种颜色各拿一块"); }
  const nj = a.j || a.color === JOKER ? count(pool ?? [], JOKER) : 0;
  const nc = a.color === JOKER ? 0 : count(pool ?? [], a.color);
  must(pool && Number.isInteger(a.color) && a.color >= 0 && a.color <= JOKER && (a.color === JOKER ? nj : nc) > 0, "这里没有这种砖");
  must(Number.isInteger(a.line) && a.line >= 0 && a.line <= FLOOR, "请选一行");
  if (a.line !== FLOOR) { const why = colorBlock(s, p, a.line, a.color); must(!why, why ?? ""); }
  const rest = pool.filter(t => !(t === a.color || (nj && t === JOKER)));
  let first = false, moved: [number, number][] = [];
  if (center) {
    s.center = rest;
    if (s.centerFirst) { s.centerFirst = false; s.nextFirst = seat; first = true; toFloor(s, p, FIRST); }
  } else {
    const f = s.factories[a.from];
    f.tiles = [];
    if (f.kind === "stay") f.tiles = rest;
    else if (f.kind === "split" && rest.length) {
      const nb = neighbours(s, a.from);
      for (const c of uniq(rest)) must(a.split?.[c] === "L" || a.split?.[c] === "R", "请把剩下的每种颜色分到左边或右边");
      for (const t of rest) { const to = nb[a.split![t]]; s.factories[to].tiles.push(t); moved.push([t, to]); }
    } else s.center.push(...rest);
    if (f.kind === "guard") { p.guard = -1; f.gone = true; }
  }
  const before = a.line === FLOOR ? 0 : p.lines[a.line].n + p.lines[a.line].j;
  // 先放有颜色的，再放百搭；放不下的掉地板
  const dropped = putInLine(s, p, a.line, a.color === JOKER ? JOKER : a.color, a.color === JOKER ? nj : nc) + (a.color !== JOKER && nj ? putInLine(s, p, a.line, JOKER, nj) : 0);
  emit(s, "take", { seat, from: a.from, color: a.color, num: nc + nj, jokers: a.color === JOKER ? 0 : nj, line: a.line, before, dropped, first, rest: center ? [] : s.factories[a.from].kind === "stay" ? [] : rest, moved });
  nextTurn(s);
}
function nextTurn(s: BaseState) {
  s.stage++;
  if (s.center.length || s.factories.some(f => f.tiles.length)) { s.turn = (s.turn + 1) % s.ids.length; return; }
  // 贴墙
  s.step = "lay";
  emit(s, "laying", { round: s.round });
  for (const p of s.players) { p.row = 0; p.done = false; }
  if (s.config.double) { s.turn = s.nextFirst; nextDoubleTurn(s, false); }
  else s.players.forEach((_, i) => settle(s, i));
  if (s.players.every(p => p.done)) endRound(s);
}

/** 这一行的砖能贴到哪几列 */
export function layCols(s: Pick<BaseState, "config">, p: BasePlayer, r: number): number[] {
  const l = p.lines[r];
  if (!l || !lineFull(l, r)) return [];
  if (l.c === null) return range(5).filter(c => p.wall[r][c] === null);
  if (s.config.wall === "color") return p.wall[r][colOf(r, l.c)] === null ? [colOf(r, l.c)] : [];
  return range(5).filter(c => {
    const lock = lockAt(s.config.wall, r, c);
    return p.wall[r][c] === null && (lock === undefined || lock === l.c) && !p.wall[r].includes(l.c) && !p.wall.some(row => row[c] === l.c);
  });
}
export const canDouble = (s: Pick<BaseState, "config" | "doubles">, p: BasePlayer, r: number) =>
  s.config.double && !p.usedDouble && p.lines[r]?.c !== null && p.lines[r] !== undefined && s.doubles[p.lines[r].c!];

export function scoreAt(wall: (number | null)[][], r: number, c: number) {
  const cells: [number, number][] = [];
  let h = 1, v = 1;
  for (const d of [-1, 1]) for (let k = c + d; k >= 0 && k < 5 && wall[r][k] !== null; k += d) { h++; cells.push([r, k]); }
  for (const d of [-1, 1]) for (let k = r + d; k >= 0 && k < 5 && wall[k][c] !== null; k += d) { v++; cells.push([k, c]); }
  return { pts: h > 1 || v > 1 ? (h > 1 ? h : 0) + (v > 1 ? v : 0) : 1, cells };
}
function lay(s: BaseState, seat: number, r: number, c: number, x2: boolean) {
  const p = s.players[seat], l = p.lines[r], tile = l.j ? JOKER : l.c!;
  p.wall[r][c] = tile; s.laid = true;
  if (l.c !== null) s.lid[l.c] += l.n - (tile === JOKER ? 0 : 1);
  s.lid[JOKER] += l.j - (tile === JOKER ? 1 : 0);
  const { pts: raw, cells } = scoreAt(p.wall, r, c);
  let pts = raw;
  if (s.config.wall === "crystal" && lockAt("crystal", r, c) !== undefined) pts *= 2;
  if (x2) { pts *= 2; s.doubles[l.c!] = false; p.usedDouble = true; }
  p.lines[r] = { c: null, n: 0, j: 0 };
  p.score += pts;
  emit(s, "lay", { seat, row: r, col: c, tile, pts, cells, x2, full: p.wall[r].every(t => t !== null) });
}
function dropLine(s: BaseState, seat: number, r: number) {
  const p = s.players[seat], l = p.lines[r];
  emit(s, "drop", { seat, row: r, color: l.c, num: l.n + l.j });
  for (let i = 0; i < l.n; i++) toFloor(s, p, l.c!);
  for (let i = 0; i < l.j; i++) toFloor(s, p, JOKER);
  p.lines[r] = { c: null, n: 0, j: 0 };
}
/** 从上往下自动处理；需要玩家选列时停下来 */
function settle(s: BaseState, seat: number) {
  const p = s.players[seat];
  while (p.row < 5) {
    if (!lineFull(p.lines[p.row], p.row)) { p.row++; continue; }
    const cols = layCols(s, p, p.row);
    if (cols.length > 1) return;
    if (cols.length === 1) lay(s, seat, p.row, cols[0], false); else dropLine(s, seat, p.row);
    p.row++;
  }
  finishFloor(s, seat);
}
/** 五色翻倍：贴墙改成从先手起轮流，每次一块 */
function nextDoubleTurn(s: BaseState, moved: boolean) {
  const n = s.ids.length;
  if (moved) s.turn = (s.turn + 1) % n;
  for (let guard = 0; guard < 60; guard++) {
    if (s.players.every(p => p.done)) return;
    const p = s.players[s.turn];
    while (p.row < 5 && !lineFull(p.lines[p.row], p.row)) p.row++;
    if (p.done) { s.turn = (s.turn + 1) % n; continue; }
    if (p.row >= 5) { finishFloor(s, s.turn); s.turn = (s.turn + 1) % n; continue; }
    const cols = layCols(s, p, p.row);
    if (cols.length > 1 || (cols.length === 1 && canDouble(s, p, p.row))) return;
    if (cols.length) lay(s, s.turn, p.row, cols[0], false); else dropLine(s, s.turn, p.row);
    p.row++;
    s.turn = (s.turn + 1) % n;
  }
}
function finishFloor(s: BaseState, seat: number) {
  const p = s.players[seat], cost = sum(floorCosts(s.config.wall).slice(0, p.floor.length)), before = p.score;
  p.score = Math.max(0, p.score - cost);
  if (p.floor.length) emit(s, "floor", { seat, num: p.floor.length, cost, pts: p.score - before });
  for (const t of p.floor) if (t !== FIRST) s.lid[t]++;
  if (p.guard !== null && p.guard >= 0) s.lid[p.guard]++;
  p.guard = null; p.floor = []; p.done = true;
}
export const rowDone = (w: (number | null)[][], r: number) => w[r].every(t => t !== null);
function endRound(s: BaseState) {
  s.first = s.nextFirst;
  s.idle = s.laid ? 0 : (s.idle ?? 0) + 1; s.laid = false;
  // 本站裁定：自由墙面上所有人都不可能再连满横行，或者连续三轮没人贴得上砖，就直接结算
  if (s.players.some(p => range(5).some(r => rowDone(p.wall, r))) || s.idle >= 3 || !s.players.some(p => canFinishRow(s.config.wall, p.wall))) return finish(s);
  setup(s);
}
/** 这面墙还有没有可能连满某一横行 */
export function canFinishRow(kind: BaseWall, wall: (number | null)[][]): boolean {
  if (kind === "color") return true;
  const fill = (r: number, c: number, used: number): boolean => {
    if (c === 5) return true;
    if (wall[r][c] !== null) return fill(r, c + 1, used);
    const lock = lockAt(kind, r, c);
    return range(5).some(k => !(used >> k & 1) && (lock === undefined || lock === k) && !wall.some(row => row[c] === k) && fill(r, c + 1, used | 1 << k));
  };
  return range(5).some(r => fill(r, 0, wall[r].reduce((m: number, k) => k === null ? m : m | 1 << k, 0)));
}
export function bonusOf(config: BaseConfig, wall: (number | null)[][]) {
  const b = endBonus(config.wall);
  const rows = range(5).filter(r => rowDone(wall, r)), cols = range(5).filter(c => wall.every(row => row[c] !== null)),
    sets = range(5).filter(k => wall.flat().filter(t => t === k).length === 5);
  return { rows, cols, sets, pts: rows.length * b.row + cols.length * b.col + sets.length * b.set, b };
}
function finish(s: BaseState) {
  s.phase = "ended";
  s.results = rankResults(s.players.map((p, seat) => {
    const x = bonusOf(s.config, p.wall);
    return { seat, total: p.score + x.pts, tie: x.rows.length, parts: [
      { label: "贴墙得分", pts: p.score }, { label: `完整横行 ${x.rows.length} 条`, pts: x.rows.length * x.b.row },
      { label: `完整竖列 ${x.cols.length} 条`, pts: x.cols.length * x.b.col }, { label: `集齐同色 ${x.sets.length} 种`, pts: x.sets.length * x.b.set }] };
  }));
  emit(s, "end");
  s.stage++;
}

/* ---------- 可选走法和人机 ---------- */
export function legalBase(s: BaseState, seat: number): BaseAction[] {
  if (!waitingBase(s).includes(seat)) return [];
  const p = s.players[seat], out: BaseAction[] = [];
  if (s.step === "lay") {
    for (const col of layCols(s, p, p.row)) { out.push({ t: "lay", col }); if (canDouble(s, p, p.row)) out.push({ t: "lay", col, x2: true }); }
    return out;
  }
  const sources = [-1, ...s.factories.keys()];
  for (const from of sources) {
    const pool = from === -1 ? s.center : s.factories[from].tiles;
    if (!pool.length || (from >= 0 && factoryBlock(s, from))) continue;
    if (from >= 0 && s.factories[from].kind === "rainbow") { out.push(...rainbowMoves(s, p, from)); continue; }
    const jokers = count(pool, JOKER);
    for (const color of uniq(pool)) {
      let splits: (Record<number, "L" | "R"> | undefined)[] = [undefined];
      if (from >= 0 && s.factories[from].kind === "split") {
        const rest = uniq(pool.filter(t => t !== color));
        splits = range(1 << rest.length).map(m => Object.fromEntries(rest.map((c, i) => [c, m >> i & 1 ? "R" : "L"])));
      }
      for (let line = 0; line <= FLOOR; line++) {
        if (line < FLOOR && colorBlock(s, p, line, color)) continue;
        for (const split of splits) {
          out.push({ t: "take", from, color, line, ...(split ? { split } : {}) });
          if (jokers && color !== JOKER) out.push({ t: "take", from, color, line, j: true });
        }
      }
    }
  }
  return out;
}
function rainbowMoves(s: BaseState, p: BasePlayer, from: number): BaseAction[] {
  const colors = uniq(s.factories[from].tiles);
  let list: Record<number, number>[] = [{}];
  for (const c of colors) list = list.flatMap(m => [...range(5).filter(r => !colorBlock(s, p, r, c) && !Object.values(m).includes(r)), FLOOR].map(r => ({ ...m, [c]: r })));
  return list.map(lines => ({ t: "rainbow", from, lines }));
}
/** 估一块砖贴上去值多少（含终局奖励的推进） */
function cellValue(s: BaseState, p: BasePlayer, r: number, color: number, hard: boolean): number {
  const cols = s.config.wall === "color" ? [colOf(r, color)] : range(5).filter(c => {
    const lock = lockAt(s.config.wall, r, c);
    return p.wall[r][c] === null && (lock === undefined || lock === color) && !p.wall.some(row => row[c] === color);
  });
  let best = -6;
  const b = endBonus(s.config.wall);
  for (const c of cols) {
    const { pts } = scoreAt(p.wall, r, c);
    let v = pts * (s.config.wall === "crystal" && lockAt("crystal", r, c) !== undefined ? 2 : 1);
    if (hard) {
      const col = p.wall.filter(row => row[c] !== null).length, row = p.wall[r].filter(t => t !== null).length, set = p.wall.flat().filter(t => t === color).length;
      v += b.col * (col + 1) ** 2 / 34 + b.set * (set + 1) ** 2 / 40 + b.row * (row + 1) / 9;
      if (row === 4 && s.round < 5) v -= 2; // 不急着结束
    } else v += .4;
    best = Math.max(best, v);
  }
  return best;
}
function greedy(s: BaseState, seat: number, hard: boolean): (a: BaseAction) => number {
  const p = s.players[seat], costs = floorCosts(s.config.wall);
  const dropCost = (n: number) => sum(costs.slice(p.floor.length, p.floor.length + Math.max(0, n - (p.guard === -1 ? 1 : 0))));
  const pour = (r: number, color: number, n: number) => {
    if (r === FLOOR) return -dropCost(n) - .5 * n;
    const l = p.lines[r], have = l.n + l.j, need = cap(r) - have - n, value = color === JOKER ? 3 : cellValue(s, p, r, color, hard);
    let v = -dropCost(Math.max(0, -need));
    if (need <= 0) v += value + (have ? .6 : 0) - (hard ? r * .1 : 0);
    else v += value * (hard ? (have + n) / cap(r) * .62 : (have + n) / cap(r) * .5) - need * .35 - (s.round >= 5 ? need * .8 : 0);
    return v;
  };
  return a => {
    if (a.t === "lay") {
      const { pts } = scoreAt(p.wall, p.row, a.col), col = p.wall.filter(row => row[a.col] !== null).length;
      return pts * (s.config.wall === "crystal" && lockAt("crystal", p.row, a.col) !== undefined ? 2 : 1) + (a.x2 ? (pts >= 4 ? pts : pts - 4) : 0) + (hard ? col * .8 : 0);
    }
    if (a.t === "rainbow") return Object.entries(a.lines).reduce((v, [c, r]) => v + pour(r, Number(c), 1), 0);
    const pool = a.from === -1 ? s.center : s.factories[a.from].tiles, nj = a.j ? count(pool, JOKER) : 0, n = count(pool, a.color) + nj;
    let v = pour(a.line, a.color, n) + (a.from === -1 && s.centerFirst ? -(costs[p.floor.length] ?? 0) + 1.2 : 0);
    if (nj && a.line !== FLOOR) v += .5;
    if (hard && a.from >= 0) {
      // 别给下家留一大把正好能用的砖
      const next = s.players[(seat + 1) % s.ids.length], left = [...s.center, ...pool.filter(t => t !== a.color)];
      for (const c of uniq(left)) { const k = count(left, c); if (next.lines.some((l, r) => l.c === c && cap(r) - l.n - l.j === k)) v -= .5; }
    }
    return v;
  };
}
/** 局面估值：现在的分，加上半满的行和终局奖励的进度 */
function worth(s: BaseState, seat: number): number {
  if (s.results) return s.results.find(r => r.seat === seat)!.total;
  const p = s.players[seat], b = endBonus(s.config.wall);
  let v = p.score;
  p.lines.forEach((l, r) => { if (l.c !== null) v += Math.max(0, cellValue(s, p, r, l.c, true)) * ((l.n + l.j) / cap(r)) * .7; });
  for (const k of range(5)) {
    v += b.col * (p.wall.filter(row => row[k] !== null).length / 5) ** 2 * .8 + b.set * (p.wall.flat().filter(t => t === k).length / 5) ** 2 * .7 + b.row * (p.wall[k].filter(t => t !== null).length / 5) ** 2 * .5;
  }
  return v + (s.first === seat ? .8 : 0);
}
/** 普通：只看眼前。困难：先挑几个好走法，各自把这一轮推演到底再比较（桌上信息都是公开的，不偷看袋子）。 */
export function botBase(s: BaseState, seat: number, level: AzLevel): BaseAction {
  const moves = legalBase(s, seat);
  if (moves.length === 1) return moves[0];
  if (level !== "hard") return pickBest(s, moves, greedy(s, seat, false), 1.1);
  const quick = greedy(s, seat, true), top = moves.map(a => ({ a, v: quick(a) })).sort((x, y) => y.v - x.v).slice(0, 8);
  if (s.step !== "take") return top[0].a;
  const base = { ...s, events: [], seed: 1 };
  return pickBest(s, top, ({ a }) => {
    const t = structuredClone(base) as BaseState, round = t.round;
    applyBase(t, seat, a);
    for (let i = 0; t.phase === "playing" && t.round === round && i < 80; i++) {
      const w = waitingBase(t)[0], options = legalBase(t, w), g = greedy(t, w, true);
      applyBase(t, w, options.reduce((x, y) => (g(y) > g(x) ? y : x)));
    }
    return worth(t, seat) - Math.max(...t.players.map((_, i) => (i === seat ? -99 : worth(t, i)))) * .5;
  }, .1).a;
}
export function viewBase(s: BaseState) { const { seed: _s, bag, lid, ...rest } = s; return { ...rest, bagLeft: sum(bag), lidLeft: sum(lid) }; }
export type BaseView = ReturnType<typeof viewBase>;
/** 测试用：所有砖加起来应当不变 */
export function totalTiles(s: BaseState): number {
  return sum(s.bag) + sum(s.lid) + s.center.length + sum(s.factories.map(f => f.tiles.length)) + sum(s.players.map(p =>
    sum(p.lines.map(l => l.n + l.j)) + p.wall.flat().filter(t => t !== null).length + p.floor.filter(t => t !== FIRST).length + (p.guard !== null && p.guard >= 0 ? 1 : 0)));
}
