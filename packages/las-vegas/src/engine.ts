import { ACTIONS, BOX, CASINOS, DOUBLE, EDITIONS, FIFTY, FINE, FIVE, FLOOR, GOLD, GRAY_GROUPS, GRAY_SLOTS, GRAY_START, MODS, MOD_IDS, NICE, ON_PLACE, PAYDAY, POT, prizeText, PUNCH, RAINBOW, SIGN, TILE_IDS, TILES, worthAtDeal, type EditionId, type ModId, type Prize, type TileId } from "./data.ts";
export * from "./data.ts";

/** 骰子的主人：座位号；-1 是中立骰，-2 是灰骰。 */
export const NEUTRAL = -1, GRAY = -2;
export interface Die { id: number; o: number; big?: true; kick?: true; /** 开奖前临时加的黑骰 */ black?: true; /** 点数；手里没掷过的没有 */ f?: number }
export interface Casino { notes: number[]; dice: Die[] }
export interface Tile { id: TileId; at: number }
export interface Player {
  dice: Die[]; chips: number; notes: number[]; /** 开奖前看不到金额时，这里是张数 */ hid?: number;
  /** 行动牌；别人的显示 -1 */ card: number | null; bonus: number | null; mark: number; hit: boolean;
  again: boolean; won: number; stat: { first: number; ties: number; best: number };
}
export interface Options { edition: EditionId; /** 豪华版每轮放几块特别玩法，0 是入门玩法 */ tiles: number; mods: ModId[]; /** 人少时加中立骰 */ neutral: boolean; /** 新版的老虎机 */ slot: boolean; /** 豪华版入门玩法加行动牌 */ cards: boolean; /** 大家的钱都摊开 */ open: boolean }
export interface Fxe { t: string; p: number; [k: string]: unknown }
export type Ask =
  | { k: "punch"; seat: number } | { k: "guess"; seat: number; by: number; hid?: number }
  | { k: "fifty"; seat: number; sum: number; pos: number } | { k: "sign"; seat: number; at: number }
  | { k: "block"; seat: number } | { k: "gray"; seat: number } | { k: "double"; seat: number; at: number }
  | { k: "nice"; seat: number; at: number; dice: number[] } | { k: "choice"; seat: number; at: number; dice: [number, number] }
  | { k: "prime"; seat: number; dice: [number, number] } | { k: "split"; seat: number; by: number } | { k: "box"; seat: number; sizes: [number, number]; hid?: [number[], number[]] }
  | { k: "kick"; seat: number; at: number } | { k: "after"; seat: number } | { k: "early"; seat: number; at: number }
  | { k: "third"; seat: number } | { k: "put"; seat: number; value: number } | { k: "tie"; seat: number; at: number[] } | { k: "swap"; seat: number; value: number } | { k: "take"; seat: number; at: number; rank: number };
type Task =
  | { k: "kick"; at: number; ids: number[] } | { k: "tile"; at: number } | { k: "second" } | { k: "after" } | { k: "end" } | { k: "next"; from: number }
  | { k: "prime" } | { k: "third"; seat: number } | { k: "rainbow"; at?: number } | { k: "snap" } | { k: "tie"; seat: number }
  | { k: "pay"; at: number; early?: true } | { k: "rank"; at: number; order: number[]; i: number; early?: true } | { k: "box"; seat: number }
  | { k: "extras" } | { k: "fine" } | { k: "close" };
export interface Board {
  pot: number; sign: { at: number | null; pos: number }; bar: Die[]; five: number | null; power: number | null;
  groups: number[]; slots: number[]; double: Die[]; nice: (Die | null)[]; gold: Die | null; poor: number[];
}
export interface State {
  n: number; opts: Options; round: number; rounds: number; start: number; actor: number;
  /** turn 还没掷；place 掷完了；ask 有人要做选择；rest 看本轮结果；over 打完 */
  phase: "turn" | "place" | "ask" | "rest" | "over";
  players: Player[]; casinos: Casino[]; tiles: Tile[]; board: Board; usedTiles: string[];
  deck: number[]; deckLeft: number; pools: number[][];
  ask: Ask | null; queue: Task[];
  /** 这回合放到哪了 */ placed: { at: number; ids: number[] } | null; /** 这回合已经重掷过 */ rerolled: boolean; /** 必须放两家：谁要求的 */ two: number | null; second: number | null;
  early: { seat: number; at: number; ripe: boolean }[]; ties: Record<number, number>; top: (number | null)[];
  ready: boolean[]; report: Report[]; winners: number[]; last: number;
  events: Fxe[]; log: { p: number; r: number; text: string }[];
}
export interface Report { at: number; wins: { o: number; v: number; w: number }[]; ties: number[]; left: number[]; note?: string }
export type OneDie = { add: { die: number; at: number } } | { take: { die: number; at: number } };
export type Move =
  | { type: "ROLL" } | { type: "REROLL" } | { type: "PLACE"; face: number; at: number } | { type: "PAIR"; face: number; at: number } | { type: "PASS" }
  | { type: "MANUAL"; die: number; at: number } | { type: "SKIP"; die?: number } | { type: "BACK"; at: number; dice: number[] }
  | { type: "MORE"; dice: number[] } | { type: "TWO" } | { type: "EARLY"; at: number }
  | { type: "PUNCH"; n: number } | { type: "GUESS"; n: number } | { type: "FIFTY"; go: "stop" | "high" | "low" } | { type: "SIGN"; at: number | null }
  | { type: "BLOCK"; group: number; at: number } | { type: "GRAY"; from: number; slot: number; one?: OneDie } | { type: "DOUBLE"; dice: number[] }
  | { type: "NICE"; die: number } | { type: "CHOICE"; pick: 0 | 1; at?: number; one?: OneDie; die?: number } | { type: "PRIME"; use: [boolean, boolean] }
  | { type: "SPLIT"; a: number[] } | { type: "BOX"; pick: 0 | 1 } | { type: "KICK"; die: number } | { type: "YES"; at?: number; value?: number } | { type: "NO" } | { type: "READY" };
type Rnd = (n: number) => number;
const fail = (m: string): never => { throw Error(m); };
const shuffle = <T>(l: T[], rnd: Rnd) => { for (let i = l.length - 1; i > 0; i--) { const j = rnd(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

/* ── 查询 ── */
export const weight = (d: Die) => d.big ? 2 : 1;
export const weigh = (l: Die[]) => l.reduce((a, d) => a + weight(d), 0);
export const has = (s: State, m: ModId) => s.opts.edition === "classic" && s.opts.mods.includes(m);
export const tileAt = (s: State, at: number) => s.tiles.find(t => t.at === at) ?? null;
export const tileOf = (s: State, id: TileId) => s.tiles.find(t => t.id === id) ?? null;
export const closed = (s: State, at: number) => s.board.sign.at === at;
/** 各家各人的颗数，多的在前。 */
export function counts(dice: Die[]) { const m = new Map<number, number>(); for (const d of dice) m.set(d.o, (m.get(d.o) ?? 0) + weight(d)); return [...m].map(([o, w]) => ({ o, w })).sort((a, b) => b.w - a.w); }
/** 去掉平手后的名次。老虎机不取消平手，改比点数总和和最大的一颗。 */
export function ranked(s: State, at: number, dice = s.casinos[at].dice): { order: { o: number; w: number }[]; ties: number[] } {
  const all = counts(dice);
  if (at === 6) {
    const key = (o: number) => { const l = dice.filter(d => d.o === o); return [weigh(l), sum(l.map(d => d.f!)), Math.max(...l.map(d => d.f!))]; };
    const cmp = (a: number, b: number) => { const x = key(a), y = key(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; };
    all.sort((a, b) => cmp(a.o, b.o)); const ties = all.filter(a => all.some(b => a !== b && !cmp(a.o, b.o))).map(a => a.o);
    return { order: all.filter(a => !ties.includes(a.o)), ties };
  }
  const lucky = s.ties[at]; let ties = all.filter(a => all.some(b => a !== b && a.w === b.w)).map(a => a.o);
  if (lucky !== undefined && ties.includes(lucky)) ties = ties.filter(o => o !== lucky);
  return { order: all.filter(a => !ties.includes(a.o)), ties };
}
export const sorted = (notes: number[]) => [...notes].sort((a, b) => worthAtDeal(b) - worthAtDeal(a));
/** 现在开奖的话，每张钞票归谁。 */
export function standing(s: State, at: number, dice?: Die[]) { const { order, ties } = ranked(s, at, dice), notes = sorted(s.casinos[at].notes); return { ties, order, notes: notes.map((v, i) => ({ v, o: order[i]?.o ?? null })) }; }
export const cash = (p: Player) => sum(p.notes);
export const total = (s: State, p: Player) => cash(p) + p.chips + (has(s, "bonus") ? 5 * p.mark : 0);
/** 掷完后能放的地方。 */
export function places(s: State): { face: number; at: number }[] {
  if (s.phase !== "place") return []; const out: { face: number; at: number }[] = [], faces = [...new Set(s.players[s.actor].dice.flatMap(d => d.f ?? []))].sort();
  for (const face of faces) { if (s.second !== face - 1 && !closed(s, face - 1)) out.push({ face, at: face - 1 }); if (slotFree(s, face) && s.second !== 6) out.push({ face, at: 6 }); }
  return out;
}
export const slotFree = (s: State, face: number) => s.casinos.length > 6 && !s.casinos[6].dice.some(d => d.f === face);
export const stuck = (s: State) => s.phase === "place" && !places(s).length;
export const canReroll = (s: State) => s.phase === "place" && s.second === null && !s.rerolled && (s.players[s.actor].again || s.players[s.actor].card === 5);
export const pairs = (s: State) => { const d = s.players[s.actor].dice; return s.phase === "place" && s.players[s.actor].card === 7 ? [1, 2, 3, 4, 5, 6].filter(f => d.filter(x => x.f === f).length === 2) : []; };
export const waiting = (s: State): number[] => s.phase === "over" ? [] : s.phase === "rest" ? s.ready.flatMap((r, i) => r ? [] : [i]) : s.ask ? [s.ask.seat] : [s.actor];
/** 能不能放一颗、收一颗。 */
export const canOne = (s: State, seat: number) => s.players[seat].dice.length > 0 || s.casinos.some((c, at) => !closed(s, at) && c.dice.some(d => d.o === seat));
const others = (s: State, from: number) => Array.from({ length: s.n }, (_, i) => (from + i) % s.n);

/* ── 开局和每轮 ── */
const emptyBoard = (): Board => ({ pot: 0, sign: { at: null, pos: 0 }, bar: [], five: null, power: null, groups: [], slots: [], double: [], nice: [null, null, null, null, null, null], gold: null, poor: [] });
export function cleanOptions(o: Options, n: number): Options {
  const e = EDITIONS[o.edition], royale = o.edition === "royale";
  return { edition: o.edition, tiles: royale ? Math.max(0, Math.min(6, o.tiles)) : 0, mods: o.edition === "classic" ? MOD_IDS.filter(m => o.mods.includes(m) && n <= MODS[m].max) : [], neutral: o.neutral && n <= 4 && e.max >= n, slot: o.edition === "new" && o.slot, cards: royale && !o.tiles && o.cards, open: !!o.open };
}
export function setup(n: number, raw: Options, rnd: Rnd, start = 0): State {
  const e = EDITIONS[raw.edition] ?? fail("没有这个版本"); if (n < e.min || n > e.max) fail(`${e.name}需要 ${e.min}–${e.max} 名玩家`);
  const opts = cleanOptions(raw, n), deck = Object.entries(e.notes).flatMap(([v, c]) => Array<number>(c).fill(Number(v)));
  if (opts.mods.includes("notes")) deck.push(...Array<number>(5).fill(10), ...Array<number>(6).fill(RAINBOW)); shuffle(deck, rnd);
  const pools = opts.edition === "royale" ? [0, 1, 2].map(() => deck.splice(0, 12)) : [];
  const s: State = {
    n, opts, round: 0, rounds: e.rounds, start, actor: start, phase: "turn", casinos: [], tiles: [], board: emptyBoard(), usedTiles: [], deck, deckLeft: 0, pools, ask: null, queue: [], placed: null, rerolled: false, two: null, second: null, early: [], ties: {}, top: [], ready: [], report: [], winners: [], last: start, events: [], log: [],
    players: Array.from({ length: n }, (): Player => ({ dice: [], chips: 0, notes: [], card: null, bonus: null, mark: 1, hit: false, again: false, won: 0, stat: { first: 0, ties: 0, best: 0 } })),
  };
  startRound(s, rnd); s.deckLeft = s.deck.length; return s;
}
function startRound(s: State, rnd: Rnd) {
  const e = EDITIONS[s.opts.edition], ed = s.opts.edition, six = [0, 1, 2, 3, 4, 5]; let id = 0; s.round++; s.phase = "turn"; s.actor = s.start; s.board = emptyBoard(); s.tiles = []; s.ask = null; s.queue = []; s.placed = null; s.two = null; s.second = null; s.rerolled = false; s.early = []; s.ties = {}; s.top = []; s.ready = []; s.report = [];
  s.casinos = Array.from({ length: s.opts.slot || has(s, "slot") ? 7 : 6 }, () => ({ notes: [], dice: [] }));
  // 钞票
  if (ed === "royale") {
    const pool = s.pools.shift()!, two = six.map(i => [pool[i * 2], pool[i * 2 + 1]].sort((a, b) => b - a)).sort((a, b) => sum(a) - sum(b) || a[0] - b[0]); two.forEach((p, i) => { s.casinos[i].notes = p; });
  } else if (ed === "new") for (const c of s.casinos) c.notes = sorted(s.deck.splice(0, 2));
  else { const floor = has(s, "notes") || s.n > 5 ? FLOOR[s.n] : 5; for (const c of s.casinos) { while (sum(c.notes.map(worthAtDeal)) < floor && s.deck.length) c.notes.push(s.deck.shift()!); c.notes = sorted(c.notes); } }
  // 骰子
  const swap = has(s, "big") ? 1 : 0, kick = has(s, "kick") ? 1 : 0, extra = !s.opts.neutral || ed === "royale" ? 0 : ed === "new" ? [0, 0, 3, 2, 1][s.n] : [0, 0, 4, 2, 2][s.n];
  s.players.forEach((p, i) => {
    p.dice = []; const put = (d: Omit<Die, "id">) => p.dice.push({ id: ++id, ...d });
    for (let k = 0; k < e.small - swap - kick; k++) put({ o: i }); for (let k = 0; k < e.big + swap; k++) put({ o: i, big: true }); if (kick) put({ o: i, kick: true }); for (let k = 0; k < extra; k++) put({ o: NEUTRAL });
    if (ed === "royale") p.chips += 2; p.card = null; p.bonus = null; p.hit = false; p.again = false; p.won = 0;
  });
  s.events.push({ t: "round", p: -1, r: s.round });
  const drop = (d: Omit<Die, "id" | "f">, at = rnd(6)) => { s.casinos[at].dice.push({ id: ++id, ...d, f: at + 1 }); return at; };
  if (s.opts.neutral && (ed === "royale" || ed === "classic" && s.n === 3)) { const to = Array.from({ length: ed === "royale" ? 8 : 2 }, (_, k) => drop({ o: NEUTRAL, ...(k === 7 ? { big: true as const } : {}) })); s.events.push({ t: "neutral", p: -1, to }); }
  // 豪华版的特别玩法
  if (s.opts.tiles) {
    let left = [..."ABCDEFGH"].filter(x => !s.usedTiles.some(u => u[0] === x)); if (left.length < s.opts.tiles) { s.usedTiles = []; const more = shuffle([..."ABCDEFGH"].filter(x => !left.includes(x)), rnd); left = [...left, ...more.slice(0, s.opts.tiles - left.length)]; }
    s.tiles = shuffle(left, rnd).slice(0, s.opts.tiles).map((x, at) => ({ id: (x + (1 + rnd(2))) as TileId, at })); s.usedTiles.push(...s.tiles.map(t => t.id));
    const b = s.board; b.groups = [...GRAY_GROUPS]; b.slots = [...GRAY_SLOTS]; if (tileOf(s, "F2")) GRAY_START.forEach((n, at) => { for (let k = 0; k < n; k++) drop({ o: GRAY }, at); });
  }
  if (has(s, "bonus")) { const l = shuffle([3, 3, 4, 4, 5, 5, 6, 6, 7, 7], rnd); s.players.forEach((p, i) => { p.bonus = l[i]; }); }
  if (has(s, "action") || s.opts.cards) { const l = shuffle(Object.keys(ACTIONS).map(Number), rnd); s.players.forEach((p, i) => { p.card = l[i]; }); }
  s.events.push({ t: "turn", p: s.actor }); reveal(s);
}
/** 「平手我赢」要在自己第一次行动时亮出来。 */
function reveal(s: State) { const p = s.players[s.actor]; if (p.card === 4) { p.card = null; s.ties[-1 - s.actor] = 1; use(s, s.actor, 4); } }
const winsTie = (s: State, seat: number) => s.ties[-1 - seat] === 1;

/* ── 小动作 ── */
const say = (s: State, p: number, text: string) => { s.log.push({ p, r: s.round, text }); if (s.log.length > 240) s.log.shift(); };
function use(s: State, seat: number, card: number) { s.events.push({ t: "card", p: seat, id: card }); say(s, seat, `用了「${ACTIONS[card].name}」`); }
function spend(s: State, seat: number, card: number) { if (s.players[seat].card !== card) fail("你手里没有这张行动牌"); s.players[seat].card = null; use(s, seat, card); }
/** 从银行付奖。有正好的面额就拿那一张。 */
function reward(s: State, seat: number, prize: Prize, why: string) {
  const p = s.players[seat]; if (prize.chips) p.chips += prize.chips;
  if (prize.cash) { const i = s.deck.indexOf(prize.cash); if (i >= 0) s.deck.splice(i, 1); p.notes.push(prize.cash); p.won += prize.cash; }
  s.events.push({ t: "prize", p: seat, why, cash: prize.cash ?? 0, chips: prize.chips ?? 0 }); if (prize.cash || prize.chips) say(s, seat, `${TILES[why as TileId]?.name ?? why}：得 ${prizeText(prize)}`);
}
const recycle = (s: State, v: number) => { if (s.opts.edition !== "new" && v !== RAINBOW) s.deck.push(v); };
const roll2 = (rnd: Rnd): [number, number] => [1 + rnd(6), 1 + rnd(6)];
const from = (l: Die[], id: number) => { const i = l.findIndex(d => d.id === id); return i < 0 ? fail("没有这颗骰子") : l.splice(i, 1)[0]; };
const okPlace = (s: State, at: number) => { if (!Number.isInteger(at) || at < 0 || at > 5) fail("没有这家赌场"); if (closed(s, at)) fail("这家挂着禁止牌，不能动"); return at; };
/** 多放一颗或收回一颗，不触发那家的玩法。 */
function one(s: State, seat: number, o: OneDie | undefined) {
  if (!o) return fail("先选要放还是要收回");
  if ("add" in o) { const at = okPlace(s, o.add.at), d = from(s.players[seat].dice, o.add.die); d.f = at + 1; s.casinos[at].dice.push(d); s.events.push({ t: "move", p: seat, ids: [d.id], to: at }); say(s, seat, `多放一颗到${CASINOS[at]}`); return; }
  const at = okPlace(s, o.take.at), c = s.casinos[at], d = c.dice.find(x => x.id === o.take.die && x.o === seat) ?? fail("只能收回自己的骰子"); home(s, from(c.dice, d.id)); s.events.push({ t: "back", p: seat, ids: [d.id], from: at }); say(s, seat, `从${CASINOS[at]}收回一颗`);
}
/** 骰子回到主人手里。中立骰没有主人，这轮就不用了。 */
function home(s: State, d: Die) { delete d.f; if (d.o >= 0) s.players[d.o].dice.push(d); }
/** 有人不再独占最多，包场牌就要还回来。 */
function checkPower(s: State) { const t = tileOf(s, "D2"), b = s.board; if (t && b.power !== null && lead(s, t.at) !== b.power) { s.events.push({ t: "power", p: b.power, off: true }); b.power = null; } }
const lead = (s: State, at: number) => { const l = counts(s.casinos[at].dice); return l.length && (l.length === 1 || l[0].w > l[1].w) ? l[0].o : null; };

function ask(s: State, a: Ask) { s.ask = a; s.phase = "ask"; }

/** 触发一块特别玩法。 */
function activate(s: State, t: Tile, seat: number, rnd: Rnd) {
  const b = s.board, at = t.at; s.events.push({ t: "tile", p: seat, id: t.id, at });
  switch (t.id) {
    case "A1": ask(s, { k: "punch", seat }); break;
    case "A2": { const d = roll2(rnd), win = d[0] + d[1] === 7 || d[0] === d[1]; s.events.push({ t: "black", p: seat, dice: d, win, why: "A2" }); if (win) { reward(s, seat, { cash: POT[b.pot] }, "A2"); b.pot = 0; } else { b.pot = Math.min(POT.length - 1, b.pot + 1); say(s, seat, `没中彩池，彩池${b.pot === POT.length - 1 ? "是" : "涨到"} ${POT[b.pot]} 万`); } break; }
    case "B2": { const d = roll2(rnd); s.events.push({ t: "black", p: seat, dice: d, why: "B2" }); ask(s, { k: "fifty", seat, sum: d[0] + d[1], pos: 0 }); break; }
    case "C1": if (b.five === null && weigh(s.casinos[at].dice.filter(d => d.o === seat)) >= 5) { b.five = seat; s.events.push({ t: "five", p: seat }); say(s, seat, "先到五颗，开奖时多拿 10 万"); } break;
    case "D1": reward(s, seat, PAYDAY[s.casinos.slice(0, 6).filter(c => c.dice.some(d => d.o === seat)).length], "D1"); break;
    case "D2": if (lead(s, at) === seat && b.power !== seat) { b.power = seat; s.events.push({ t: "power", p: seat }); say(s, seat, "拿到包场牌"); } break;
    case "E1": ask(s, { k: "sign", seat, at }); break;
    case "E2": {
      const caught: number[] = []; for (const i of others(s, seat + 1)) { if (i === seat) continue; const own = s.players[i].dice.filter(d => d.o === i); if (!own.length || b.bar.filter(d => d.o === i).length >= 2) continue; const d = own.find(x => !x.big) ?? own[0]; b.bar.push(from(s.players[i].dice, d.id)); caught.push(d.id); }
      const back = b.bar.filter(d => d.o === seat); b.bar = b.bar.filter(d => d.o !== seat); back.forEach(d => home(s, d)); s.events.push({ t: "bar", p: seat, ids: caught, back: back.map(d => d.id) }); say(s, seat, `把对手的 ${caught.length} 颗骰子关进酒吧${back.length ? `，拿回自己的 ${back.length} 颗` : ""}`); break;
    }
    case "F1": if (b.groups.some(Boolean)) ask(s, { k: "block", seat }); break;
    case "F2": if (s.casinos.some((c, i) => !closed(s, i) && c.dice.some(d => d.o === GRAY)) && b.slots.some(Boolean)) ask(s, { k: "gray", seat }); break;
    case "G2": if (!closed(s, at) && s.casinos[at].dice.some(d => d.o === seat)) ask(s, { k: "double", seat, at }); break;
    case "H1": { const dice = [...s.players[seat].dice.filter(d => d.f && d.o === seat).map(d => d.id), ...(s.placed?.at === at ? s.placed.ids : []).filter(id => s.casinos[at].dice.some(d => d.id === id && d.o === seat))]; if (dice.length) ask(s, { k: "nice", seat, at, dice }); break; }
    case "H2": { const d = roll2(rnd); s.events.push({ t: "black", p: seat, dice: d, why: "H2" }); ask(s, { k: "choice", seat, at, dice: d }); break; }
  }
}
/** 黑骰任选里，这个点数现在能不能用。 */
export function choiceOpen(s: State, face: number) { const a = s.ask; if (a?.k !== "choice") return false; const seat = a.seat; return face === 4 ? otherTiles(s, a.at).length > 0 : face === 5 ? canOne(s, seat) : face === 6 ? s.players[seat].dice.some(d => d.o === seat) : true; }
export const otherTiles = (s: State, at: number) => s.tiles.filter(t => t.at !== at && ON_PLACE.includes(t.id) && !closed(s, t.at));

/* ── 流程 ── */
function prePay(s: State): Task[] {
  const seats = others(s, s.start), q: Task[] = [];
  if (tileOf(s, "B1")) q.push({ k: "prime" }); for (const seat of seats) if (s.players[seat].card === 6) q.push({ k: "third", seat });
  q.push({ k: "rainbow" }, { k: "snap" }); for (const seat of seats) if (winsTie(s, seat)) q.push({ k: "tie", seat });
  s.casinos.forEach((_, at) => q.push({ k: "pay", at })); q.push({ k: "extras" }, { k: "fine" }, { k: "close" }); return q;
}
function run(s: State, rnd: Rnd) {
  for (let guard = 0; !s.ask && s.queue.length && guard < 400; guard++) { step(s, s.queue.shift()!, rnd); checkPower(s); }
  s.deckLeft = s.deck.length;
}
function step(s: State, t: Task, rnd: Rnd) {
  const seat = s.actor;
  switch (t.k) {
    case "kick": if (t.at < 6 && s.casinos[t.at].dice.some(d => !d.kick)) ask(s, { k: "kick", seat, at: t.at }); return;
    case "tile": { const x = tileAt(s, t.at); if (x && ON_PLACE.includes(x.id)) activate(s, x, seat, rnd); return; }
    case "second": { // 对手用了「两家都去」：还有别的点数就再放一家
      if (s.two === null || s.two === seat || s.second !== null || !s.placed) return; const hand = s.players[seat].dice; if (!hand.some(d => d.f)) return;
      s.second = s.placed.at; s.phase = "place"; if (!places(s).length) { s.second = null; s.phase = "turn"; return; } s.events.push({ t: "second", p: seat }); s.queue = []; s.ask = null; return;
    }
    case "after": { const c = s.players[seat].card; if (c === null || ![1, 2, 9, 10].includes(c)) return; if (c === 9 && (!s.placed || s.placed.at > 5 || !s.players[seat].dice.length)) return; if (c === 1 && !s.casinos.some(x => x.dice.some(d => d.o === seat))) return; ask(s, { k: "after", seat }); return; }
    case "end": {
      s.players[seat].dice.forEach(d => { delete d.f; }); s.second = null; const e = s.early.find(x => x.seat === seat); s.queue = [{ k: "next", from: seat }, ...s.queue];
      if (e?.ripe) { s.early = s.early.filter(x => x !== e); ask(s, { k: "early", seat, at: e.at }); } else if (e) e.ripe = true; return;
    }
    case "next": {
      for (const i of others(s, t.from + 1)) {
        if (s.two === i) s.two = null; const e = s.early.find(x => x.seat === i && x.ripe);
        if (s.players[i].dice.length) { s.actor = i; s.phase = "turn"; s.placed = null; s.rerolled = false; s.last = i; s.events.push({ t: "turn", p: i }); reveal(s); return; }
        if (e) { s.early = s.early.filter(x => x !== e); s.queue.unshift({ k: "next", from: i }); ask(s, { k: "early", seat: i, at: e.at }); return; }
      }
      s.placed = null; s.events.push({ t: "payday", p: -1 }); s.queue = prePay(s); return;
    }
    case "prime": { const x = tileOf(s, "B1")!, w = ranked(s, x.at).order[0]?.o; if (w === undefined || w < 0) return; const d = roll2(rnd); s.events.push({ t: "tile", p: w, id: "B1", at: x.at }, { t: "black", p: w, dice: d, why: "B1" }); if (d.every(f => closed(s, f - 1))) return; ask(s, { k: "prime", seat: w, dice: d }); return; }
    case "third": ask(s, { k: "third", seat: t.seat }); return;
    case "rainbow": s.casinos.forEach((c, at) => { if (t.at !== undefined && t.at !== at) return; c.notes.forEach((v, i) => { if (v !== RAINBOW) return; let x = RAINBOW; while (x === RAINBOW && s.deck.length) x = s.deck.shift()!; c.notes[i] = x || 4; s.events.push({ t: "rainbow", p: -1, at, v: c.notes[i] }); }); c.notes = sorted(c.notes); }); return;
    case "snap": { const x = tileOf(s, "C2"); if (!x) return; const w = s.players.map((_, i) => weigh(s.casinos[x.at].dice.filter(d => d.o === i))), low = Math.min(...w); s.board.poor = w.flatMap((v, i) => v === low ? [i] : []); return; }
    case "tie": { const at = s.casinos.flatMap((_, i) => i < 6 && ranked(s, i).ties.includes(t.seat) && s.ties[i] === undefined ? [i] : []); if (at.length) ask(s, { k: "tie", seat: t.seat, at }); return; }
    case "pay": {
      const c = s.casinos[t.at]; if (t.early) { if (!c.notes.length) return; } const r = ranked(s, t.at), rep: Report = { at: t.at, wins: [], ties: r.ties, left: [] };
      s.report = [...s.report.filter(x => x.at !== t.at || x.wins.length), rep]; if (r.ties.length) { s.events.push({ t: "tied", p: -1, at: t.at, who: r.ties }); for (const o of r.ties) if (o >= 0) s.players[o].stat.ties++; }
      s.queue.unshift({ k: "rank", at: t.at, order: r.order.map(x => x.o), i: 0, ...(t.early ? { early: true as const } : {}) }); return;
    }
    case "rank": {
      const c = s.casinos[t.at], rep = s.report.findLast(x => x.at === t.at)!, o = t.order[t.i];
      if (o === undefined || !c.notes.length) { rep.left = [...c.notes]; if (t.i === 0) s.events.push({ t: "nobody", p: -1, at: t.at, left: c.notes.length }); if (!t.early) { c.notes.forEach(v => recycle(s, v)); c.notes = []; } return; }
      if (t.i === 0) { s.top[t.at] = o; const x = tileOf(s, "G1"); if (x?.at === t.at && o >= 0) s.queue.unshift({ k: "box", seat: o }); }
      s.queue.unshift({ ...t, i: t.i + 1 });
      if (o >= 0 && t.at === 6 && has(s, "slot") && has(s, "bonus") && new Set(c.notes).size > 1) { ask(s, { k: "take", seat: o, at: t.at, rank: t.i }); return; }
      win(s, o, t.at, c.notes[0], t.i); return;
    }
    case "box": ask(s, { k: "split", seat: (t.seat + 1) % s.n, by: t.seat }); return;
    case "extras": {
      const b = s.board, g2 = tileOf(s, "G2"), h1 = tileOf(s, "H1"), h2 = tileOf(s, "H2");
      if (g2 && b.double.length) { const all = counts(b.double), ok = all.filter(a => !all.some(x => x !== a && x.w === a.w)); s.events.push({ t: "tile", p: -1, id: "G2", at: g2.at }); ok.slice(0, 2).forEach((x, i) => reward(s, x.o, { cash: DOUBLE[i] }, "G2")); }
      if (h1 && b.nice.some(Boolean)) { s.events.push({ t: "tile", p: -1, id: "H1", at: h1.at }); b.nice.forEach((d, i) => { if (d) reward(s, d.o, NICE[i], "H1"); }); }
      if (h2 && b.gold) { s.events.push({ t: "tile", p: -1, id: "H2", at: h2.at }); reward(s, b.gold.o, { cash: GOLD }, "H2"); }
      if (b.five !== null) reward(s, b.five, { cash: FIVE }, "C1"); return;
    }
    case "fine": for (const i of s.board.poor) { const paid = pay(s.players[i], FINE, s); s.players[i].won -= paid; s.events.push({ t: "fine", p: i, n: paid }); say(s, i, `在倒霉鬼那家骰子最少，交 ${paid} 万`); } return;
    case "close": close(s); return;
  }
}
/** 交钱：先出现金，可以找零；现金不够再拿筹码补，还不够就全交。返回实际交了多少。 */
export function pay(p: Player, amount: number, s?: State): number {
  const c = cash(p); if (c < amount) { const chips = Math.min(p.chips, amount - c); s?.deck.push(...p.notes); p.notes = []; p.chips -= chips; return c + chips; }
  // 正好凑得出就用张数最少的凑法，不然出最小够用的一张再找零
  let best: number[] | null = null; const l = [...p.notes].sort((a, b) => b - a);
  const go = (i: number, left: number, pick: number[]) => { if (!left) { if (!best || pick.length < best.length) best = [...pick]; return; } if (i >= l.length || best && pick.length >= best.length) return; if (l[i] <= left) go(i + 1, left - l[i], [...pick, l[i]]); go(i + 1, left, pick); };
  go(0, amount, []); let give = best as number[] | null, back = 0;
  if (!give) { const over = [...l].reverse().find(v => v > amount); give = over ? [over] : []; if (!over) { let t = 0; for (const v of [...l].reverse()) { give.push(v); t += v; if (t >= amount) break; } } back = sum(give) - amount; }
  for (const v of give) { p.notes.splice(p.notes.indexOf(v), 1); s?.deck.push(v); } if (back) p.notes.push(back); return amount;
}
function win(s: State, o: number, at: number, v: number, rank: number) {
  const c = s.casinos[at], rep = s.report.findLast(x => x.at === at)!, w = counts(c.dice).find(x => x.o === o)?.w ?? 0; c.notes.splice(c.notes.indexOf(v), 1); rep.wins.push({ o, v, w }); s.events.push({ t: "win", p: o, at, v, rank });
  if (o < 0) { recycle(s, v); return; }
  const p = s.players[o]; p.notes.push(v); p.won += v; p.stat.best = Math.max(p.stat.best, v); if (!rank) p.stat.first++; say(s, o, `${CASINOS[at]}赢了 ${v} 万`);
  if (p.bonus === v && !p.hit) { p.hit = true; p.mark = Math.min(6, p.mark + 1); s.events.push({ t: "hit", p: o, v }); say(s, o, `赢到目标钞票 ${v} 万，升到第 ${p.mark} 格`); }
  if (p.card === 8) ask(s, { k: "swap", seat: o, value: v });
}
function close(s: State) {
  s.phase = "rest"; s.ready = s.players.map(() => false); s.actor = -1; for (const p of s.players) { p.card = null; p.dice = []; }
  if (s.opts.edition === "royale") { let who: number | null = null; for (let at = 5; at >= 0 && who === null; at--) { const o = s.top[at]; if (typeof o === "number" && o >= 0) who = o; } s.start = who ?? (s.start + 1) % s.n; } else s.start = (s.start + 1) % s.n;
  s.events.push({ t: "rest", p: -1, last: s.round >= s.rounds });
}
export function ranking(s: State): number[] { const key = (i: number) => [total(s, s.players[i]), s.players[i].notes.length + (s.opts.edition === "royale" ? s.players[i].chips : 0)]; return s.players.map((_, i) => i).sort((a, b) => { const x = key(a), y = key(b); return y[0] - x[0] || y[1] - x[1]; }); }
function finish(s: State) {
  s.phase = "over"; const order = ranking(s), key = (i: number) => total(s, s.players[i]) * 1000 + s.players[i].notes.length + (s.opts.edition === "royale" ? s.players[i].chips : 0); s.winners = order.filter(i => key(i) === key(order[0])); s.events.push({ t: "over", p: s.winners[0] });
}

/* ── 玩家操作 ── */
export function apply(s: State, seat: number, m: Move, rnd: Rnd) {
  s.events = []; if (!m || typeof m !== "object") fail("请求格式错误"); if (s.phase === "over") fail("这局已经打完");
  if (m.type === "READY") { if (s.phase !== "rest") fail("现在不用确认"); if (s.ready[seat]) fail("你已经确认过了"); s.ready[seat] = true; if (s.ready.every(Boolean)) { if (s.round >= s.rounds) finish(s); else startRound(s, rnd); } s.deckLeft = s.deck.length; return; }
  if (!waiting(s).includes(seat)) fail("还没轮到你");
  if (s.ask) answer(s, s.ask, m, rnd); else act(s, seat, m, rnd); run(s, rnd);
}
function throwDice(s: State, seat: number, rnd: Rnd, again: boolean) { const d = s.players[seat].dice; d.forEach(x => { x.f = 1 + rnd(6); }); s.phase = "place"; s.events.push({ t: "roll", p: seat, ids: d.map(x => x.id), again }); }
function put(s: State, seat: number, dice: Die[], at: number) {
  const hand = s.players[seat].dice; for (const d of dice) { hand.splice(hand.indexOf(d), 1); s.casinos[at].dice.push(d); } s.placed = { at, ids: dice.map(d => d.id) }; s.events.push({ t: "place", p: seat, at, ids: dice.map(d => d.id) }); say(s, seat, `放 ${dice.length} 颗到${CASINOS[at]}`); s.phase = "turn";
  s.queue = [...(dice.some(d => d.kick) ? [{ k: "kick", at, ids: s.placed.ids } as Task] : []), { k: "tile", at }, { k: "second" }, { k: "after" }, { k: "end" }];
}
/** 收回自己在一家的骰子。 */
function takeBack(s: State, seat: number, at: number, ids: number[]) { const c = s.casinos[at] ?? fail("没有这家赌场"); if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length || ids.some(id => !c.dice.some(d => d.id === id && d.o === seat))) fail("挑这家里自己的骰子"); ids.forEach(id => home(s, from(c.dice, id))); s.events.push({ t: "back", p: seat, ids, from: at }); say(s, seat, `从${CASINOS[at]}收回 ${ids.length} 颗`); }
function act(s: State, seat: number, m: Move, rnd: Rnd) {
  const p = s.players[seat], start = s.phase === "turn", need = (ok: boolean, why = "现在不能这么做") => { if (!ok) fail(why); };
  switch (m.type) {
    case "ROLL": need(start); throwDice(s, seat, rnd, false); return;
    case "REROLL": need(canReroll(s), "这回合不能再重掷了"); if (!p.again) { spend(s, seat, 5); p.again = true; } s.rerolled = true; throwDice(s, seat, rnd, true); return;
    case "PASS": { need(s.phase === "place"); const free = stuck(s); if (!free) { need(s.opts.edition === "royale", "这个版本不能跳过"); need(s.second === null, "还得再放一家"); need(p.chips > 0, "没有筹码了"); p.chips--; } s.events.push({ t: "pass", p: seat, free }); say(s, seat, free ? "掷出的点数都放不了，这回合跳过" : "花 1 筹码，这回合不放"); s.phase = "turn"; s.queue = [{ k: "end" }]; return; }
    case "PLACE": { need(s.phase === "place", "先掷骰子"); need(places(s).some(x => x.face === m.face && x.at === m.at), "这些骰子不能放这家"); put(s, seat, p.dice.filter(d => d.f === m.face), m.at); return; }
    case "PAIR": { need(pairs(s).includes(m.face), "要刚好两颗一样"); need(Number.isInteger(m.at) && m.at >= 0 && m.at < 6 && m.at !== s.second && !closed(s, m.at), "不能放这家"); spend(s, seat, 7); const two = p.dice.filter(d => d.f === m.face); two.forEach(d => { d.f = m.at + 1; }); put(s, seat, two, m.at); return; }
    case "MANUAL": { need(start && s.board.power === seat, "拿着包场牌才行"); const at = okPlace(s, m.at), d = p.dice.find(x => x.id === m.die && x.o === seat) ?? fail("没有这颗骰子"); d.f = at + 1; put(s, seat, [d], at); return; }
    case "SKIP": { need(start); spend(s, seat, 3); if (m.die !== undefined) { const at = s.casinos.findIndex(c => c.dice.some(d => d.id === m.die && d.o === seat)); need(at >= 0, "只能收回自己的骰子"); takeBack(s, seat, at, [m.die]); } s.queue = [{ k: "end" }]; return; }
    case "BACK": { need(start); need(p.card === 1, "你手里没有这张行动牌"); need(Number.isInteger(m.at)); takeBack(s, seat, m.at, m.dice); spend(s, seat, 1); return; }
    default: fail("现在不能这么做");
  }
}
function answer(s: State, a: Ask, m: Move, rnd: Rnd) {
  const seat = a.seat, p = s.players[seat], b = s.board, need = (ok: boolean, why = "先做完眼前的选择") => { if (!ok) fail(why); }, done = () => { s.ask = null; if (s.phase === "ask") s.phase = "turn"; };
  const no = m.type === "NO";
  switch (a.k) {
    case "punch": if (m.type !== "PUNCH" || ![1, 2, 3].includes(m.n)) return fail("藏 1 到 3 个"); s.events.push({ t: "hide", p: seat }); s.ask = { k: "guess", seat: (seat + 1) % s.n, by: seat, hid: m.n }; return;
    case "guess": { if (m.type !== "GUESS" || ![1, 2, 3].includes(m.n)) return fail("猜 1 到 3"); const n = a.hid!, hit = n === m.n; done(); s.events.push({ t: "guess", p: seat, by: a.by, n, g: m.n, hit }); say(s, seat, `猜 ${m.n} 个，其实是 ${n} 个${hit ? "，猜中了" : ""}`); if (!hit) reward(s, a.by, PUNCH[n], "A1"); return; }
    case "fifty": {
      if (m.type !== "FIFTY") return fail("先决定收手还是继续猜"); if (m.go === "stop") { done(); reward(s, seat, FIFTY[a.pos], "B2"); return; } need(m.go === "high" || m.go === "low");
      const d = roll2(rnd), n = d[0] + d[1], ok = m.go === "high" ? n > a.sum : n < a.sum; s.events.push({ t: "black", p: seat, dice: d, win: ok, why: "B2" });
      if (!ok) { done(); say(s, seat, `猜大小：${a.sum} 之后掷出 ${n}，没猜中`); s.events.push({ t: "bust", p: seat }); return; }
      if (a.pos + 1 >= FIFTY.length - 1) { done(); reward(s, seat, FIFTY[FIFTY.length - 1], "B2"); return; } s.ask = { ...a, sum: n, pos: a.pos + 1 }; return;
    }
    case "sign": {
      if (m.type !== "SIGN" && !no) return fail("挑一家挂禁止牌"); const to = m.type === "SIGN" ? m.at : null; if (to === null || to === b.sign.at) { done(); say(s, seat, "没有挪禁止牌"); return; }
      need(Number.isInteger(to) && to >= 0 && to < 6 && to !== a.at, "不能挂在这家"); const prize = SIGN[b.sign.pos]; b.sign = { at: to, pos: (b.sign.pos + 1) % SIGN.length }; done(); s.events.push({ t: "sign", p: seat, at: to }); say(s, seat, `把禁止牌挂到${CASINOS[to]}`); if (prize.cash || prize.chips) reward(s, seat, prize, "E1"); return;
    }
    case "block": { if (m.type !== "BLOCK") return fail("挑一组灰骰"); const n = b.groups[m.group]; need(!!n, "这组已经用掉了"); const at = okPlace(s, m.at); b.groups[m.group] = 0; const base = 900 + m.group * 5, ids = Array.from({ length: n }, (_, k) => base + k); ids.forEach(id => s.casinos[at].dice.push({ id, o: GRAY, f: at + 1 })); done(); s.events.push({ t: "gray", p: seat, ids, to: at }); say(s, seat, `放 ${n} 颗灰骰到${CASINOS[at]}`); return; }
    case "gray": {
      if (no) { done(); return; } if (m.type !== "GRAY") return fail("挑一颗灰骰"); const at = okPlace(s, m.from), c = s.casinos[at], d = c.dice.find(x => x.o === GRAY) ?? fail("这家没有灰骰"); need([0, 1, 2].includes(m.slot) && b.slots[m.slot] > 0, "这格满了");
      if (m.slot === 2) one(s, seat, m.one); from(c.dice, d.id); b.slots[m.slot]--; done(); s.events.push({ t: "ungray", p: seat, ids: [d.id], from: at }); say(s, seat, `从${CASINOS[at]}搬走一颗灰骰`); if (m.slot < 2) reward(s, seat, m.slot ? { cash: 3 } : { chips: 1 }, "F2"); return;
    }
    case "double": { if (no) { done(); return; } if (m.type !== "DOUBLE") return fail("挑要加注的骰子"); const c = s.casinos[a.at]; need(Array.isArray(m.dice) && m.dice.length > 0 && new Set(m.dice).size === m.dice.length && m.dice.every(id => c.dice.some(d => d.id === id && d.o === seat)), "挑这家里自己的骰子"); m.dice.forEach(id => b.double.push(from(c.dice, id))); done(); s.events.push({ t: "double", p: seat, ids: m.dice, at: a.at }); say(s, seat, `挪 ${m.dice.length} 颗去加注`); return; }
    case "nice": {
      if (no) { done(); return; } if (m.type !== "NICE") return fail("挑一颗骰子占座"); need(a.dice.includes(m.die), "只能用刚掷出或刚放下的"); const c = s.casinos[a.at], hand = p.dice.some(d => d.id === m.die), d = from(hand ? p.dice : c.dice, m.die), i = d.f! - 1, old = b.nice[i]; b.nice[i] = d; done();
      s.events.push({ t: "seat", p: seat, ids: [d.id], slot: i, out: old?.id ?? null, at: a.at }); say(s, seat, `占了 ${i + 1} 点座位`); if (old) { if (closed(s, i)) home(s, old); else s.casinos[i].dice.push(old); } return;
    }
    case "choice": {
      if (no) { need(!a.dice.some(f => choiceOpen(s, f)), "挑一个点数"); done(); return; } if (m.type !== "CHOICE" || ![0, 1].includes(m.pick)) return fail("挑一颗黑骰"); const f = a.dice[m.pick]; need(choiceOpen(s, f), "这个点数现在用不了"); s.events.push({ t: "chose", p: seat, f });
      if (f < 4) { done(); reward(s, seat, f === 3 ? { cash: 3 } : { chips: f }, "H2"); return; }
      if (f === 4) { const t = otherTiles(s, a.at).find(x => x.at === m.at) ?? fail("挑要触发的玩法"); done(); activate(s, t, seat, rnd); return; }
      if (f === 5) { one(s, seat, m.one); done(); return; }
      const d = p.dice.find(x => x.id === m.die && x.o === seat) ?? fail("挑一颗手里的骰子"); from(p.dice, d.id); d.f = 6; if (b.gold) home(s, b.gold); const out = b.gold?.id ?? null; b.gold = d; done(); s.events.push({ t: "gold", p: seat, ids: [d.id], out, at: a.at }); say(s, seat, "占住 6 万的金座"); return;
    }
    case "prime": { if (m.type !== "PRIME" || !Array.isArray(m.use)) return fail("决定这两颗黑骰放不放"); a.dice.forEach((f, i) => { if (m.use[i] !== true) return; need(!closed(s, f - 1), "那家挂着禁止牌"); const id = 990 + i; s.casinos[f - 1].dice.push({ id, o: seat, f, black: true }); s.events.push({ t: "extra", p: seat, ids: [id], to: f - 1 }); say(s, seat, `黄金时段：多放一颗到${CASINOS[f - 1]}`); }); done(); return; }
    case "split": { if (m.type !== "SPLIT" || !Array.isArray(m.a)) return fail("把六个奖牌分成两堆"); const rest = [...BOX]; for (const v of m.a) { const i = rest.indexOf(v); if (i < 0) return fail("奖牌对不上"); rest.splice(i, 1); } need(m.a.length > 0 && rest.length > 0, "每堆至少一个"); s.events.push({ t: "split", p: seat }); const two: [number[], number[]] = rnd(2) ? [[...m.a], rest] : [rest, [...m.a]]; s.ask = { k: "box", seat: a.by, sizes: [two[0].length, two[1].length], hid: two }; return; }
    case "box": { if (m.type !== "BOX" || ![0, 1].includes(m.pick)) return fail("挑一堆"); const got = a.hid![m.pick], v = sum(got); done(); s.events.push({ t: "opened", p: seat, got, other: a.hid![1 - m.pick] }); reward(s, seat, v === 2 ? { chips: 2 } : v ? { cash: v } : {}, "G1"); if (!v) say(s, seat, "黑盒是空的"); return; }
    case "kick": { if (no) { done(); return; } if (m.type !== "KICK") return fail("挑一颗要踢的骰子"); const c = s.casinos[a.at], d = c.dice.find(x => x.id === m.die && !x.kick) ?? fail("不能踢这颗"); from(c.dice, d.id); home(s, d); done(); s.events.push({ t: "kick", p: seat, ids: [d.id], o: d.o, from: a.at }); say(s, seat, `在${CASINOS[a.at]}踢走一颗骰子`); return; }
    case "after": {
      if (no) { done(); return; }
      if (m.type === "BACK") { need(p.card === 1); need(Number.isInteger(m.at)); takeBack(s, seat, m.at, m.dice); spend(s, seat, 1); done(); return; }
      if (m.type === "TWO") { spend(s, seat, 2); s.two = seat; done(); return; }
      if (m.type === "MORE") { need(p.card === 9 && !!s.placed); const at = s.placed!.at; need(Array.isArray(m.dice) && m.dice.length > 0 && new Set(m.dice).size === m.dice.length && m.dice.every(id => p.dice.some(d => d.id === id)), "挑手里的骰子"); spend(s, seat, 9); const l = m.dice.map(id => from(p.dice, id)); l.forEach(d => { d.f = at + 1; s.casinos[at].dice.push(d); }); s.events.push({ t: "move", p: seat, ids: m.dice, to: at }); say(s, seat, `往${CASINOS[at]}加码 ${l.length} 颗`); done(); return; }
      if (m.type === "EARLY") { need(Number.isInteger(m.at) && !!s.casinos[m.at]); spend(s, seat, 10); s.early.push({ seat, at: m.at, ripe: false }); s.events.push({ t: "mark", p: seat, at: m.at }); say(s, seat, `打算让${CASINOS[m.at]}提前开奖`); done(); return; }
      return fail("用行动牌，或者先不用");
    }
    case "early": { if (no) { done(); return; } need(m.type === "YES"); done(); say(s, seat, `让${CASINOS[a.at]}提前开奖`); s.events.push({ t: "mark", p: seat, at: a.at, now: true }); s.queue.unshift({ k: "rainbow", at: a.at }, { k: "pay", at: a.at, early: true }); return; }
    case "third": { if (no) { done(); return; } need(m.type === "YES"); spend(s, seat, 6); const l: number[] = []; while (l.length < 3 && s.deck.length) { const v = s.deck.shift()!; if (v !== RAINBOW) l.push(v); } l.sort((x, y) => x - y); if (!l.length) { done(); return; } const v = l.splice(Math.floor(l.length / 2), 1)[0]; s.deck.push(...l); s.events.push({ t: "drew", p: seat, v }); s.ask = { k: "put", seat, value: v }; return; }
    case "put": { if (m.type !== "YES" || !s.casinos[m.at!]) return fail("挑一家放钞票"); const c = s.casinos[m.at!]; c.notes = sorted([...c.notes, a.value]); done(); s.events.push({ t: "added", p: seat, at: m.at, v: a.value }); say(s, seat, `给${CASINOS[m.at!]}添了 ${a.value} 万`); return; }
    case "tie": { if (no) { done(); return; } if (m.type !== "YES" || !a.at.includes(m.at!)) return fail("挑一家你平手的赌场"); s.ties[m.at!] = seat; done(); s.events.push({ t: "lucky", p: seat, at: m.at }); say(s, seat, `${CASINOS[m.at!]}的平手算自己赢`); return; }
    case "swap": { if (no) { done(); return; } need(m.type === "YES"); spend(s, seat, 8); let v = RAINBOW; while (v === RAINBOW && s.deck.length) v = s.deck.shift()!; if (v !== RAINBOW) { p.notes.splice(p.notes.lastIndexOf(a.value), 1); s.deck.push(a.value); p.notes.push(v); s.events.push({ t: "swapped", p: seat, v }); } done(); return; }
    case "take": { if (m.type !== "YES" || !s.casinos[a.at].notes.includes(m.value!)) return fail("挑一张钞票"); done(); win(s, seat, a.at, m.value!, a.rank); return; }
  }
}
/** 发给某个座位看的局面：牌堆、别人的钱和暗牌都不带。 */
export function viewFor(s: State, seat: number): State {
  const show = s.phase === "over" || s.opts.open, a = s.ask; let ask = a;
  if (a && "hid" in a) { const { hid: _, ...rest } = a; ask = rest as Ask; } if (a?.k === "swap" && a.seat !== seat) ask = { ...a, value: 0 };
  return { ...s, deck: [], pools: [], ask, queue: [], players: s.players.map((p, i) => i === seat || show ? p : { ...p, notes: [], hid: p.notes.length, card: p.card === null ? null : -1, bonus: p.bonus === null || p.hit ? p.bonus : -1 }), events: s.events.map(e => e.t === "swapped" && e.p !== seat ? { t: e.t, p: e.p } : e) };
}
