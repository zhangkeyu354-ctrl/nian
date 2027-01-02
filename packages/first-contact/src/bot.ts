import { CELLS, COLORS, ITEMS, WORDS } from "./data.ts";
import type { Move, Sign, View } from "./engine.ts";
/** 电脑记着自己这次想学哪个词 */
export type Mind = { want: number | null; seen: number };
export const newMind = (): Mind => ({ want: null, seen: 0 });
const has = (v: Pick<View, "items">, cell: number, word: number) => ITEMS[v.items[cell]].words.includes(word);
const pick = <T>(a: readonly T[], rand: () => number): T => a[Math.floor(rand() * a.length)];
const wordOf = (v: View, glyph: number) => v.mine ? v.mine.flatMap((g, w) => g.includes(glyph) ? [w] : []) : [];
/** 看到回答就记笔记：自己问的直接信，别人问的从那几件东西里猜最像的 */
export function note(v: View, mind: Mind, rand: () => number): { mind: Mind; move: Move | null } {
  if (!v.mine || v.phase === "over" || v.phase === "tidy") return { mind, move: null };
  while (mind.seen < v.log.length) {
    const e = v.log[mind.seen], put = (word: number, glyph: number): Move | null => v.mine![word].includes(glyph) || v.mine![word].length ? null : { type: "NOTE", word, glyph, on: true };
    mind = { ...mind, seen: mind.seen + 1 };
    if (e.kind === "zero") { const old = v.mine[e.word].find(g => g !== e.glyph); if (old !== undefined) return { mind: { ...mind, seen: mind.seen - 1 }, move: { type: "NOTE", word: e.word, glyph: old, on: false } }; const m = put(e.word, e.glyph); if (m) return { mind, move: m }; }
    if (e.kind === "teach" && e.replies[0] && !e.replies[0].sign.not) {
      const g = e.replies[0].sign.glyph; if (wordOf(v, g).length) continue;
      let w = e.who === v.me ? mind.want : null; if (e.who === v.me) mind = { ...mind, want: null };
      if (w === null) { const best = WORDS.map((_, w) => ({ w, n: e.cells.filter(c => has(v, c, w)).length / e.cells.length - .3 * v.items.filter((_, c) => has(v, c, w)).length / CELLS })).filter(x => !v.mine![x.w].length).sort((a, b) => b.n - a.n); if (e.cells.length < 2 || !best[0] || best[0].n < .6 || rand() < .35) continue; w = best[0].w; }
      const m = put(w, g); if (m) return { mind, move: m };
    }
  }
  return { mind, move: null };
}
/** 外星人回答：哪个词最能说明这几件东西的共同点 */
function common(v: View, rand: () => number) {
  const mate = v.picks?.find(p => p); if (mate) return v.tongue!.indexOf(mate.glyph);
  const score = WORDS.map((_, w) => v.cells.filter(c => has(v, c, w)).length / Math.max(1, v.cells.length) - .5 * v.items.filter((_, c) => has(v, c, w)).length / CELLS + rand() * .05);
  return score.indexOf(Math.max(...score));
}
export function botMove(v: View, mind: Mind, rand: () => number): { mind: Mind; move: Move | null } {
  const free = Array.from({ length: CELLS }, (_, c) => c).filter(c => !v.taken[c]);
  switch (v.phase) {
    case "zero": return { mind, move: { type: "ASK", word: pick(WORDS.map((_, w) => w).filter(w => !v.mine![w].length && v.items.filter((_, c) => has(v, c, w)).length > 3), rand) ?? 0 } };
    case "teach": {
      const pool = v.rules.reuse ? v.items.map((_, c) => c) : free, [lo, hi] = v.rules.span === "2-4" ? [2, 4] : [1, 4];
      const words = WORDS.map((_, w) => ({ w, cells: pool.filter(c => has(v, c, w)) })).filter(x => !v.mine![x.w].length && x.cells.length >= 2), x = words.length ? pick(words, rand) : null;
      if (!x) return { mind, move: { type: "TEACH", cells: pool.slice(0, lo) } };
      return { mind: { ...mind, want: x.w }, move: { type: "TEACH", cells: [...x.cells].sort((a, b) => ITEMS[v.items[a]].words.length - ITEMS[v.items[b]].words.length).slice(0, Math.min(hi, 3)) } };
    }
    case "reply": return { mind, move: { type: "REPLY", word: common(v, rand) } };
    case "say": {
      const col = v.coop ? "g" : COLORS[v.turn], ok = free.filter(c => v.coop ? v.rules.coop === "five" ? v.goal![c] !== "K" : v.goal![c] === "G" : v.goal![c] === col.toUpperCase());
      // 先说教过的字
      const taught = new Set(v.log.flatMap(e => e.kind === "zero" ? [e.glyph] : e.kind === "teach" ? e.replies.map(r => r.sign.glyph) : [])), know = (w: number) => taught.has(v.tongue![w]);
      const plans = ok.map(c => { let left = free.filter(x => x !== c); const say: number[] = []; for (let k = 0; k < 3 && left.length; k++) { const w = [...ITEMS[v.items[c]].words].filter(w => !say.includes(w)).map(w => ({ w, n: left.filter(x => has(v, x, w)).length + (know(w) ? 0 : 7) })).sort((a, b) => a.n - b.n)[0]; if (!w) break; say.push(w.w); left = left.filter(x => has(v, x, w.w)); } return { c, say, n: left.length + say.filter(w => !know(w)).length * 3 + rand() }; }).sort((a, b) => a.n - b.n);
      return { mind, move: { type: "SAY", words: (plans[0]?.say.length ? plans[0].say : [0]).map(word => ({ word })), ...(plans[0] && { cell: plans[0].c }) } };
    }
    case "give": {
      const fit = (c: number, s: Sign) => { const w = wordOf(v, s.glyph); return !w.length ? 0 : (w.some(x => has(v, c, x)) ? 1 : -1) * (s.not ? -1 : 1); }, last = v.log.at(-1), bad = v.tries && last?.kind === "gift" ? last.gifts.map(g => g.cell) : [];
      const list = free.filter(c => !bad.includes(c)).map(c => ({ c, n: v.signs.reduce((a, s) => a + fit(c, s), 0) + rand() * .5 })).sort((a, b) => b.n - a.n);
      return { mind, move: list[0] ? { type: "GIVE", cell: list[0].c } : { type: "STOP" } };
    }
    case "tidy": { const w = v.mine!.findIndex(g => g.length > 1); return { mind, move: w >= 0 ? { type: "NOTE", word: w, glyph: v.mine![w][0], on: false } : { type: "READY" } }; }
    default: return { mind, move: null };
  }
}
