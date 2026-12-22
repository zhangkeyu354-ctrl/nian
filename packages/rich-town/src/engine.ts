// 大富翁规则引擎：纯数据状态 + 待决定（pend）。同一颗种子和同一串操作一定得到同一局，方便服务器裁定和重放。
import { ALL_IDS, PROPS, STREETS, TILES, type TileId } from "./map.ts";
import { BIG, BIGS, CARD, CARDS, CHANCES, COMPANIES, FATES, GOD, GODS, MAGICS, MINIS, NEWS, type BigType, type CardId, type Fx, type GodId, type MiniId, type NewsId } from "./content.ts";

export const RULES = {
  cash: 10000, pt: 60, /** 开局送几块地，按人数 */ dealLots: [0, 0, 6, 5, 4, 3, 3, 2, 2], dealCards: 2, hand: 6,
  wage: { big: 1000, mid: 800, small: 600 }, /** 营业额：每次到银行，每块地按地价收 9%，每多一层再加 4%；走近路打折 */ trade: 0.09, tradeUp: 0.04, tradeCap: 4000, loop: { big: 1, mid: 0.85, small: 0.62 }, /** 最后一名每次到银行多领的补助 */ aid: 500, aidPt: 25,
  curve: [0.25, 0.5, 0.8, 1.15, 1.5, 1.9], maxLevel: 5, upCost: 0.35, rentCap: 4000, raise: 1.5,
  allPrize: [40, 32, 25, 18], duelPrize: [35, 18], miniCapPt: 15, betPrize: 10,
  god: 3, interest: 0.05, feeFromDeposit: 0.1, loanMax: 4000, loanRate: 0.1, sellBack: 0.7, relief: 3000,
  dest: { cash: 500, pt: 20 }, stock: { start: 100, float: 100, maxEach: 50, dividend: 0.2, min: 40, max: 250 },
  lotto: { price: 200, seed: 1000, every: 5, numbers: 10 }, bombSteps: 15, bail: 30,
};
/** 标准局轮数，按人数。 */
export const ROUNDS: Record<number, number> = { 2: 32, 3: 28, 4: 25, 5: 22, 6: 20, 7: 17, 8: 15 };

export interface Player {
  cash: number; dep: number; loan: number; pt: number; pos: TileId; cards: CardId[]; stocks: number[];
  god: { id: GodId; left: number } | null; bomb: number; car: number; turtle: boolean; stuck: number;
  via: "big" | "mid" | "small"; lotto: number[]; broke: number; stat: Record<string, number>;
}
export interface Prop { owner: number; lv: number; type?: BigType }
export type Pend =
  | { k: "act"; p: number } | { k: "stuck"; p: number } | { k: "fork"; p: number; options: TileId[]; left: number }
  | { k: "bank"; p: number; wage: number } | { k: "shop"; p: number; offer: { id: CardId; cost: number }[] }
  | { k: "buy"; p: number; tile: TileId; price: number; seize?: boolean } | { k: "rent"; p: number; tile: TileId; amount: number; buyout: number }
  | { k: "big"; p: number; tile: TileId } | { k: "chance"; p: number; idx: number } | { k: "magic"; p: number; ids: string[] }
  | { k: "lotto"; p: number } | { k: "stake"; p: number } | { k: "bj"; p: number; stake: number; me: number[]; house: number[] }
  | { k: "duel"; p: number } | { k: "deal"; p: number; from: number; tile: TileId; price: number }
  | { k: "mini"; p: -1; game: MiniId; who: number[]; seed: number; got: Record<number, number>; bets: Record<number, number> }
  | { k: "auction"; p: -1; tile: TileId; got: Record<number, number> };
type Task = { t: "turn" } | { t: "step"; left: number } | { t: "land" } | { t: "end" } | { t: "pend"; pend: Pend };
export interface Ev { k: string; p?: number; text?: string; [x: string]: unknown }
export interface State {
  n: number; rounds: number; round: number; idx: number; cur: number; seed: number; over: boolean;
  players: Player[]; props: Record<TileId, Prop>; blocks: Record<TileId, "block" | "mine">; gods: Record<TileId, GodId>; coins: Record<TileId, number>; chests: TileId[]; dest: TileId;
  price: number[]; hist: number[][]; raise: Record<number, number>; seal: Record<number, number>; city: { mul: number; left: number }; sale: number;
  pool: number; got: number; dry: number; built: boolean; offered: boolean; steps: number; lastDice: number[]; todo: Task[]; pend: Pend | null; ev: Ev[]; minis: number;
}
export type Action = { a: string; [x: string]: any };

const rnd = (s: State) => { s.seed = (s.seed + 0x6d2b79f5) | 0; let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <X>(s: State, l: readonly X[]): X => l[Math.floor(rnd(s) * l.length)];
const round10 = (x: number) => Math.round(x / 10) * 10;
const ev = (s: State, k: string, o: Omit<Ev, "k"> = {}) => { s.ev.push({ k, ...o }); };
const stat = (P: Player, k: string, v = 1) => { P.stat[k] = (P.stat[k] ?? 0) + v; };

/* ---------- 查询 ---------- */
export const lotValue = (s: State, t: TileId) => TILES[t].price + (s.props[t]?.lv ?? 0) * TILES[t].price * RULES.upCost;
export const owned = (s: State, p: number) => Object.keys(s.props).filter((t) => s.props[t].owner === p);
export const worth = (s: State, p: number) => { const P = s.players[p]; return Math.round(P.cash + P.dep - P.loan + owned(s, p).reduce((a, t) => a + lotValue(s, t), 0) + P.stocks.reduce((a, n, i) => a + n * s.price[i], 0)); };
export const hasSet = (s: State, street: number, p: number) => STREETS[street].tiles.every((t) => s.props[t]?.owner === p);
export const chairman = (s: State, c: number) => { let b = -1, m = 19; s.players.forEach((P, i) => { if (P.stocks[c] > m) { m = P.stocks[c]; b = i; } }); return b; };
export const upCost = (s: State, t: TileId, p: number) => round10(TILES[t].price * RULES.upCost * (s.players[p].god?.id === "fu" ? 0.5 : 1));
export const parkBonus = (s: State, p: number) => 1 + 0.04 * owned(s, p).filter((t) => s.props[t].type === "park").reduce((a, t) => a + s.props[t].lv, 0);
/** 在这块地停下要付多少（没算神仙和道具）。同一条街上房主的地加在一起收。 */
export function rentOf(s: State, t: TileId, steps = 7): number {
  const q = s.props[t]; if (!q) return 0; const T = TILES[t]; let x: number;
  if (T.kind === "big") {
    if (q.type === "park") return 0;
    x = q.type === "gas" ? 45 * q.lv * steps : T.price * RULES.curve[q.lv] * (q.type === "mall" ? 0.7 : q.type === "lab" ? 0.3 : 1);
  } else {
    if (s.seal[T.street]) return 0;
    x = STREETS[T.street].tiles.reduce((a, o) => a + (s.props[o]?.owner === q.owner ? T.price * RULES.curve[s.props[o].lv] : 0), 0); if (s.raise[T.street]) x *= RULES.raise;
  }
  return Math.min(RULES.rentCap, round10(x * parkBonus(s, q.owner) * s.city.mul));
}
/** 每次到银行收的营业额。公园和研究所不算。 */
export const income = (s: State, p: number) => Math.min(RULES.tradeCap, round10(RULES.loop[s.players[p].via] * owned(s, p).reduce((a, t) => { const q = s.props[t]; return q.type === "park" || q.type === "lab" ? a : a + TILES[t].price * (RULES.trade + RULES.tradeUp * q.lv); }, 0)));
export const canBuild = (s: State, p: number, t: TileId) => { const q = s.props[t]; return !!q && q.owner === p && q.lv < RULES.maxLevel && s.players[p].god?.id !== "shuai"; };
/** 从某格往前走 1–12 步能到的格子（两条路都算）。 */
export function ahead(from: TileId, max: number): TileId[] { const out = new Set<TileId>(); let f = [from]; for (let i = 0; i < max; i++) { f = [...new Set(f.flatMap((t) => TILES[t].next))]; f.forEach((t) => out.add(t)); } return [...out]; }
export const maxDice = (P: Player) => (P.god?.id === "lan" ? 1 : P.car > 0 ? 3 : 2);
export const leader = (s: State) => s.players.map((_, i) => i).sort((a, b) => worth(s, b) - worth(s, a));

/* ---------- 钱 ---------- */
function gain(s: State, p: number, n: number, why: string) { s.players[p].cash += n; stat(s.players[p], why, n); }
export function sellLot(s: State, p: number, t: TileId) { const v = round10(lotValue(s, t) * RULES.sellBack); s.players[p].cash += v; delete s.props[t]; ev(s, "sell", { p, tile: t, n: v, text: `卖掉${TILES[t].name}，换回 ${v} 元` }); }
/** 付钱：先现金，再存款（多扣一成手续费），再卖股票，再卖最便宜的地。还不够就清零领救济，不出局。 */
function pay(s: State, p: number, n: number, to: number | "pool" | null, why: string): number {
  const P = s.players[p]; n = Math.round(n);
  if (P.cash < n && P.dep > 0) { const need = n - P.cash, take = Math.min(P.dep, Math.ceil(need * (1 + RULES.feeFromDeposit))); P.dep -= take; P.cash += Math.floor(take / (1 + RULES.feeFromDeposit)); }
  for (let c = 0; c < 5 && P.cash < n; c++) if (P.stocks[c]) { const k = Math.min(P.stocks[c], Math.ceil((n - P.cash) / s.price[c])); P.stocks[c] -= k; P.cash += Math.round(k * s.price[c]); ev(s, "note", { p, text: `现金不够，卖出${COMPANIES[c]} ${k} 股` }); }
  while (P.cash < n) { const l = owned(s, p).sort((a, b) => lotValue(s, a) - lotValue(s, b)); if (!l.length) break; sellLot(s, p, l[0]); stat(P, "forced"); }
  const paid = Math.max(0, Math.min(n, P.cash)); P.cash -= paid; stat(P, "-" + why, paid);
  if (to === "pool") s.pool += paid; else if (to !== null) gain(s, to, paid, why);
  if (paid < n) { P.cash += RULES.relief; P.broke++; P.loan = 0; ev(s, "broke", { p, text: `付不起，剩下的一笔勾销，领 ${RULES.relief} 元重新来过` }); }
  return paid;
}
function addCard(s: State, p: number, id?: CardId) { const P = s.players[p]; if (P.cards.length >= RULES.hand) { P.pt += 15; ev(s, "note", { p, text: "道具满了，换成 15 点券" }); return; } const c = id ?? pick(s, CARDS).id; P.cards.push(c); ev(s, "card", { p, card: c, text: `得到${CARD[c].name}` }); }
function setGod(s: State, p: number, id: GodId, left = RULES.god) { s.players[p].god = { id, left }; ev(s, "god", { p, god: id, text: `${GOD[id].name}附身，${GOD[id].text}，${left} 回合` }); }
const goods = GODS.filter((g) => g.good).map((g) => g.id), bads = GODS.filter((g) => !g.good).map((g) => g.id);
/** 护身符挡一次，挡住返回 true。 */
function guard(s: State, p: number) { const i = s.players[p].cards.indexOf("shield"); if (i < 0) return false; s.players[p].cards.splice(i, 1); ev(s, "shield", { p, text: "护身符挡下来了" }); return true; }
function wage(s: State, p: number) {
  const P = s.players[p], w = RULES.wage[P.via]; let labs = 0;
  for (const t of owned(s, p)) if (s.props[t].type === "lab") labs += Math.floor(s.props[t].lv / 2);
  const chair = COMPANIES.filter((_, c) => chairman(s, c) === p).length * 200;
  const biz = income(s, p); gain(s, p, w + chair, "wage"); gain(s, p, biz, "biz"); P.via = "big"; stat(P, "laps");
  const it = Math.min(500, round10(P.dep * RULES.interest)); P.dep += it;
  if (s.round >= 3 && leader(s).at(-1) === p) { gain(s, p, RULES.aid, "aid"); P.pt += RULES.aidPt; ev(s, "note", { p, text: `目前最后一名，多领 ${RULES.aid} 元和 ${RULES.aidPt} 点券` }); }
  if (P.loan) pay(s, p, round10(P.loan * RULES.loanRate), null, "loan");
  ev(s, "wage", { p, n: w + chair + biz, text: `到银行，领工资 ${w} 元、营业额 ${biz} 元${chair ? `、董事长津贴 ${chair} 元` : ""}${it ? `，利息 ${it} 元` : ""}` });
  for (let i = 0; i < labs; i++) addCard(s, p);
  return w;
}
function move(s: State, c: number, r: number) { s.price[c] = Math.max(RULES.stock.min, Math.min(RULES.stock.max, Math.round(s.price[c] * (1 + r) * 10) / 10)); }
function fx(s: State, p: number, f: Fx) {
  const P = s.players[p], mine = owned(s, p);
  if (f.cash) f.cash > 0 ? gain(s, p, f.cash, "event") : pay(s, p, -f.cash, "pool", "event");
  if (f.pt) P.pt = Math.max(0, P.pt + f.pt);
  if (f.dep) P.dep += f.dep;
  for (let i = 0; i < (f.card ?? 0); i++) addCard(s, p);
  if (f.god) setGod(s, p, pick(s, f.god === "good" ? goods : bads));
  if (f.stuck) P.stuck += f.stuck;
  if (f.build) { const l = mine.filter((t) => s.props[t].lv < 5 && (TILES[t].kind === "lot" || s.props[t].type)).sort((a, b) => TILES[b].price - TILES[a].price); if (l[0]) { s.props[l[0]].lv++; ev(s, "build", { p, tile: l[0], text: `${TILES[l[0]].name}加盖到 ${s.props[l[0]].lv} 层` }); } else gain(s, p, 300, "event"); }
  if (f.wreck) { const l = mine.filter((t) => s.props[t].lv > 0); if (l.length) { const t = pick(s, l); s.props[t].lv--; ev(s, "wreck", { p, tile: t, text: `${TILES[t].name}少了一层` }); } }
  if (f.perLot) gain(s, p, Math.min(1000, f.perLot * mine.length), "event");
  if (f.perLevel) pay(s, p, Math.min(1200, -f.perLevel * mine.reduce((a, t) => a + s.props[t].lv, 0)), "pool", "event");
  if (f.fromEach) s.players.forEach((_, i) => i !== p && pay(s, i, f.fromEach!, p, "event"));
  if (f.toEach) s.players.forEach((_, i) => i !== p && pay(s, p, f.toEach!, i, "event"));
  if (f.loseCard && P.cards.length) { const c = P.cards.splice(Math.floor(rnd(s) * P.cards.length), 1)[0]; ev(s, "note", { p, text: `丢了${CARD[c].name}` }); }
  if (f.stock) { const c = Math.floor(rnd(s) * 5); P.stocks[c] += Math.min(f.stock, freeShares(s, c)); ev(s, "note", { p, text: `拿到${COMPANIES[c]} ${f.stock} 股` }); }
  if (f.toBank) { P.pos = "0"; ev(s, "jump", { p, tile: "0", text: "直接到银行" }); s.todo.push({ t: "pend", pend: { k: "bank", p, wage: wage(s, p) } }); }
}
export const freeShares = (s: State, c: number) => RULES.stock.float - s.players.reduce((a, P) => a + P.stocks[c], 0);

/* ---------- 开局 ---------- */
export function create(n: number, seed: number, opt: { rounds?: number } = {}): State {
  const s: State = {
    n, rounds: opt.rounds ?? ROUNDS[n], round: 0, idx: 0, cur: 0, seed, over: false, props: {}, blocks: {}, gods: {}, coins: {}, chests: [], dest: "0", price: Array(5).fill(RULES.stock.start), hist: [Array(5).fill(RULES.stock.start)],
    raise: {}, seal: {}, city: { mul: 1, left: 0 }, sale: 0, pool: RULES.lotto.seed, got: 0, dry: 0, built: false, offered: false, steps: 0, lastDice: [], todo: [], pend: null, ev: [], minis: 0,
    players: Array.from({ length: n }, () => ({ cash: RULES.cash, dep: 0, loan: 0, pt: RULES.pt, pos: "0", cards: [], stocks: [0, 0, 0, 0, 0], god: null, bomb: 0, car: 0, turtle: false, stuck: 0, via: "big" as const, lotto: [], broke: 0, stat: {} })),
  };
  const cheap = PROPS.filter((t) => TILES[t].kind === "lot" && TILES[t].price <= 1800);
  for (let p = 0; p < n; p++) {
    for (let i = 0; i < RULES.dealLots[n]; i++) { const t = cheap.splice(Math.floor(rnd(s) * cheap.length), 1)[0]; s.props[t] = { owner: p, lv: 0 }; }
    for (let i = 0; i < RULES.dealCards; i++) addCard(s, p);
  }
  scatter(s, 3); newDest(s); spawnGod(s); spawnGod(s); s.chests = [spot(s), spot(s)]; s.todo = [{ t: "turn" }]; run(s); return s;
}
const empty = (s: State) => ALL_IDS.filter((t) => t !== "0" && !s.gods[t] && !s.blocks[t] && !s.chests.includes(t) && !s.players.some((P) => P.pos === t));
const spot = (s: State) => pick(s, empty(s));
function spawnGod(s: State) { if (Object.keys(s.gods).length < 3) s.gods[spot(s)] = pick(s, GODS).id; }
function scatter(s: State, k: number) { for (let i = 0; i < k; i++) { let t = pick(s, ALL_IDS); for (let j = 0; j < 4; j++) { if (t !== "0") s.coins[t] = 5; t = pick(s, TILES[t].next); } } }
function newDest(s: State) { const l = empty(s).filter((t) => t !== s.dest); s.dest = pick(s, l); ev(s, "dest", { tile: s.dest, text: `新的目的地：${TILES[s.dest].name}，先到的人拿 ${RULES.dest.cash} 元和 ${RULES.dest.pt} 点券` }); }

/* ---------- 主循环 ---------- */
function run(s: State) { while (!s.pend && !s.over) { const t = s.todo.pop(); if (!t) { s.todo.push({ t: "end" }); continue; } if (t.t === "pend") s.pend = t.pend; else if (t.t === "turn") turn(s); else if (t.t === "step") step(s, t.left); else if (t.t === "land") land(s); else endTurn(s); } }
function turn(s: State) {
  s.cur = (s.idx + s.round) % s.n; const p = s.cur, P = s.players[p]; s.built = s.offered = false; s.todo = [{ t: "end" }];
  ev(s, "turn", { p, round: s.round });
  if (P.god?.id === "xi") P.pt += 15; if (P.god?.id === "mei") pay(s, p, 200, "pool", "god");
  s.pend = P.stuck > 0 ? { k: "stuck", p } : { k: "act", p };
}
function hold(s: State, p: number) { const P = s.players[p]; if (P.god && --P.god.left <= 0) { ev(s, "note", { p, text: `${GOD[P.god.id].name}走了` }); P.god = null; } if (P.car > 0) P.car--; }
function endTurn(s: State) {
  hold(s, s.cur); s.idx++;
  if (s.idx < s.n) { s.todo = [{ t: "turn" }]; return; }
  const dry = !s.got; s.dry = dry ? s.dry + 1 : 0; s.idx = 0; s.todo = [{ t: "turn" }];
  const last = s.round + 1 >= s.rounds;
  // 轮末：股价、期限、投放
  for (let c = 0; c < 5; c++) move(s, c, (rnd(s) - 0.5) * 0.1 - (s.price[c] - 100) / 100 * 0.06);
  s.hist.push([...s.price]);
  for (const m of [s.raise, s.seal]) for (const k of Object.keys(m)) if (--m[+k] <= 0) delete m[+k];
  if (s.city.left && --s.city.left === 0) s.city.mul = 1; if (s.sale) s.sale--;
  if (s.round % 2) spawnGod(s); if (s.round % 3 === 2) scatter(s, 2); while (s.chests.length < 2) s.chests.push(spot(s));
  if ((s.round + 1) % RULES.lotto.every === 0) drawLotto(s, last);
  if (s.dry >= 2 && !last) { s.dry = 0; startMini(s, "all"); }
  s.round++; s.got = 0;
  if (last) finish(s); else ev(s, "round", { n: s.round + 1, text: `第 ${s.round + 1} 轮` });
}
function finish(s: State) { s.over = true; s.pend = null; ev(s, "over", { rank: leader(s) }); }
function drawLotto(s: State, last: boolean) {
  const n = 1 + Math.floor(rnd(s) * RULES.lotto.numbers); const w = s.players.map((P, i) => (P.lotto.includes(n) ? i : -1)).filter((i) => i >= 0);
  if (w.length) { const pay = Math.min(3000, s.pool), each = Math.floor(pay / w.length); w.forEach((p) => gain(s, p, each, "lotto")); s.pool -= pay; s.pool = Math.max(s.pool, RULES.lotto.seed); ev(s, "lotto", { n, who: w, text: `乐透开出 ${n} 号，中奖的人拿 ${each} 元` }); }
  else ev(s, "lotto", { n, who: [], text: `乐透开出 ${n} 号，没人中，奖金池留到下次` });
  s.players.forEach((P) => (P.lotto = [])); void last;
}
function step(s: State, left: number) {
  const p = s.cur, P = s.players[p]; if (left <= 0) { s.todo.push({ t: "land" }); return; }
  const nx = TILES[P.pos].next; if (nx.length > 1) { s.pend = { k: "fork", p, options: nx, left }; return; }
  enter(s, nx[0], left);
}
function enter(s: State, t: TileId, left: number) {
  const p = s.cur, P = s.players[p]; P.pos = t; ev(s, "step", { p, tile: t }); stat(P, "steps"); let rest = left - 1;
  if (t === "a1") P.via = "small"; if (t === "b1") P.via = "mid";
  if (s.coins[t]) { P.pt += s.coins[t]; stat(P, "ptRoad", s.coins[t]); ev(s, "coin", { p, n: s.coins[t] }); delete s.coins[t]; }
  if (s.chests.includes(t)) { s.chests = s.chests.filter((x) => x !== t); if (rnd(s) < 0.5) addCard(s, p); else { P.pt += 25; ev(s, "note", { p, text: "宝箱里有 25 点券" }); } }
  if (s.gods[t]) { const g = s.gods[t]; delete s.gods[t]; setGod(s, p, g); }
  if (s.dest === t) { gain(s, p, RULES.dest.cash, "dest"); P.pt += RULES.dest.pt; ev(s, "reach", { p, text: `先到目的地，拿 ${RULES.dest.cash} 元和 ${RULES.dest.pt} 点券` }); newDest(s); }
  // 碰到别人：坏神仙和炸弹传过去
  const o = s.players.findIndex((Q, i) => i !== p && Q.pos === t);
  if (o >= 0) {
    if (P.god && !GOD[P.god.id].good) { const g = P.god; P.god = null; setGod(s, o, g.id, g.left); }
    if (P.bomb) { s.players[o].bomb = P.bomb; P.bomb = 0; ev(s, "bomb", { p: o, text: `炸弹传到手里，还剩 ${s.players[o].bomb} 步` }); }
  }
  if (P.bomb && --P.bomb === 0) { P.stuck++; const l = owned(s, p).filter((x) => s.props[x].lv > 0); if (l.length) { const x = pick(s, l); s.props[x].lv--; } P.car = 0; ev(s, "boom", { p, text: "炸弹爆炸，停一回合，一块地少一层楼" }); rest = 0; }
  const b = s.blocks[t]; if (b) { delete s.blocks[t]; rest = 0; if (b === "mine") { P.stuck++; P.car = 0; ev(s, "boom", { p, text: "踩到地雷，停一回合" }); } else ev(s, "note", { p, text: "被路障拦下" }); }
  const q = s.props[t]; if (rest > 0 && q?.type === "mall" && q.owner !== p && q.lv) { const a = pay(s, p, 60 * q.lv, q.owner, "rent"); ev(s, "toll", { p, to: q.owner, n: a, text: `路过商场，花了 ${a} 元` }); }
  s.todo.push({ t: "step", left: rest });
  if (t === "0") s.todo.push({ t: "pend", pend: { k: "bank", p, wage: wage(s, p) } });
  if (TILES[t].kind === "shop") s.todo.push({ t: "pend", pend: { k: "shop", p, offer: offer(s) } });
}
function offer(s: State) { const l = [...CARDS]; return Array.from({ length: 5 }, () => l.splice(Math.floor(rnd(s) * l.length), 1)[0]).map((c) => ({ id: c.id, cost: s.sale ? Math.round(c.cost * 0.7) : c.cost })); }
function startMini(s: State, kind: "all" | "duel", who?: number[]) {
  const l = MINIS.filter((m) => kind === "all" || m.duel); s.got++; s.minis++;
  s.todo.push({ t: "pend", pend: { k: "mini", p: -1, game: pick(s, l).id, who: who ?? s.players.map((_, i) => i), seed: Math.floor(rnd(s) * 1e9), got: {}, bets: {} } });
}
function land(s: State) {
  const p = s.cur, P = s.players[p], t = P.pos, T = TILES[t], q = s.props[t]; ev(s, "land", { p, tile: t });
  if (T.price) {
    if (!q) { if (P.god?.id !== "shuai" && P.cash >= T.price) s.pend = { k: "buy", p, tile: t, price: T.price }; return; }
    if (q.owner === p) { if (canBuild(s, p, t) && (T.kind === "lot" || q.type)) { q.lv++; ev(s, "build", { p, tile: t, n: 0, text: `回到自己的${T.name}，免费加盖到 ${q.lv} 层` }); } return; }
    const buyout = lotValue(s, t);
    if (P.god?.id === "tu" && q.lv <= 2 && P.cash >= buyout) { s.pend = { k: "buy", p, tile: t, price: buyout, seize: true }; return; }
    askRent(s, t); return;
  }
  if (T.kind === "all" || T.kind === "duel") {
    if (s.got) { P.pt += RULES.miniCapPt; ev(s, "note", { p, text: `这一轮已经比过了，领 ${RULES.miniCapPt} 点券` }); return; }
    if (T.kind === "all") startMini(s, "all"); else if (s.n === 2) startMini(s, "duel", [0, 1]); else s.pend = { k: "duel", p }; return;
  }
  if (T.kind === "fate") { const i = Math.floor(rnd(s) * FATES.length); ev(s, "fate", { p, text: FATES[i].text }); fx(s, p, FATES[i].fx); }
  if (T.kind === "news") news(s, p);
  if (T.kind === "chance") s.pend = { k: "chance", p, idx: Math.floor(rnd(s) * CHANCES.length) };
  if (T.kind === "magic") { const l = [...MAGICS]; s.pend = { k: "magic", p, ids: Array.from({ length: 3 }, () => l.splice(Math.floor(rnd(s) * l.length), 1)[0].id) }; }
  if (T.kind === "lotto" && P.cash >= RULES.lotto.price) s.pend = { k: "lotto", p };
  if (T.kind === "casino" && P.pt >= 20) s.pend = { k: "stake", p };
}
function rentFor(s: State, p: number, t: TileId) { const g = s.players[p].god?.id; let a = rentOf(s, t, s.steps); if (g === "cai") a *= 0.5; if (g === "qiong") a *= 1.3; return Math.min(RULES.rentCap, round10(a)); }
function askRent(s: State, t: TileId) {
  const p = s.cur, P = s.players[p], a = rentFor(s, p, t); if (!a) { ev(s, "note", { p, text: "这里现在不用付租" }); return; }
  const buyout = lotValue(s, t); if (P.cards.includes("free") || (P.cards.includes("buy") && P.cash >= buyout)) s.pend = { k: "rent", p, tile: t, amount: a, buyout }; else payRent(s, t, a);
}
function payRent(s: State, t: TileId, a: number) {
  const p = s.cur, o = s.props[t].owner, T = TILES[t]; const paid = pay(s, p, a, o, "rent"); stat(s.players[p], "rentHit"); s.players[p].stat.maxRent = Math.max(s.players[p].stat.maxRent ?? 0, paid);
  ev(s, "rent", { p, to: o, tile: t, n: paid, text: `在${T.name}付租 ${paid} 元` });
  if (T.street >= 0) { const c = STREETS[T.street].company; const pot = paid * RULES.stock.dividend; s.players.forEach((P, i) => { if (P.stocks[c]) gain(s, i, Math.round(pot * P.stocks[c] / RULES.stock.float), "dividend"); }); move(s, c, Math.min(0.04, paid / 60000)); }
}
function news(s: State, p: number, id?: NewsId) {
  const N = id ? NEWS.find((x) => x.id === id)! : pick(s, NEWS); let extra = ""; const st = Math.floor(rnd(s) * STREETS.length), order = leader(s);
  switch (N.id) {
    case "boom": case "slump": for (let c = 0; c < 5; c++) move(s, c, N.id === "boom" ? 0.08 : -0.08); break;
    case "gift": s.players.forEach((_, i) => gain(s, i, 400, "event")); break;
    case "wealthTax": pay(s, order[0], 800, "pool", "event"); extra = `P${order[0]}`; break;
    case "subsidy": gain(s, order.at(-1)!, 800, "event"); extra = `P${order.at(-1)}`; break;
    case "typhoon": STREETS[st].tiles.forEach((t) => { const q = s.props[t]; if (q?.lv) q.lv--; }); extra = STREETS[st].name; break;
    case "festival": s.raise[st] = 3; extra = STREETS[st].name; break;
    case "roadwork": s.seal[st] = 2; extra = STREETS[st].name; break;
    case "sale": s.sale = 3; break; case "gods": spawnGod(s); spawnGod(s); break; case "coins": scatter(s, 6); break;
    case "rentUp": s.city = { mul: 1.2, left: 2 }; break; case "rentDown": s.city = { mul: 0.8, left: 2 }; break;
    case "interest": s.players.forEach((P) => (P.dep += Math.min(500, round10(P.dep * 0.1)))); break;
    case "race": if (s.got) s.players.forEach((P) => (P.pt += 10)); else startMini(s, "all"); break;
    case "auction": { const f = PROPS.filter((t) => !s.props[t]); if (f.length) { const t = pick(s, f); extra = TILES[t].name; s.todo.push({ t: "pend", pend: { k: "auction", p: -1, tile: t, got: {} } }); } else s.players.forEach((_, i) => gain(s, i, 200, "event")); }
  }
  ev(s, "news", { p, id: N.id, title: N.title, extra, text: `${N.title}：${N.text}` });
}

/* ---------- 操作 ---------- */
const hand = (cards: number[]) => { let t = cards.reduce((a, c) => a + c, 0), n = cards.filter((c) => c === 11).length; while (t > 21 && n--) t -= 10; return t; };
export const bjTotal = hand;
const draw21 = (s: State) => { const c = 1 + Math.floor(rnd(s) * 13); return c === 1 ? 11 : Math.min(10, c); };
export const cardPlayable = (s: State, p: number, id: CardId) => id !== "free" && id !== "buy" && id !== "shield" && !(id === "send" && !s.players[p].bomb && !(s.players[p].god && !GOD[s.players[p].god!.id].good));
/** 执行一个操作；不合法时返回错误文字，状态不变。 */
export function apply(s: State, by: number, x: Action): string | null {
  const d = s.pend; if (!d || s.over) return "现在不能操作"; if (d.p >= 0 && d.p !== by) return "还没轮到你"; const P = s.players[by]; if (!P) return "没有这个玩家"; s.ev = [];
  const done = () => { s.pend = null; run(s); return null; };
  switch (d.k) {
    case "act": {
      if (x.a === "roll") {
        const m = maxDice(P); let n: number; if (P.turtle) { P.turtle = false; n = 1; s.lastDice = [1]; ev(s, "note", { p: by, text: "乌龟卡生效，只走 1 步" }); }
        else { if (!Number.isInteger(x.dice) || x.dice < 1 || x.dice > m) return "骰子数不对"; s.lastDice = Array.from({ length: x.dice }, () => 1 + Math.floor(rnd(s) * 6)); n = s.lastDice.reduce((a, b) => a + b, 0); }
        s.steps = n; ev(s, "roll", { p: by, dice: s.lastDice, n }); s.todo.push({ t: "step", left: n }); return done();
      }
      if (x.a === "build") {
        if (s.built) return "每回合只能加盖一次"; if (!canBuild(s, by, x.tile)) return "这块地不能加盖"; const q = s.props[x.tile], T = TILES[x.tile], c = upCost(s, x.tile, by); if (P.cash < c) return "现金不够";
        if (T.kind === "big" && !q.type) { if (!BIG[x.type as BigType]) return "先选建筑"; q.type = x.type; }
        P.cash -= c; q.lv++; s.built = true; stat(P, "built"); ev(s, "build", { p: by, tile: x.tile, n: c, text: `${q.type ? BIG[q.type].name : T.name}盖到 ${q.lv} 层，花 ${c} 元` }); return null;
      }
      if (x.a === "stock") {
        const c = x.co, n = x.n; if (!(c >= 0 && c < 5) || !Number.isInteger(n) || !n) return "数量不对";
        if (n > 0) { const cost = Math.round(n * s.price[c]); if (n > freeShares(s, c)) return "没有这么多股"; if (P.stocks[c] + n > RULES.stock.maxEach) return `每家最多 ${RULES.stock.maxEach} 股`; if (cost > P.cash) return "现金不够"; P.cash -= cost; P.stocks[c] += n; stat(P, "stockIn", cost); }
        else { if (P.stocks[c] < -n) return "没有这么多股"; const g = Math.round(-n * s.price[c] * 0.98); P.cash += g; P.stocks[c] += n; stat(P, "stockOut", g); }
        ev(s, "stock", { p: by, co: c, n, text: `${n > 0 ? "买进" : "卖出"}${COMPANIES[c]} ${Math.abs(n)} 股` }); return null;
      }
      if (x.a === "sell") { if (s.props[x.tile]?.owner !== by) return "不是你的地"; sellLot(s, by, x.tile); return null; }
      if (x.a === "offer") {
        if (s.offered) return "每回合只能谈一次"; const q = s.props[x.tile]; if (!q || q.owner === by) return "要选别人的地"; if (!Number.isInteger(x.price) || x.price <= 0 || x.price > P.cash) return "出价不对";
        s.offered = true; s.todo.push({ t: "pend", pend: d }); s.pend = { k: "deal", p: q.owner, from: by, tile: x.tile, price: x.price }; ev(s, "offer", { p: by, to: q.owner, tile: x.tile, n: x.price, text: `出 ${x.price} 元想买${TILES[x.tile].name}` }); return null;
      }
      if (x.a === "card") { const e = useCard(s, by, x); if (e) return e; return s.pend === d ? null : (run(s), null); }
      return "没有这个操作";
    }
    case "stuck": if (x.a === "bail") { if (P.pt < RULES.bail) return "点券不够"; P.pt -= RULES.bail; P.stuck = 0; s.pend = { k: "act", p: by }; ev(s, "note", { p: by, text: `花 ${RULES.bail} 点券，马上能动` }); return null; } P.stuck--; stat(P, "skipped"); ev(s, "note", { p: by, text: "这回合休息" }); return done();
    case "fork": if (!d.options.includes(x.to)) return "不能走这条路"; s.pend = null; enter(s, x.to, d.left); run(s); return null;
    case "bank": {
      const m = Math.round(x.dep ?? 0), l = Math.round(x.loan ?? 0); if (l > 0 && P.loan + l > RULES.loanMax) return `最多借 ${RULES.loanMax} 元`; if (l < 0 && -l > P.loan) return "没欠这么多"; if (m < 0 && -m > P.dep) return "存款不够"; if (P.cash - m + l < 0) return "现金不够";
      P.cash += l - m; P.dep += m; P.loan += l; if (m || l) ev(s, "note", { p: by, text: [m > 0 && `存 ${m} 元`, m < 0 && `取 ${-m} 元`, l > 0 && `借 ${l} 元`, l < 0 && `还 ${-l} 元`].filter(Boolean).join("，") }); return done();
    }
    case "shop": { if (x.a === "leave") return done(); if (x.a === "sellCard") { const i = P.cards.indexOf(x.card); if (i < 0) return "没有这张"; P.cards.splice(i, 1); P.pt += Math.round(CARD[x.card as CardId].cost * 0.5); return null; } const i = d.offer.findIndex((o) => o.id === x.card); if (i < 0) return "没有这张"; const o = d.offer[i]; if (P.pt < o.cost) return "点券不够"; if (P.cards.length >= RULES.hand) return "道具满了"; P.pt -= o.cost; stat(P, "ptSpent", o.cost); d.offer.splice(i, 1); addCard(s, by, o.id); return null; }
    case "buy": if (x.a === "yes") { if (P.cash < d.price) return "现金不够"; P.cash -= d.price; if (d.seize) { const o = s.props[d.tile].owner; gain(s, o, d.price, "sold"); s.props[d.tile].owner = by; ev(s, "buy", { p: by, from: o, tile: d.tile, n: d.price, text: `土地公帮忙，按 ${d.price} 元拿下${TILES[d.tile].name}` }); } else { s.props[d.tile] = { owner: by, lv: 0 }; ev(s, "buy", { p: by, tile: d.tile, n: d.price, text: `买下${TILES[d.tile].name}，${d.price} 元` }); } stat(P, "bought"); return done(); }
      s.pend = null; if (d.seize) askRent(s, d.tile); run(s); return null;
    case "rent": { const use = (c: CardId) => { const i = P.cards.indexOf(c); if (i < 0) return false; P.cards.splice(i, 1); stat(P, "cards"); return true; }; if (x.a === "free") { if (!use("free")) return "没有免租卡"; ev(s, "note", { p: by, text: `免租卡，省下 ${d.amount} 元` }); return done(); } if (x.a === "buy") { if (P.cash < d.buyout) return "现金不够"; if (!use("buy")) return "没有购地卡"; P.cash -= d.buyout; const o = s.props[d.tile].owner; gain(s, o, d.buyout, "sold"); s.props[d.tile].owner = by; ev(s, "buy", { p: by, from: o, tile: d.tile, n: d.buyout, text: `购地卡，${d.buyout} 元买下${TILES[d.tile].name}` }); return done(); } s.pend = null; payRent(s, d.tile, d.amount); run(s); return null; }
    case "chance": { const o = CHANCES[d.idx].options[x.i]; if (!o) return "选一个"; if (o.fx.cash && o.fx.cash < 0 && P.cash < -o.fx.cash) return "现金不够"; s.pend = null; ev(s, "chance", { p: by, text: o.text }); fx(s, by, o.fx); run(s); return null; }
    case "magic": {
      const m = MAGICS.find((q) => q.id === x.id && d.ids.includes(q.id)); const T = s.players[x.to]; if (!m || !T) return "选一个效果和一个人"; s.pend = null; ev(s, "magic", { p: by, to: x.to, text: `让 P${x.to} ${m.text}` }); if (m.bad && x.to !== by && guard(s, x.to)) { run(s); return null; }
      fx(s, x.to, ({ pay: { cash: -500 }, bad: { god: "bad" }, lose: { loseCard: 1 }, treat: { toEach: 150 }, pt: { pt: -30 }, cash: { cash: 500 }, good: { god: "good" }, card: { card: 1 }, home: { toBank: true } } as Record<string, Fx>)[m.id]); run(s); return null;
    }
    case "lotto": if (x.n) { if (!(x.n >= 1 && x.n <= RULES.lotto.numbers)) return "号码不对"; P.cash -= RULES.lotto.price; s.pool += RULES.lotto.price; P.lotto.push(x.n); ev(s, "note", { p: by, text: `买了乐透 ${x.n} 号` }); } return done();
    case "stake": { if (!x.stake) return done(); if (![20, 40].includes(x.stake) || P.pt < x.stake) return "点券不够"; P.pt -= x.stake; s.pend = { k: "bj", p: by, stake: x.stake, me: [draw21(s), draw21(s)], house: [draw21(s)] }; if (hand(s.pend.me) === 21) return bjEnd(s, by); return null; }
    case "bj": if (x.a === "hit") { d.me.push(draw21(s)); if (hand(d.me) >= 21) return bjEnd(s, by); return null; } return bjEnd(s, by);
    case "duel": if (x.to === by || !s.players[x.to]) return "选一个对手"; s.pend = null; startMini(s, "duel", [by, x.to]); run(s); return null;
    case "deal": if (x.a === "yes") { const B = s.players[d.from]; B.cash -= d.price; gain(s, by, d.price, "sold"); s.props[d.tile].owner = d.from; stat(B, "deals"); ev(s, "buy", { p: d.from, from: by, tile: d.tile, n: d.price, text: `谈成了，${d.price} 元买下${TILES[d.tile].name}` }); } else ev(s, "note", { p: by, text: "没答应" }); return done();
    case "mini": {
      if (d.who.includes(by)) { if (by in d.got) return "已经交了"; d.got[by] = Number(x.score) || 0; } else { if (by in d.bets) return "已经猜了"; if (!d.who.includes(x.bet)) return "选一个人"; d.bets[by] = x.bet; }
      if (!d.who.every((q) => q in d.got) || (d.who.length < s.n && s.players.some((_, i) => !d.who.includes(i) && !(i in d.bets)))) return null;
      const o = [...d.who].sort((a, b) => d.got[b] - d.got[a]); const pr: Record<number, number> = {};
      if (d.who.length === s.n && s.n > 2) o.forEach((q) => { const r = o.filter((z) => d.got[z] > d.got[q]).length; pr[q] = r < 3 && r < s.n - 1 ? RULES.allPrize[r] : RULES.allPrize[3]; });
      else o.forEach((q, i) => (pr[q] = d.got[o[0]] === d.got[o[1]] ? 30 : RULES.duelPrize[i]));
      for (const q of o) { s.players[q].pt += pr[q]; stat(s.players[q], "ptMini", pr[q]); }
      if (d.got[o[0]] !== d.got[o[1]]) for (const [q, b] of Object.entries(d.bets)) if (b === o[0]) { pr[+q] = RULES.betPrize; s.players[+q].pt += RULES.betPrize; }
      if (d.got[o[0]] !== d.got[o[1]]) stat(s.players[o[0]], "miniWin");
      ev(s, "mini", { game: d.game, rank: o, prize: pr, scores: d.got, bets: d.bets }); return done();
    }
    case "auction": {
      if (by in d.got) return "已经出价了"; const b = Math.floor(Number(x.bid) || 0); if (b < 0 || b > P.cash) return "出价不对"; d.got[by] = b; if (Object.keys(d.got).length < s.n) return null;
      const o = s.players.map((_, i) => i).sort((a, c) => d.got[c] - d.got[a] || worth(s, a) - worth(s, c)); const w = o[0], bid = d.got[w];
      if (bid > 0) { s.players[w].cash -= bid; s.props[d.tile] = { owner: w, lv: 0 }; ev(s, "auction", { p: w, tile: d.tile, n: bid, bids: d.got, text: `${bid} 元拍下${TILES[d.tile].name}` }); } else ev(s, "auction", { tile: d.tile, bids: d.got, text: "没人出价" }); return done();
    }
    default: return "没有这个操作";
  }
}
function bjEnd(s: State, p: number) { const d = s.pend as Extract<Pend, { k: "bj" }>, me = hand(d.me); while (me <= 21 && hand(d.house) < 17) d.house.push(draw21(s)); const h = hand(d.house); const win = me <= 21 && (h > 21 || me > h), tie = me <= 21 && me === h; if (win) s.players[p].pt += d.stake * 2; else if (tie) s.players[p].pt += d.stake; ev(s, "bj", { p, me: d.me, house: d.house, win, tie, text: `${me} 点对 ${h} 点，${win ? `赢 ${d.stake} 点券` : tie ? "平手" : `输 ${d.stake} 点券`}` }); s.pend = null; run(s); return null; }

function useCard(s: State, p: number, x: Action): string | null {
  const id = x.card as CardId, P = s.players[p], i = P.cards.indexOf(id); if (i < 0) return "没有这张道具"; if (!cardPlayable(s, p, id)) return "现在不能用"; const C = CARD[id];
  const O = s.players[x.to]; if (C.target === "player" && (!O || x.to === p)) return "选一名对手"; const q = s.props[x.tile];
  if (C.target === "own" && !(canBuild(s, p, x.tile) && (TILES[x.tile].kind === "lot" || q.type))) return "选一块自己能加盖的地";
  if (C.target === "foe" && !(q && q.owner !== p && q.lv > 0)) return "选一块别人有楼的地";
  if (C.target === "near" && (!ahead(P.pos, 10).includes(x.tile) || s.blocks[x.tile] || x.tile === "0")) return "放在前方 10 格以内的空格";
  if (C.target === "street" && !STREETS[x.street]) return "选一条街"; if (C.target === "company" && !COMPANIES[x.co]) return "选一家公司"; if (C.target === "steps" && !(x.n >= 1 && x.n <= 6)) return "选 1 到 6 步";
  const m = s.props[x.mine]; if (id === "trade" && !(q && m && m.owner === p && q.owner !== p && Math.abs(TILES[x.tile].price - TILES[x.mine].price) <= 500)) return "选两块地价相差 500 以内的地"; if (id === "even" && O.cash <= P.cash) return "要选现金比你多的人";
  P.cards.splice(i, 1); stat(P, "cards"); ev(s, "use", { p, card: id, to: x.to, tile: x.tile, street: x.street, co: x.co, text: `使用${C.name}` });
  const victim = C.target === "player" ? x.to : C.target === "foe" || C.target === "land" ? q.owner : -1; if (C.hostile && victim >= 0) { stat(s.players[victim], "hit"); if (guard(s, victim)) return null; }
  switch (id) {
    case "remote": s.steps = x.n; s.lastDice = [x.n]; P.turtle = false; ev(s, "roll", { p, dice: [x.n], n: x.n }); s.todo.push({ t: "step", left: x.n }); s.pend = null; break;
    case "car": P.car = 5; break; case "turtle": O.turtle = true; break;
    case "swap": { const a = P.pos; P.pos = O.pos; O.pos = a; const v = P.via; P.via = O.via; O.via = v; break; }
    case "block": case "mine": s.blocks[x.tile] = id; break; case "bomb": O.bomb = RULES.bombSteps; break;
    case "build": q.lv++; break; case "wreck": q.lv--; break; case "monster": q.lv = Math.max(0, q.lv - 2); break;
    case "trade": { const o = q.owner; q.owner = p; m.owner = o; break; }
    case "raise": s.raise[x.street] = 4; break; case "seal": s.seal[x.street] = 3; break;
    case "rob": if (O.cards.length && P.cards.length < RULES.hand) { const c = O.cards.splice(Math.floor(rnd(s) * O.cards.length), 1)[0]; P.cards.push(c); ev(s, "card", { p, card: c, text: `抢到${CARD[c].name}` }); } break;
    case "tax": { const a = pay(s, x.to, Math.min(1200, round10(O.cash * 0.15)), "pool", "tax"); ev(s, "note", { p: x.to, text: `交税 ${a} 元` }); break; }
    case "even": { const a = Math.min(1000, Math.floor((O.cash - P.cash) / 2)); O.cash -= a; P.cash += a; ev(s, "note", { p, text: `分到 ${a} 元` }); break; }
    case "frame": O.stuck++; break;
    case "send": if (P.bomb) { O.bomb = P.bomb; P.bomb = 0; } else { const g = P.god!; P.god = null; setGod(s, x.to, g.id, g.left); } break;
    case "invite": setGod(s, p, pick(s, goods)); break; case "red": move(s, x.co, 0.12); break; case "black": move(s, x.co, -0.12); break;
  }
  return null;
}
/** 心理类小游戏：把大家的选择换成分数。 */
export function mindScores(game: MiniId, choice: Record<number, number>): Record<number, number> {
  const e = Object.entries(choice).map(([p, c]) => [+p, c] as const), out: Record<number, number> = {}; const cnt = (c: number) => e.filter((x) => x[1] === c).length;
  if (game === "unique") for (const [p, c] of e) out[p] = cnt(c) === 1 ? 100 - c : 0;
  if (game === "boxes") for (const [p, c] of e) out[p] = [20, 30, 45, 60][c] / cnt(c);
  return out;
}
export const BIG_TYPES = BIGS;
