import { BATS, BUTTERFLIES, CARDS, face, has, shows, sp, SPECIES, TREES, WINTERS, type Act, type Icon, type Slot, type Sp, type TreeId } from "./data.ts";

export const MIN = 2, MAX = 5, HAND = 10, CLEARING = 10;
export interface Dweller { card: number; half: number; /** 第几个回合放下的：蘑菇从下一个回合才开始管用 */ turn: number }
export interface Tree { card: number; sapling: boolean; slots: Record<Slot, Dweller[]> }
export interface Player { hand: number[]; cave: number[]; trees: Tree[] }
export type Ask = { k: "free"; icon: Icon; from: Sp } | { k: "gnat" } | { k: "raccoon" } | { k: "mole" };
/** 还没做完的事，先进的在后面。 */
type Job = { k: "act"; act: Act; from: Sp } | { k: "resolve"; tree: number; slot: Slot | null; card: number; half: number; matched: boolean; quiet?: boolean };
export type Ev = { n: number; t: "start" | "turn" | "draw" | "winter" | "place" | "flip" | "fungi" | "bear" | "cave" | "sweep" | "again" | "bonus" | "skip" | "end"; p: number; [key: string]: unknown };
export interface State {
  schema: 1; players: Player[]; deck: number[]; clearing: number[]; winter: number; actor: number; starter: number; turn: number;
  step: "turn" | "second" | "ask" | "over"; ask: Ask | null; jobs: Job[]; again: number; seq: number; events: Ev[]; result: Result | null;
}
export interface Spot { card: number; half: number; /** −1 是树苗或新树 */ tree: number | null }
export interface MolePlay extends Spot { pay: number[]; sapling?: boolean }
export type Move =
  | { type: "DRAW"; /** 不写就是牌堆顶 */ card?: number }
  | { type: "PLAY"; card: number; half: number; tree: number | null; pay: number[]; sapling?: boolean }
  | { type: "FREE"; card: number; half: number; tree: number }
  | { type: "GNAT"; plays: { card: number; half: number; tree: number }[] }
  | { type: "CAVE"; cards: number[] }
  | { type: "MOLE"; plays: MolePlay[]; /** 按什么顺序结算 */ order?: number[] }
  | { type: "SKIP" };
export interface Line { sp: Sp | "cave"; count: number; points: number }
export interface Result { scores: number[]; lines: Line[][]; winners: number[] }
export type Rng = (max: number) => number;

const fail = (m: string): never => { throw Error(m); };
const shuffle = (a: number[], rnd: Rng) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const log = (s: State, t: Ev["t"], p: number, more: Record<string, unknown> = {}) => { s.events.push({ n: ++s.seq, t, p, ...more }); if (s.events.length > 400) s.events.splice(0, s.events.length - 400); };
export const slotsOf = (): Tree["slots"] => ({ top: [], left: [], right: [], bottom: [] });
export const treeSp = (t: Tree): TreeId | null => t.sapling ? null : face(t.card, 0).sp as TreeId;
export const dwellers = (trees: Tree[]) => trees.flatMap(t => (Object.keys(t.slots) as Slot[]).flatMap(slot => t.slots[slot].map(d => ({ ...d, ...face(d.card, d.half), slot, tree: t }))));

export function setup(n: number, rnd: Rng, starter = 0): State {
  if (n < MIN || n > MAX) fail("需要 2 到 5 个人");
  const pile = shuffle(CARDS.filter(c => c.kind !== "winter").map(c => c.id), rnd); pile.splice(0, [30, 20, 10, 0][n - 2]);
  const size = Math.ceil(pile.length / 3), first = pile.slice(0, size), second = pile.slice(size, size * 2), last = shuffle([...pile.slice(size * 2), WINTERS[0], WINTERS[1]], rnd);
  // deck 的末尾是牌堆顶
  const deck = [...first, ...second, WINTERS[2], ...last].reverse();
  const s: State = { schema: 1, players: Array.from({ length: n }, () => ({ hand: [], cave: [], trees: [] })), deck, clearing: [], winter: 0, actor: starter, starter, turn: 1, step: "turn", ask: null, jobs: [], again: 0, seq: 0, events: [], result: null };
  for (let i = 0; i < 6; i++) for (let p = 0; p < n; p++) s.players[p].hand.push(s.deck.pop()!);
  log(s, "start", starter); log(s, "turn", starter);
  return s;
}

/** 翻一张：冬天放到一边再翻，第三张冬天马上结束。 */
function reveal(s: State): number | null {
  for (;;) {
    const c = s.deck.pop(); if (c === undefined) { finish(s); return null; }
    if (CARDS[c].kind !== "winter") return c;
    s.winter++; log(s, "winter", s.actor, { count: s.winter }); if (s.winter >= 3) { finish(s); return null; }
  }
}
function draw(s: State, n: number, why?: Sp) { const p = s.players[s.actor]; for (let i = 0; i < n && p.hand.length < HAND && s.step !== "over"; i++) { const c = reveal(s); if (c === null) return; p.hand.push(c); log(s, "draw", s.actor, { card: c, deck: true, ...(why ? { why } : {}) }); } }
function finish(s: State) { s.step = "over"; s.ask = null; s.jobs = []; s.again = 0; s.result = tally(s.players); log(s, "end", s.actor, { winners: s.result.winners }); }

/** 这个位置还能不能放这一种 */
export function fits(tree: Tree, card: number, half: number) {
  const f = face(card, half); if (!f.slot) return false; const here = tree.slots[f.slot]; if (!here.length) return true;
  const same = here.every(d => face(d.card, d.half).sp === f.sp); return same && (f.sp === "hare" || f.sp === "toad" && here.length < 2);
}
function take(p: Player, cards: number[]) { if (new Set(cards).size !== cards.length || cards.some(c => !p.hand.includes(c))) fail("这张牌不在你手里"); p.hand = p.hand.filter(c => !cards.includes(c)); }
/** 把牌放进森林，返回它在哪棵树 */
function place(s: State, card: number, half: number, tree: number | null, sapling: boolean, more: Record<string, unknown>) {
  const p = s.players[s.actor], c = CARDS[card];
  if (sapling || c.kind === "tree") { p.trees.push({ card, sapling, slots: slotsOf() }); log(s, "place", s.actor, { card, half: 0, tree: p.trees.length - 1, slot: null, ...(sapling ? { sapling } : {}), ...more }); return p.trees.length - 1; }
  const at = p.trees[tree ?? -1] ?? fail("先选一棵树"); if (!fits(at, card, half)) fail("那个位置已经有住户了");
  const slot = face(card, half).slot!; at.slots[slot].push({ card, half, turn: s.turn }); log(s, "place", s.actor, { card, half, tree, slot, ...more }); return tree!;
}
/** 种树（包括树苗）都要从牌堆翻一张到空地 */
function sprout(s: State) { const c = reveal(s); if (c === null) return; s.clearing.push(c); log(s, "flip", s.actor, { card: c }); }
const MUSHROOM: [Sp, (card: { id: Sp | null; slot: Slot | null }) => boolean][] = [["chanterelle", c => !c.slot], ["flyagaric", c => !!c.id && has(c.id, "paw")], ["parasol", c => c.slot === "bottom"], ["pennybun", c => c.slot === "top"]];
/** 旧蘑菇先触发 */
function mushrooms(s: State, id: Sp | null, slot: Slot | null) {
  const mine = dwellers(s.players[s.actor].trees);
  for (const [m, hit] of MUSHROOM) if (hit({ id, slot })) for (const d of mine) if (d.sp === m && d.turn < s.turn && s.step !== "over") { const was = s.players[s.actor].hand.length; if (was < HAND) { log(s, "fungi", s.actor, { sp: m }); draw(s, 1, m); } }
}
export const cost = (card: number, half: number, sapling = false) => sapling ? 0 : sp(face(card, half).sp).cost;
/** 付的每一张都带同样的颜色，才有奖励 */
export const matches = (card: number, half: number, pay: number[]) => pay.length > 0 && pay.every(c => shows(c, face(card, half).sym));
const pays = (s: State, cards: number[]) => { s.clearing.push(...cards); };

/** 免费放牌时有没有能放的 */
export const freeSpots = (p: { hand: number[]; trees: Tree[] }, icon: Icon) => p.hand.flatMap(card => CARDS[card].faces.flatMap((f, half) => f.slot && has(f.sp, icon) ? p.trees.flatMap((t, tree) => fits(t, card, half) ? [{ card, half, tree }] : []) : []));

function doAct(s: State, act: Act, from: Sp) {
  const p = s.players[s.actor], mine = dwellers(p.trees);
  switch (act.k) {
    case "draw": draw(s, act.n, from); break;
    case "drawPer": draw(s, act.per === "hare" ? mine.filter(d => d.sp === "hare").length : mine.filter(d => has(d.sp, "deer")).length, from); break;
    case "again": s.again++; log(s, "again", s.actor, { sp: from }); break;
    case "bear": { const n = s.clearing.length; p.cave.push(...s.clearing); log(s, "bear", s.actor, { count: n, cards: [...s.clearing] }); s.clearing = []; break; }
    case "free": if (freeSpots(p, act.icon).length) { s.ask = { k: "free", icon: act.icon, from }; s.step = "ask"; } else log(s, "skip", s.actor, { sp: from, none: true }); break;
    case "gnat": if (freeSpots(p, "bat").length) { s.ask = { k: "gnat" }; s.step = "ask"; } break;
    case "raccoon": case "mole": if (p.hand.length) { s.ask = { k: act.k }; s.step = "ask"; } break;
  }
}
/** 把排着队的事做完，碰到要人决定的就停。 */
function run(s: State) {
  while (s.step !== "over" && !s.ask && s.jobs.length) {
    const j = s.jobs.pop()!;
    if (j.k === "act") { doAct(s, j.act, j.from); continue; }
    const id = j.half < 0 ? null : face(j.card, j.half).sp; mushrooms(s, id, j.slot); if (!id || j.quiet || (s.step as string) === "over") continue;
    const { act, bonus } = sp(id);
    if (j.matched && bonus) { log(s, "bonus", s.actor, { sp: id }); for (const b of [...bonus].reverse()) s.jobs.push({ k: "act", act: b, from: id }); }
    if (act) s.jobs.push({ k: "act", act, from: id });
  }
  if (s.step === "over" || s.ask) return;
  if (s.clearing.length >= CLEARING) { log(s, "sweep", s.actor, { count: s.clearing.length }); s.clearing = []; }
  if (s.again > 0) s.again--; else s.actor = (s.actor + 1) % s.players.length;
  s.turn++; s.step = "turn"; log(s, "turn", s.actor);
}
const settled = (card: number, half: number, tree: number, matched: boolean, sapling = false, quiet = false): Job => ({ k: "resolve", card, half: sapling ? -1 : half, tree, slot: sapling ? null : face(card, half).slot, matched, ...(quiet ? { quiet } : {}) });
const answered = (s: State) => { s.ask = null; s.step = "turn"; };

/** 走一步。不合规矩就抛错，调用方负责回滚。 */
export function apply(s: State, seat: number, move: Move, _rnd?: Rng) {
  if (s.step === "over") fail("这局已经结束"); if (seat !== s.actor) fail("还没轮到你"); if (!move || typeof move !== "object") fail("请求格式错误");
  const p = s.players[seat], ids = (v: unknown): number[] => Array.isArray(v) && v.length <= HAND && v.every(Number.isInteger) ? v as number[] : fail("请求格式错误");
  if (s.ask) {
    const ask = s.ask;
    if (move.type === "SKIP") { log(s, "skip", seat, { ask: ask.k }); answered(s); return run(s); }
    if (ask.k === "free" && move.type === "FREE") {
      if (!CARDS[move.card]?.faces[move.half] || !has(face(move.card, move.half).sp, ask.icon)) fail("要放一张带这个图标的牌");
      take(p, [move.card]); place(s, move.card, move.half, move.tree, false, { free: true }); answered(s); s.jobs.push(settled(move.card, move.half, move.tree, false, false, true)); return run(s);
    }
    if (ask.k === "gnat" && move.type === "GNAT") {
      const plays = Array.isArray(move.plays) ? move.plays.slice(0, HAND) : fail("请求格式错误"); if (plays.some(x => !CARDS[x?.card]?.faces[x.half] || !has(face(x.card, x.half).sp, "bat"))) fail("只能放蝙蝠");
      take(p, plays.map(x => x.card)); for (const x of plays) place(s, x.card, x.half, x.tree, false, { free: true }); answered(s); for (const x of [...plays].reverse()) s.jobs.push(settled(x.card, x.half, x.tree, false, false, true)); return run(s);
    }
    if (ask.k === "raccoon" && move.type === "CAVE") { const cards = ids(move.cards); take(p, cards); p.cave.push(...cards); log(s, "cave", seat, { count: cards.length }); answered(s); draw(s, cards.length, "raccoon"); return run(s); }
    if (ask.k === "mole" && move.type === "MOLE") {
      const plays = Array.isArray(move.plays) ? move.plays.slice(0, HAND) : fail("请求格式错误"); for (const x of plays) if (!CARDS[x?.card]?.faces[x.sapling ? 0 : x.half]) fail("请求格式错误");
      const order = move.order ?? plays.map((_, i) => i); if (order.length !== plays.length || new Set(order).size !== plays.length || order.some(i => !plays[i])) fail("结算顺序不对");
      take(p, plays.flatMap(x => [x.card, ...ids(x.pay)])); const jobs: Job[] = [];
      for (const x of plays) { if (x.pay.length !== cost(x.card, x.half, x.sapling)) fail("付的牌数不对"); pays(s, x.pay); const tree = place(s, x.card, x.half, x.tree, !!x.sapling, { pay: x.pay }); if (face(x.card, x.sapling ? 0 : x.half).slot === null || x.sapling) sprout(s); if ((s.step as string) === "over") return; jobs.push(settled(x.card, x.half, tree, !x.sapling && matches(x.card, x.half, x.pay), x.sapling)); }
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
  s.jobs.push(settled(m.card, m.half, tree, !m.sapling && matches(m.card, m.half, pay), m.sapling)); run(s);
}
export const waiting = (s: State) => s.step === "over" ? [] : [s.actor];

/* ---------- 算分 ---------- */
const FLIES = [0, 0, 3, 6, 12, 20];
export interface Count { trees: number; linden: number }
/** 紫木蜂让它住的那棵树多算一棵 */
export function treeCount(trees: Tree[], only?: TreeId) { return trees.filter(t => !only || treeSp(t) === only).reduce((a, t) => a + 1 + [...t.slots.left, ...t.slots.right].filter(d => face(d.card, d.half).sp === "carpenterbee").length, 0); }
export const isFull = (t: Tree) => (Object.keys(t.slots) as Slot[]).every(k => t.slots[k].length);
export const counted = (trees: Tree[]): Count => ({ trees: treeCount(trees), linden: treeCount(trees, "linden") });
/** 每棵树、每个住户各得几分。整组算分的（蝴蝶、七叶树、火蝾螈、萤火虫）只在 lines 里合计。 */
export function score(trees: Tree[], cave: number, others: Count[]): { total: number; lines: Line[]; /** 每张牌自己得几分；成套算的不在里面 */ each: Map<number, number> } {
  const all = dwellers(trees), n = (id: Sp) => all.filter(d => d.sp === id).length, icon = (i: Icon) => all.filter(d => has(d.sp, i)).length, me = counted(trees), kinds = new Set(trees.map(treeSp).filter(Boolean)).size, full = trees.filter(isFull).length;
  const plants = icon("plant"), bats = icon("bat"), batKinds = BATS.filter(n).length, hares = n("hare"), deer = icon("deer"), roots = all.filter(d => d.slot === "bottom").length, colour = new Map<TreeId, number>();
  for (const t of trees) { const id = treeSp(t); if (id) colour.set(id, (colour.get(id) ?? 0) + 1); } for (const d of all) colour.set(d.sym, (colour.get(d.sym) ?? 0) + 1);
  const each = new Map<number, number>(), lines = new Map<Sp | "cave", Line>(), add = (id: Sp | "cave", points: number, count = 1) => { const l = lines.get(id) ?? { sp: id, count: 0, points: 0 }; l.count += count; l.points += points; lines.set(id, l); return points; };
  const mostLinden = others.every(o => me.linden >= o.linden), mostTrees = others.every(o => me.trees >= o.trees), beeches = treeCount(trees, "beech");
  for (const t of trees) each.set(t.card, plant(t)); function plant(t: Tree) { switch (treeSp(t)) {
    case "linden": return add("linden", mostLinden ? 3 : 1); case "oak": return add("oak", kinds >= 8 ? 10 : 0); case "fir": return add("fir", 2 * Object.values(t.slots).flat().length); case "birch": return add("birch", 1);
    case "beech": return add("beech", beeches >= 4 ? 5 : 0); case "maple": return add("maple", trees.length); case "douglas": return add("douglas", 5); case "chestnut": return add("chestnut", 0); default: return 0;
  } }
  if (lines.has("chestnut")) lines.get("chestnut")!.points = Math.min(7, treeCount(trees, "chestnut")) ** 2;
  for (const d of all) {
    const host = treeSp(d.tree);
    const v = (() => { switch (d.sp) {
      case "bullfinch": return 2 * icon("insect"); case "chaffinch": return host === "beech" ? 5 : 0; case "jay": return 3; case "goshawk": return 3 * icon("bird"); case "woodpecker": return mostTrees ? 10 : 0; case "owl": case "turtle": return 5; case "squirrel": return host === "oak" ? 5 : 0;
      case "blackberry": return 2 * plants; case "strawberry": return kinds >= 8 ? 10 : 0; case "moss": return me.trees >= 10 ? 10 : 0; case "fern": return 6 * icon("amphibian"); case "toad": return d.tree.slots.bottom.length === 2 ? 5 : 0; case "frog": return 5 * n("gnat"); case "ant": return 2 * roots; case "stagbeetle": return icon("paw"); case "hedgehog": return 2 * icon("butterfly");
      case "barbastelle": case "bechstein": case "longeared": case "horseshoe": return batKinds >= 3 ? 5 : 0; case "marten": return 5 * full; case "badger": return 2; case "dormouse": return [...d.tree.slots.left, ...d.tree.slots.right].some(x => has(face(x.card, x.half).sp, "bat")) ? 15 : 0;
      case "hare": return hares; case "lynx": return n("roe") ? 10 : 0; case "fox": return 2 * hares; case "wolf": return 5 * deer; case "fallow": return 3 * icon("hoof"); case "reddeer": return trees.length + plants; case "roe": return 3 * colour.get(d.sym)!; case "squeaker": return 1; case "boar": return n("squeaker") ? 10 : 0; case "gnat": return bats;
      default: return 0; } })();
    each.set(d.card, add(d.sp, v));
  }
  if (lines.has("salamander")) lines.get("salamander")!.points = [0, 5, 15, 25][Math.min(3, n("salamander"))];
  if (lines.has("fireflies")) lines.get("fireflies")!.points = [0, 0, 10, 15, 20][Math.min(4, n("fireflies"))];
  // 蝴蝶：第一套收每种一只，第二套再收剩下的，这样总分最高
  const flies = BUTTERFLIES.map(n); let flying = 0; for (let k = 0; k < Math.max(...flies); k++) flying += FLIES[flies.filter(x => x > k).length];
  const first = BUTTERFLIES.find(n); if (first) lines.get(first)!.points = flying;
  if (cave) add("cave", cave, cave);
  const list = [...lines.values()]; return { total: list.reduce((a, l) => a + l.points, 0), lines: list, each };
}
export function tally(players: { trees: Tree[]; cave: unknown[] }[]): Result {
  const counts = players.map(p => counted(p.trees)), all = players.map((p, i) => score(p.trees, p.cave.length, counts.filter((_, j) => j !== i))), scores = all.map(x => x.total), best = Math.max(...scores);
  return { scores, lines: all.map(x => x.lines), winners: scores.flatMap((v, i) => v === best ? [i] : []) };
}

/* ---------- 每个人看得到的 ---------- */
export interface PlayerView { hand: number[] | null; held: number; cave: number; trees: Tree[]; score: number }
export interface View { me: number; n: number; players: PlayerView[]; deck: number; clearing: number[]; winter: number; actor: number; starter: number; turn: number; step: State["step"]; ask: Ask | null; again: number; seq: number; events: Ev[]; result: Result | null }
/** 牌堆里还有什么、别人手里和山洞里是什么牌，都不发给网页。 */
export function viewFor(s: State, me: number): View {
  const now = s.result ?? tally(s.players);
  return {
    me, n: s.players.length, players: s.players.map((p, i) => ({ hand: i === me ? [...p.hand] : null, held: p.hand.length, cave: p.cave.length, trees: p.trees.map(t => t.sapling && i !== me ? { ...t, card: -1 } : t), score: now.scores[i] })),
    deck: s.deck.length, clearing: s.clearing, winter: s.winter, actor: s.actor, starter: s.starter, turn: s.turn, step: s.step, ask: s.ask, again: s.again, seq: s.seq, result: s.result,
    events: s.events.slice(-120).map(e => e.p === me ? e : e.t === "draw" && e.deck || e.t === "place" && e.sapling ? (({ card: _c, ...rest }) => rest)(e) as Ev : e),
  };
}
export const isTreeId = (id: string): id is TreeId => (TREES as readonly string[]).includes(id);
export { SPECIES };
