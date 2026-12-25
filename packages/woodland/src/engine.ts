import { BATS, BUTTERFLIES, CARDS, cardsOf, DENS, face, has, isBase, packOf, shows, sp, SPECIES, WINTERS, type Act, type Den, type Icon, type Pack, type Slot, type Sp, type TreeId } from "./data.ts";

export const MIN = 2, MAX = 5, HAND = 10, CLEARING = 10;
export interface Dweller { card: number; half: number; /** 第几个回合放下的：蘑菇从下一个回合才开始管用 */ turn: number }
export interface Tree { card: number; sapling: boolean; slots: Record<Slot, Dweller[]> }
export interface Player { hand: number[]; cave: number[]; trees: Tree[]; /** 特殊山洞 */ den?: Den; /** 下一回合开头要摸几张 */ later?: number; /** 圣诞冷杉：used 已经用掉，no 是主人决定到时不用 */ fir?: "used" | "no" }
/** 开局怎么摆。rare：mix 十五张都洗进去；deal 每人另发两张 */
export interface Setup { packs: ("alpine" | "edge")[]; rare: "off" | "mix" | "deal"; caves: boolean }
export type Ask = { k: "free"; icon: Icon; only?: string; from: Sp } | { k: "gnat" | "raccoon" | "mole" | "pick" | "stash" | "vole" } | { k: "smuggle"; from: number[] };
/** 还没做完的事，先进的在后面。 */
type Job = { k: "act"; act: Act; from: Sp; tree?: number } | { k: "smuggle"; pay: number[] } | { k: "resolve"; tree: number; slot: Slot | null; card: number; half: number; matched: boolean; pay?: number[]; quiet?: boolean };
export type Ev = { n: number; t: "start" | "turn" | "draw" | "winter" | "place" | "flip" | "fungi" | "bear" | "cave" | "sweep" | "again" | "bonus" | "skip" | "end" | "den" | "bats" | "vole" | "panda" | "troll" | "fir" | "turned"; p: number; [key: string]: unknown };
export interface State {
  schema: 1; players: Player[]; deck: number[]; clearing: number[]; winter: number; actor: number; starter: number; turn: number;
  /** 移出这一局的牌（空地满 10 张清掉的、母野猪清掉的） */ box: number[]; /** 还没人选的特殊山洞 */ dens: Den[]; /** 补给洞这回合用过了 */ supplied: number;
  step: "den" | "turn" | "second" | "ask" | "over"; ask: Ask | null; jobs: Job[]; again: number; seq: number; events: Ev[]; result: Result | null;
}
export interface Spot { card: number; half: number; /** −1 是树苗或新树 */ tree: number | null }
export interface MolePlay extends Spot { pay: number[]; sapling?: boolean }
export type Move =
  | { type: "DRAW"; /** 不写就是牌堆顶 */ card?: number }
  | { type: "PLAY"; card: number; half: number; tree: number | null; pay: number[]; sapling?: boolean }
  | { type: "FREE"; card: number; half: number; /** 免费放一棵树时是 null */ tree: number | null }
  | { type: "GNAT"; plays: { card: number; half: number; tree: number }[] }
  /** 藏手牌（浣熊）、藏空地的牌、走私洞挑一张 */
  | { type: "CAVE"; cards: number[] }
  | { type: "PICK"; card: number }
  | { type: "VOLE"; cards: number[] }
  | { type: "DEN"; den: Den }
  /** 圣诞冷杉到时用不用，随时能改 */
  | { type: "FIR"; use: boolean }
  | { type: "MOLE"; plays: MolePlay[]; /** 按什么顺序结算 */ order?: number[] }
  | { type: "SKIP" };
export interface Line { sp: Sp | "cave"; count: number; points: number }
export interface Result { scores: number[]; lines: Line[][]; winners: number[] }
export type Rng = (max: number) => number;

const fail = (m: string): never => { throw Error(m); };
const shuffle = (a: number[], rnd: Rng) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const log = (s: State, t: Ev["t"], p: number, more: Record<string, unknown> = {}) => { s.events.push({ n: ++s.seq, t, p, ...more }); if (s.events.length > 400) s.events.splice(0, s.events.length - 400); };
export const slotsOf = (): Tree["slots"] => ({ top: [], left: [], right: [], bottom: [] });
/** 这棵树算哪一种；树苗和灌木没有树种 */
export const treeSp = (t: Tree): TreeId | null => t.sapling || isShrub(t) ? null : sp(face(t.card, 0).sp).kin ?? face(t.card, 0).sp as TreeId;
export const isShrub = (t: Tree) => !t.sapling && CARDS[t.card]?.kind === "shrub";
export const dwellers = (trees: Tree[]) => trees.flatMap(t => (Object.keys(t.slots) as Slot[]).flatMap(slot => t.slots[slot].map(d => ({ ...d, ...face(d.card, d.half), slot, tree: t }))));

export const PLAIN: Setup = { packs: [], rare: "off", caves: false };
/** 开局移出几张：基础、加一盒、加两盒；珍稀牌洗进去几张就再移出几张 */
export const removed = (n: number, o: Setup) => [[30, 20, 10, 0], [55, 40, 25, 10], [90, 60, 45, 30]][o.packs.length][n - 2] + (o.rare === "mix" ? cardsOf(["rare"]).filter(c => packOf(c) === "rare").length : 0);
export function setup(n: number, rnd: Rng, starter = 0, o: Setup = PLAIN): State {
  if (n < MIN || n > MAX) fail("需要 2 到 5 个人");
  const packs: Pack[] = [...new Set(o.packs)], opts = { ...o, packs: packs as Setup["packs"] }, pile = shuffle(cardsOf(o.rare === "mix" ? [...packs, "rare"] : packs), rnd); pile.splice(0, removed(n, opts));
  const size = Math.ceil(pile.length / 3), first = pile.slice(0, size), second = pile.slice(size, size * 2), last = shuffle([...pile.slice(size * 2), WINTERS[0], WINTERS[1]], rnd);
  // deck 的末尾是牌堆顶
  const deck = [...first, ...second, WINTERS[2], ...last].reverse();
  const s: State = { schema: 1, players: Array.from({ length: n }, () => ({ hand: [], cave: [], trees: [] })), deck, clearing: [], box: [], dens: o.caves ? Object.keys(DENS) as Den[] : [], supplied: 0, winter: 0, actor: starter, starter, turn: 1, step: "turn", ask: null, jobs: [], again: 0, seq: 0, events: [], result: null };
  for (let i = 0; i < 6; i++) for (let p = 0; p < n; p++) s.players[p].hand.push(s.deck.pop()!);
  if (o.rare === "deal") { const rare = shuffle(cardsOf(["rare"]).filter(c => packOf(c) === "rare"), rnd); for (const p of s.players) p.hand.push(...rare.splice(0, 2)); }
  log(s, "start", starter); if (o.caves) { s.step = "den"; s.actor = (starter + n - 1) % n; } log(s, "turn", s.actor);
  return s;
}

/** 这一步用的骰子，apply 进来时换上 */
let dice: Rng = n => Math.floor(Math.random() * n);
/** 翻一张：冬天放到一边再翻，第三张冬天马上结束。 */
function reveal(s: State): number | null {
  for (;;) {
    const c = s.deck.pop(); if (c === undefined) { finish(s); return null; }
    if (CARDS[c].kind !== "winter") return c;
    if (s.winter === 2) {
      const at = s.players.findIndex(p => !p.fir && p.trees.some(t => !t.sapling && face(t.card, 0).sp === "xmasfir"));
      if (at >= 0) { s.players[at].fir = "used"; s.deck.push(c); shuffle(s.deck, dice); log(s, "fir", at); continue; }
    }
    s.winter++; log(s, "winter", s.actor, { count: s.winter }); if (s.winter >= 3) { finish(s); return null; }
  }
}
function draw(s: State, n: number, why?: Sp) { const p = s.players[s.actor]; for (let i = 0; i < n && p.hand.length < HAND && s.step !== "over"; i++) { const c = reveal(s); if (c === null) return; p.hand.push(c); log(s, "draw", s.actor, { card: c, deck: true, ...(why ? { why } : {}) }); } }
/** 牌进山洞都走这里：补给洞每回合头一次有牌进来就摸 1 张 */
function bury(s: State, cards: number[]) { const p = s.players[s.actor]; p.cave.push(...cards); if (cards.length && p.den === "supply" && s.supplied !== s.turn) { s.supplied = s.turn; log(s, "den", s.actor, { den: p.den }); draw(s, 1); } }
function finish(s: State) { s.step = "over"; s.ask = null; s.jobs = []; s.again = 0; s.result = tally(s.players); log(s, "end", s.actor, { winners: s.result.winners }); }

/** 这个位置还能不能放这一种 */
export function fits(tree: Tree, card: number, half: number) {
  const f = face(card, half); if (!f.slot) return false; const here = tree.slots[f.slot], names = here.map(d => face(d.card, d.half).sp);
  if (f.sp === "cuckoo") return names.length > 0 && names.every(x => has(x, "bird")) && !names.includes("cuckoo"); if (!here.length) return true;
  if (has(f.sp, "butterfly") && tree.slots.bottom.some(d => face(d.card, d.half).sp === "nettle")) return names.every(x => has(x, "butterfly"));
  const same = here.every(d => face(d.card, d.half).sp === f.sp); return same && (f.sp === "hare" || f.sp === "toad" && here.length < 2);
}
function take(p: Player, cards: number[]) { if (new Set(cards).size !== cards.length || cards.some(c => !p.hand.includes(c))) fail("这张牌不在你手里"); p.hand = p.hand.filter(c => !cards.includes(c)); }
/** 把牌放进森林，返回它在哪棵树 */
function place(s: State, card: number, half: number, tree: number | null, sapling: boolean, more: Record<string, unknown>) {
  const p = s.players[s.actor], c = CARDS[card];
  if (sapling || isBase(card)) { p.trees.push({ card, sapling, slots: slotsOf() }); log(s, "place", s.actor, { card, half: 0, tree: p.trees.length - 1, slot: null, ...(sapling ? { sapling } : {}), ...more }); return p.trees.length - 1; }
  const at = p.trees[tree ?? -1] ?? fail("先选一棵树或灌木"); if (!fits(at, card, half)) fail("那个位置已经有住户了");
  const slot = face(card, half).slot!; at.slots[slot].push({ card, half, turn: s.turn }); log(s, "place", s.actor, { card, half, tree, slot, ...more }); return tree!;
}
/** 种树（包括树苗）都要从牌堆翻一张到空地 */
function sprout(s: State) { const c = reveal(s); if (c === null) return; s.clearing.push(c); log(s, "flip", s.actor, { card: c }); }
/** 一直有效的本事。蘑菇从下一个回合起管用；灌木和黑喇叭菌放下就管用。tree 是新牌所在的那棵。 */
type Fresh = { id: Sp | null; slot: Slot | null; card: number; onTree: boolean };
const KEEP: [Sp, boolean, (c: Fresh) => boolean][] = [["chanterelle", false, c => !c.slot && (!c.id || has(c.id, "tree"))], ["flyagaric", false, c => !!c.id && has(c.id, "paw")], ["parasol", false, c => c.slot === "bottom" && c.onTree], ["pennybun", false, c => c.slot === "top" && c.onTree], ["trumpet", true, c => !!c.id && has(c.id, "alpine")], ["elder", true, c => !!c.id && has(c.id, "plant")], ["hazel", true, c => !!c.id && has(c.id, "bat")], ["blackthorn", true, c => !!c.id && has(c.id, "butterfly")]];
/** 旧的先触发 */
function keepers(s: State, fresh: Fresh) {
  const trees = s.players[s.actor].trees, mine: { card: number; sp: Sp; turn: number }[] = [...dwellers(trees), ...trees.filter(isShrub).map(t => ({ card: t.card, sp: face(t.card, 0).sp, turn: 0 }))];
  for (const [m, now, hit] of KEEP) if (hit(fresh)) for (const d of mine) if (d.sp === m && d.card !== fresh.card && (now || d.turn < s.turn) && s.step !== "over") { const was = s.players[s.actor].hand.length; if (was < HAND) { log(s, "fungi", s.actor, { sp: m }); draw(s, 1, m); } }
}
export const cost = (card: number, half: number, sapling = false) => sapling ? 0 : sp(face(card, half).sp).cost;
/** 付的每一张都带同样的颜色，才有奖励 */
export const matches = (card: number, half: number, pay: number[]) => pay.length > 0 && pay.every(c => shows(c, face(card, half).sym));
const pays = (s: State, cards: number[]) => { s.clearing.push(...cards); };

/** 免费放牌时有没有能放的。高山牌里也有树，树的 tree 是 null */
export const freeSpots = (p: { hand: number[]; trees: Tree[] }, icon: Icon, only?: string) => p.hand.flatMap(card => CARDS[card].faces.flatMap((f, half): { card: number; half: number; tree: number | null }[] => !has(f.sp, icon) || only && f.sp !== only ? [] : f.slot ? p.trees.flatMap((t, tree) => fits(t, card, half) ? [{ card, half, tree }] : []) : [{ card, half, tree: null }]));
/** 蜂群要搬的：花草、灌木、树 */
export const beeCards = (clearing: number[]) => clearing.filter(c => CARDS[c].faces.some(f => has(f.sp, "plant") || has(f.sp, "shrub") || has(f.sp, "tree")));

function doAct(s: State, act: Act, from: Sp, tree?: number) {
  const p = s.players[s.actor], mine = dwellers(p.trees), pull = (cards: number[]) => { s.clearing = s.clearing.filter(c => !cards.includes(c)); return cards; }, ask = (a: Ask) => { s.ask = a; s.step = "ask"; };
  switch (act.k) {
    case "draw": draw(s, act.n, from); break;
    case "drawPer": draw(s, act.per === "hare" ? mine.filter(d => d.sp === "hare" || d.sp === "snowhare").length : act.per === "shrub" ? p.trees.filter(isShrub).length : mine.filter(d => has(d.sp, "deer")).length, from); break;
    case "again": if (act.need && !mine.some(d => has(d.sp, act.need!))) break; s.again++; log(s, "again", s.actor, { sp: from }); break;
    case "bear": case "bees": { const cards = pull(act.k === "bear" ? [...s.clearing] : beeCards(s.clearing)); log(s, "bear", s.actor, { count: cards.length, cards, sp: from }); bury(s, cards); break; }
    case "free": if (freeSpots(p, act.icon, act.only).length) ask({ k: "free", icon: act.icon, from, ...(act.only ? { only: act.only } : {}) }); else log(s, "skip", s.actor, { sp: from, none: true }); break;
    case "gnat": if (freeSpots(p, "bat").length) ask({ k: "gnat" }); break;
    case "raccoon": case "mole": case "vole": if (p.hand.length) ask({ k: act.k }); break;
    case "pick": if (s.clearing.length && p.hand.length < HAND) ask({ k: "pick" }); break;
    case "stash": if (s.clearing.length) ask({ k: "stash" }); break;
    case "bats": { const cards = pull(s.clearing.filter(c => CARDS[c].faces.some(f => has(f.sp, "bat"))).slice(0, HAND - p.hand.length)); p.hand.push(...cards); if (cards.length) log(s, "bats", s.actor, { cards }); break; }
    case "sow": { const cards = pull([...s.clearing]); s.box.push(...cards); log(s, "sweep", s.actor, { count: cards.length, sp: from }); break; }
    case "later": p.later = (p.later ?? 0) + 1; break;
    case "panda": { const cards = shuffle(s.box, dice).splice(0, 10); s.deck.push(...cards); log(s, "panda", s.actor, { count: cards.length }); break; }
    case "troll": { const cards: number[] = []; for (let i = 1; i < s.players.length; i++) { const o = s.players[(s.actor + i) % s.players.length]; if (o.hand.length) cards.push(...o.hand.splice(dice(o.hand.length), 1)); } s.clearing.push(...cards); log(s, "troll", s.actor, { cards }); break; }
    case "mistletoe": { const host = p.trees[tree ?? -1]; if (host && !isShrub(host) && !host.sapling) { host.sapling = true; log(s, "turned", s.actor, { tree }); } s.jobs.push({ k: "act", act: { k: "free", icon: "bird" }, from }); break; }
  }
}
/** 把排着队的事做完，碰到要人决定的就停。 */
function run(s: State) {
  while (s.step !== "over" && !s.ask && s.jobs.length) {
    const j = s.jobs.pop()!;
    if (j.k === "act") { doAct(s, j.act, j.from, j.tree); continue; }
    if (j.k === "smuggle") { const left = j.pay.filter(c => s.clearing.includes(c)); if (left.length > 1) { s.ask = { k: "smuggle", from: left }; s.step = "ask"; } else if (left.length) smuggle(s, left); continue; }
    const id = j.half < 0 ? null : face(j.card, j.half).sp, host = s.players[s.actor].trees[j.tree]; keepers(s, { id, slot: j.slot, card: j.half < 0 ? -1 : j.card, onTree: !!host && !isShrub(host) }); if (!id || j.quiet || (s.step as string) === "over") continue;
    const { act, bonus } = sp(id);
    if (j.matched && bonus) { log(s, "bonus", s.actor, { sp: id }); for (const b of [...bonus].reverse()) s.jobs.push({ k: "act", act: b, from: id, tree: j.tree }); if (s.players[s.actor].den === "smuggler") s.jobs.push({ k: "smuggle", pay: j.pay ?? [] }); }
    if (act) s.jobs.push({ k: "act", act, from: id, tree: j.tree });
  }
  if (s.step === "over" || s.ask) return;
  if (s.clearing.length >= CLEARING) { log(s, "sweep", s.actor, { count: s.clearing.length }); s.box.push(...s.clearing); s.clearing = []; }
  if (s.again > 0) s.again--; else s.actor = (s.actor + 1) % s.players.length;
  s.turn++; s.step = "turn"; log(s, "turn", s.actor); const p = s.players[s.actor], n = p.later; if (n) { delete p.later; draw(s, n, "elk"); }
}
function smuggle(s: State, cards: number[]) { s.clearing = s.clearing.filter(c => !cards.includes(c)); log(s, "cave", s.actor, { count: cards.length, den: "smuggler", cards }); bury(s, cards); }
const settled = (card: number, half: number, tree: number, matched: boolean, sapling = false, quiet = false, pay: number[] = []): Job => ({ k: "resolve", card, half: sapling ? -1 : half, tree, slot: sapling ? null : face(card, half).slot, matched, ...(pay.length ? { pay } : {}), ...(quiet ? { quiet } : {}) });
const answered = (s: State) => { s.ask = null; s.step = "turn"; };

/** 走一步。不合规矩就抛错，调用方负责回滚。 */
export function apply(s: State, seat: number, move: Move, rnd?: Rng) {
  if (rnd) dice = rnd;
  if (s.step === "over") fail("这局已经结束"); if (move?.type === "FIR") { const p = s.players[seat] ?? fail("请求格式错误"); if (p.fir !== "used") { if (move.use) delete p.fir; else p.fir = "no"; } return; } if (seat !== s.actor) fail("还没轮到你"); if (!move || typeof move !== "object") fail("请求格式错误");
  const p = s.players[seat], ids = (v: unknown): number[] => Array.isArray(v) && v.length <= HAND && v.every(Number.isInteger) ? v as number[] : fail("请求格式错误");
  if (s.step === "den") {
    if (move.type !== "DEN" || !s.dens.includes(move.den)) return fail("先选一个山洞"); p.den = move.den; s.dens = s.dens.filter(d => d !== move.den); log(s, "den", seat, { den: move.den, pick: true });
    if (seat === s.starter) { s.step = "turn"; s.dens = []; } else s.actor = (s.actor + s.players.length - 1) % s.players.length; log(s, "turn", s.actor); return;
  }
  if (s.ask) {
    const ask = s.ask;
    if (move.type === "SKIP" && ask.k !== "smuggle") { log(s, "skip", seat, { ask: ask.k }); answered(s); return run(s); }
    if (ask.k === "free" && move.type === "FREE") {
      if (!CARDS[move.card]?.faces[move.half] || !has(face(move.card, move.half).sp, ask.icon) || ask.only && face(move.card, move.half).sp !== ask.only) fail("要放一张带这个图标的牌");
      take(p, [move.card]); const tree = place(s, move.card, move.half, move.tree, false, { free: true }); if (CARDS[move.card].kind === "tree") { sprout(s); if ((s.step as string) === "over") return; } answered(s); s.jobs.push(settled(move.card, move.half, tree, false, false, true)); return run(s);
    }
    if (ask.k === "gnat" && move.type === "GNAT") {
      const plays = Array.isArray(move.plays) ? move.plays.slice(0, HAND) : fail("请求格式错误"); if (plays.some(x => !CARDS[x?.card]?.faces[x.half] || !has(face(x.card, x.half).sp, "bat"))) fail("只能放蝙蝠");
      take(p, plays.map(x => x.card)); for (const x of plays) place(s, x.card, x.half, x.tree, false, { free: true }); answered(s); for (const x of [...plays].reverse()) s.jobs.push(settled(x.card, x.half, x.tree, false, false, true)); return run(s);
    }
    if (ask.k === "raccoon" && move.type === "CAVE") { const cards = ids(move.cards); take(p, cards); log(s, "cave", seat, { count: cards.length }); answered(s); bury(s, cards); draw(s, cards.length, "raccoon"); return run(s); }
    if (ask.k === "stash" && move.type === "CAVE" || ask.k === "smuggle" && (move.type === "CAVE" || move.type === "SKIP")) {
      const cards = move.type === "CAVE" ? ids(move.cards) : ask.k === "smuggle" ? [ask.from[0]] : []; if (new Set(cards).size !== cards.length || cards.some(c => !s.clearing.includes(c)) || cards.length > (ask.k === "stash" ? 2 : 1) || ask.k === "smuggle" && !ask.from.includes(cards[0])) fail("只能挑空地上的牌");
      answered(s); if (ask.k === "smuggle") smuggle(s, cards); else { s.clearing = s.clearing.filter(c => !cards.includes(c)); log(s, "bear", seat, { count: cards.length, cards }); bury(s, cards); } return run(s);
    }
    if (ask.k === "pick" && move.type === "PICK") { const i = s.clearing.indexOf(move.card); if (i < 0) fail("空地上没有这张牌"); s.clearing.splice(i, 1); p.hand.push(move.card); log(s, "draw", seat, { card: move.card, deck: false }); answered(s); return run(s); }
    if (ask.k === "vole" && move.type === "VOLE") {
      // 先全部种下，再逐棵翻牌，最后才轮到鸡油菌
      const cards = ids(move.cards); take(p, cards); const at = cards.map(c => place(s, c, 0, null, true, { free: true })); for (const _ of cards) { sprout(s); if ((s.step as string) === "over") return; }
      answered(s); cards.forEach((c, i) => s.jobs.push(settled(c, 0, at[i], false, true))); return run(s);
    }
    if (ask.k === "mole" && move.type === "MOLE") {
      const plays = Array.isArray(move.plays) ? move.plays.slice(0, HAND) : fail("请求格式错误"); for (const x of plays) if (!CARDS[x?.card]?.faces[x.sapling ? 0 : x.half]) fail("请求格式错误");
      const order = move.order ?? plays.map((_, i) => i); if (order.length !== plays.length || new Set(order).size !== plays.length || order.some(i => !plays[i])) fail("结算顺序不对");
      take(p, plays.flatMap(x => [x.card, ...ids(x.pay)])); const jobs: Job[] = [];
      for (const x of plays) { if (x.pay.length !== cost(x.card, x.half, x.sapling)) fail("付的牌数不对"); pays(s, x.pay); const tree = place(s, x.card, x.half, x.tree, !!x.sapling, { pay: x.pay }); if (CARDS[x.card].kind === "tree" || x.sapling) sprout(s); if ((s.step as string) === "over") return; jobs.push(settled(x.card, x.half, tree, !x.sapling && matches(x.card, x.half, x.pay), x.sapling, false, x.pay)); }
      answered(s); for (const i of [...order].reverse()) s.jobs.push(jobs[i]); return run(s);
    }
    fail("先做完刚才那张牌的事");
  }
  if (move.type === "DRAW") {
    if (p.hand.length >= HAND) fail("手牌满 10 张了，先打一张");
    if (move.card === undefined) draw(s, 1);
    else { const i = s.clearing.indexOf(move.card); if (i < 0) fail("空地上没有这张牌"); s.clearing.splice(i, 1); p.hand.push(move.card); log(s, "draw", seat, { card: move.card, deck: false }); }
    if ((s.step as string) === "over") return;
    if (s.step === "turn" && p.hand.length < HAND) { s.step = "second"; return; }
    s.step = "turn"; return run(s);
  }
  if (move.type !== "PLAY") fail("现在不能这样做"); const m = move as Extract<Move, { type: "PLAY" }>;
  if (s.step === "second") fail("还要再拿一张");
  if (!CARDS[m.card]?.faces[m.sapling ? 0 : m.half]) fail("请求格式错误"); const pay = ids(m.pay), need = cost(m.card, m.half, m.sapling);
  if (pay.length !== need) fail(`要付 ${need} 张牌`); take(p, [m.card, ...pay]);
  const tree = place(s, m.card, m.half, m.tree, !!m.sapling, { pay }); pays(s, pay);
  if (m.sapling || CARDS[m.card].kind === "tree") { sprout(s); if ((s.step as string) === "over") return; }
  s.jobs.push(settled(m.card, m.half, tree, !m.sapling && matches(m.card, m.half, pay), m.sapling, false, pay)); run(s);
}
export const waiting = (s: State) => s.step === "over" ? [] : [s.actor];

/* ---------- 算分 ---------- */
const FLIES = [0, 0, 3, 6, 12, 20, 35, 55, 80];
export interface Count { trees: number; linden: number }
/** 紫木蜂让它住的那棵树多算一棵 */
export function treeCount(trees: Tree[], only?: TreeId) { return trees.filter(t => !isShrub(t)).filter(t => !only || treeSp(t) === only).reduce((a, t) => a + 1 + [...t.slots.left, ...t.slots.right].filter(d => face(d.card, d.half).sp === "carpenterbee").length, 0); }
export const isFull = (t: Tree) => (Object.keys(t.slots) as Slot[]).every(k => t.slots[k].length);
export const counted = (trees: Tree[]): Count => ({ trees: treeCount(trees), linden: treeCount(trees, "linden") });
/** 每棵树、每个住户各得几分。整组算分的（蝴蝶、七叶树、火蝾螈、萤火虫）只在 lines 里合计。 */
export function score(trees: Tree[], cave: number, others: Count[], den?: Den): { total: number; lines: Line[]; /** 每张牌自己得几分；成套算的不在里面 */ each: Map<number, number> } {
  const real = trees.filter(t => !isShrub(t)), hosts = trees.filter(t => !t.sapling).map(t => face(t.card, 0)), all = dwellers(trees), n = (id: Sp) => all.filter(d => d.sp === id).length, icon = (i: Icon) => all.filter(d => has(d.sp, i)).length + (i === "alpine" || i === "edge" ? hosts.filter(f => has(f.sp, i)).length : 0), sorts = (i: Icon) => new Set(all.filter(d => has(d.sp, i)).map(d => d.sp)).size, me = counted(trees), kinds = new Set(trees.map(treeSp).filter(Boolean)).size, full = real.filter(isFull).length;
  const plants = icon("plant"), bats = icon("bat"), batKinds = BATS.filter(n).length, hares = n("hare") + n("snowhare"), fireflies = n("fireflies") + n("sayfirefly"), deer = icon("deer"), roots = all.filter(d => d.slot === "bottom" && !isShrub(d.tree)).length, colour = new Map<TreeId, number>();
  for (const f of hosts) colour.set(f.sym, (colour.get(f.sym) ?? 0) + 1); for (const d of all) colour.set(d.sym, (colour.get(d.sym) ?? 0) + 1);
  const each = new Map<number, number>(), lines = new Map<Sp | "cave", Line>(), add = (id: Sp | "cave", points: number, count = 1) => { const l = lines.get(id) ?? { sp: id, count: 0, points: 0 }; l.count += count; l.points += points; lines.set(id, l); return points; };
  const mostLinden = others.every(o => me.linden >= o.linden), mostTrees = others.every(o => me.trees >= o.trees), beeches = treeCount(trees, "beech");
  for (const t of trees) each.set(t.card, plant(t)); function plant(t: Tree) { switch (t.sapling ? null : face(t.card, 0).sp) {
    case "linden": return add("linden", mostLinden ? 3 : 1); case "oak": return add("oak", kinds >= 8 ? 10 : 0); case "fir": return add("fir", 2 * Object.values(t.slots).flat().length); case "birch": return add("birch", 1);
    case "beech": return add("beech", beeches >= 4 ? 5 : 0); case "maple": return add("maple", real.length); case "larch": return add("larch", 3); case "stonepine": return add("stonepine", icon("alpine")); case "moorbirch": return add("moorbirch", 1); case "palm": return add("palm", icon("bird")); case "turkeyoak": return add("turkeyoak", icon("hoof")); case "xmasfir": return add("xmasfir", 2 * Object.values(t.slots).flat().length); case "elder": return add("elder", 0); case "hazel": return add("hazel", 0); case "blackthorn": return add("blackthorn", 0); case "douglas": return add("douglas", 5); case "chestnut": return add("chestnut", 0); default: return 0;
  } }
  if (lines.has("chestnut")) lines.get("chestnut")!.points = Math.min(7, treeCount(trees, "chestnut")) ** 2;
  for (const d of all) {
    const host = treeSp(d.tree);
    const v = (() => { switch (d.sp) {
      case "bullfinch": return 2 * icon("insect"); case "chaffinch": return host === "beech" ? 5 : 0; case "jay": return 3; case "goshawk": return 3 * icon("bird"); case "woodpecker": return mostTrees ? 10 : 0; case "owl": case "turtle": return 5; case "squirrel": return host === "oak" ? 5 : 0;
      case "blackberry": return 2 * plants; case "strawberry": return kinds >= 8 ? 10 : 0; case "moss": return me.trees >= 10 ? 10 : 0; case "fern": return 6 * icon("amphibian"); case "toad": return d.tree.slots.bottom.length === 2 ? 5 : 0; case "frog": return 5 * n("gnat"); case "ant": return 2 * roots; case "stagbeetle": return icon("paw"); case "hedgehog": return 2 * icon("butterfly");
      case "barbastelle": case "bechstein": case "longeared": case "horseshoe": case "savi": case "pipistrelle": return batKinds >= 3 ? 5 : 0; case "marten": return 5 * full; case "badger": return 2; case "dormouse": return !isShrub(d.tree) && [...d.tree.slots.left, ...d.tree.slots.right].some(x => has(face(x.card, x.half).sp, "bat")) ? 15 : 0;
      case "hare": case "snowhare": return hares; case "lynx": return n("roe") ? 10 : 0; case "fox": case "arcticfox": return 2 * hares; case "wolf": return 5 * deer; case "fallow": return 3 * icon("hoof"); case "reddeer": return real.length + plants; case "roe": case "chamois": return 3 * colour.get(d.sym)!; case "squeaker": return 1; case "boar": return n("squeaker") ? 10 : 0; case "gnat": case "cranefly": return bats;
      case "eagle": return icon("paw") + icon("amphibian"); case "raven": case "cardinal": case "genet": return 5; case "vulture": return cave; case "gentian": return 3 * icon("butterfly"); case "newt": return 2 * icon("insect"); case "edelweiss": case "magpie": case "tulip": return 3; case "blueberry": return 2 * sorts("bird"); case "steinbock": return 10; case "marmot": return 3 * sorts("plant"); case "capercaillie": case "bees": case "whinchat": case "mistletoe": return plants;
      case "barnowl": return 3 * bats; case "nightingale": return isShrub(d.tree) ? 5 : 0; case "digitalis": return [0, 1, 3, 6, 10, 15][Math.min(5, sorts("plant"))]; case "cricket": case "robin": return icon("insect"); case "nettle": return 2 * icon("butterfly"); case "bison": return 2 * ((colour.get("oak") ?? 0) + (colour.get("beech") ?? 0)); case "polecat": return Object.values(d.tree.slots).flat().length === 1 ? 10 : 0; case "wildcat": return icon("edge"); case "sow": return 10 * n("squeaker");
      case "cuckoo": return 7; case "cinquefoil": return real.length <= 5 ? 15 : real.length <= 10 ? 7 : 3; case "redpanda": return 2; case "stork": return icon("insect") + icon("amphibian"); case "elk": return 2 * (trees.filter(t => t.sapling).length + (colour.get("douglas") ?? 0) + (colour.get("birch") ?? 0)); case "troll": return real.length; case "sable": return 3 * icon("paw");
      default: return 0; } })();
    each.set(d.card, add(d.sp, v));
  }
  if (lines.has("salamander")) lines.get("salamander")!.points = [0, 5, 15, 25][Math.min(3, n("salamander"))];
  const glow = lines.get("fireflies") ?? lines.get("sayfirefly"); if (glow) glow.points = [0, 0, 10, 15, 20][Math.min(4, fireflies)];
  // 蝴蝶：第一套收每种一只，第二套再收剩下的，这样总分最高
  const flies = BUTTERFLIES.map(n); let flying = 0; for (let k = 0; k < Math.max(...flies); k++) flying += FLIES[flies.filter(x => x > k).length];
  const first = BUTTERFLIES.find(n); if (first) lines.get(first)!.points = flying;
  const den2 = den === "collector" ? 2 * cave : den === "bat" ? cave + 3 * bats : den === "lonely" && !cave ? 5 : cave; if (den2 || cave) add("cave", den2, cave);
  const list = [...lines.values()]; return { total: list.reduce((a, l) => a + l.points, 0), lines: list, each };
}
export function tally(players: { trees: Tree[]; cave: unknown[]; den?: Den }[]): Result {
  const counts = players.map(p => counted(p.trees)), all = players.map((p, i) => score(p.trees, p.cave.length, counts.filter((_, j) => j !== i), p.den)), scores = all.map(x => x.total), best = Math.max(...scores);
  return { scores, lines: all.map(x => x.lines), winners: scores.flatMap((v, i) => v === best ? [i] : []) };
}

/* ---------- 每个人看得到的 ---------- */
export interface PlayerView { hand: number[] | null; held: number; cave: number; trees: Tree[]; score: number; den: Den | null; /** 圣诞冷杉到时用不用；只有自己看得到 */ fir: "used" | "no" | null }
export interface View { me: number; n: number; players: PlayerView[]; deck: number; clearing: number[]; dens: Den[]; box: number; winter: number; actor: number; starter: number; turn: number; step: State["step"]; ask: Ask | null; again: number; seq: number; events: Ev[]; result: Result | null }
/** 牌堆里还有什么、别人手里和山洞里是什么牌，都不发给网页。 */
export function viewFor(s: State, me: number): View {
  const now = s.result ?? tally(s.players);
  return {
    me, n: s.players.length, players: s.players.map((p, i) => ({ hand: i === me ? [...p.hand] : null, held: p.hand.length, cave: p.cave.length, trees: p.trees.map(t => t.sapling && i !== me ? { ...t, card: -1 } : t), score: now.scores[i], den: p.den ?? null, fir: i === me || p.fir === "used" ? p.fir ?? null : null })),
    deck: s.deck.length, clearing: s.clearing, dens: s.dens, box: s.box.length, winter: s.winter, actor: s.actor, starter: s.starter, turn: s.turn, step: s.step, ask: s.ask, again: s.again, seq: s.seq, result: s.result,
    events: s.events.slice(-120).map(e => e.p === me ? e : e.t === "draw" && e.deck || e.t === "place" && e.sapling ? (({ card: _c, ...rest }) => rest)(e) as Ev : e),
  };
}
export { SPECIES };
