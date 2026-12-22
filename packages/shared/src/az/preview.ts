/** 放之前先看一眼能得多少分。只算「照现在的样子」：后面几手谁也说不准。 */
import { range, sum } from "./common.ts";
import { JOKER, bonusOf, colOf, layCols, lineFull, lockAt, scoreAt, type BaseConfig, type BasePlayer } from "./base.ts";
import { DS, domeScore, layOptions, plateCells, type DuelPlayer } from "./duel.ts";
import { builtOf, goalMet, pavBonus, pavCost, runCells, type PavPlayer, type PavView, type Stars, type PavBoard } from "./pavilion.ts";
import { gColor, gPat, groupAt, groupsOf, roundScore, type GPlate, type GardenConfig, type GardenPlayer, type Spoke } from "./garden.ts";
import { WINDOW_POINTS, windowScore, type SinPlayer } from "./sintra.ts";

const copy = <T>(x: T[][]) => x.map(r => [...r]);
export interface Preview { r: number; c: number; pts: number; end: number }

/** 基础版：第 r 行装满以后会贴到墙上哪一格、得几分、再多拿多少终局奖励。上面已经装满的行会先贴，一起算进去；自由墙挑得分最高的一格 */
export function basePreview(s: { config: BaseConfig }, p: BasePlayer, r: number, color: number, joker = false): Preview | null {
  const wall = copy(p.wall), at = (row: number, line: BasePlayer["lines"][number]) => layCols(s, { ...p, wall, lines: p.lines.map((l, i) => i === row ? line : l) }, row);
  for (const i of range(r)) { const l = p.lines[i]; if (!lineFull(l, i)) continue; const cols = at(i, l); if (cols.length === 1) wall[i][cols[0]] = l.j ? JOKER : l.c!; }
  const l = p.lines[r], c0 = l.c ?? (color === JOKER ? null : color), tile = l.j || joker || c0 === null ? JOKER : c0, before = bonusOf(s.config, wall).pts;
  let best: Preview | null = null;
  for (const c of at(r, { c: c0, n: r + 1, j: 0 })) {
    const pts = scoreAt(wall, r, c).pts * (s.config.wall === "crystal" && lockAt("crystal", r, c) !== undefined ? 2 : 1);
    wall[r][c] = tile; const end = bonusOf(s.config, wall).pts - before; wall[r][c] = null;
    if (!best || pts + end > best.pts + best.end) best = { r, c, pts, end };
  }
  return best;
}
/** 基础版：每一横行、竖列、颜色离终局奖励还差几块 */
export const baseLeft = (config: BaseConfig, wall: (number | null)[][]) => ({
  rows: range(5).map(r => wall[r].filter(t => t === null).length), cols: range(5).map(c => wall.filter(row => row[c] === null).length),
  sets: range(5).map(k => 5 - (config.wall === "color" ? range(5).filter(r => wall[r][colOf(r, k)] === k).length : wall.flat().filter(t => t === k).length)),
});

/** 双人对决：第 r 行装满以后贴上穹顶得几分（围满三格带出来的特殊砖也算） */
export function duelPreview(p: DuelPlayer, r: number, color: number): Preview | null {
  const dome = copy(p.dome);
  const put = (row: number, c: number, t: number) => {
    dome[row][c] = t; let pts = domeScore(dome, row, c).pts;
    const slot = Math.floor(row / 2) * 3 + Math.floor(c / 2), pl = p.plates[slot]!, y = Math.floor(slot / 3) * 2, x = slot % 3 * 2, sp = plateCells(pl.id, pl.rot).indexOf(DS);
    if (sp >= 0 && range(4).every(i => i === sp || dome[y + (i >> 1)][x + (i & 1)] !== null)) { dome[y + (sp >> 1)][x + (sp & 1)] = DS; pts += y + (sp >> 1) + 1; }
    return pts;
  };
  for (const i of range(r)) { const l = p.lines[i]; if (l.c === null || l.n <= i) continue; const cols = layOptions({ ...p, dome }, i, l.c); if (cols.length === 1) put(i, cols[0], l.c); }
  let best: Preview | null = null;
  for (const c of layOptions({ ...p, dome }, r, color)) { const keep = copy(dome), pts = put(r, c, color); keep.forEach((row, i) => { dome[i] = row; }); if (!best || pts > best.pts) best = { r, c, pts, end: 0 }; }
  return best;
}

/** 彩绘玻璃：这扇窗现在装满能得几分；extra 是这一手要放进去的玻璃 */
export function sinPreview(p: SinPlayer, col: number, bonus: number, extra: number[] = []) {
  return sum(windowScore(p, col).map(c => WINDOW_POINTS[c])) + [...p.windows[col].fill, ...extra].filter(t => t === bonus).length;
}

/** 夏日行宫：贴这一格得几分、能拿几块补给、多拿多少终局奖励 */
export function pavPreview(v: Pick<PavView, "config" | "goals" | "supply">, p: PavPlayer, star: number, cell: number, color: number) {
  const b = v.config.board, stars: Stars = copy(p.stars), old = builtOf(b, p.stars).length, gain = (st: Stars) => sum(builtOf(b, st).map(x => x.gain));
  stars[star][cell] = color;
  const pts = runCells(stars[star], cell).length, after = { ...p, stars, score: p.score + pts };
  const picks = (builtOf(b, stars).length > old ? gain(stars) - gain(p.stars) : 0) + v.goals.filter(g => goalMet(b, after, g)).length;
  return { pts, picks: Math.min(picks, v.supply.filter(t => t !== null).length), end: sum(pavBonus(b, stars).map(x => x.pts)) - sum(pavBonus(b, p.stars).map(x => x.pts)) };
}
/** 夏日行宫：盖满某个数字还差几格 */
export const numberLeft = (b: PavBoard, stars: Stars, n: number) => sum(stars.map((st, s) => st.filter((t, c) => t === null && pavCost(b, s, c) === n).length));

/** 女王花园：放在这一格，本轮多得几分、终局多得几分，会连成几块 */
export function gardenPreview(p: GardenPlayer, cell: string, h: number, wheel: GardenConfig["wheel"], spokes: Spoke[], plate?: { slot: number; at: GPlate }) {
  const cells = { ...p.cells, [cell]: h }, plates = plate ? p.plates.map((x, i) => i === plate.slot ? plate.at : x) : p.plates, end = (c: Record<string, number>) => sum(groupsOf(c, wheel).map(g => g.pts + g.bonus));
  return { round: roundScore({ cells, plates }, spokes).total - roundScore(p, spokes).total, end: end(cells) - end(p.cells), run: Math.max(groupAt(cells, cell, gColor).length, groupAt(cells, cell, gPat).length) };
}
