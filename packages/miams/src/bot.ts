import { arrange, canReroll, card, choices, crossesOf, feasible as fits, freeLeft, FRUITS, has, isArthur, nextCol, openRows, pinkGain, price, redTokens, SHEETS, units, ways, whyNot, worth, yellow, type Face, type Move, type Player, type State, type Unit } from "./engine.ts";

const BONUS = { s: 1, S: 3, r: 1.6, o: 1.4 };
/** 前期牌的价值高，快到 50 颗心时只看分数。 */
const early = (s: State, i: number) => Math.max(0, 1 - Math.max(...s.players.map(p => p.hearts)) / 46) * (i >= 0 ? 1 : 0);
const WORTH: Record<number, number> = { 1: 7, 2: 7, 3: 4, 4: 4, 5: 4, 6: 3, 7: 2, 8: 3, 9: 5, 10: 2, 11: 2, 12: 3, 13: 5, 14: 3, 15: 1, 16: 2, 17: 9, 18: 9, 19: 4, 20: 3, 21: 7, 22: 2, 23: 2, 24: 2, 25: 6, 26: 5, 27: 4, 28: 5, 29: 5, 30: 3, 31: 4, 32: 4, 33: 4, 34: 5, 35: 9, 36: 3, 37: 6, 38: 6, 39: 6, 40: 6, 41: 3, 42: 6 };
export function cardValue(s: State, i: number, id: number) {
  const p = s.players[i], c = card(id), k = early(s, i), own = (x: number) => p.cards.some(y => y.id === x), n = (t: string) => p.cards.filter(y => card(y.id).kind === t).length; let v = WORTH[id];
  if (c.kind !== "pink") v *= .25 + k * 1.1; else v = v * .6 + 1.2;
  if (id === 15) v += n("yellow") * 3 * k; if (id === 16) v += n("pink") * 1.5; if ((id === 4 && own(3)) || (id === 3 && (own(1) || own(4))) || (id === 24 && own(31))) v += 2.5 * k; if (c.kind === "yellow" && own(15)) v += 3 * k;
  return v;
}
/** 掷成这样，串最好的一串值多少。 */
function best(s: State, list: Unit[], p: Player): { v: number; rows: number[] } {
  const all = ways(list), many = has(p, 9); let top = { v: -1, rows: [] as number[] };
  const go = (rows: number[], from: number, options: typeof all) => {
    if (rows.length) {
      const got = worth(p, rows), base = got.reduce((a, x) => a + x.hearts + (x.bonus ? BONUS[x.bonus] * (has(p, 13) ? 2 : 1) : 0) + (x.col === 0 && !p.first && p.marks.filter(m => m[0]).length === 5 ? 3 : 0), 0);
      let y = 0; for (const w of options) { const [h, t] = yellow(p, w.counts); if (h + t > y) y = h + t; } if (base + y > top.v) top = { v: base + y, rows };
    }
    if (rows.length && !many || rows.length >= 4) return;
    for (let r = from; r < 6; r++) { const rest = options.filter(w => fits(w.counts, [...rows, r])); if (rest.length) go([...rows, r], r, rest); }
  };
  go([], 0, all); if (top.v < 0) { let y = 0; for (const w of all) { const [h, t] = yellow(p, w.counts); y = Math.max(y, h + t); } top.v = .8 + y; } return top;
}
const rollFace = (red?: boolean): Face => { const i = Math.floor(Math.random() * 6); return i < 5 ? FRUITS[i] : red ? "wild" : "cross"; };
/** 几种常见的留法里，挑平均最好的。 */
function reroll(s: State, seat: number, now: number, trials: number): number[] | null {
  const p = s.players[seat], sets = new Map<string, number[]>(), put = (keep: (f: Face, i: number) => boolean) => { const out = s.dice.filter((d, i) => !keep(d.face, i)).map(d => d.id); if (out.length) sets.set(out.join(), out); };
  put(f => f !== "cross"); put(f => f === "wild"); for (const a of FRUITS) { put(f => f === a || f === "wild"); for (const b of FRUITS) if (b > a) put(f => f === a || f === b || f === "wild"); }
  put((f, i) => f !== "cross" && s.dice.findIndex(d => d.face === f) === i);
  let top: number[] | null = null, high = now + .35; const tail = freeLeft(s) > 1 ? 1.12 : 1;
  for (const ids of sets.values()) { let sum = 0; for (let k = 0; k < trials; k++) { const dice = s.dice.map(d => ids.includes(d.id) ? { ...d, face: rollFace(d.red) } : d); sum += best(s, units({ ...s, dice }), p).v; } const v = sum / trials * tail; if (v > high) { high = v; top = ids; } }
  return top;
}
function crossMove(s: State, seat: number): Move {
  const p = s.players[seat], must = p.pend[0].row, rows = must === null ? openRows(p).filter(() => p.pend.some(x => x.row === null)) : [must]; let top: Move | null = null, high = -99;
  for (const row of rows) for (const col of has(p, 11) ? [0, 1, 2, 3, 4, 5].filter(c => !p.marks[row][c]) : [nextCol(p, row)]) {
    const cell = SHEETS[p.sheet][row].cells[col], next = SHEETS[p.sheet][row].cells[col + 1]?.hearts ?? SHEETS[p.sheet][row].repeat;
    // 划掉低分格等于把后面的高分格往前挪；便宜的行更容易串到
    let v = (cell.bonus ? BONUS[cell.bonus] : 0) + (next - cell.hearts) * [.5, .55, .5, .4, .35, .2][row]; if (col === 0 && !p.first) v += p.marks.filter(m => m[0]).length === 5 ? 3 : .5;
    if (v > high) { high = v; top = { type: "CROSS", row, col }; }
  }
  return top!;
}
/** 电脑走一步。trials 越大想得越细。 */
export function botMove(s: State, seat: number, trials = 14): Move | null {
  const p = s.players[seat]; if (s.phase === "over") return null; if (p.pend.length) return crossMove(s, seat); if (seat !== s.actor) return null; if (isArthur(s, seat)) return { type: "ARTHUR" };
  const pink = p.cards.filter(c => card(c.id).kind === "pink" && !whyNot(s, seat, c.id)).map(c => c.id);
  if (s.phase === "start") {
    for (const id of [25, 35, 34, 31, 30]) if (pink.includes(id)) return { type: "USE", card: id };
    if (pink.includes(36)) return { type: "USE", card: 36, pick: [...s.discard].sort((a, b) => WORTH[b] - WORTH[a])[0] };
    if (has(p, 7) && p.stars >= 7 && !redTokens(p)) return { type: "BUY_RED" };
    return { type: "ROLL", red: redTokens(p) > 0 };
  }
  if (s.phase === "roll") {
    if (pink.includes(33) && crossesOf(s) >= (s.last ? 1 : 2)) return { type: "USE", card: 33 };
    for (const id of [29, 32]) if (pink.includes(id)) return { type: "USE", card: id };
    if (pink.includes(28) && pinkGain(s, 28).n >= (s.last ? 3 : 6)) return { type: "USE", card: 28 };
    if (pink.includes(27) && pinkGain(s, 27).n >= (s.last ? 2 : 4)) return { type: "USE", card: 27 };
    if (pink.includes(26) && pinkGain(s, 26).n >= (s.last ? 2 : 6)) return { type: "USE", card: 26 };
    if (has(p, 6) && p.stars > 2 && crossesOf(s) >= 2) return { type: "STAR_REROLL" };
    const now = best(s, units(s), p);
    if (canReroll(s) && s.rolls < 8) { const ids = reroll(s, seat, now.v + (freeLeft(s) ? 0 : 1), trials); if (ids) return { type: "REROLL", dice: ids }; }
    if (now.rows.length) return { type: "SCORE", rows: now.rows, assign: arrange(s, now.rows)!.assign };
    const slot = [1, 2, 0].find(k => !p.caught[k]); return slot === undefined ? { type: "NOTHING" } : { type: "CATCH", slot };
  }
  if (s.phase === "finish" && !s.bought) {
    let top = -1, high = .4; for (let slot = 0; slot < 6; slot++) { const cost = price(s, seat, slot); if (cost === null || cost > p.stars) continue; const v = (slot === 5 ? 4.6 * (.3 + early(s, seat)) : cardValue(s, seat, s.market[slot]!)) - cost * 1.05; if (v > high) { high = v; top = slot; } }
    // 最后一轮星就是分，只拿能立刻回本的；这时买来的牌已经用不上了
    if (s.last) return { type: "DONE" }; return top < 0 ? { type: "DONE" } : { type: "BUY", slot: top };
  }
  return null;
}
/** 不管好坏，一定合法的一步，兜底用。 */
export function safeMove(s: State, seat: number): Move | null {
  const p = s.players[seat]; if (s.phase === "over") return null; if (p.pend.length) return crossMove(s, seat); if (seat !== s.actor) return null; if (isArthur(s, seat)) return { type: "ARTHUR" };
  if (s.phase === "start") return { type: "ROLL" };
  if (s.phase === "roll") { const r = choices(s); if (r.length) return { type: "SCORE", rows: [r[r.length - 1]] }; const slot = p.caught.indexOf(false); return slot < 0 ? { type: "NOTHING" } : { type: "CATCH", slot }; }
  return s.bought ? null : { type: "DONE" };
}
