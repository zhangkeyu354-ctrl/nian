import { allPlays, apply, boardsLeft, campRows, canAct, combos, curses, fieldOf, fieldWhy, firstOk, giveWhy, has, isWild, naked, openRecipes, ownCard, canMake, catTakes, discUses, drawCount, freePlays, gemReady, keepWhy, maxCraft, plays, puzzle, riverMatch, shuffle, silently, slots, targets, twice, waiting, RIVERS, type RiverRecipe, type Card, type Eid, type Move, type Recipe, type Rng, type Stage, type State } from "./engine.ts";

/** 电脑玩家：只看自己的手牌和桌上公开的东西，把每种走法试一步，挑局面最好的。权重是让它自己打几万局调出来的。 */
export const BASE = { star: 55.8, key: 143.1, awake: 43.9, heart: 5.34, curseA: 4.47, curseB: 50.6, curseC: 21.3, curseD: 8.45, line: 1.33, river2: 0.31, river1: 3.28, bonus: 35.9, dry: 17.8, dryNear: 46.8, abil: 12.4, done2: 49.0, done1: 7.51, skull: 8.04, ready: 10.6, short: 27.5, tight: 5.62, open: 7.57, closed: 18.2, poor: 115.7, poorScale: 1.83, cards: 1.04, last: 73.3, rare: 30.6, power: 6.1, starCard: 7.28, fit: 3.8, fit2: 0.68, same: 5.71, varied: 0.31, mark: 3.01, help: 4.51, give: 23.4, puzzle: 25.6, damage: 15.7, task: 52.7, own: 25.2, board: 33.3, brew: 9.33, plan: 0 };
/** 每一章的打法不一样，单独调过的权重 */
export const BY: Partial<Record<Stage, Partial<typeof BASE>>> = {
  A: { star: 107, key: 178, awake: 45.8, heart: 3.32, curseA: 5.14, curseB: 31.7, curseD: 10.5, line: 1.76, river1: 3.29, bonus: 31.9, dryNear: 39.3, done2: 63.7, done1: 8.18, skull: 14.1, ready: 20.9, short: 29.9, tight: 7.48, open: 8.59, closed: 13.2, poorScale: 2.3, cards: 0.67, power: 12.8, starCard: 16, fit: 3.03, fit2: 0.615, mark: 3.99, help: 10.8, give: 65.8, puzzle: 29.5, damage: 20.6, task: 111, own: 32.6, board: 96 },
  B: { star: 90.1, key: 91.5, awake: 56.7, heart: 1.66, curseA: 6.55, curseB: 49.7, curseC: 56.2, curseD: 4.33, line: 1.22, river2: 0.337, bonus: 24.6, dry: 20, dryNear: 40.2, abil: 18.2, done2: 98.3, done1: 3, skull: 10.7, ready: 23.3, short: 42.7, tight: 5.81, open: 1.59, closed: 21.9, poor: 175, poorScale: 2.12, cards: 1.14, last: 130, power: 4.82, fit: 2.47, fit2: 0.72, varied: 0.494, mark: 10.2, help: 5.36, give: 38.8, puzzle: 35.5, task: 39.8, own: 25.3, brew: 17.3 },
  C: { star: 119, key: 174, awake: 18.5, heart: 3.15, curseA: 5.52, curseB: 82.6, curseC: 16.6, curseD: 3.09, line: 1.79, river2: 0.367, river1: 2.73, bonus: 43.9, dryNear: 118, abil: 15.6, done2: 34.9, done1: 5.22, skull: 1.4, ready: 10.8, short: 6.51, tight: 12.2, open: 8.39, poor: 267, poorScale: 1.4, cards: 1.19, last: 224, rare: 17.3, power: 10.5, starCard: 5.47, fit: 1.48, fit2: 0.327, same: 2.2, mark: 2.12, help: 7.16, give: 17.2, puzzle: 63.9, damage: 16.7, task: 21.3, own: 6.94, board: 11.1, brew: 16.3 },
  D: { key: 316, heart: 5.36, curseA: 4.44, curseB: 43.6, curseC: 27.4, curseD: 7.88, line: 1.22, river2: 0.402, river1: 3.4, bonus: 45.4, dry: 15.7, abil: 10.3, skull: 6.57, tight: 6.74, open: 3.28, closed: 20.8, cards: 0.926, last: 96.9, power: 6.13, fit: 7.99, fit2: 0.801, varied: 0.189, mark: 1.95, give: 38.9, puzzle: 33.7, damage: 16.7, task: 67.8, own: 23.3, brew: 4.94 },
  E: { star: 56.5, key: 183, awake: 38.8, heart: 6.15, curseA: 5.27, curseB: 25.5, curseC: 20.2, river2: 0.354, dryNear: 63.1, done2: 72.1, done1: 6.69, ready: 7.64, tight: 10, open: 5.03, closed: 15.4, poor: 120, poorScale: 1.76, last: 74.6, rare: 22.8, fit: 2.85, fit2: 0.895, same: 5.16, help: 5.3, give: 19.5, puzzle: 30.8, damage: 11.4, task: 30.9, own: 21.5, board: 33.2, brew: 5.43 },
  F: { star: 194, key: 60.4, awake: 97.7, heart: 2.85, curseA: 80.3, curseB: 30.5, curseC: 35.7, curseD: 14.6, line: 1.66, river2: 0.556, river1: 3.67, bonus: 82, dry: 8.45, dryNear: 72.7, abil: 19.2, done2: 9.01, done1: 19.5, skull: 28.1, ready: 33.6, short: 30.7, tight: 18.3, open: 8.13, closed: 6.88, poor: 211, poorScale: 1.88, cards: 1.63, last: 66.1, rare: 34.8, power: 16.3, starCard: 9.54, fit: 2.17, fit2: 0.271, same: 2.73, varied: 0.671, mark: 1.41, help: 6.6, give: 35.6, puzzle: 138, damage: 151, task: 236, own: 63.3, board: 73.5, brew: 14.9, plan: 0.155 },
  P: { star: 114, key: 102, awake: 74.2, heart: 3.81, curseA: 4.86, curseB: 33.7, curseC: 9.39, curseD: 13.7, line: 0.769, river2: 0.76, river1: 2.3, bonus: 32.4, dry: 36.4, dryNear: 44.5, abil: 52.7, done2: 41.2, done1: 6.89, skull: 13.3, ready: 12.2, short: 18.1, open: 3.16, closed: 17.4, poor: 364, poorScale: 1.55, cards: 2.32, last: 111, rare: 4.39, power: 6.18, starCard: 21.9, fit: 5.26, fit2: 0.243, same: 2.97, varied: 0.768, mark: 3.64, help: 4.73, give: 24.4, puzzle: 25, task: 60, own: 15.6, board: 26.4, brew: 12.4 },
};
export const W = { ...BASE }; let using: Stage | null = null;
const tune = (st: Stage) => { if (st !== using) { Object.assign(W, BASE, BY[st]); using = st; } };
/** 调权重的脚本改完 BY 以后叫一下 */
export const retune = () => { using = null; };
/** 这一行后面还好不好放 */
function flow(s: State, r: number): number {
  const row = s.rows[r]; if (row.closed) return W.closed; const len = slots(s, r), need = len - row.cells.length, f = row.camp >= 0 ? "CAMP" : fieldOf(row), done = row.cells.length / len, open = row.cells.filter(naked).length;
  let v = W.done2 * done * done + W.done1 * done - open * W.skull; if (!need) return v + (open ? 0 : W.ready);
  let n: number | undefined, back = 0; for (let i = row.cells.length - 1; i >= 0; i--) { const c = row.cells[i]; if (naked(c)) continue; if (isWild(c)) { back++; continue; } n = c.card!.n; break; }
  if (f === "MOUNTAIN" || f === "CASTLE" || f === "CAVE") { const room = f === "CAVE" ? (n ?? 10) - 1 - back : 9 - (n ?? 0) - back; if (room < need) v -= W.short * (need - room); v -= Math.max(0, 9 / len - room / need) * W.tight; }
  return v;
}
const SAMPLE: Card[] = (["R", "B", "G", "Y"] as const).flatMap(c => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ id: -1, k: "n" as const, c, n, o: "x" })));
const open4 = (s: State, seat: number, r: number) => { const cur = curses(s, seat); let k = 0; for (const c of SAMPLE) if (!fieldWhy(s, seat, c, r, { cur })) k++; return k / 36; };
const weigh = (e: Eid) => { const f = e[0]; return f === "D" ? -W.curseD * (e === "D1" || e === "D3" ? 1 : .4) : f === "A" ? W.curseA : f === "C" ? W.curseC : f === "B" ? W.curseB * (e === "B1" || e === "B2" ? 1 : .6) : 0; };
function puzzleValue(s: State): number {
  if (s.level > 3) return 0; const one = (side: number) => {
    const p = puzzle(s, side); let best = 0; const w = p[0].length, total = p.join("").replace(/\./g, "").length;
    for (let y = 0; y + p.length <= 3; y++) for (let x = 0; x + w <= 7; x++) {
      let hit = 0, ok = true; for (let r = 0; r < p.length && ok; r++) for (let c = 0; c < w; c++) { const ch = p[r][c]; if (ch === ".") continue; const row = s.rows[y + r], cell = row.cells[x + c]; if (!cell || naked(cell)) { if (row.closed || x + c >= slots(s, y + r)) { ok = false; break; } hit -= .06 * Math.max(0, x + c - row.cells.length); continue; } if (isWild(cell) ? s.cfg.level !== "plus" : has(cell.card!.c, ch as "R")) hit++; else { ok = false; break; } }
      if (ok) best = Math.max(best, hit / total);
    }
    return best * best;
  };
  const a = one(0), b = one(1); return s.cfg.level === "plus" ? (a + b) * W.puzzle * .65 : Math.max(a, b) * W.puzzle + Math.min(a, b) * 6;
}
export function value(s: State, me: number): number {
  tune(s.cfg.stage);
  if (s.result) return s.result.win ? 1e6 : -1e6;
  const st = s.cfg.stage, count = s.seats.length; let v = s.stars.length * (st === "A" ? W.star : st === "E" && s.cfg.level === "plus" ? 10 : W.star * .55) + s.keys.length * W.key + s.hearts * W.heart;
  v += (s.awake.length + (s.town ? 1 : 0)) * W.awake; for (const a of s.awake) if (!a.jewel) v -= weigh(a.e) * (a.own ? .4 : 1); if (s.town && !s.town.jewel) v -= weigh(s.town.e);
  const line = s.awake.filter(a => !a.own); if (st !== "P") for (const i of [0, 3]) { const k = line.slice(i, i + 3).filter(a => a.jewel).length; v += k * k * W.line; }
  const river = s.river.length - (s.keyRare === null ? 0 : 1), left = s.bonus.length; v -= river * river * W.river2 + river * W.river1; v += left * W.bonus; if (!left && !s.dragon) v -= W.dry + river * river / 16 * W.dryNear;
  if (st === "A") v += s.abil * W.abil;
  let near = 0; const nextUp = (me + 1) % count; for (let r = 0; r < 3; r++) { v += flow(s, r) * (r === 0 && st === "B" ? 1.35 : 1); if (naked4(s, r)) { const o = open4(s, nextUp, r); v += o * W.open; if (slots(s, r) - s.rows[r].cells.length <= 1) near += o; } }
  // 牌快用完的人，越早轮到越急
  const p = s.seats[me]; for (let d = 0; d < count; d++) { const q = s.seats[(me + d) % count], k = q.hand.length + q.deck.length; v -= W.poor * Math.exp(-k / W.poorScale); if (d && near) v += W.last * near * Math.exp(-k / W.poorScale) / d; v += Math.min(k, 14) * W.cards; if (d && !q.hand.length) v -= d === 1 ? 200 : 40; }
  let fit = 0; const nums = new Map<number, number>(), cols = new Set<string>(); for (const c of p.hand) { if (c.id < 0) continue; if (c.k === "r") { v += W.rare; continue; } if (c.k === "a") { v += c.a![0] === "A" ? W.starCard : W.power; continue; } if (c.k === "s") { v -= 2; continue; } if (c.k === "w") { v += 6; continue; } if (s.rows.some((_, r) => !fieldWhy(s, me, c, r))) fit++; nums.set(c.n!, (nums.get(c.n!) ?? 0) + 1); cols.add(c.c!); }
  v += fit ? W.fit + Math.min(fit - 1, 2) * W.fit2 : 0; if (targets(s).length) { for (const k of nums.values()) if (k > 1) v += (k - 1) * W.same; v += cols.size * W.varied; }
  for (const q of s.seats) if (q !== p) for (const m of q.marks) if (m && m[0] === "f") { const r = Number(m[1]), i = Number(m[3]), at = s.rows[r].cells.length; if (i === at && !s.rows[r].closed) v += W.help; }
  if (st === "C") v += puzzleValue(s); if (st === "D") { v += (20 - s.hp) * W.damage; for (const r of s.rows) for (const c of r.cells) if (naked(c)) v -= c.card!.k === "w" ? 1 : 3; }
  if (st === "E") { v += Object.values(s.keyc).reduce((a, b) => a + b!, 0) * W.task; if (s.stars.length >= (s.cfg.level === "plus" ? 2 : 1) && s.stars.length < 4 && ownCard(s, me)) v += W.own; if (p.tasks.some(t => t.k === "rare" && !t.done) && p.hand.some(c => c.k === "r")) v += 10; }
  if (s.tale) v += s.used.length * 40 + s.awake.filter(a => a.jewel).length * 14 + s.tale.golems.reduce((a, g) => a + g.kept.length, 0) * 26 + s.seats.reduce((a, q) => a + q.discs, 0) * 12;
  if (st === "F" && W.plan) {
    const done = ["any3", "trio", "r159"].filter(r => s.used.includes(r as Recipe)).length, discs = Object.keys(s.discsOn).length; let top = 0, all = 0;
    for (const k of Object.keys(RIVERS) as RiverRecipe[]) { if (s.used.includes(k)) continue; const m = riverMatch(s.river, k), need = RIVERS[k].need.length; if (!m || need - m > 5 - s.river.length) continue; const g = RIVERS[k].gain, x = (g === "key" ? W.key : g === "star" ? W.star : g === "disc" ? W.board * 1.4 : W.awake) * (m / need) ** 2; top = Math.max(top, x); all += x; }
    v += W.plan * (top * .75 + all * .1 + W.key * .6 * ((done / 3) ** 2 + (discs / 4) ** 2 + (Math.min(4, s.stars.length) / 4) ** 2));
  }
  if (st === "F") v += Object.keys(s.discsOn).length * W.board + s.used.length * W.brew + (p.hand.some(c => c.k === "s") && s.keyRare === null ? -4 : 0);
  return v;
}
const naked4 = (s: State, r: number) => s.rows[r].cells.length < slots(s, r) || s.rows[r].cells.some(naked);
/** 全部值得考虑的走法 */
export function options(s: State, seat: number): Move[] {
  if (s.step === "ask") return answers(s, seat); if (s.step === "first") return [{ type: "FIRST" }]; const p = s.seats[seat];
  if (s.step === "second") { const l: Move[] = allPlays(s, seat); if (twice(s, seat) !== "must") l.push({ type: "STOP" }); return l.length ? l : [{ type: "STOP" }]; }
  if (s.step === "after") return [{ type: "STOP" }, ...discMoves(s, seat)];
  const out: Move[] = twice(s, seat) === "must" ? firstOk(s, seat) : allPlays(s, seat), all = targets(s);
  for (const c of p.hand) {
    if (c.k === "a") {
      if (c.a === "C2" && p.perk !== "sealed") s.rows.forEach((r, row) => r.cells.forEach((x, i) => { if (!x.camp && x.card) out.push({ type: "ABILITY", card: c.id, row, i }); }));
      else if (c.a === "B3") { const l = s.recipes.filter(r => r !== "r159" && !s.used.includes(r)); const best = ["trio", "same3", "diff3", "v2", "v3", "v4", "v1", "any3", "pair", "one", "any2"].find(r => l.includes(r as Recipe)) as Recipe | undefined; if (best) for (const t of all) out.push({ type: "ABILITY", card: c.id, recipe: best, target: t }); if (!best || !all.length) out.push({ type: "ABILITY", card: c.id }); }
      else if (c.a === "KJ") { if (!s.used.includes("trio") && all.length) for (const t of all) out.push({ type: "ABILITY", card: c.id, target: t }); else out.push({ type: "ABILITY", card: c.id }); }
      else if (c.a === "C1") { const x = s.discard.find(y => y.k === "r"); out.push({ type: "ABILITY", card: c.id, ...(x ? { cards: [x.id] } : {}) }); }
      else if (c.a === "C3") { const l = s.river.filter(x => x.id !== s.keyRare), k = Math.min(2, l.length); for (const o of combos(l, 2)) if (o.length === k) out.push({ type: "ABILITY", card: c.id, cards: o.map(x => x.id) }); if (!k) out.push({ type: "ABILITY", card: c.id, cards: [] }); }
      else out.push({ type: "ABILITY", card: c.id });
    }
    if (!giveWhy(s, seat, c) && (c.k !== "a" || out.length < 2)) s.seats.forEach((_, i) => { if (i !== seat) out.push({ type: "GIVE", card: c.id, to: i }); });
  }
  if (s.tale) { for (const c of p.hand) if (!keepWhy(s.tale, seat, c)) out.push({ type: "STORE", card: c.id }); for (const from of gemReady(s, seat)) for (const target of all) out.push({ type: "GEM", from, target }); if (!out.length || p.hand.length < 2 || !p.hand.some(c => plays(s, seat, c).length)) out.push(...discMoves(s, seat)); }
  const rec = openRecipes(s); if (rec.length) for (const l of combos(p.hand.filter(c => c.k !== "s" && c.k !== "w"), maxCraft(s, seat))) for (const r of rec) if (canMake(s, seat, r, l)) for (const t of catTakes(s) ? ["A1" as Eid] : targets(s, r)) out.push({ type: "JEWEL", cards: l.map(c => c.id), recipe: r, target: t });
  return out;
}
/** 故事模式里几种简单的圆片用法，模拟和验收用 */
function discMoves(s: State, seat: number): Move[] {
  const out: Move[] = [], p = s.seats[seat]; for (const u of discUses(s, seat)) {
    if (u === "draw") { const own = Math.min(seat === 2 ? 0 : p.deck.length, drawCount(s, seat)); out.push({ type: "DISC", use: u, from: Array.from({ length: drawCount(s, seat) }, (_, i) => i < own ? "own" : "rand") }); }
    if (u === "free") for (const c of p.hand) for (const x of freePlays(s, seat, c)) out.push({ type: "DISC", use: u, cards: [c.id], ...x });
    if (u === "give") for (const c of p.hand) s.seats.forEach((_, to) => { if (to !== seat) out.push({ type: "DISC", use: u, cards: [c.id], to }); });
  } return out;
}
function answers(s: State, seat: number): Move[] {
  const a = s.ask!; switch (a.k) {
    case "revive": return s.rows[a.row].sleep.flatMap(e => [{ type: "ANSWER", e } as Move, ...(boardsLeft(s, seat) ? [{ type: "ANSWER", e, own: true } as Move] : [])]);
    case "camp": return campRows(s).map(row => ({ type: "ANSWER", row })); case "star": return s.stock.map(c => ({ type: "ANSWER", card: c.id })); case "take": case "kappa": return s.bonus.map(c => ({ type: "ANSWER", card: c.id }));
    case "mummy": return s.seats.flatMap((p, i) => p.deck.length ? [{ type: "ANSWER", from: i } as Move] : []); case "river": return a.opts.map(recipe => ({ type: "ANSWER", recipe })); case "jewel": return targets(s).map(e => ({ type: "ANSWER", e }));
    case "disc": return (["R", "B", "G", "Y"] as const).filter(c => !s.discsOn[c]).map(c => ({ type: "ANSWER", c })); case "bonus": return s.bonuses.filter(b => b !== "boards").map(b => ({ type: "ANSWER", b })); case "task": return s.tasks.map(t => ({ type: "ANSWER", task: t.id }));
  }
}
/** 牌本身不会变，只复制装牌的格子，比整个深拷贝快得多 */
export function copy(s: State): State {
  return { ...s, ...(s.tale ? { tale: structuredClone(s.tale), gems: s.gems!.slice() } : {}), seats: s.seats.map(p => ({ ...p, hand: p.hand.slice(), deck: p.deck.slice(), tasks: p.tasks.map(t => ({ ...t })), marks: p.marks.slice() })), rows: s.rows.map(r => ({ ...r, cells: r.cells.map(c => ({ ...c, under: c.under.slice() })), sleep: r.sleep.slice(), fields: r.fields.slice() })), decks: { ...s.decks }, awake: s.awake.map(a => ({ ...a })), town: s.town && { ...s.town }, river: s.river.slice(), bonus: s.bonus.slice(), discard: s.discard.slice(), used: s.used.slice(), stars: s.stars.slice(), left: s.left.slice(), keys: s.keys.slice(), stock: s.stock.slice(), gk: s.gk && s.gk.slice(), keyc: { ...s.keyc }, tasks: s.tasks.slice(), random: s.random.slice(), discsOn: { ...s.discsOn }, boards: s.boards.slice(), bonuses: s.bonuses.slice(), todo: s.todo.slice(), touched: s.touched.slice(), shown: s.shown.slice(), stats: { ...s.stats } };
}
/** 牌库和别人的手牌电脑看不见：复制一份，把看不见的都换成记号 */
function blind(s: State, seat: number): State {
  const hide = (c: Card): Card => ({ id: -c.id, k: "n", c: c.o.length === 1 && "RBGY".includes(c.o) ? c.o as "R" : "P", n: 5, o: c.o });
  const seen = new Set(s.shown); return { ...copy(s), seats: s.seats.map((p, i) => ({ ...p, tasks: p.tasks.map(t => ({ ...t })), marks: [...p.marks], hand: i === seat ? [...p.hand] : p.hand.map(c => seen.has(c.id) ? c : hide(c)), deck: p.deck.map(hide) })), decks: Object.fromEntries(Object.entries(s.decks).map(([e, l]) => [e, l!.map(hide)])), random: s.random.map(hide) };
}
const zero: Rng = () => 0;
export interface Scored { move: Move; score: number }
/** 每种走法试一步打个分，从好到坏排 */
export function rank(s: State, seat: number, known = false): Scored[] {
  tune(s.cfg.stage); let l = options(s, seat); if (l.length <= 1) return l.map(move => ({ move, score: 0 }));
  // 送牌不花爱心时，绕着桌子送了两圈还没人放牌，就不能再送了
  if ((s.gifts ?? 0) >= s.seats.length * 2 && l.some(m => m.type !== "GIVE")) l = l.filter(m => m.type !== "GIVE");
  return silently(() => {
    const base = known ? s : blind(s, seat), out: Scored[] = [], others = new Set(s.seats.flatMap((p, i) => i === seat ? [] : p.marks.filter(Boolean) as string[]));
    for (const m of l) {
      const t = copy(base); let score: number;
      try {
        apply(t, seat, m, zero);
        // 出完一步引出的选择，先按第一种估
        for (let g = 0; g < 6 && t.step === "ask"; g++) { const o = answers(t, t.ask!.seat); if (!o.length) break; let pick = o[0], bv = -Infinity; if (o.length > 1 && o.length < 7) for (const x of o) { const u = copy(t); try { apply(u, t.ask!.seat, x, zero); const w = value(u, seat); if (w > bv) { bv = w; pick = x; } } catch { /* 这样不行 */ } } apply(t, t.ask!.seat, pick, zero); }
        // 别人的牌看不见，轮到别人“走不了”不算数
        if (t.result && !t.result.win && t.result.why.startsWith("轮到")) { const q = s.seats[(seat + 1) % s.seats.length]; t.result = null; score = value(t, seat) - (known ? 300 : q.hand.length ? 25 : 60); } else score = value(t, seat);
      } catch { continue; }
      if (m.type === "GIVE") { score -= W.give + (s.gifts ?? 0) ** 2 * 6; const q = s.seats[m.to]; if (q.hand.length < 2) score += 14; if (!q.hand.length) score += 60; }
      if (m.type === "ABILITY") { const c = s.seats[seat].hand.find(x => x.id === m.card)!; if (c.a === "B1") score -= 4; if (c.a === "C4") score += 8; if (c.a === "B2" && s.hearts === 3) score -= 10; if (c.a === "KS") score -= 6; }
      if (m.type === "PLAY" && typeof m.to === "number" && others.size) { const row = s.rows[m.to], i = row.cells.findIndex(naked), at = `f${m.to}-${i >= 0 ? i : row.cells.length}`; if (others.has(at)) score -= W.mark; }
      out.push({ move: m, score });
    }
    return out.length ? out.sort((a, b) => b.score - a.score) : [{ move: l[0], score: 0 }];
  });
}
export const best = (s: State, seat: number, _rng?: Rng): Scored | null => rank(s, seat)[0] ?? null;
/** 看不见的牌按牌背洗一遍：牌背相同的牌才可能互换，这些大家都知道 */
export function guess(s: State, seat: number, r: Rng): State {
  const t = copy(s), seen = new Set(s.shown), pool = new Map<string, Card[]>(), spots: { l: Card[]; i: number }[] = [];
  const add = (l: Card[], skip?: (c: Card) => boolean) => l.forEach((c, i) => { if (skip?.(c)) return; spots.push({ l, i }); const g = pool.get(c.o); if (g) g.push(c); else pool.set(c.o, [c]); });
  t.seats.forEach((p, i) => { if (i !== seat) add(p.hand, c => seen.has(c.id)); add(p.deck); }); for (const e of Object.keys(t.decks) as Eid[]) { t.decks[e] = t.decks[e]!.slice(); add(t.decks[e]!); } add(t.random); if (t.gk) add(t.gk);
  for (const g of pool.values()) shuffle(g, r); for (const { l, i } of spots) l[i] = pool.get(l[i].o)!.pop()!; return t;
}
/** 往后想几步：把看不见的牌猜几种，每种猜测里让大家照平常的打法走几回合，看哪种开头结果最好。
 *  用生成器写，每猜完一次停一下，服务器可以先去忙别的。传 true 进来就是别想了，猜完这一轮就定。 */
export function* think(s: State, seat: number, r: Rng, wide = 6, times = 8, deep = 8): Generator<void, Move | null, boolean | undefined> {
  const l = rank(s, seat); if (l.length <= 1) return l[0]?.move ?? null; const top = l.slice(0, wide).filter(x => l[0].score - x.score < 60); if (top.length === 1) return top[0].move;
  const sum = top.map(x => x.score * .5); let late = false;
  for (let k = 0; k < times && !late; k++) {
    const g = guess(s, seat, r);
    for (let i = 0; i < top.length; i++) {
      sum[i] += silently(() => { const t = copy(g); try { apply(t, seat, top[i].move, r); for (let d = t.turn + deep, n = 0; n < 40 && !t.result && t.turn < d; n++) { const w = waiting(t)[0], b = rank(t, w, true)[0]; if (!b) break; apply(t, w, b.move, r); } } catch { return -500; } return t.result ? t.result.win ? 900 : -500 + t.turn * 4 : value(t, seat); }) / 2; if (yield) late = true;
    }
  }
  return top[sum.indexOf(Math.max(...sum))].move;
}
export function deepBest(s: State, seat: number, r: Rng, wide?: number, times?: number, deep?: number): Move | null { const g = think(s, seat, r, wide, times, deep); for (;;) { const x = g.next(); if (x.done) return x.value; } }
/** 电脑把圆片放在自己下回合想放的地方，让队友别占了 */
export function hint(s: State, seat: number): string | null {
  const p = s.seats[seat]; let top: { at: string; k: number } | null = null; if (!s.markOn || s.cfg.solo) return null;
  for (const c of p.hand) { const l = plays(s, seat, c); if (c.k !== "n" || !l.length) continue; for (const m of l) { const r = m.to as number, row = s.rows[r], i = row.cells.findIndex(naked), at = i >= 0 ? i : row.cells.length, last = [...row.cells].reverse().find(x => x.card?.n && !isWild(x))?.card?.n ?? 0, k = 30 - l.length * 8 + (at + 1) / slots(s, r) * 12 - (["MOUNTAIN", "CASTLE"].includes(fieldOf(row)) ? Math.max(0, c.n! - last - 1) * 5 : 0); if (!top || k > top.k) top = { at: `f${r}-${at}`, k }; } }
  return top && top.k > 12 ? top.at : null;
}
export { canAct };
