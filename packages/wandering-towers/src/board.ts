import { CAP, MAGIC, SHIELD_GROUND, shieldTower } from "./data.ts";
/** s 是第几格，l 是脚下有几层塔。l 等于这格的塔数就是在最上面，看得见 */
export interface At { s: number; l: number }
export interface Board {
  n: number; towers: number[][]; /** "in" 在城里；null 是被压住、看的人不知道在哪 */ wiz: (At | "in" | null)[]; own: number[];
  keep: number; shut: boolean; hag: At | null | "hid"; raven: number | null; /** 喷泉格 */ springs: number[]; /** 盖了蛛网的格 */ webs: number[]; /** 翻成黑面的网 */ black: number[];
}
export const wrap = (b: Board, s: number) => (s % b.n + b.n) % b.n;
export const top = (b: Board, s: number) => b.towers[s].length;
export const isAt = (x: unknown): x is At => !!x && typeof x === "object";
export const seen = (b: Board, w: number) => { const p = b.wiz[w]; return isAt(p) && p.l === top(b, p.s) ? p : null; };
/** 这格最上面站着谁 */
export const on = (b: Board, s: number) => b.wiz.flatMap((_, w) => seen(b, w)?.s === s ? [w] : []);
export const hagUp = (b: Board) => isAt(b.hag) && b.hag.l === top(b, b.hag.s) ? b.hag.s : null;
export const wet = (b: Board, s: number) => b.springs.includes(s) && !b.webs.includes(s);
export const magicTop = (b: Board, s: number) => b.towers[s].at(-1) === MAGIC;
/** 十六格加两眼喷泉时，原来的格子排到第几 */
export const shift = (i: number, water: boolean) => water ? i + (i >= 4 ? 1 : 0) + (i >= 12 ? 1 : 0) : i;
export const hasShield = (b: Board, s: number) => { const t = b.towers[s].at(-1); return t === undefined ? SHIELD_GROUND.some(g => shift(g, b.n === 18) === s) : shieldTower(t); };

export interface Trip { /** 一路经过的格 */ path: number[]; to: number; enter: boolean; /** 撞上的网 */ web: number | null }
/** 从 s 走 n 步会走到哪。撞网照走过的步数再走；precise 是改走几步。stop 判断落点能不能停 */
function walk(b: Board, s: number, n: number, precise = 0): { path: number[]; to: number; web: number | null } | null {
  const d = Math.sign(n), path: number[] = []; let at = s, left = Math.abs(n), web: number | null = null;
  for (let k = 0; k < 12; k++) {
    while (left--) { at = wrap(b, at + d); path.push(at); }
    if (!b.webs.includes(at)) return { path, to: at, web }; web ??= at;
    if (b.black.includes(at)) { at = wrap(b, at - 1); path.push(at); return b.webs.includes(at) ? null : { path, to: at, web }; }
    left = k === 0 && precise ? precise : Math.abs(n);
  }
  return null;
}
export function wizTrip(b: Board, w: number, n: number, precise = 0): Trip | null {
  const p = seen(b, w); if (!p || !n) return null; const r = walk(b, p.s, n, precise); if (!r) return null;
  if (r.to === b.keep) return b.shut ? null : { ...r, enter: true };
  return r.to !== p.s && on(b, r.to).length >= CAP || r.to === p.s ? null : { ...r, enter: false };
}
/** 从第 c 层起（0 是最底下）连上面的一起走 */
export function towTrip(b: Board, s: number, c: number, n: number, precise = 0): Trip | null {
  if (!Number.isInteger(s) || !b.towers[s] || !Number.isInteger(c) || c < 0 || c >= top(b, s) || !n) return null;
  const r = walk(b, s, n, precise); if (!r || r.to === s || r.to === b.keep || wet(b, r.to) || magicTop(b, r.to)) return null; return { ...r, enter: false };
}
/** 城堡不能落在喷泉、蛛网、魔法塔、女巫和渡鸦上 */
const keepFits = (b: Board, s: number) => !on(b, s).length && !b.springs.includes(s) && !magicTop(b, s) && hagUp(b) !== s && b.raven !== s;
export function keepSpot(b: Board, dir: 1 | -1, shield: boolean): number | null { for (let i = 1; i < b.n; i++) { const s = wrap(b, b.keep + dir * i); if (keepFits(b, s) && (!shield || hasShield(b, s))) return s; } return null; }
/** 女巫、渡鸦的走法：要停在城堡就再走一步 */
export function critter(b: Board, s: number, n: number, precise = 0): { path: number[]; to: number; web: number | null } {
  let k = n, r = walk(b, s, k, precise); if (r && r.to === b.keep) { const last = r; k++; r = walk(b, s, k, precise); if (!r || r.to === b.keep) { const to = wrap(b, last.to + 1); r = { path: [...last.path, to], to, web: last.web }; } }
  return r ?? { path: [], to: s, web: null };
}
/** 把第 c 层起的塔搬到 to。返回压住了谁、露出了谁 */
export function haul(b: Board, s: number, c: number, to: number) {
  const k = top(b, to), cov = on(b, to), hagCov = hagUp(b) === to, seg = b.towers[s].splice(c), move = (p: At) => { if (p.s === s && p.l > c) { p.s = to; p.l += k - c; } };
  for (const p of b.wiz) if (isAt(p)) move(p); if (isAt(b.hag)) move(b.hag); b.towers[to].push(...seg); if (b.keep === s && seg.length) b.keep = to;
  let bird: null | boolean = null; if (b.raven === s) b.raven = to; else if (b.raven === to) bird = true;
  return { cov, hagCov, rev: on(b, s), hagRev: hagUp(b) === s, bird: !!bird, ids: seg };
}
export function swapTops(b: Board, a: number, z: number) {
  const la = top(b, a), lz = top(b, z), lift = (s: number, l: number) => [...b.wiz.filter((p): p is At => isAt(p) && p.s === s && p.l === l), ...isAt(b.hag) && b.hag.s === s && b.hag.l === l ? [b.hag] : []], A = lift(a, la), Z = lift(z, lz), x = b.towers[a].pop()!, y = b.towers[z].pop()!;
  b.towers[a].push(y); b.towers[z].push(x); for (const p of A) { p.s = z; p.l = lz; } for (const p of Z) { p.s = a; p.l = la; }
  if (b.keep === a) b.keep = z; else if (b.keep === z) b.keep = a; if (b.raven === a) b.raven = z; else if (b.raven === z) b.raven = a;
}
