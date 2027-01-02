import { alone, isDice, SPELLS, typeOf, type SpellId } from "./data.ts";
import { hagUp, haul, isAt, keepSpot, on, seen, top, towTrip, wizTrip, wrap, type Board } from "./board.ts";
import { aims, canMod, home, mate, mayCast, mine, purse, replies, routes, sideOf, steps, type Args, type Go, type Move, type Rng, type View } from "./engine.ts";

const copy = (b: Board): Board => ({ ...b, towers: b.towers.map(x => [...x]), wiz: b.wiz.map(p => isAt(p) ? { ...p } : p), hag: isAt(b.hag) ? { ...b.hag } : b.hag });
/** 局面对我有多好：进城最值钱，离城堡越近越好，被压住就差 */
function worth(v: View, me: number, b: Board, rest: number[] = []) {
  const can = new Set(rest.flatMap(c => { const k = typeOf(c).w; return typeof k === "number" && k ? [k] : []; }));
  const pal = mate(v, me), lone = alone(v.mode); let n = 0;
  b.wiz.forEach((p, w) => { const at = p !== "in" ? seen(b, w) : null, d = at ? wrap(b, b.keep - at.s) || b.n : 0, x = p === "in" ? 100 : at ? 62 - d * 2.1 + (can.has(d) ? 16 : d <= 5 ? 6 : 0) : 22; n += lone || b.own[w] === me || b.own[w] === pal ? x : -x * .5 / Math.max(1, v.seats - 2); }); return n;
}
function go(v: View, me: number, g: Go, n: number, rider?: number, card?: number, deep = false): number {
  const b = copy(v.board), rest = v.hand.filter(c => c !== card), base = worth(v, me, v.board, rest), p = v.pots[me], team = mate(v, me), lone = alone(v.mode); let extra = 0;
  if (g.kind === "w") { const r = wizTrip(b, g.w, n, g.web); if (!r) return -99; for (const w of rider === undefined ? [g.w] : [g.w, rider]) b.wiz[w] = r.enter ? "in" : { s: r.to, l: top(b, r.to) }; if (r.enter) { const k = keepSpot(b, 1, true); if (k !== null) b.keep = k; extra -= v.acts > 1 ? 9 : 0; if (lone && b.wiz.filter(x => x !== "in").length <= p.empty) extra -= 90; } else { if (b.raven === r.to) extra += 8; if (hagUp(b) === r.to) extra -= 14; if (b.springs.includes(r.to) && (p.empty || p.spent)) extra += 20; if (b.towers[r.to].at(-1) === 9) extra += 12; } }
  else {
    const r = towTrip(b, g.s, g.c, n, g.web); if (!r) return -99; const x = haul(b, g.s, g.c, r.to), need = p.empty + p.hagEmpty + (team === null ? 0 : v.pots[team].empty); if ((x.cov.length || x.hagCov) && need) extra += lone ? 52 + need * 4 : 26 + need * 3;
    const hid = v.trapped.find(t => t.s === g.s && t.l === g.c); if (hid) extra += 20;
  }
  const gain = worth(v, me, b, rest) - base + extra; if (!deep) return gain;
  // 再往后看一张：单人、合作看整手，平时只看这回合的第二张
  const v2 = { ...v, board: b, hand: rest, acts: lone ? 1 : v.acts - 1 }; let next = 0; for (const c of new Set(rest)) { if (isDice(c)) continue; const k = steps(v2, c); for (const q of routes(v2, me, c)) next = Math.max(next, go(v2, me, q, q.kind === "w" ? k.w : k.t, undefined, c)); }
  return gain + next * (lone ? .9 : .8);
}
function rate(v: View, seat: number, id: SpellId, a: Args, rng: Rng): number {
  const me = sideOf(v, seat), b = v.board, foe = (s: number) => home(b, s) * 6 + 6, w = (n: number) => go(v, me, { kind: "w", w: a.w! }, n), t = (n: number) => go(v, me, { kind: "t", s: a.s!, c: a.c! }, n);
  switch (id) {
    case "stepWizard": return w(1); case "backWizard": return w(-1); case "sprintWizard": return w(6); case "control": return w(a.n!); case "stepTower": return t(2); case "backTower": return t(-2); case "sprintTower": return t(6);
    case "moveKeep": { const c = copy(b); c.keep = keepSpot(b, a.dir!, false)!; return worth(v, me, c) - worth(v, me, b); }
    case "rescue": return v.trapped.some(x => x.s === a.s && x.l === a.c) ? b.keep === a.s ? 80 : 34 : -5;
    case "refill": case "drinkMore": return 30; case "draw": return 5; case "reuse": return 4; case "callRaven": return 10; case "fly": return 16; case "lock": return b.wiz.some((_, x) => !mine(v, seat, x) && wizTrip(b, x, 1)?.enter) ? 12 : 1;
    case "skip": return foe(a.seat!) + 4; case "spill": return 1; case "swapHands": return rng(5); case "expel": return b.own[a.w!] === me ? -99 : 50; case "lureHag": return on(b, a.s!).reduce((n, x) => n + (b.own[x] === me ? -20 : 9), 0);
    case "swapTops": return rng(4) - 2; case "flipWeb": return 0; default: return -99;
  }
}
function bestCast(v: View, seat: number, list: { id: SpellId; args: Args[] }[], rng: Rng, freebie: boolean) { let best: { id: SpellId; args: Args; n: number } | null = null; for (const { id, args } of list) for (const a of args) { const n = rate(v, seat, id, a, rng) - (freebie ? 0 : SPELLS[id].cost * 4); if (n > (best?.n ?? (freebie ? 1 : 6))) best = { id, args: a, n }; } return best; }
/** v 是这个座位自己看到的桌面；trapped 里有没有东西，由房间决定让电脑记得多少 */
export function choose(v: View, seat: number, rng: Rng): Move {
  const me = sideOf(v, seat), a = v.ask;
  if (v.step === "ask" && a) {
    if (a.kind === "trade") return { type: "GIVE", card: a.card! }; if (a.kind === "ward") return { type: "WARD", yes: true }; if (a.kind === "precise") return { type: "PICK", n: 0 }; if (a.kind === "guess") { const all = v.board.towers.flatMap((l, s) => l.map((_, c) => ({ s, c }))); return { type: "GUESS", ...all[rng(all.length)] }; }
    if (a.kind === "window" && a.at === "before" && v.cur?.go?.kind === "w") { const r = replies(v, seat).find(x => x.id === "carry"); if (r) return { type: "CAST", spell: "carry", args: r.args[0] }; }
    const c = bestCast(v, seat, replies(v, seat).filter(x => x.id !== "carry"), rng, a.kind === "free"); return c && (a.kind === "free" || c.n > 14) ? { type: "CAST", spell: c.id, args: c.args } : { type: "PASS" };
  }
  const pick = (card: number) => { let best: { go: Go; n: number; rider?: number } | null = null; const k = steps(v, card); for (const g of routes(v, seat, card)) { const n = go(v, me, g, g.kind === "w" ? k.w : k.t, undefined, card, v.step === "turn" && (alone(v.mode) || v.acts > 1)) + rng(30) / 10; if (!best || n > best.n) best = { go: g, n }; if (g.kind === "w" && canMod(v, seat, "carry")) { const r = on(v.board, seen(v.board, g.w)!.s).find(x => x !== g.w && mine(v, seat, x)); if (r !== undefined) { const m = go(v, me, g, k.w, r, card) - 8; if (m > best.n + 6) best = { go: g, n: m, rider: r }; } } } return best; };
  const act = (x: { go: Go; rider?: number }) => ({ go: x.go, ...(x.rider !== undefined ? { mod: "carry" as const, rider: x.rider } : {}) });
  if (v.step === "nudge") { let best: { s: number; c: number } | null = null, top_ = 2; v.board.towers.forEach((l, s) => l.forEach((_, c) => { const n = go(v, me, { kind: "t", s, c }, 1); if (n > top_) { top_ = n; best = { s, c }; } })); return { type: "NUDGE", go: best }; }
  if (v.step === "dice") { const x = pick(v.cur!.card); if (v.cur!.left > 0 && (!x || x.n < 8)) return { type: "REROLL" }; return x ? { type: "GO", ...act(x) } : { type: "FOLD" }; }
  const spells = mayCast(v, seat) ? v.spells.filter(id => !("mod" in SPELLS[id]) && purse(v, seat) >= SPELLS[id].cost && (id !== "reuse" || v.topCard !== null)).map(id => ({ id, args: aims(v, seat, id) })) : [], cast = bestCast(v, seat, spells, rng, false);
  let best: { card: number; n: number; go?: Go; rider?: number } | null = null; if (v.acts > 0) for (const card of new Set(v.hand)) { const x = isDice(card) ? { n: 7 + rng(30) / 10 } : pick(card); if (x && (!best || x.n > best.n)) best = { card, ...x }; }
  if (cast && cast.n > (v.played && best ? Math.min(best.n, 14) : 14)) return { type: "CAST", spell: cast.id, args: cast.args };
  const f = v.plumes[me]; if (!v.plumed && v.step === "turn") { if (f >= 3) { let b3: Move | null = null, t = 24; v.board.wiz.forEach((_, w) => { if (mine(v, seat, w)) for (let n = 1; n <= 6; n++) { const x = go(v, me, { kind: "w", w }, n); if (x > t) { t = x; b3 = { type: "PLUME", what: "walk", w, n }; } } }); if (b3) return b3; } if (f === 2 && v.played === 1) { const c = bestCast(v, seat, v.spells.filter(id => !("mod" in SPELLS[id]) && (id !== "reuse" || v.topCard !== null)).map(id => ({ id, args: aims(v, seat, id) })), rng, true); if (c && c.n > 20) return { type: "CAST", spell: c.id, args: c.args, plume: true }; } if (f >= 1 && !v.acts && v.hand.length && !alone(v.mode)) return { type: "PLUME", what: "card" }; }
  if (!best || v.acts < 1) { if (v.acts > 0 && v.hand.length) return { type: "FOLD", card: v.hand[0] }; return { type: "END" }; }
  return { type: "PLAY", card: best.card, ...(best.go ? act({ go: best.go, rider: best.rider }) : {})  };
}
