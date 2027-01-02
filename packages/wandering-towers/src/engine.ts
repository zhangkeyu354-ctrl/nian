import { alone, CARDS, FILL, HAND, isDice, MAGIC, modeFor, POT, spell, SPELLS, typeOf, usable, WIZ, CAP, type Mode, type Opts, type SpellId } from "./data.ts";
import { critter, hagUp, haul, isAt, keepSpot, magicTop, on, seen, shift, swapTops, top, towTrip, wet, wizTrip, wrap, type Board } from "./board.ts";

export type Rng = (n: number) => number;
export interface Pots { empty: number; full: number; /** 用掉的，仍算装满过 */ spent: number; hagEmpty: number; hagFull: number }
export type Go = { kind: "w"; w: number; web?: number } | { kind: "t"; s: number; c: number; web?: number };
export type Mod = "carry" | "trade" | "double" | "both" | "precise" | "dice";
export interface Args { w?: number; s?: number; c?: number; z?: number; dir?: 1 | -1; n?: number; seat?: number; web?: number }
export type Guess = { s: number; c: number };
export type Move =
  | { type: "PLAY"; card: number; go?: Go; also?: Go; mod?: Mod; rider?: number; bird?: boolean }
  | { type: "GO"; go: Go; also?: Go; mod?: Mod; rider?: number; bird?: boolean }
  | { type: "REROLL"; pay?: boolean } | { type: "FOLD"; card?: number }
  | { type: "CAST"; spell: SpellId; args: Args; plume?: boolean }
  | { type: "PLUME"; what: "card" } | { type: "PLUME"; what: "walk"; w: number; n: number }
  | { type: "DUMP" } | { type: "NUDGE"; go: { s: number; c: number } | null } | { type: "END" }
  | { type: "OFFER"; card: number } | { type: "GIVE"; card: number }
  | { type: "PASS"; all?: boolean } | { type: "WARD"; yes: boolean } | { type: "PICK"; n: number } | { type: "GUESS"; s: number; c: number };
export type Ev =
  | { k: "turn" | "skipped" | "last" | "dump" | "fold"; seat: number } | { k: "skip"; seat: number; to: number }
  | { k: "play"; seat: number; card: number } | { k: "roll"; seat: number; n: number; n2?: number; again: boolean }
  | { k: "wiz"; w: number; from: number; path: number[]; enter: boolean; web: boolean; with: number[] } | { k: "tower"; s: number; c: number; path: number[]; cov: number[]; rev: { w: number; l: number }[]; ids: number[]; hagCov: boolean; hagRev: boolean; bird: boolean; web: boolean }
  | { k: "keep"; from: number; to: number } | { k: "fill"; side: number; hag: boolean; s: number | null; why: "catch" | "spring" | "spell" } | { k: "spill"; side: number; what: "flip" | "new" | "ward" | "smash" }
  | { k: "cast"; seat: number; spell: SpellId; pay: number; via: "pay" | "plume" | "free"; args: Args } | { k: "hag"; from: number; path: number[]; out: boolean } | { k: "raven"; from: number; path: number[] } | { k: "feather"; side: number; s: number }
  | { k: "swap"; a: number; z: number } | { k: "rise"; w: number; s: number; enter: boolean } | { k: "peek"; s: number; c: number; who: number[]; hag: boolean; hit: boolean } | { k: "place"; w: number; s: number } | { k: "fly"; w: number; from: number; to: number }
  | { k: "shut" | "open" } | { k: "flip"; s: number } | { k: "hands"; a: number; z: number } | { k: "take"; seat: number; card: number } | { k: "draw"; seat: number; n: number } | { k: "plume"; seat: number; n: number } | { k: "fizz"; why: "blocked" | "free" } | { k: "traded"; a: number; z: number } | { k: "over" };
export type Event = Ev & { id: number };
type Task = { t: "window"; at: "before" | "after" } | { t: "hag"; guess?: Guess } | { t: "roll" } | { t: "raven" } | { t: "main"; go: Go; n: number; mod?: Mod | undefined } | { t: "curse"; sides: number[] } | { t: "free" } | { t: "creep"; who: "hag" | "raven"; n: number; web?: number } | { t: "done" };
export type AskKind = "window" | "again" | "ward" | "free" | "precise" | "trade" | "guess";
export interface Ask { kind: AskKind; who: number[]; /** 已经表态的 */ said: Record<number, Move>; spell?: SpellId; at?: "before" | "after"; card?: number; n?: number }
export interface Cur { card: number; roll: number | null; roll2: number | null; left: number; go: Go | null; mod: Mod | null; riders: number[]; n: number }
export interface Result { win: number[]; rank: number[]; why: "goal" | "stuck" | "cards" | "cap"; used?: number }
export interface State {
  opts: Opts; mode: Mode; seats: number; board: Board; hands: number[][]; deck: number[]; discard: number[]; pots: Pots[]; plumes: number[]; spells: SpellId[];
  first: number; turn: number; round: number; turns: number[]; step: "turn" | "dice" | "nudge" | "ask" | "over"; back: "turn" | "dice";
  acts: number; played: number; cast: boolean; window: boolean; /** 大师玩法：刚放过的法术可以接着付钱再放 */ repeat: SpellId | null; plumed: boolean; flew: boolean; drank: boolean; bitten: number[]; swapped: boolean; mute: number[];
  cur: Cur | null; ask: Ask | null; queue: Task[]; ending: boolean; lockBy: number | null; skip: number | null; skipBy: number | null; last: boolean; result: Result | null; ev: Event[]; seq: number;
}
const fail = (m: string): never => { throw Error(m); };
const shuffle = (a: number[], r: Rng) => { for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const say = (s: State, e: Ev) => { s.ev.push({ ...e, id: ++s.seq } as Event); if (s.ev.length > 160) s.ev.splice(0, s.ev.length - 160); };

type Pub = Pick<State, "opts" | "mode" | "seats" | "board" | "pots" | "plumes" | "spells" | "turn" | "acts" | "played" | "cast" | "window" | "plumed" | "flew" | "drank" | "swapped" | "cur" | "repeat" | "step" | "skip">;
export const sideOf = (s: Pick<State, "mode">, seat: number) => alone(s.mode) ? 0 : seat;
export const mate = (s: Pick<State, "mode" | "seats">, seat: number) => s.mode === "team" ? (seat + s.seats / 2) % s.seats : null;
const sides = (s: Pick<State, "mode" | "seats">, side: number) => s.mode === "team" ? [side, mate(s, side)!] : [side];
const handOf = (s: Pick<State, "mode" | "opts">, seat: number) => alone(s.mode) && (s.mode === "solo" || s.opts.coopHand === "open") ? 0 : seat;
/** 付得起多少：组队时两个人的满瓶合着用 */
export const purse = (s: Pick<State, "mode" | "seats" | "pots">, seat: number) => sides(s, sideOf(s, seat)).reduce((a, i) => a + s.pots[i].full + s.pots[i].hagFull, 0);
export const home = (b: Board, side: number) => b.own.reduce((a, o, w) => a + (o === side && b.wiz[w] === "in" ? 1 : 0), 0);
const allHome = (b: Board, side: number) => b.own.every((o, w) => o !== side || b.wiz[w] === "in");
/** 轮到这个人时能走谁的巫师：自己的；组队时自己的都进城了就能走搭档的 */
export const mine = (s: Pick<State, "mode" | "seats" | "board">, seat: number, w: number) => { const me = sideOf(s, seat), o = s.board.own[w], m = mate(s, seat); return o === me || m !== null && o === m && allHome(s.board, me); };
const reached = (s: State, side: number) => sides(s, side).every(i => allHome(s.board, i) && !s.pots[i].empty && !s.pots[i].hagEmpty);

// ———— 走法 ————
/** 这张牌（或掷出来的点数）塔、人各走几步。没有就是 0 */
export function steps(s: Pick<State, "cur">, card: number, mod?: Mod | null): { t: number; w: number } {
  const T = typeOf(card), c = s.cur?.card === card ? s.cur : null, r = c?.roll ?? null, r2 = c?.roll2 ?? r; const val = (x: number | "d", q: number | null) => x === 0 ? 0 : x === "d" || r !== null ? q ?? 0 : x;
  let t = val(T.t, r), w = val(T.w, r2); if (mod === "trade") [t, w] = [w, t]; if (mod === "double") w *= 2; return { t, w };
}
export const trip = (b: Board, go: Go, n: number, mod?: Mod | null) => go.kind === "w" ? wizTrip(b, go.w, n, mod === "precise" ? go.web : 0) : towTrip(b, go.s, go.c, n, mod === "precise" ? go.web : 0);
/** 这张牌现在能怎么走 */
export function routes(s: Pub, seat: number, card: number, mod?: Mod | null): Go[] {
  const n = steps(s, card, mod), b = s.board, out: Go[] = [], webs = mod === "precise" ? [1, 2, 3] : [undefined];
  const add = (go: Go, k: number) => { for (const web of webs) { const g = web ? { ...go, web } : go, r = trip(b, g, k, mod); if (r && (!web || r.web !== null)) out.push(g); } };
  if (n.w) b.wiz.forEach((_, w) => { if (mine(s, seat, w) && seen(b, w)) add({ kind: "w", w }, n.w); });
  if (n.t) b.towers.forEach((l, i) => l.forEach((_, c) => add({ kind: "t", s: i, c }, n.t))); return out;
}
/** 现在能不能在移动上贴这个法术 */
export function canMod(s: Pub, seat: number, mod: Mod): boolean { return s.spells.includes(mod) && s.turn === seat && mayCast(s, seat) && purse(s, seat) >= SPELLS[mod].cost; }
/** 自己的施法名额还在不在 */
export function mayCast(s: Pub, seat: number) { if (s.turn !== seat || s.step !== "turn" && s.step !== "dice") return false; return s.opts.cast === "master" && !alone(s.mode) ? !s.window && (s.acts > 0 || s.step === "dice") : !s.cast && (!alone(s.mode) || s.played > 0 && s.step === "turn"); }

// ———— 法术 ————
/** 这个人现在放这个法术，有哪些放法 */
export function aims(s: Pub, seat: number, id: SpellId): Args[] {
  const b = s.board, me = sideOf(s, seat), out: Args[] = [], n = b.n, all = Array.from({ length: n }, (_, i) => i);
  const walk = (k: number) => b.wiz.forEach((_, w) => { if (wizTrip(b, w, k)) out.push({ w, ...(id === "control" ? { n: k } : {}) }); }), tow = (k: number) => b.towers.forEach((l, i) => l.forEach((_, c) => { if (towTrip(b, i, c, k)) out.push({ s: i, c }); }));
  const us = (w: number) => sides(s, me).includes(b.own[w]);
  switch (id) {
    case "stepWizard": walk(1); break; case "backWizard": walk(-1); break; case "sprintWizard": walk(6); break; case "control": walk(1); walk(2); walk(3); break;
    case "stepTower": tow(2); break; case "backTower": tow(-2); break; case "sprintTower": tow(6); break;
    case "swapTops": for (const a of all) for (const z of all) if (a < z && top(b, a) && top(b, z)) out.push({ s: a, z }); break;
    case "moveKeep": for (const dir of [1, -1] as const) if (keepSpot(b, dir, false) !== null) out.push({ dir }); break;
    case "rescue": for (const a of all) if (b.keep === a ? !b.shut : on(b, a).length < CAP) for (let c = 0; c < top(b, a); c++) out.push({ s: a, c }); break;
    case "drinkMore": if (s.drank && s.pots[me].empty) out.push({}); break;
    case "lureHag": { const h = hagUp(b); if (h !== null) for (const a of all) if (a !== h && a !== b.keep && !b.webs.includes(a)) out.push({ s: a }); break; }
    case "callRaven": for (const a of all) if (a !== b.raven && on(b, a).some(w => b.own[w] === me)) out.push({ s: a }); break;
    case "fly": { const m = all.find(a => magicTop(b, a)); if (m !== undefined && m !== b.keep && !s.flew && on(b, m).length < CAP) b.wiz.forEach((_, w) => { const p = seen(b, w); if (b.own[w] === me && p && p.s !== m) out.push({ w }); }); break; }
    case "reuse": case "draw": out.push({}); break; case "lock": if (!b.shut) out.push({}); break; case "refill": if (s.pots[me].empty) out.push({}); break;
    case "skip": if (s.skip === null) for (let i = 0; i < s.seats; i++) if (i !== seat) out.push({ seat: i }); break;
    case "flipWeb": for (const a of b.webs) out.push({ s: a }); break;
    case "expel": if (on(b, wrap(b, b.keep - 1)).length < CAP) { const did = new Set<number>(); b.wiz.forEach((p, w) => { if (p === "in" && !did.has(b.own[w]) && home(b, b.own[w]) > 1) { did.add(b.own[w]); out.push({ w }); } }); } break;
    case "spill": for (let i = 0; i < s.seats; i++) if (!sides(s, me).includes(i) && s.pots[i].full + s.pots[i].hagFull) out.push({ seat: i }); break;
    case "swapHands": for (let i = 0; i < s.seats; i++) if (!sides(s, me).includes(i)) out.push({ seat: i }); break;
  }
  return id === "rescue" && !b.wiz.some((p, w) => us(w) && p !== "in" && !seen(b, w)) ? [] : out;
}
const acting = (s: Pick<State, "spells">) => s.spells.filter(id => !spell(id).mod);
const same = (a: Args, z: Args) => (["w", "s", "c", "z", "dir", "n", "seat"] as const).every(k => a[k] === z[k]);

// ———— 结算的零件 ————
function pay(s: State, seat: number, cost: number) { if (purse(s, seat) < cost) fail("满瓶的药水不够"); for (const i of sides(s, sideOf(s, seat))) { const p = s.pots[i]; while (cost && p.hagFull) { p.hagFull--; cost--; } while (cost && p.full) { p.full--; p.spent++; cost--; } } }
function fill(s: State, side: number, why: "catch" | "spring" | "spell", at: number | null, hag = false) {
  if (hag && s.pots[side].hagEmpty) { s.pots[side].hagEmpty--; s.pots[side].hagFull++; say(s, { k: "fill", side, hag: true, s: at, why }); return true; }
  for (const i of why === "catch" ? sides(s, side) : [side]) { const p = s.pots[i]; if (p.empty) { p.empty--; p.full++; say(s, { k: "fill", side: i, hag: false, s: at, why }); return true; } }
  if (why === "spring" && s.pots[side].spent) { s.pots[side].spent--; s.pots[side].full++; say(s, { k: "fill", side, hag: false, s: at, why }); return true; } return false;
}
function plume(s: State, sp: number) { for (const o of new Set(on(s.board, sp).map(w => s.board.own[w]))) if (s.plumes[o] < 3) { s.plumes[o]++; say(s, { k: "feather", side: o, s: sp }); } }
const curse = (s: State, list: number[]) => { const l = [...new Set(list)].filter(i => !s.bitten.includes(i)); if (l.length) s.queue.unshift({ t: "curse", sides: l }); };
function keepOff(s: State, n: number) { for (let i = 0; i < n; i++) { const b = s.board, to = keepSpot(b, 1, true); if (to !== null) { const from = b.keep; b.keep = to; say(s, { k: "keep", from, to }); } } }
/** 巫师落到一格：女巫、喷泉、渡鸦、魔法塔依次算。mover 是动手的人 */
function land(s: State, ws: number[], at: number, mover: number) {
  const b = s.board, own = ws.map(w => b.own[w]); if (hagUp(b) === at) curse(s, own);
  if (wet(b, at)) for (const o of own) if (fill(s, o, "spring", at) && o === sideOf(s, s.turn)) s.drank = true;
  if (b.raven === at) for (const o of new Set(own)) if (s.plumes[o] < 3) { s.plumes[o]++; say(s, { k: "feather", side: o, s: at }); }
  if (magicTop(b, at) && mover === s.turn && own.includes(sideOf(s, mover))) free(s);
}
const free = (s: State) => { const i = s.queue.findIndex(q => q.t !== "curse"); s.queue.splice(i < 0 ? s.queue.length : i, 0, { t: "free" }); };
function enter(s: State, ws: number[], mover: number) {
  for (const w of ws) s.board.wiz[w] = "in"; keepOff(s, s.opts.duoKeep === "each" ? ws.length : 1);
  // 别人插手放的法术不会打断正在走的这个人；自己送进城的，看房主选的是谁的都算还是只算自己的
  if (mover === s.turn && (s.opts.enter === "any" || ws.some(w => mine(s, mover, w)))) s.ending = true;
}
function walkOut(s: State, w: number, n: number, mover: number, mod?: Mod | null, web?: number, riders: number[] = []) {
  const b = s.board, r = wizTrip(b, w, n, mod === "precise" ? web : 0); if (!r) return false; const from = seen(b, w)!.s, go = [w];
  for (const q of riders) if (q !== w && seen(b, q)?.s === from && (r.enter || on(b, r.to).filter(x => !go.includes(x)).length + go.length < CAP)) go.push(q);
  say(s, { k: "wiz", w, from, path: r.path, enter: r.enter, web: r.web !== null, with: go.slice(1) });
  if (r.enter) { enter(s, go, mover); return true; } for (const q of go) b.wiz[q] = { s: r.to, l: top(b, r.to) }; land(s, go, r.to, mover); return true;
}
function towOut(s: State, sp: number, c: number, n: number, mover: number, mod?: Mod | null, web?: number) {
  const b = s.board, r = towTrip(b, sp, c, n, mod === "precise" ? web : 0); if (!r) return false; const x = haul(b, sp, c, r.to);
  say(s, { k: "tower", s: sp, c, path: r.path, cov: x.cov, rev: x.rev.map(w => ({ w, l: c })), ids: x.ids, hagCov: x.hagCov, hagRev: x.hagRev, bird: x.bird, web: r.web !== null });
  if (x.cov.length || x.hagCov) fill(s, sideOf(s, mover), "catch", r.to, x.hagCov); if (x.bird) plume(s, r.to); return true;
}
function creep(s: State, who: "hag" | "raven", n: number, web = 0) {
  const b = s.board, from = who === "hag" ? (b.hag as { s: number }).s : b.raven!, r = critter(b, from, n, web);
  if (who === "raven") { say(s, { k: "raven", from, path: r.path }); b.raven = r.to; plume(s, r.to); return; }
  const out = hagUp(b) === null; say(s, { k: "hag", from, path: r.path, out }); b.hag = { s: r.to, l: top(b, r.to) }; curse(s, on(b, r.to).map(w => b.own[w]));
}
function doSpell(s: State, seat: number, id: SpellId, a: Args, rng: Rng) {
  const b = s.board, me = sideOf(s, seat);
  switch (id) {
    case "stepWizard": walkOut(s, a.w!, 1, seat); break; case "backWizard": walkOut(s, a.w!, -1, seat); break; case "sprintWizard": walkOut(s, a.w!, 6, seat); break; case "control": walkOut(s, a.w!, a.n!, seat); break;
    case "stepTower": towOut(s, a.s!, a.c!, 2, seat); break; case "backTower": towOut(s, a.s!, a.c!, -2, seat); break; case "sprintTower": towOut(s, a.s!, a.c!, 6, seat); break;
    case "swapTops": swapTops(b, a.s!, a.z!); say(s, { k: "swap", a: a.s!, z: a.z! }); break;
    case "moveKeep": { const from = b.keep; b.keep = keepSpot(b, a.dir!, false)!; say(s, { k: "keep", from, to: b.keep }); break; }
    case "rescue": {
      const under = b.wiz.flatMap((p, w) => isAt(p) && p.s === a.s && p.l === a.c ? [w] : []), w = under.find(x => b.own[x] === me) ?? under.find(x => b.own[x] === mate(s, seat)), hag = isAt(b.hag) && b.hag.s === a.s && b.hag.l === a.c;
      say(s, { k: "peek", s: a.s!, c: a.c!, who: under, hag, hit: w !== undefined }); if (w === undefined) break; const into = b.keep === a.s; say(s, { k: "rise", w, s: a.s!, enter: into });
      if (into) enter(s, [w], seat); else { b.wiz[w] = { s: a.s!, l: top(b, a.s!) }; land(s, [w], a.s!, seat); } break;
    }
    case "drinkMore": fill(s, me, "spell", null); s.drank = false; break; case "refill": fill(s, me, "spell", null); break;
    case "lureHag": { const from = (b.hag as { s: number }).s; b.hag = { s: a.s!, l: top(b, a.s!) }; say(s, { k: "hag", from, path: [a.s!], out: false }); curse(s, on(b, a.s!).map(w => b.own[w])); break; }
    case "callRaven": { const from = b.raven!; b.raven = a.s!; say(s, { k: "raven", from, path: [a.s!] }); plume(s, a.s!); break; }
    case "fly": { const from = seen(b, a.w!)!.s, to = b.towers.findIndex(l => l.at(-1) === MAGIC); s.flew = true; b.wiz[a.w!] = { s: to, l: top(b, to) }; say(s, { k: "fly", w: a.w!, from, to }); land(s, [a.w!], to, seat); if (seat !== s.turn) free(s); break; }
    case "reuse": { const c = s.discard.pop()!; s.hands[seat].push(c); say(s, { k: "take", seat, card: c }); break; }
    case "draw": pull(s, seat, 2, rng); break; case "lock": b.shut = true; s.lockBy = seat; say(s, { k: "shut" }); break;
    case "skip": s.skip = a.seat!; s.skipBy = seat; say(s, { k: "skip", seat, to: a.seat! }); break;
    case "flipWeb": b.black = b.black.includes(a.s!) ? b.black.filter(x => x !== a.s) : [...b.black, a.s!]; say(s, { k: "flip", s: a.s! }); break;
    case "expel": { const at = wrap(b, b.keep - 1); b.wiz[a.w!] = { s: at, l: top(b, at) }; say(s, { k: "place", w: a.w!, s: at }); break; }
    case "spill": { const p = s.pots[a.seat!]; if (p.full) { p.full--; p.spent++; } else p.hagFull--; say(s, { k: "spill", side: a.seat!, what: "smash" }); break; }
    case "swapHands": [s.hands[seat], s.hands[a.seat!]] = [s.hands[a.seat!], s.hands[seat]]; say(s, { k: "hands", a: seat, z: a.seat! }); break;
  }
}
function pull(s: State, seat: number, n: number, rng: Rng) {
  const h = s.hands[handOf(s, seat)]; let got = 0;
  while (got < n) { if (!s.deck.length) { if (alone(s.mode) || !s.discard.length) break; s.deck = shuffle(s.discard, rng); s.discard = []; } h.push(s.deck.pop()!); got++; }
  if (got) say(s, { k: "draw", seat, n: got });
}

// ———— 开局 ————
export function setup(seats: number, opts: Opts, rng: Rng, first = rng(seats)): State {
  const mode = modeFor(opts, seats), lone = alone(mode), water = !lone && opts.water !== "none", n = water ? 18 : 16, mod = (k: "hag" | "raven" | "magic") => !lone && opts[k], sh = (i: number) => shift(i, water);
  const per = lone ? 12 : WIZ[seats], count = lone ? 1 : seats, towers: number[][] = Array.from({ length: n }, () => []); for (let i = 0; i < 9; i++) towers[sh(i + 1)].push(i);
  const end = sh(10), after = mod("magic") ? sh(11) : end; if (mod("magic")) towers[end].push(MAGIC); const springs = water ? [4, 13] : [];
  const board: Board = { n, towers, wiz: [], own: [], keep: 0, shut: false, hag: mod("hag") ? { s: after, l: 0 } : null, raven: mod("raven") ? after : null, springs, webs: opts.water === "webs" && water ? [...springs] : opts.water === "mixed" && water ? [springs[0]] : [], black: [] };
  for (let i = 0; i < count; i++) for (let k = 0; k < per; k++) { board.wiz.push(null); board.own.push(i); }
  // 从先手起轮流放，一座放满才放下一座
  const queue: number[] = []; for (let k = 0; k < per; k++) for (let i = 0; i < count; i++) queue.push(((first + i) % count) * per + k); if (lone) shuffle(queue, rng);
  let t = 0, c = 0; for (const w of queue) { if (c >= FILL[t]) { t++; c = 0; } board.wiz[w] = { s: sh(t + 1), l: 1 }; c++; }
  const can = usable(opts, mode), some = can.filter(id => opts.packs.includes(spell(id).pack)), pool = some.length ? some : can, pick = opts.picked.filter(id => usable(opts, mode).includes(id)), many = lone ? 3 : opts.count;
  const noPots = lone && !opts.potions, spells: SpellId[] = noPots ? [] : opts.spells === "first" && !lone ? ["stepWizard", "stepTower"] : opts.spells === "pick" && pick.length ? pick.slice(0, lone ? 3 : 8) : shuffle(pool.map((_, i) => i), rng).slice(0, many).map(i => pool[i]);
  const deck = shuffle(CARDS.map((_, i) => i), rng), own = lone && (mode === "solo" || opts.coopHand === "open") ? 1 : seats;
  const s: State = {
    opts, mode, seats, board, hands: Array.from({ length: own }, () => deck.splice(-HAND)), deck, discard: [], pots: Array.from({ length: count }, () => ({ empty: noPots ? 0 : lone ? 6 : POT[seats], full: 0, spent: 0, hagEmpty: 0, hagFull: 0 })), plumes: Array(count).fill(0), spells,
    first, turn: first, round: 1, turns: Array(seats).fill(0), step: "turn", back: "turn", acts: 0, played: 0, cast: false, window: false, repeat: null, plumed: false, flew: false, drank: false, bitten: [], swapped: false, mute: [], cur: null, ask: null, queue: [], ending: false, lockBy: null, skip: null, skipBy: null, last: false, result: null, ev: [], seq: 0,
  };
  begin(s, first, rng); return s;
}
function begin(s: State, seat: number, rng: Rng) {
  Object.assign(s, { turn: seat, step: "turn", back: "turn", acts: alone(s.mode) ? 1 : 2, played: 0, cast: false, window: false, repeat: null, plumed: false, flew: false, drank: false, bitten: [], swapped: false, mute: [], cur: null, ask: null, queue: [], ending: false });
  if (s.lockBy === seat) { s.lockBy = null; s.board.shut = false; say(s, { k: "open" }); } say(s, { k: "turn", seat });
  if (s.skip === seat) { s.skip = s.skipBy = null; say(s, { k: "skipped", seat }); finish(s, rng, false); }
}
/** 这一回合结束：补牌、看有没有人达成、交给下一位 */
function finish(s: State, rng: Rng, refill = true) {
  const seat = s.turn, h = s.hands[handOf(s, seat)]; s.cur = null; s.queue = []; s.ask = null; if (refill && h.length < HAND) pull(s, seat, HAND - h.length, rng); s.turns[seat]++;
  const ok = s.pots.flatMap((_, i) => reached(s, i) ? [i] : []);
  if (alone(s.mode)) { if (ok.length) return over(s, "goal"); if (s.hands.every(x => !x.length)) return over(s, "cards"); return begin(s, nextWith(s, seat), rng); }
  if (ok.length && !s.last) { s.last = true; say(s, { k: "last", seat }); } const next = (seat + 1) % s.seats;
  if (s.last && (s.mode === "team" && s.opts.teamEnd === "now" && ok.length || next === s.first)) return over(s, "goal");
  // 全都进了城、还没人达成：剩下的空瓶再也装不满
  const b = s.board; if (!s.last && b.wiz.every(p => p === "in") && !b.hag && !s.spells.includes("expel") && !s.spells.includes("refill")) return over(s, "stuck");
  if (next === s.first) { if (s.round >= 60) return over(s, "cap"); s.round++; } begin(s, next, rng);
}
const nextWith = (s: State, seat: number) => { for (let i = 1; i <= s.seats; i++) { const x = (seat + i) % s.seats; if (s.hands[handOf(s, x)].length) return x; } return seat; };
function over(s: State, why: Result["why"]) {
  s.step = "over"; s.cur = null; const all = Array.from({ length: s.seats }, (_, i) => i);
  if (alone(s.mode)) s.result = { win: why === "goal" ? all : [], rank: all, why, used: s.discard.length };
  else {
    const full = (i: number) => sides(s, i).reduce((a, x) => a + s.pots[x].full + s.pots[x].hagFull, 0), score = (i: number) => sides(s, i).reduce((a, x) => a + home(s.board, x) + POT[s.seats] - s.pots[x].empty - s.pots[x].hagEmpty, 0), key = (i: number) => (reached(s, i) ? 1e6 : 0) + score(i) * 100 * (reached(s, i) ? 0 : 1) + full(i);
    const rank = all.sort((a, z) => key(z) - key(a) || a - z), best = key(rank[0]); s.result = { win: why !== "goal" && s.opts.stuck === "none" ? [] : rank.filter(i => key(i) === best), rank, why };
  }
  say(s, { k: "over" });
}

// ———— 一步一步往下算 ————
const askWho = (s: State, list: number[]) => { const out: number[] = []; for (let i = 0; i < s.seats; i++) { const x = (s.turn + i) % s.seats; if (list.includes(x)) out.push(x); } return out; };
function ask(s: State, a: Omit<Ask, "said">) { s.back = s.step === "dice" ? "dice" : s.back; s.step = "ask"; s.ask = { ...a, said: {} }; }
/** 插手的人能放什么 */
export function replies(s: Pub & { ask: Omit<Ask, "said"> | null }, seat: number): { id: SpellId; args: Args[] }[] {
  const a = s.ask; if (!a) return []; const money = purse(s, seat), list: { id: SpellId; args: Args[] }[] = [];
  for (const id of a.spell ? [a.spell] : s.spells) {
    if (a.kind !== "free" && money < SPELLS[id].cost) continue;
    if (id === "carry") { const go = s.cur?.go; if (a.kind === "window" && a.at === "before" && go?.kind === "w") { const p = seen(s.board, go.w); const args = p ? on(s.board, p.s).filter(w => w !== go.w && s.board.own[w] === sideOf(s, seat)).map(w => ({ w })) : []; if (args.length) list.push({ id, args }); } continue; }
    if (spell(id).mod) continue; const args = aims(s, seat, id); if (args.length) list.push({ id, args });
  }
  return list;
}
function run(s: State, rng: Rng) {
  for (;;) {
    const q = s.queue.shift(); if (!q) break; const c = s.cur;
    if (q.t === "window") {
      if (s.opts.cast !== "master" || alone(s.mode) || s.window || q.at === "after" && s.ending) continue; s.ask = { kind: "window", who: [], said: {}, at: q.at };
      const who = askWho(s, Array.from({ length: s.seats }, (_, i) => i).filter(i => (q.at === "after" || i !== s.turn) && !s.mute.includes(i) && replies(s, i).length)); s.ask = null; if (who.length) { ask(s, { kind: "window", who, at: q.at }); return; } continue;
    }
    if (q.t === "hag") {
      const b = s.board; if (!isAt(b.hag)) continue;
      if (hagUp(b) === null) { const g = q.guess; if (!g) { s.queue.unshift(q); ask(s, { kind: "guess", who: [s.turn] }); return; } const hit = b.hag.s === g.s && b.hag.l === g.c; say(s, { k: "peek", s: g.s, c: g.c, who: b.wiz.flatMap((p, w) => isAt(p) && p.s === g.s && p.l === g.c ? [w] : []), hag: hit, hit }); if (!hit) { finish(s, rng); return; } }
      s.queue.unshift({ t: "creep", who: "hag", n: 1 }); continue;
    }
    if (q.t === "raven") { if (s.board.raven !== null) s.queue.unshift({ t: "creep", who: "raven", n: c!.n }); continue; }
    if (q.t === "creep") {
      const b = s.board, from = q.who === "hag" ? (b.hag as { s: number }).s : b.raven!, can = s.spells.includes("precise") && !(s.opts.cast === "master" ? s.window : s.cast) && purse(s, s.turn) >= 2;
      if (q.web === undefined && can && critter(b, from, q.n).web !== null) { s.queue.unshift(q); ask(s, { kind: "precise", who: [s.turn] }); return; } creep(s, q.who, q.n, q.web); continue;
    }
    if (q.t === "roll") { const r = 1 + rng(6), two = s.opts.bothDice === "two" && typeOf(c!.card).t !== 0 && typeOf(c!.card).w !== 0 && isDice(c!.card); c!.roll = r; c!.roll2 = two ? 1 + rng(6) : r; say(s, { k: "roll", seat: s.turn, n: r, ...(two ? { n2: c!.roll2! } : {}), again: c!.left < 0 }); s.step = "dice"; s.back = "dice"; if (s.ending) break; return; }
    if (q.t === "main") { if (s.ending && s.opts.bothStop && q.mod === "both") continue; const g = q.go, ok = g.kind === "w" ? walkOut(s, g.w, q.n, s.turn, q.mod, g.web, c!.riders) : towOut(s, g.s, g.c, q.n, s.turn, q.mod, g.web); if (!ok) say(s, { k: "fizz", why: "blocked" }); continue; }
    if (q.t === "curse") {
      const hit = q.sides.filter(i => !s.bitten.includes(i) && (s.pots[i].full + s.pots[i].hagFull || !s.pots[i].empty && !s.pots[i].hagEmpty)), who = askWho(s, hit.filter(i => s.plumes[i])); if (who.length) { s.queue.unshift({ t: "curse", sides: hit }); ask(s, { kind: "ward", who }); return; }
      bite(s, hit); continue;
    }
    if (q.t === "free") { s.ask = { kind: "free", who: [s.turn], said: {} }; const some = replies(s, s.turn).length; s.ask = null; if (some) { ask(s, { kind: "free", who: [s.turn] }); return; } say(s, { k: "fizz", why: "free" }); continue; }
    if (q.t === "done") { s.cur = null; s.window = false; s.repeat = null; s.step = "turn"; s.back = "turn"; }
  }
  settle(s, rng);
}
function bite(s: State, list: number[]) { for (const i of list) { const p = s.pots[i]; s.bitten.push(i); if (p.full) { p.full--; p.empty++; say(s, { k: "spill", side: i, what: "flip" }); } else if (p.hagFull) { p.hagFull--; p.hagEmpty++; say(s, { k: "spill", side: i, what: "flip" }); } else { p.hagEmpty++; say(s, { k: "spill", side: i, what: "new" }); } } }
/** 还有没有别的事能做。没有就自动结束回合 */
export function more(s: Pub, hand: number): boolean {
  const seat = s.turn, me = sideOf(s, seat); if (s.acts > 0 && hand) return true; const money = purse(s, seat);
  if (mayCast(s, seat) && acting(s).some(id => money >= SPELLS[id].cost && aims(s, seat, id).length)) return true;
  return !s.plumed && (s.plumes[me] >= 1 && hand > 0 || s.plumes[me] >= 2 && acting(s).some(id => aims(s, seat, id).length) || s.plumes[me] >= 3);
}
function settle(s: State, rng: Rng) { if (s.step === "over") return; if (s.ending) { finish(s, rng); return; } s.step = s.cur ? "dice" : "turn"; if (s.step === "turn" && !more(s, s.hands[handOf(s, s.turn)].length)) finish(s, rng); }

/** 现在要等谁 */
export function waiting(s: Pick<State, "step" | "ask" | "turn">): number[] { return s.step === "over" ? [] : s.step === "ask" ? s.ask!.who.filter(i => !s.ask!.said[i]) : [s.turn]; }
const findArgs = (list: Args[], a: unknown): Args => { const x = a && typeof a === "object" ? a as Args : {}; return list.find(q => same(q, x)) ?? fail("现在不能这样放"); };
/** 核对一次移动，返回排好的步骤 */
function plan(s: State, seat: number, card: number, m: { go?: Go; also?: Go; mod?: Mod; rider?: number; bird?: boolean }): Task[] {
  const mod = m.mod ?? null, go = m.go ?? fail("先选要走的塔或巫师"); if (mod && (mod === "dice" || !canMod(s, seat, mod))) fail("现在放不了这个法术");
  const ok = (g: Go, k: Mod | null) => routes(s, seat, card, k).some(r => r.kind === g.kind && (r.kind === "w" ? r.w === (g as { w: number }).w : r.s === (g as { s: number }).s && r.c === (g as { c: number }).c) && r.web === g.web); if (!ok(go, mod === "precise" ? "precise" : mod)) fail("这样走不了");
  const T = typeOf(card), n = steps(s, card, mod), main: Task[] = [{ t: "main", go, n: go.kind === "w" ? n.w : n.t, mod: mod ?? undefined }]; const c = s.cur!; c.go = go; c.mod = mod; c.riders = []; c.n = go.kind === "w" ? steps(s, card).w || steps(s, card).t : steps(s, card).t || steps(s, card).w;
  if (mod === "carry") { const p = go.kind === "w" ? seen(s.board, go.w) : null; if (!p || m.rider === undefined || m.rider === (go as { w: number }).w || seen(s.board, m.rider)?.s !== p.s || !mine(s, seat, m.rider)) fail("要背的巫师得站在同一层"); c.riders = [m.rider!]; }
  if (mod === "both") { const b = m.also; if (T.t === 0 || T.w === 0) fail("这张牌只能走一样"); if (!b || b.kind === go.kind || b.kind === "w" && !mine(s, seat, b.w)) fail("塔和人都要选"); main.push({ t: "main", go: b!, n: b!.kind === "w" ? n.w : n.t, mod: "both" }); }
  if (mod === "trade" && T.t === T.w) fail("这张牌对调了也一样"); if (mod) spend(s, seat, mod, {});
  const bird: Task[] = T.rolls && s.board.raven !== null ? [{ t: "raven" }] : []; return [{ t: "window", at: "before" }, ...m.bird ? bird : [], ...main, ...m.bird ? [] : bird, { t: "window", at: "after" }, { t: "done" }];
}
function spend(s: State, seat: number, id: SpellId, args: Args, via: "pay" | "plume" | "free" = "pay") { const cost = via === "pay" ? SPELLS[id].cost : 0; if (cost) pay(s, seat, cost); if (via === "pay") { if (seat === s.turn) s.cast = true; s.window = true; } say(s, { k: "cast", seat, spell: id, pay: cost, via, args }); }

export function apply(s: State, seat: number, m: Move, rng: Rng) {
  if (!m || typeof m !== "object") fail("请求格式错误"); if (!waiting(s).includes(seat)) fail("还没轮到你"); if (s.step === "ask") return answer(s, seat, m, rng);
  const hand = s.hands[handOf(s, seat)], has = (c: unknown): number => hand.includes(c as number) ? c as number : fail("手里没有这张牌"), drop = (c: number) => hand.splice(hand.indexOf(c), 1);
  switch (m.type) {
    case "PLAY": {
      if (s.step !== "turn" || s.acts < 1) fail("这回合的牌出完了"); const card = has(m.card), T = typeOf(card), extra = m.mod === "dice", roll = isDice(card) || extra; s.drank = false;
      if (extra && !canMod(s, seat, "dice")) fail("现在放不了这个法术");
      s.cur = { card, roll: null, roll2: null, left: isDice(card) ? T.rolls - 1 + (extra ? 1 : 0) : 0, go: null, mod: null, riders: [], n: 0 };
      // 抛错时整局由房间退回，这里不用自己还原
      drop(card); s.discard.push(card); say(s, { k: "play", seat, card }); if (extra) spend(s, seat, "dice", {}); const rest: Task[] = roll ? [{ t: "roll" }] : plan(s, seat, card, m); s.acts--; s.played++;
      const win = rest[0]?.t === "window" ? [rest.shift()!] : []; s.queue = [...win, ...T.page && s.board.hag ? [{ t: "hag" } as Task] : [], ...rest]; run(s, rng); return;
    }
    case "GO": { if (s.step !== "dice") fail("先掷骰子"); s.drank = false; s.queue = plan(s, seat, s.cur!.card, m); run(s, rng); return; }
    case "REROLL": { const c = s.cur; if (s.step !== "dice" || !c) return fail("现在没有骰子"); if (m.pay) { if (!canMod(s, seat, "dice")) fail("现在放不了这个法术"); spend(s, seat, "dice", {}); } else { if (c.left < 1) fail("不能再掷了"); c.left--; } s.queue = [{ t: "roll" }]; run(s, rng); return; }
    case "FOLD": {
      if (s.step === "dice") { if (routes(s, seat, s.cur!.card).length) fail("还能走，不能弃掉"); say(s, { k: "fold", seat }); s.queue = [...typeOf(s.cur!.card).rolls && s.board.raven !== null ? [{ t: "raven" } as Task] : [], { t: "done" }]; s.cur!.n = s.cur!.roll!; run(s, rng); return; }
      const card = has(m.card); if (s.step !== "turn" || s.acts < 1) fail("这回合的牌出完了"); if (!(s.opts.fold && s.played >= 1 && !alone(s.mode)) && (isDice(card) || routes(s, seat, card).length)) fail("这张牌还能走，要打出来"); drop(card); s.discard.push(card); s.acts--; s.played++; say(s, { k: "fold", seat }); settle(s, rng); return;
    }
    case "CAST": {
      const id = m.spell; if (!s.spells.includes(id)) fail("这局没有这个法术"); if (spell(id).mod) fail("这个法术要配着移动用"); if (m.plume) { if (s.plumed || s.plumes[sideOf(s, seat)] < 2) fail("要 2 根羽毛，每回合一次"); } else { if (!mayCast(s, seat) && s.repeat !== id) fail(alone(s.mode) && !s.played ? "先走一步，再施法" : "这回合已经施过法了"); if (purse(s, seat) < SPELLS[id].cost) fail("满瓶的药水不够"); }
      if (id === "reuse" && !s.discard.length) fail("弃牌堆还是空的"); const a = findArgs(aims(s, seat, id), m.args); if (m.plume) { s.plumed = true; s.plumes[sideOf(s, seat)] -= 2; say(s, { k: "plume", seat, n: 2 }); }
      spend(s, seat, id, a, m.plume ? "plume" : "pay"); doSpell(s, seat, id, a, rng); if (!m.plume && s.opts.cast === "master") s.repeat = id; run(s, rng); return;
    }
    case "PLUME": {
      const me = sideOf(s, seat); if (s.step !== "turn" || s.plumed) fail("这回合用过羽毛了"); const n = m.what === "card" ? 1 : 3; if (s.plumes[me] < n) fail("羽毛不够");
      if (m.what === "walk") { if (!Number.isInteger(m.n) || m.n < 1 || m.n > 6 || !wizTrip(s.board, m.w, m.n)) fail("这样走不了"); } s.plumed = true; s.plumes[me] -= n; say(s, { k: "plume", seat, n }); if (m.what === "walk") walkOut(s, m.w, m.n, seat); else s.acts++; run(s, rng); return;
    }
    case "DUMP": { if (s.step !== "turn" || s.played || alone(s.mode) || s.acts !== 2) fail("出过牌就不能整手换了"); s.discard.push(...hand.splice(0)); say(s, { k: "dump", seat }); s.acts = 0; s.played = 2; pull(s, seat, HAND, rng); s.step = "nudge"; return; }
    case "NUDGE": { if (s.step !== "nudge") fail("现在不能推塔"); if (m.go && !towTrip(s.board, m.go.s, m.go.c, 1)) fail("这座塔推不动"); s.step = "turn"; if (m.go) towOut(s, m.go.s, m.go.c, 1, seat); run(s, rng); return; }
    case "END": if (s.step !== "turn" || s.acts > 0 && hand.length) fail("还有牌要出"); finish(s, rng); return;
    case "OFFER": { const m2 = mate(s, seat); if (m2 === null || s.step !== "turn" || s.swapped) return fail("现在不能和搭档换牌"); const card = has(m.card); s.swapped = true; ask(s, { kind: "trade", who: [m2], card }); return; }
    default: fail("现在不能这样做");
  }
}
function answer(s: State, seat: number, m: Move, rng: Rng) {
  const a = s.ask!, go = () => { s.ask = null; s.step = s.back; run(s, rng); };
  if (a.kind === "trade") { if (m.type !== "GIVE") fail("请选一张牌还给搭档"); const h = s.hands[seat], c = (m as { card: number }).card, from = s.hands[s.turn]; if (c !== a.card) { if (!h.includes(c)) fail("手里没有这张牌"); h.splice(h.indexOf(c), 1, a.card!); from.splice(from.indexOf(a.card!), 1, c); } say(s, { k: "traded", a: s.turn, z: seat }); go(); return; }
  if (a.kind === "precise") { const n = m.type === "PICK" && [1, 2, 3].includes(m.n) ? m.n : 0; if (n) spend(s, seat, "precise", {}); const q = s.queue[0]; if (q?.t === "creep") q.web = n; go(); return; }
  if (a.kind === "guess") { if (m.type !== "GUESS" || !s.board.towers[m.s] || !Number.isInteger(m.c) || m.c < 0 || m.c >= top(s.board, m.s)) return fail("猜女巫被压在哪一层"); const q = s.queue[0]; if (q?.t === "hag") q.guess = { s: m.s, c: m.c }; go(); return; }
  if (a.kind === "ward") {
    if (m.type !== "WARD" && m.type !== "PASS") fail("用不用羽毛挡一下"); a.said[seat] = m; if (waiting(s).length) return; const q = s.queue.shift() as { sides: number[] }; let left = q.sides;
    for (const i of a.who) { const r = a.said[i]; if (r.type === "WARD" && r.yes) { s.plumes[i]--; left = left.filter(x => x !== i); say(s, { k: "spill", side: i, what: "ward" }); } } bite(s, left); go(); return;
  }
  if (a.kind === "free") { if (m.type === "CAST") { const r = replies(s, seat).find(x => x.id === m.spell) ?? fail("现在放不了这个法术"), x = findArgs(r.args, m.args); spend(s, seat, m.spell, x, "free"); s.step = s.back; s.ask = null; doSpell(s, seat, m.spell, x, rng); } else if (m.type !== "PASS") fail("选一个免费法术，或者不放"); go(); return; }
  // 插手：大家同时表态，按当前玩家起顺时针，第一个要放的人放
  if (m.type === "CAST") { const r = replies(s, seat).find(x => x.id === m.spell) ?? fail("现在放不了这个法术"); a.said[seat] = { type: "CAST", spell: m.spell, args: findArgs(r.args, m.args) }; } else if (m.type === "PASS") { a.said[seat] = m; if (m.all) s.mute.push(seat); } else fail("放一个法术，或者不插手");
  for (const i of a.who) {
    const r = a.said[i]; if (!r) return; if (r.type !== "CAST") continue; const id = r.spell; spend(s, i, id, r.args); s.ask = null; s.step = s.back; if (id === "carry") s.cur!.riders.push(r.args.w!); else doSpell(s, i, id, r.args, rng);
    if (id !== "carry" && purse(s, i) >= SPELLS[id].cost && !s.ending) { s.ask = { kind: "again", who: [i], said: {}, spell: id, at: a.at }; if (replies(s, i).length) { s.step = "ask"; return; } s.ask = null; } run(s, rng); return;
  }
  go();
}

// ———— 每个人看到的桌面 ————
export interface View extends Omit<State, "hands" | "deck" | "discard" | "queue" | "back" | "ask"> { hand: number[]; held: number[]; left: number; pile: number; topCard: number | null; ask: (Omit<Ask, "said"> & { said: number[] }) | null; /** 自己被压住的巫师在哪（开了提示才有） */ trapped: { w: number; s: number; l: number }[] }
export function viewFor(s: State, seat: number, tell = s.opts.memo): View {
  const { hands, deck, discard, queue: _q, back: _b, ask: a, ...rest } = s, b = s.board, h = handOf(s, Math.max(0, seat)), me = seat < 0 ? -1 : sideOf(s, seat);
  const board: Board = { ...b, towers: b.towers.map(x => [...x]), wiz: b.wiz.map((p, w) => s.step === "over" || p === "in" || seen(b, w) ? p === "in" ? p : { ...p as object } as never : null), hag: b.hag && isAt(b.hag) ? hagUp(b) !== null ? { ...b.hag } : "hid" : null };
  const open = alone(s.mode) && (s.mode === "solo" || s.opts.coopHand === "open");
  return structuredClone({ ...rest, board, cur: s.cur, hand: seat < 0 && !open ? [] : hands[h], held: hands.map(x => x.length), left: deck.length, pile: discard.length, topCard: discard.at(-1) ?? null, ask: a ? { kind: a.kind, who: a.who, said: Object.keys(a.said).map(Number), ...(a.spell ? { spell: a.spell } : {}), ...(a.at ? { at: a.at } : {}), ...(a.card !== undefined && a.who.includes(seat) ? { card: a.card } : {}) } : null, trapped: tell && me >= 0 ? b.wiz.flatMap((p, w) => isAt(p) && !seen(b, w) && b.own[w] === me ? [{ w, s: p.s, l: p.l }] : []) : [] }) as View;
}
