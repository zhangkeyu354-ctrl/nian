import { drawMany, emit, must, pickBest, rand, range, rankResults, shuffle, sum, uniq, type AzCore, type AzLevel } from "./common.ts";

/* 颜色：0 深蓝 1 黄 2 红 3 黑 4 青蓝；穹顶格另有 5 任意色、6 特殊格（贴上特殊砖后也记 6） */
export const DJ = 5, DS = 6, BREAK = 6;
/** 18 块穹顶板：左上、右上、左下、右下（资料包 D01–D18） */
export const PLATES = ["BRKJ", "YKTJ", "TKRJ", "YBKS", "KYRJ", "BYTJ", "RBYS", "TRBS", "TKRS", "RTYJ", "YKTS", "BYTS", "KYRS", "TRBJ", "RBYJ", "KTBJ", "BRKS", "KTBS"].map(t => [...t].map(c => "BYRKTJS".indexOf(c)));
/** 20 枚筹码：10 种各 2 枚；-1 表示半边留白 */
export const CHIPS = (["B-", "Y-", "R-", "K-", "T-", "TR", "KB", "KY", "TY", "RB"].flatMap(t => [t, t])).map(t => [...t].map(c => "BYRKT".indexOf(c)));
export const plateKind = (id: number) => PLATES[id].includes(DS) ? "special" : "any";
export function plateCells(id: number, rot: number): number[] {
  let c = PLATES[id];
  for (let i = 0; i < rot; i++) c = [c[2], c[0], c[3], c[1]];
  return c;
}
export const TABLETS = [
  [{ name: "完整横行", text: "每条完整横行 3 分" }, { name: "五色横行", text: "横行里有 5 种以上不同的砖，每条 4 分（特殊砖算一种）" }],
  [{ name: "完整竖列", text: "每条完整竖列 7 分" }, { name: "外圈", text: "穹顶最外圈每块砖 1 分" }],
  [{ name: "对角线", text: "每条完整对角线 10 分" }, { name: "四角", text: "四角的穹顶板填满：上面两角各 3 分，下面两角各 8 分" }],
  [{ name: "多色格", text: "多色格全部填满时，每格 2 分" }, { name: "空特殊格", text: "每个空着的特殊格扣 3 分" }],
];
export interface DuelConfig { tablets: "first" | "random3" | "random4" | "custom"; custom: number[] }
export function normalizeDuel(raw: unknown): DuelConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<DuelConfig>;
  const tablets = r.tablets && ["first", "random3", "random4", "custom"].includes(r.tablets) ? r.tablets : "first";
  const custom = Array.isArray(r.custom) && r.custom.length === 4 && r.custom.every(x => x === 0 || x === 1 || x === 2) ? [...r.custom] : [1, 1, 1, 0];
  must(tablets !== "custom" || custom.filter(Boolean).length >= 3, "至少选 3 块计分板");
  return { tablets, custom };
}
export interface SmallFactory { sun: number[]; moon: number[]; chip: number | null; up: boolean }
export interface DuelPlayer {
  score: number; plates: ({ id: number; rot: number } | null)[]; dome: (number | null)[][]; lines: { c: number | null; n: number }[];
  broken: number[]; first: boolean; chips: number[]; tokens: number; took: number; row: number; done: boolean;
}
export interface DuelState extends AzCore {
  edition: "duel"; config: DuelConfig; bag: number[]; lid: number[]; deck: number[]; display: (number | null)[]; chipPile: number[];
  small: SmallFactory[]; big: { sun: number[]; moon: number[]; first: boolean };
  /** 选中的计分板：[第几块, 哪一面] */
  tablets: [number, number][];
  step: "init" | "take" | "lay"; turn: number; first: number; drawn: { ids: number[]; look: boolean } | null; players: DuelPlayer[];
}
export type DuelAction =
  | { t: "plate"; i: number; slot: number; rot: number }
  | { t: "draw" } | { t: "look" }
  | { t: "sun"; f: number; color: number; line: number; order?: number[] }
  | { t: "moon"; color: number; line: number }
  | { t: "chip"; f: number }
  | { t: "lay"; col: number; chips?: boolean }
  | { t: "skip" };

export function createDuel(ids: string[], raw: unknown, seed: number): DuelState {
  must(ids.length === 2, "双人对决只能 2 个人玩");
  const config = normalizeDuel(raw);
  const s: DuelState = {
    edition: "duel", phase: "playing", ids, round: 0, seed: seed >>> 0, stage: 0, events: [], eventNo: 0, config, bag: Array(5).fill(13), lid: Array(5).fill(0),
    deck: [], display: [], chipPile: [], small: [], big: { sun: [], moon: [], first: true }, tablets: [], step: "init", turn: 0, first: 0, drawn: null,
    players: ids.map(() => ({ score: 5, plates: Array(9).fill(null), dome: range(6).map(() => Array(6).fill(null)), lines: range(6).map(() => ({ c: null, n: 0 })), broken: [], first: false, chips: [], tokens: 0, took: 0, row: 6, done: true })),
  };
  s.deck = shuffle(s, range(18)); s.display = s.deck.splice(0, 3); s.chipPile = shuffle(s, range(20));
  s.tablets = config.tablets === "first" ? [[0, 0], [1, 0], [2, 0]]
    : config.tablets === "custom" ? config.custom.flatMap((x, i) => x ? [[i, x - 1] as [number, number]] : [])
      : shuffle(s, range(4)).slice(0, config.tablets === "random4" ? 4 : 3).sort().map(i => [i, rand(s) < .5 ? 0 : 1]);
  s.first = Math.floor(rand(s) * 2);
  setup(s);
  s.step = "init"; s.turn = 1 - s.first; // 后手先选穹顶板
  return s;
}
function setup(s: DuelState) {
  s.round++; s.step = "take"; s.turn = s.first; s.drawn = null;
  s.display = s.display.map(d => d ?? s.deck.shift() ?? null);
  for (const p of s.players) { p.tokens = s.round < 5 ? 2 : 0; p.took = 0; p.first = false; }
  s.big = { sun: drawMany(s, 5), moon: [], first: true };
  // 大工厂 5 块全同色就放回去重摆（最多试几次，防止袋里真的只剩一种颜色）
  for (let i = 0; i < 12 && s.big.sun.length === 5 && uniq(s.big.sun).length === 1; i++) { s.big.sun.forEach(t => s.bag[t]++); s.big.sun = drawMany(s, 5); }
  s.small = range(4).map(() => ({ sun: drawMany(s, 4), moon: [], chip: s.chipPile.pop() ?? null, up: false }));
  s.small.forEach(f => { if (!f.sun.length) f.up = true; });
  emit(s, "deal", { round: s.round, first: s.first });
  s.stage++;
}
export function waitingDuel(s: DuelState): number[] {
  if (s.phase === "ended") return [];
  return s.step === "lay" ? [0, 1].filter(i => !s.players[i].done) : [s.turn];
}
export const topMoon = (f: SmallFactory) => f.moon.at(-1);
export const moonColors = (s: Pick<DuelState, "small" | "big">) => uniq([...s.small.flatMap(f => f.moon.length ? [topMoon(f)!] : []), ...s.big.moon]);
export const moonCount = (s: Pick<DuelState, "small" | "big">, c: number) => s.small.filter(f => topMoon(f) === c).length + s.big.moon.filter(t => t === c).length;

/** 穹顶这一格印的是什么；还没放板就是 null */
export function domeSpace(p: Pick<DuelPlayer, "plates">, r: number, c: number): number | null {
  const pl = p.plates[Math.floor(r / 2) * 3 + Math.floor(c / 2)];
  return pl ? plateCells(pl.id, pl.rot)[(r % 2) * 2 + (c % 2)] : null;
}
export const layOptions = (p: DuelPlayer, r: number, color: number) => range(6).filter(c => p.dome[r][c] === null && [color, DJ].includes(domeSpace(p, r, c) ?? -1));
export const rowPlated = (p: Pick<DuelPlayer, "plates">, r: number) => range(3).every(i => p.plates[Math.floor(r / 2) * 3 + i]);
export function duelLineBlock(p: DuelPlayer, r: number, color: number): string | null {
  const l = p.lines[r];
  if (l.n > r) return "这一行已经满了";
  if (l.c !== null && l.c !== color) return "这一行是别的颜色";
  return null;
}
/** 用筹码补 need 块砖：同色 2 枚或任意 3 枚顶 1 块；凑不出就是 null */
export function chipPlan(chips: number[], color: number, need: number): number[] | null {
  const match = chips.filter(c => CHIPS[c].includes(color)), other = chips.filter(c => !CHIPS[c].includes(color));
  for (let pairs = Math.min(need, match.length >> 1); pairs >= 0; pairs--) {
    const triples = (need - pairs) * 3, rest = [...other, ...match.slice(pairs * 2)];
    if (rest.length >= triples) return [...match.slice(0, pairs * 2), ...rest.slice(0, triples)];
  }
  return null;
}
export function domeScore(dome: (number | null)[][], r: number, c: number) {
  const cells: [number, number][] = []; let h = 1, v = 1;
  for (const d of [-1, 1]) for (let k = c + d; k >= 0 && k < 6 && dome[r][k] !== null; k += d) { h++; cells.push([r, k]); }
  for (const d of [-1, 1]) for (let k = r + d; k >= 0 && k < 6 && dome[k][c] !== null; k += d) { v++; cells.push([k, c]); }
  return { pts: h > 1 || v > 1 ? (h > 1 ? h : 0) + (v > 1 ? v : 0) : 1, cells };
}
function toBroken(s: DuelState, p: DuelPlayer, t: number) { if (p.broken.length < 4) p.broken.push(t); else s.lid[t]++; }
function putLine(s: DuelState, p: DuelPlayer, line: number, color: number, n: number) {
  let dropped = 0;
  for (let i = 0; i < n; i++) { const l = p.lines[line]; if (l && l.n <= line) { l.c = color; l.n++; } else { toBroken(s, p, color); dropped++; } }
  return dropped;
}
export const canPlate = (s: Pick<DuelState, "step" | "display">, p: DuelPlayer) => (s.step === "init" || p.tokens > 0) && p.plates.some(x => !x);
/** 摸板每张付 1 分。本站裁定：翻开的 3 块都拿完、自己又是 0 分时，可以免费摸 1 张，否则行动标记会用不掉 */
export const canDraw = (s: { display: (number | null)[]; drawn: unknown }, p: Pick<DuelPlayer, "score">) => p.score >= 1 || (!s.drawn && s.display.every(d => d === null));
function canAct(s: DuelState, i: number) {
  const p = s.players[i];
  return canPlate(s, p) || s.big.sun.length > 0 || s.big.moon.length > 0 || s.small.some(f => f.sun.length || f.moon.length || (f.up && f.chip !== null && p.took < 2));
}
export function applyDuel(s: DuelState, seat: number, a: DuelAction) {
  must(waitingDuel(s).includes(seat), "还没轮到你");
  const p = s.players[seat];
  if (s.step === "lay") return tile(s, seat, a);
  if (s.drawn) must(a.t === "plate" || a.t === "draw" || a.t === "look", "先决定这块穹顶板");
  if (a.t === "draw") {
    must(s.step === "take", "开局只能从翻开的 3 块里选");
    must(canPlate(s, p) && !s.drawn?.look, "现在不能摸穹顶板"); must(s.deck.length, "牌堆空了"); must(canDraw(s, p), "没有分数可以付");
    p.score = Math.max(0, p.score - 1); (s.drawn ??= { ids: [], look: false }).ids.push(s.deck.shift()!);
    emit(s, "draw", { seat }); s.stage++;
    return;
  }
  if (a.t === "look") { must(s.drawn && !s.drawn.look, "还没有摸牌"); s.drawn.look = true; s.stage++; return; }
  if (a.t === "plate") {
    must(canPlate(s, p), "这一轮的两枚行动标记都用完了");
    must(Number.isInteger(a.slot) && a.slot >= 0 && a.slot < 9 && !p.plates[a.slot], "这里已经有穹顶板"); must([0, 1, 2, 3].includes(a.rot), "方向不对");
    let id: number | null | undefined;
    if (s.drawn) { must(s.drawn.look, "先翻开摸到的板"); id = s.drawn.ids[a.i]; must(id !== undefined, "没有这块板"); s.deck.push(...s.drawn.ids.filter((_, i) => i !== a.i)); }
    else { id = s.display[a.i]; must(id !== null && id !== undefined, "这里没有板"); s.display[a.i] = null; }
    p.plates[a.slot] = { id, rot: a.rot };
    emit(s, "plate", { seat, id, slot: a.slot, rot: a.rot, from: s.drawn ? -1 : a.i }); s.drawn = null;
    if (s.step === "init") {
      s.display = s.display.map(d => d ?? s.deck.shift() ?? null); s.stage++;
      if (seat === s.first) { s.step = "take"; s.turn = s.first; } else s.turn = s.first;
      return;
    }
    p.tokens--;
    return next(s);
  }
  must(s.step === "take", "先选一块穹顶板");
  if (a.t === "chip") {
    const f = s.small[a.f];
    must(f && f.up && f.chip !== null, "这里没有翻开的筹码"); must(p.took < 2, "每轮只能拿 2 枚筹码");
    p.chips.push(f.chip); p.took++; emit(s, "chip", { seat, f: a.f, id: f.chip }); f.chip = null;
    return next(s);
  }
  must(a.t === "sun" || a.t === "moon", "无效操作");
  must(Number.isInteger(a.line) && a.line >= 0 && a.line <= BREAK, "请选一行");
  if (a.line !== BREAK) { const why = duelLineBlock(p, a.line, a.color); must(!why, why ?? ""); }
  let n = 0, first = false, from: number[] = [];
  if (a.t === "sun") {
    const big = a.f === 4, src = big ? s.big : s.small[a.f];
    must(src?.sun.includes(a.color), "这里没有这种砖");
    n = src.sun.filter(t => t === a.color).length;
    let rest = src.sun.filter(t => t !== a.color);
    if (!big && a.order) { must(Array.isArray(a.order) && [...a.order].sort().join() === [...rest].sort().join(), "叠放顺序不对"); rest = [...a.order]; }
    src.sun = []; src.moon.push(...rest); from = [a.f];
    reveal(s);
    const before = a.line === BREAK ? 0 : p.lines[a.line].n, dropped = putLine(s, p, a.line, a.color, n);
    emit(s, "take", { seat, sun: true, from, color: a.color, num: n, line: a.line, before, dropped, rest, first });
  } else {
    n = moonCount(s, a.color); must(n > 0, "月亮区最上面没有这种砖");
    s.small.forEach((f, i) => { if (topMoon(f) === a.color) { f.moon.pop(); from.push(i); } });
    if (s.big.moon.includes(a.color)) { s.big.moon = s.big.moon.filter(t => t !== a.color); from.push(4); if (s.big.first) { s.big.first = false; p.first = true; first = true; } }
    reveal(s);
    const before = a.line === BREAK ? 0 : p.lines[a.line].n, dropped = putLine(s, p, a.line, a.color, n);
    emit(s, "take", { seat, sun: false, from, color: a.color, num: n, line: a.line, before, dropped, rest: [], first });
  }
  next(s);
}
function reveal(s: DuelState) { s.small.forEach((f, i) => { if (!f.up && !f.sun.length && !f.moon.length) { f.up = true; if (f.chip !== null) emit(s, "reveal", { f: i, id: f.chip }); } }); }
function next(s: DuelState) {
  s.stage++;
  for (const i of [1 - s.turn, s.turn]) if (canAct(s, i)) { s.turn = i; return; }
  s.step = "lay"; emit(s, "laying", { round: s.round });
  s.players.forEach(p => { p.row = 0; p.done = false; });
  s.players.forEach((_, i) => settle(s, i));
  if (s.players.every(p => p.done)) endRound(s);
}
/** 这一行可以怎么贴：满了直接贴；没满但有砖、筹码够就可以补 */
export function layState(p: DuelPlayer, r: number): { cols: number[]; chips: number[] | null } {
  const l = p.lines[r];
  if (!l || l.c === null) return { cols: [], chips: null };
  const cols = layOptions(p, r, l.c);
  if (l.n > r) return { cols, chips: null };
  const chips = cols.length ? chipPlan(p.chips, l.c, r + 1 - l.n) : null;
  return { cols: chips ? cols : [], chips };
}
function tile(s: DuelState, seat: number, a: DuelAction) {
  const p = s.players[seat], r = p.row, { cols, chips } = layState(p, r);
  if (a.t === "skip") must(chips, "这一行满了，必须贴上去");
  else {
    must(a.t === "lay" && cols.includes(a.col), "不能贴在这里");
    if (chips) p.chips = p.chips.filter(c => !chips.includes(c));
    lay(s, seat, r, a.col, chips ?? []);
  }
  p.row++; s.stage++;
  settle(s, seat);
  if (s.players.every(q => q.done)) endRound(s);
}
function lay(s: DuelState, seat: number, r: number, c: number, chips: number[]) {
  const p = s.players[seat], l = p.lines[r], color = l.c!;
  p.dome[r][c] = color; s.lid[color] += l.n - 1; p.lines[r] = { c: null, n: 0 };
  const { pts, cells } = domeScore(p.dome, r, c);
  p.score += pts;
  emit(s, "lay", { seat, row: r, col: c, color, pts, cells, chips });
  const slot = Math.floor(r / 2) * 3 + Math.floor(c / 2), pr = Math.floor(slot / 3) * 2, pc = (slot % 3) * 2;
  const sp = plateCells(p.plates[slot]!.id, p.plates[slot]!.rot).indexOf(DS);
  if (sp >= 0 && range(4).every(i => i === sp || p.dome[pr + (i >> 1)][pc + (i & 1)] !== null)) {
    const sr = pr + (sp >> 1), sc = pc + (sp & 1);
    p.dome[sr][sc] = DS; p.score += sr + 1; emit(s, "special", { seat, row: sr, col: sc, pts: sr + 1 });
  }
}
function settle(s: DuelState, seat: number) {
  const p = s.players[seat];
  for (; p.row < 6; p.row++) {
    const r = p.row, l = p.lines[r];
    if (l.c === null) continue;
    if (!layOptions(p, r, l.c).length) {
      if (rowPlated(p, r)) { emit(s, "drop", { seat, row: r, color: l.c, num: l.n }); for (let i = 0; i < l.n; i++) toBroken(s, p, l.c); p.lines[r] = { c: null, n: 0 }; }
      continue;
    }
    const { cols, chips } = layState(p, r);
    if (chips || cols.length > 1) return;
    if (cols.length === 1) lay(s, seat, r, cols[0], []);
  }
  const k = p.broken.length, cost = k * (k + 1) / 2 + (p.first ? 2 : 0), old = p.score;
  p.score = Math.max(0, old - cost); p.broken.forEach(t => s.lid[t]++); p.broken = []; p.done = true;
  if (cost) emit(s, "floor", { seat, num: k, first: p.first, cost, pts: p.score - old });
}
function endRound(s: DuelState) {
  const holder = s.players.findIndex(p => p.first);
  if (holder >= 0) s.first = holder;
  if (s.round >= 5) finish(s); else setup(s);
}
export function tabletScore(p: Pick<DuelPlayer, "dome" | "plates">, [i, side]: [number, number]): number {
  const d = p.dome, all = range(6), space = (r: number, c: number) => domeSpace(p, r, c);
  switch (i * 2 + side) {
    case 0: return 3 * all.filter(r => d[r].every(t => t !== null)).length;
    case 1: return 4 * all.filter(r => uniq(d[r].filter(t => t !== null)).length >= 5).length;
    case 2: return 7 * all.filter(c => d.every(row => row[c] !== null)).length;
    case 3: return all.flatMap(r => all.map(c => [r, c])).filter(([r, c]) => (r === 0 || r === 5 || c === 0 || c === 5) && d[r][c] !== null).length;
    case 4: return 10 * ((all.every(k => d[k][k] !== null) ? 1 : 0) + (all.every(k => d[k][5 - k] !== null) ? 1 : 0));
    case 5: return sum([[0, 0, 3], [0, 4, 3], [4, 0, 8], [4, 4, 8]].map(([r, c, v]) => [d[r][c], d[r][c + 1], d[r + 1][c], d[r + 1][c + 1]].every(t => t !== null) ? v : 0));
    default: {
      const want = side === 0 ? DJ : DS, cells = all.flatMap(r => all.map(c => [r, c])).filter(([r, c]) => space(r, c) === want), empty = cells.filter(([r, c]) => d[r][c] === null).length;
      return side === 0 ? (empty ? 0 : cells.length * 2) : empty ? -3 * empty : 0;
    }
  }
}
function finish(s: DuelState) {
  s.phase = "ended";
  s.results = rankResults(s.players.map((p, seat) => { const parts = s.tablets.map(t => ({ label: TABLETS[t[0]][t[1]].name, pts: tabletScore(p, t) })); return { seat, total: Math.max(0, p.score + sum(parts.map(x => x.pts))), tie: p.first ? 1 : 0, parts: [{ label: "五轮得分", pts: p.score }, ...parts] }; }));
  emit(s, "end"); s.stage++;
}
function orders(rest: number[]): number[][] {
  if (rest.length <= 1) return [rest];
  return uniq(rest).flatMap(t => { const r = [...rest]; r.splice(r.indexOf(t), 1); return orders(r).map(o => [t, ...o]); });
}
export function legalDuel(s: DuelState, seat: number): DuelAction[] {
  if (!waitingDuel(s).includes(seat)) return [];
  const p = s.players[seat], out: DuelAction[] = [];
  if (s.step === "lay") { const { cols, chips } = layState(p, p.row); for (const col of cols) out.push({ t: "lay", col }); if (chips) out.push({ t: "skip" }); return out; }
  const slots = range(9).filter(i => !p.plates[i]);
  const plates = (list: (number | null)[]) => list.forEach((id, i) => { if (id !== null) for (const slot of slots) for (let rot = 0; rot < 4; rot++) out.push({ t: "plate", i, slot, rot }); });
  if (s.drawn) { if (s.drawn.look) plates(s.drawn.ids); else { out.push({ t: "look" }); if (canDraw(s, p) && s.deck.length) out.push({ t: "draw" }); } return out; }
  if (canPlate(s, p)) { plates(s.display); if (s.step === "take" && canDraw(s, p) && s.deck.length) out.push({ t: "draw" }); }
  if (s.step === "init") return out;
  const lines = (color: number) => [...range(6).filter(r => !duelLineBlock(p, r, color)), BREAK];
  [...s.small, s.big].forEach((f, i) => { for (const color of uniq(f.sun)) { const rest = f.sun.filter(t => t !== color); for (const order of i === 4 ? [undefined] : orders(rest)) for (const line of lines(color)) out.push({ t: "sun", f: i, color, line, ...(order && order.length > 1 ? { order } : {}) }); } });
  for (const color of moonColors(s)) for (const line of lines(color)) out.push({ t: "moon", color, line });
  s.small.forEach((f, i) => { if (f.up && f.chip !== null && p.took < 2) out.push({ t: "chip", f: i }); });
  return out;
}
export function botDuel(s: DuelState, seat: number, level: AzLevel): DuelAction {
  const all = legalDuel(s, seat), some = all.filter(a => a.t !== "draw"), moves = some.length ? some : all, p = s.players[seat], hard = level === "hard";
  if (moves.length === 1) return moves[0];
  const cellGain = (r: number, c: number) => {
    let v = domeScore(p.dome, r, c).pts;
    if (hard) { const slot = Math.floor(r / 2) * 3 + Math.floor(c / 2), pl = p.plates[slot]; if (pl && PLATES[pl.id].includes(DS)) v += (r + 1) * .35; v += p.dome.filter(row => row[c] !== null).length * .35; }
    return v;
  };
  const lineGain = (r: number, color: number) => { const o = layOptions(p, r, color); return o.length ? Math.max(...o.map(c => cellGain(r, c))) : rowPlated(p, r) ? -9 : 1.2; };
  const cost = (k: number, n: number) => { let c = 0; for (let i = 0; i < n; i++) c += Math.min(4, k + i + 1) * (k + i < 4 ? 1 : 0); return c; };
  return pickBest(s, moves, a => {
    if (a.t === "skip") return hard && s.round < 5 ? 1.6 : -1;
    if (a.t === "lay") return cellGain(p.row, a.col) + (domeSpace(p, p.row, a.col) === DJ ? -.6 : 0);
    if (a.t === "chip") return 1.4 + CHIPS[s.small[a.f].chip!].filter(c => p.lines.some(l => l.c === c)).length * .7;
    if (a.t === "plate") {
      const id = s.drawn ? s.drawn.ids[a.i] : s.display[a.i]!, cells = plateCells(id, a.rot), pr = Math.floor(a.slot / 3) * 2;
      let v = s.step === "init" ? 0 : hard ? 1.2 : .8;
      cells.forEach((c, i) => { const r = pr + (i >> 1), l = p.lines[r]; if (l.c !== null && (c === l.c || c === DJ) && !layOptions(p, r, l.c).length) v += 1 + 2.4 * l.n / (r + 1); if (c === DS) v += (r + 1) * .12; if (c === DJ) v += .5; });
      const near = range(9).filter(k => p.plates[k] && Math.abs((k % 3) - (a.slot % 3)) + Math.abs(Math.floor(k / 3) - Math.floor(a.slot / 3)) === 1).length;
      return v + near * .15;
    }
    if (a.t !== "sun" && a.t !== "moon") return 0;
    const n = a.t === "sun" ? (a.f === 4 ? s.big : s.small[a.f]).sun.filter(t => t === a.color).length : moonCount(s, a.color);
    const takesFirst = a.t === "moon" && s.big.first && s.big.moon.includes(a.color);
    let v = takesFirst ? -1.1 : 0;
    if (a.line === BREAK) v -= cost(p.broken.length, n);
    else {
      const have = p.lines[a.line].n, need = a.line + 1 - have, g = lineGain(a.line, a.color);
      v -= cost(p.broken.length, Math.max(0, n - need));
      v += n >= need ? g + .8 : g * ((have + n) / (a.line + 1)) * (hard ? .75 : .5) - (s.round === 5 ? (need - n) * 1.2 : 0);
      if (g < -5) v -= 5;
    }
    if (hard && a.t === "sun" && a.order) { const top = a.order.at(-1)!, o = s.players[1 - seat]; if (o.lines.some((l, r) => l.c === top && l.n <= r)) v -= .4; }
    return v;
  }, hard ? .1 : 1.6);
}
export function viewDuel(s: DuelState, seat: number) {
  const { seed: _s, bag, lid, deck, chipPile, ...rest } = s;
  return { ...rest, bagLeft: sum(bag), lidLeft: sum(lid), deckLeft: deck.length, deckTop: deck.length ? plateKind(deck[0]) : null, chipsLeft: chipPile.length,
    small: s.small.map(f => ({ ...f, chip: f.up ? f.chip : null, hasChip: f.chip !== null })),
    // 摸到的板：翻看前谁都只知道背面种类；翻看后也只有本人看得到正面
    drawn: s.drawn ? { look: s.drawn.look, kinds: s.drawn.ids.map(plateKind), ids: s.drawn.look && seat === s.turn ? s.drawn.ids : [] } : null };
}
export type DuelView = ReturnType<typeof viewDuel>;
export const duelTiles = (s: DuelState) => sum(s.bag) + sum(s.lid) + sum(s.small.map(f => f.sun.length + f.moon.length)) + s.big.sun.length + s.big.moon.length + sum(s.players.map(p => sum(p.lines.map(l => l.n)) + p.broken.length + p.dome.flat().filter(t => t !== null && t !== DS).length));
