import { FACTORIES, drawMany, drawTile, emit, must, pickBest, rand, range, rankResults, shuffle, sum, uniq, type AzCore, type AzLevel } from "./common.ts";

/* 玻璃颜色：0 橙 1 粉 2 蓝 3 黄 4 白；花窗条上的 5 是万能格 */
export const ANY = 5;
export interface SinConfig { side: "A" | "B" }
export const normalizeSintra = (raw: unknown): SinConfig => ({ side: (raw as Partial<SinConfig> | undefined)?.side === "B" ? "B" : "A" });
/** 四个玩家色各 8 条双面花窗条（资料包 S01–S32）；万能面都写在背面，开局普通面朝上 */
const COMMON = ["WWWWW/WWYYY", "YYYYY/YYOOO", "OOOOO/OOBBB", "BBBBB/BBPPP", "PPPPP/PPWWW"];
const SPECIAL = [
  ["OWWWW/POOOO", "BYYYY/YPPPP", "WBBBB/OXPXY"], ["YPPPP/POOOO", "WBBBB/OWWWW", "BYYYY/WXOXP"],
  ["BYYYY/WBBBB", "YPPPP/POOOO", "OWWWW/PXYXB"], ["POOOO/OWWWW", "BYYYY/WBBBB", "YPPPP/BXWXO"],
];
const decode = (t: string) => t.split("/").map(side => [...side].map(ch => "OPBYWX".indexOf(ch)));
export const STRIPS: number[][][][] = SPECIAL.map(sp => [...COMMON, ...sp].map(decode));
export const WINDOW_POINTS = [4, 3, 3, 2, 2, 1, 1, 2];
export const BROKEN = [0, 1, 2, 4, 5, 8, 10, 12, 15, 18];
export const ORNAMENT = [0, 0, 3, 6, 10];

export interface SinWindow { strip: number | null; side: number; fill: (number | null)[]; panes: number[] }
export interface SinPlayer { score: number; set: number; glazier: number; broken: number; lost: number; windows: SinWindow[] }
export interface SinState extends AzCore {
  edition: "sintra"; config: SinConfig; bag: number[]; lid: number[]; factories: number[][]; center: number[]; centerFirst: boolean;
  bonus: number[]; turn: number; first: number; nextFirst: number; keep: { col: number; colors: number[] } | null; players: SinPlayer[];
}
export type SinAction = { t: "take"; from: number; color: number; col: number } | { t: "back" } | { t: "keep"; color: number };

export function createSintra(ids: string[], raw: unknown, seed: number): SinState {
  must(ids.length >= 2 && ids.length <= 4, "彩绘玻璃需要 2 到 4 人");
  const s: SinState = {
    edition: "sintra", phase: "playing", ids, round: 0, seed: seed >>> 0, stage: 0, events: [], eventNo: 0, config: normalizeSintra(raw), bag: Array(5).fill(19), lid: Array(5).fill(0),
    factories: [], center: [], centerFirst: true, bonus: [], turn: 0, first: 0, nextFirst: 0, keep: null, players: [],
  };
  const later = shuffle(s, range(5));
  s.bonus = [drawTile(s)!, ...later];
  s.players = ids.map((_, i) => ({ score: 0, set: i, glazier: 0, broken: 0, lost: 0,
    windows: shuffle(s, range(8)).map(strip => { const front = rand(s) < .5 ? 1 : 0; return { strip, side: STRIPS[i][strip][front].includes(ANY) ? 1 - front : front, fill: Array(5).fill(null), panes: [] }; }) }));
  s.first = s.nextFirst = Math.floor(rand(s) * ids.length);
  setup(s);
  return s;
}
function setup(s: SinState) {
  s.round++; s.turn = s.first; s.center = []; s.centerFirst = true;
  s.factories = range(FACTORIES[s.ids.length]).map(() => drawMany(s, 4));
  emit(s, "deal", { round: s.round, bonus: s.bonus[s.round - 1], first: s.first });
  s.stage++;
  if (!s.factories.some(f => f.length)) endRound(s);
}
export const waitingSintra = (s: SinState) => s.phase === "ended" ? [] : [s.turn];
export const patternOf = (p: Pick<SinPlayer, "set" | "windows">, col: number): number[] | null => { const w = p.windows[col]; return w && w.strip !== null ? STRIPS[p.set][w.strip][w.side] : null; };
/** 这种颜色能放进这一条的空格（先放本色格，再放万能格） */
export function slotsFor(p: Pick<SinPlayer, "set" | "windows">, col: number, color: number): number[] {
  const pat = patternOf(p, col);
  if (!pat) return [];
  const free = range(5).filter(i => p.windows[col].fill[i] === null);
  return [...free.filter(i => pat[i] === color), ...free.filter(i => pat[i] === ANY)];
}
export const stripChoices = (p: SinPlayer, color: number) => range(8).filter(c => c >= p.glazier && slotsFor(p, c, color).length);
export const leftmost = (p: Pick<SinPlayer, "windows">) => p.windows.findIndex(w => w.strip !== null);
export const canBack = (p: SinPlayer) => leftmost(p) >= 0 && leftmost(p) < p.glazier;

function breakGlass(s: SinState, seat: number, n: number, why: string) {
  const p = s.players[seat];
  for (let i = 0; i < n; i++) {
    p.broken++;
    if (p.broken === 9) { const old = p.score; p.score = Math.max(0, old - 18); p.lost += 18; p.broken = 0; emit(s, "crash", { seat, pts: p.score - old }); }
  }
  if (n) emit(s, "broken", { seat, num: n, why, at: p.broken });
}
export const windowScore = (p: Pick<SinPlayer, "windows">, col: number) => range(8).filter(c => c === col || (c > col && p.windows[c].panes.length > 0));
function complete(s: SinState, seat: number, col: number, color: number) {
  const p = s.players[seat], w = p.windows[col], colors = w.fill as number[], hit = colors.filter(c => c === s.bonus[s.round - 1]).length, second = w.panes.length === 1;
  colors.forEach(c => s.lid[c]++); s.lid[color]--;
  w.panes.push(color); w.fill = Array(5).fill(null);
  if (second) w.strip = null; else w.side = 1 - w.side;
  const lit = windowScore(p, col), pts = sum(lit.map(c => WINDOW_POINTS[c]));
  p.score += pts + hit;
  emit(s, "window", { seat, col, color, bonus: hit, pts, lit, second });
}
export function applySintra(s: SinState, seat: number, a: SinAction) {
  must(waitingSintra(s).includes(seat), "还没轮到你");
  const p = s.players[seat];
  if (a.t === "keep") {
    must(s.keep, "现在不用选玻璃"); must(s.keep.colors.includes(a.color), "这一条里没有这种颜色");
    const { col } = s.keep; s.keep = null;
    complete(s, seat, col, a.color);
    return next(s);
  }
  must(!s.keep, "先选一块玻璃留在窗上");
  if (a.t === "back") {
    must(canBack(p), "玻璃匠已经在最左边了");
    p.glazier = leftmost(p); emit(s, "back", { seat, to: p.glazier });
    return next(s);
  }
  must(a.t === "take", "无效操作");
  const center = a.from === -1, pool = center ? s.center : s.factories[a.from];
  must(pool?.includes(a.color), "这里没有这种玻璃");
  const choices = stripChoices(p, a.color);
  must(choices.length ? choices.includes(a.col) : a.col === -1, choices.length ? "玻璃匠够得着的花窗条里有能放的，必须放" : "没有能放的花窗条，只能全部碎掉");
  const n = pool.filter(t => t === a.color).length, rest = pool.filter(t => t !== a.color);
  let first = false;
  if (center) { s.center = rest; if (s.centerFirst) { s.centerFirst = false; s.nextFirst = seat; first = true; } } else { s.factories[a.from] = []; s.center.push(...rest); }
  const slots = a.col < 0 ? [] : slotsFor(p, a.col, a.color).slice(0, n);
  if (a.col >= 0) { p.glazier = a.col; slots.forEach(i => (p.windows[a.col].fill[i] = a.color)); }
  s.lid[a.color] += n - slots.length;
  emit(s, "take", { seat, from: a.from, color: a.color, num: n, col: a.col, slots, rest: center ? [] : rest, first });
  if (first) breakGlass(s, seat, 1, "first");
  breakGlass(s, seat, n - slots.length, "drop");
  if (a.col >= 0 && p.windows[a.col].fill.every(t => t !== null)) {
    const colors = uniq(p.windows[a.col].fill as number[]);
    // A 面留哪块都一样，自动留最多的那种；B 面影响终局，让玩家自己选
    if (s.config.side === "B" && colors.length > 1) { s.keep = { col: a.col, colors }; s.stage++; return; }
    const f = p.windows[a.col].fill as number[];
    complete(s, seat, a.col, colors.sort((x, y) => f.filter(t => t === y).length - f.filter(t => t === x).length)[0]);
  }
  next(s);
}
function next(s: SinState) {
  s.stage++;
  if (s.center.length || s.factories.some(f => f.length)) { s.turn = (s.turn + 1) % s.ids.length; return; }
  endRound(s);
}
function endRound(s: SinState) {
  s.lid[s.bonus[s.round - 1]]++;
  s.first = s.nextFirst;
  if (s.round >= 6) finish(s); else setup(s);
}
export function sinFinal(side: "A" | "B", p: SinPlayer) {
  const left = sum(p.windows.map(w => w.fill.filter(t => t !== null).length)), broken = BROKEN[p.broken];
  const parts = [{ label: `条上剩 ${left} 块玻璃`, pts: Math.floor(left / 3) }, { label: "碎玻璃", pts: -broken }];
  if (side === "A") parts.push({ label: "四个装饰", pts: sum(range(4).map(i => ORNAMENT[p.windows[i * 2].panes.length + p.windows[i * 2 + 1].panes.length])) });
  else { const full = p.windows.filter(w => w.panes.length === 2).length, most = Math.max(...range(5).map(c => p.windows.flatMap(w => w.panes).filter(t => t === c).length)); parts.push({ label: `同色 ${most} 块 × 完整窗 ${full} 扇`, pts: most * full }); }
  return { parts, lost: p.lost + broken };
}
function finish(s: SinState) {
  s.phase = "ended";
  s.results = rankResults(s.players.map((p, seat) => { const f = sinFinal(s.config.side, p); return { seat, total: Math.max(0, p.score + sum(f.parts.map(x => x.pts))), tie: -f.lost, parts: [{ label: "六轮得分", pts: p.score }, ...f.parts] }; }));
  emit(s, "end");
}
export function legalSintra(s: SinState, seat: number): SinAction[] {
  if (!waitingSintra(s).includes(seat)) return [];
  if (s.keep) return s.keep.colors.map(color => ({ t: "keep", color }));
  const p = s.players[seat], out: SinAction[] = canBack(p) ? [{ t: "back" }] : [];
  [s.center, ...s.factories].forEach((pool, i) => { for (const color of uniq(pool)) { const cols = stripChoices(p, color); for (const col of cols.length ? cols : [-1]) out.push({ t: "take", from: i - 1, color, col }); } });
  return out;
}
export function botSintra(s: SinState, seat: number, level: AzLevel): SinAction {
  const p = s.players[seat], moves = legalSintra(s, seat), hard = level === "hard";
  if (moves.length === 1) return moves[0];
  const brk = (n: number) => { let c = 0; for (let i = 0; i < n; i++) c += BROKEN[Math.min(9, p.broken + i + 1)] - BROKEN[Math.min(9, p.broken + i)]; return c; };
  const doneValue = (col: number) => {
    const w = p.windows[col], lit = sum(windowScore(p, col).map(c => WINDOW_POINTS[c]));
    // 越靠右早点开窗，以后左边每扇都能多拿它的分
    const later = w.panes.length ? 0 : WINDOW_POINTS[col] * range(col).reduce((v, c) => v + (2 - p.windows[c].panes.length) * .28, 0) * Math.max(0, (6 - s.round) / 5);
    const mate = col % 2 ? col - 1 : col + 1, have = w.panes.length + p.windows[mate].panes.length;
    return lit + (hard ? later : 0) + (s.config.side === "A" ? (ORNAMENT[have + 1] - ORNAMENT[have]) * .8 + 1 : w.panes.length ? p.windows.filter(x => x.panes.length === 2).length * .6 + 3 : 1.5);
  };
  return pickBest(s, moves, a => {
    if (a.t === "keep") { const all = p.windows.flatMap(w => w.panes); return all.filter(t => t === a.color).length; }
    if (a.t === "back") return (p.glazier - leftmost(p)) * (hard ? .55 : .4) - 1.2 + (p.glazier >= 6 ? 1.2 : 0);
    const pool = a.from === -1 ? s.center : s.factories[a.from], n = pool.filter(t => t === a.color).length, first = a.from === -1 && s.centerFirst ? brk(1) - .8 : 0;
    if (a.col < 0) return -brk(n) * 1.1 - first - 1;
    const pat = patternOf(p, a.col)!, slots = slotsFor(p, a.col, a.color).slice(0, n), fill = p.windows[a.col].fill, have = fill.filter(t => t !== null).length + slots.length;
    const hit = range(5).filter(i => (fill[i] ?? (slots.includes(i) ? a.color : -1)) === s.bonus[s.round - 1]).length;
    let v = -brk(n - slots.length) * 1.1 - first;
    v += have === 5 ? doneValue(a.col) + hit : doneValue(a.col) * (have / 5) ** 1.5 * (hard ? .75 : .5) + slots.length * .3;
    v -= (a.col - p.glazier) * (hard ? .5 : .25);
    if (hard && s.round === 6 && have < 5) v -= 1.5;
    return v + (pat.includes(ANY) ? .2 : 0);
  }, hard ? .1 : 1.8);
}
export function viewSintra(s: SinState) { const { seed: _s, bag, lid, ...rest } = s; return { ...rest, bagLeft: sum(bag), lidLeft: sum(lid) }; }
export type SinView = ReturnType<typeof viewSintra>;
export const sinTiles = (s: SinState) => sum(s.bag) + sum(s.lid) + s.center.length + sum(s.factories.map(f => f.length)) + (s.phase === "ended" ? 0 : s.bonus.length - s.round + 1) + sum(s.players.map(p => sum(p.windows.map(w => w.panes.length + w.fill.filter(t => t !== null).length))));
