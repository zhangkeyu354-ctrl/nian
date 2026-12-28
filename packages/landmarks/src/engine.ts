import { HEXES, NEAR, SIZE } from "./hex.ts";

/** easy 入门、standard 标准是一队合作；versus 是两队对抗。 */
export type Mode = "easy" | "standard" | "versus";
export type Team = 0 | 1;
/** 官方规则：后手自带一枚；自定义变体：两枚都在岛上。 */
export type AmuletMode = "official" | "double-on-island";
export const usesDoubleAmulets = (s: { mode: Mode; amuletMode?: AmuletMode }) => s.mode === "versus" && s.amuletMode === "double-on-island";
export type Kind = "start" | "empty" | "treasure" | "green" | "blue" | "water" | "trap" | "curse" | "amulet" | "exit";
export const LETTER: Record<string, Kind> = { ".": "empty", s: "start", g: "treasure", j: "green", b: "blue", w: "water", t: "trap", c: "curse", a: "amulet", x: "exit" };
export const MODES: Record<Mode, { name: string; min: number; treasures: number; line: string }> = {
  easy: { name: "入门", min: 2, treasures: 3, line: "一起找宝藏再离岛。3 份宝藏，3 处水源，4 个陷阱，3 个诅咒" },
  standard: { name: "标准", min: 2, treasures: 4, line: "路更远，也更险。4 份宝藏，4 处水源，6 个陷阱，5 个诅咒" },
  versus: { name: "双队对抗", min: 4, treasures: 4, line: "两队抢同一座岛，先拿到 4 份宝藏的赢。没有水源、陷阱和出口" },
};
export const MAX = 10, WATER = 7, TILES = 32;
export type Reason = "escape" | "dry" | "curse2" | "cursed-exit" | "empty-exit" | "fourth" | "cursed-fourth" | "doomed" | "quit";
/** 翻开的一步。delta 是演出用的：陷阱弄掉几格水、水源补了几格。 */
export interface Step { team: Team; nav: number; seat: number; word: string; cell: number; kind: Kind; water: number; /** 这份东西归哪队 */ to: Team }
export interface State {
  mode: Mode; amuletMode?: AmuletMode; cells: Kind[]; words: (string | null)[]; teams: Team[];
  /** 每队现在的向导；合作只有一个 */
  navs: number[];
  /** 看过地图的人：现任向导，和交出过地图的人 */
  knows: boolean[];
  turn: Team; first: Team; phase: "write" | "place" | "over"; clue: string | null;
  /** 每队轮到谁拍板 */
  leads: number[];
  /** 每个人觉得该放哪格，只在放词时有 */
  marks: Record<number, number>;
  /** 有人说这个词犯规，等向导答复 */
  objection: number | null;
  water: number; cap: number; stock: number;
  got: { gold: number; curse: number; amulet: number }[];
  /** 地图上是否还有护身符；保留旧存档的布尔字段。 */
  charm: boolean;
  /** 岛上剩余的护身符数量；旧存档缺少时按 charm 恢复为 0 或 1。 */
  charmLeft?: number;
  steps: Step[]; winner: Team | null; reason: Reason | null;
}
export type Move =
  | { type: "CLUE"; word: string }
  | { type: "MARK"; cell: number | null }
  | { type: "PLACE"; cell: number }
  | { type: "OBJECT" }
  | { type: "ANSWER"; redo: boolean };
/** 发给某个人看的局面：不该知道的格子是 null。 */
export type View = Omit<State, "cells"> & { cells: (Kind | null)[]; /** 我能看到整张地图 */ map: boolean };

const no = (message: string): never => { throw Error(message); };
export const other = (t: Team): Team => t ? 0 : 1;
export const coop = (s: { mode: Mode }) => s.mode !== "versus";
export const party = (s: Pick<State, "teams" | "knows">, t: Team) => s.teams.flatMap((x, i) => x === t && !s.knows[i] ? [i] : []);
export const open = (s: Pick<State, "words">, cell: number) => Number.isInteger(cell) && cell >= 0 && cell < SIZE && s.words[cell] === null && NEAR[cell].some(n => s.words[n] !== null);
export const frontier = (s: Pick<State, "words">) => HEXES.flatMap((_, i) => open(s, i) ? [i] : []);
/** 还没解掉的诅咒。 */
export const debt = (g: { curse: number; amulet: number }) => Math.max(0, g.curse - g.amulet);
export const mapAmuletsLeft = (s: Pick<State, "charm" | "charmLeft">) => s.charmLeft ?? Number(s.charm);
export const tilesLeft = (s: Pick<State, "words" | "clue">) => TILES - s.words.filter(Boolean).length - (s.clue ? 1 : 0);

export function setup(o: { mode: Mode; map: string; words: string[]; teams: Team[]; navs: number[]; first: Team; amuletMode?: AmuletMode }): State {
  const cells = Array.from(o.map, c => LETTER[c] ?? no("地图有误")); if (cells.length !== SIZE) no("地图有误");
  const list = [...o.words], words = cells.map(k => k === "start" ? list.shift() ?? no("起始词不够") : null);
  const versus = o.mode === "versus", blank = () => ({ gold: 0, curse: 0, amulet: 0 }), got = versus ? [blank(), blank()] : [blank()];
  const double = usesDoubleAmulets(o);
  if (double && cells.filter(k => k === "amulet").length !== 2) no("双护身符变体的地图有误");
  if (versus && !double) got[other(o.first)].amulet = 1;
  const s: State = { mode: o.mode, ...(versus ? { amuletMode: double ? "double-on-island" : "official" } : {}), cells, words, teams: o.teams, navs: o.navs, knows: o.teams.map((_, i) => o.navs.includes(i)), turn: o.first, first: o.first, phase: "write", clue: null, leads: [], marks: {}, objection: null, water: WATER, cap: WATER, stock: TILES - 3 - WATER, got, charm: true, charmLeft: double ? 2 : 1, steps: [], winner: null, reason: null };
  s.leads = o.navs.map((n, t) => after(s, t as Team, n)); return s;
}
/** 这队里从某人往后数，下一个能拍板的人。 */
function after(s: State, t: Team, from: number) {
  for (let k = 1; k <= s.teams.length; k++) { const i = (from + k) % s.teams.length; if (s.teams[i] === t && !s.knows[i]) return i; }
  return no("每队至少要一名向导和一名探险者");
}

/** 比对用：全角半角、大小写、空白都不算差别。 */
export const norm = (w: string) => w.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
/** 占多宽：一个汉字算 1，字母数字算 0.55。 */
export const width = (w: string) => Array.from(w).reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? .55 : 1), 0);
export const WORD_WIDTH = 6;
/** 这个词为什么不能用；能用就返回空。 */
export function wordError(s: Pick<State, "words">, raw: string): string {
  const w = raw.normalize("NFKC").trim();
  if (!w) return "先写一个词";
  if (/\s/.test(w)) return "只能写一个词，中间不能有空格";
  if (!/^[\p{L}\p{N}\p{M}·'’&+.-]+$/u.test(w) || !/[\p{L}\p{N}]/u.test(w)) return "只写一个词，不要标点和符号";
  if (width(w) > WORD_WIDTH) return "词太长了，最多 6 个字";
  const n = norm(w), long = Array.from(n).length > 1;
  for (const x of s.words) { if (!x) continue; const o = norm(x);
    if (o === n) return `「${x}」岛上已经有了`;
    if (long && Array.from(o).length > 1 && (o.includes(n) || n.includes(o))) return `和岛上的「${x}」太像了，换一个词`; }
  const [x] = shared(s, w); if (x) { const mine = Array.from(n), c = Array.from(norm(x)).find(c => mine.includes(c) && /\p{Script=Han}/u.test(c)); return `「${x}」里已经有「${c}」字了，换一个词`; }
  return "";
}
/** 和岛上哪些词有相同的汉字。玩家反馈后改成不能用（2026-12-25）。 */
export const shared = (s: Pick<State, "words">, raw: string) => { const mine = new Set(Array.from(norm(raw)).filter(c => /\p{Script=Han}/u.test(c))); return s.words.filter((x): x is string => !!x && Array.from(norm(x)).some(c => mine.has(c))); };

/** 当前在等谁。 */
export const waiting = (s: Pick<State, "phase" | "navs" | "leads" | "turn" | "objection">): number[] => s.phase === "over" ? [] : s.phase === "write" || s.objection !== null ? [s.navs[s.turn]] : [s.leads[s.turn]];

export function apply(s: State, seat: number, m: Move) {
  if (s.phase === "over") no("这局已经结束");
  const mine = s.teams[seat] === s.turn, nav = s.navs[s.turn] === seat;
  switch (m.type) {
    case "CLUE": {
      if (s.phase !== "write" || !nav) no("现在不是你写词");
      const word = typeof m.word === "string" ? m.word.normalize("NFKC").trim() : "", bad = wordError(s, word); if (bad) no(bad);
      if (coop(s)) s.water--; s.clue = word; s.phase = "place"; s.marks = {}; s.objection = null; return;
    }
    case "MARK":
      if (s.phase !== "place" || !mine || s.knows[seat]) no("现在不用你选位置");
      if (m.cell === null) { delete s.marks[seat]; return; }
      if (!open(s, m.cell)) no("要放在挨着旧词的空格上"); s.marks[seat] = m.cell; return;
    case "OBJECT":
      if (s.phase !== "place" || s.knows[seat]) no("现在不能提犯规"); if (s.objection !== null) no("已经有人提了，等向导答复");
      s.objection = seat; return;
    case "ANSWER":
      if (s.objection === null || !nav) no("没有要答复的事"); s.objection = null;
      if (m.redo) { if (coop(s)) s.water++; s.clue = null; s.marks = {}; s.phase = "write"; } return;
    case "PLACE":
      if (s.phase !== "place" || !mine || s.leads[s.turn] !== seat) no("这一步由别人拍板");
      if (s.objection !== null) no("先等向导答复这个词算不算犯规");
      if (!open(s, m.cell)) no("要放在挨着旧词的空格上"); reveal(s, seat, m.cell); return;
    default: no("无法识别的操作");
  }
}
const end = (s: State, winner: Team | null, reason: Reason) => { s.phase = "over"; s.winner = winner; s.reason = reason; };

function reveal(s: State, seat: number, cell: number) {
  const t = s.turn, kind = s.cells[cell], word = s.clue!, versus = !coop(s);
  const to: Team = versus && (kind === "green" || kind === "blue") ? kind === "green" ? 0 : 1 : t, g = s.got[to];
  s.words[cell] = word; s.clue = null; s.marks = {};
  const step: Step = { team: t, nav: s.navs[t], seat, word, cell, kind, water: 0, to }; s.steps.push(step);
  if (kind === "treasure" || kind === "green" || kind === "blue") g.gold++;
  if (kind === "curse") g.curse++;
  if (kind === "amulet") { g.amulet++; s.charmLeft = Math.max(0, mapAmuletsLeft(s) - 1); s.charm = s.charmLeft > 0; }
  if (versus) {
    const left = mapAmuletsLeft(s), doomed = ([0, 1] as Team[]).find(x => debt(s.got[x]) > left);
    if (doomed !== undefined) return end(s, other(doomed), "doomed");
    if (g.gold >= 4) return debt(g) ? end(s, other(to), "cursed-fourth") : end(s, to, "fourth");
  } else {
    if (kind === "water") { const n = Math.max(0, Math.min(s.stock, s.cap - s.water)); s.water += n; s.stock -= n; step.water = n; }
    if (kind === "trap") { s.cap--; if (s.water) { s.water--; s.stock++; step.water = -1; } }
    if (g.curse > 1) return end(s, null, "curse2");
    if (kind === "exit") return debt(g) ? end(s, null, "cursed-exit") : g.gold ? end(s, 0, "escape") : end(s, null, "empty-exit");
    if (!s.water) return end(s, null, "dry");
  }
  s.leads[t] = after(s, t, seat); if (versus) s.turn = other(t); s.phase = "write";
}

/** 向导一直不在：同队的探险者接过地图。交出地图的人已经知道答案，之后只能看。 */
export function replaceNav(s: State, seat: number) {
  const t = s.teams[seat]; if (s.phase === "over" || s.knows[seat]) no("现在不能接手地图");
  if (party(s, t).length < 2) no("接手之后就没人选位置了，只能重新开一局");
  s.navs[t] = seat; s.knows[seat] = true; delete s.marks[seat]; s.objection = null; if (s.leads[t] === seat) s.leads[t] = after(s, t, seat);
}
/** 拍板的人一直不在：换下一个。 */
export function passLead(s: State) { if (s.phase === "place") s.leads[s.turn] = after(s, s.turn, s.leads[s.turn]); }
export function quit(s: State) { if (s.phase !== "over") { s.clue = null; end(s, null, "quit"); } }

export function viewFor(s: State, seat: number): View {
  const over = s.phase === "over", map = over || !!s.knows[seat];
  return { ...structuredClone(s), cells: s.cells.map((k, i) => map || s.words[i] !== null ? k : null), map };
}
/** 合作的成绩。 */
export const RANK = ["空手而归", "总算出来了", "收获不错", "满载而归", "传奇探险"];
