import { buildDeck, CAKE_PRICE, CAT_NAME, CATS, wineTotal, type Card, type Cat } from "./cards.ts";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const HAND_BASE = 5;
export const HAND_MAX = 10;
export const startMoney = (players: number, short = false): number => (600 + players * 100) / (short ? 2 : 1);

/**
 * short 短局：开局钱减半；blind 盲账单：桌上不显示总价，也看不到压在下面的菜（两项都是本站自创，默认关）。
 * ownTurn：只能在自己回合买单；关着时照规则书，牌数够了谁都能随时抢
 */
export interface LCRules { short: boolean; blind: boolean; ownTurn: boolean }
export const DEFAULT_RULES: LCRules = { short: false, blind: false, ownTurn: false };
export const normalizeRules = (r: Partial<LCRules>): LCRules => ({ short: !!r.short, blind: !!r.blind, ownTurn: !!r.ownTurn });

/** 桌上的一张牌；x 是升级后的倍数（1、2、4…） */
export interface Placed { card: Card; x: number; by: number; ups: Card[]; cat?: Cat }
export interface Table {
  placed: Placed[];
  /** 牌数（升级牌也算），够人数后就能抢着买单 */
  count: number;
  /** 每类菜目前最高价 */
  top: [number, number, number];
  locked: [boolean, boolean, boolean];
  served: [boolean, boolean, boolean];
  bottles: number;
  coffee: boolean;
}
export const emptyTable = (): Table => ({ placed: [], count: 0, top: [0, 0, 0], locked: [false, false, false], served: [false, false, false], bottles: 0, coffee: false });
export interface Tip { by: number; amount: number }

export const amountOf = (p: Placed): number =>
  p.card.k === "dish" || p.card.k === "burnt" ? p.card.p! * p.x : p.card.k === "cake" ? CAKE_PRICE : 0;
/** 桌面总价，可能是负数 */
export const tableTotal = (t: Table): number => t.placed.reduce((s, p) => s + amountOf(p), 0) + wineTotal(t.bottles);
/** 一张小费值多少：桌上最便宜的一道菜（含升级后的价），没有菜就是 0 */
export const tipValue = (t: Table): number => {
  const dishes = t.placed.filter((p) => p.card.k === "dish").map(amountOf);
  return dishes.length ? Math.min(...dishes) : 0;
};

/** 这道菜至少要配几张「升级」，翻倍后才够价。烧焦和别的牌都是 0 */
export function needUps(t: Table, c: Card): number {
  let n = 0;
  if (c.k === "dish") while (c.p! * 2 ** n < t.top[c.c!]) n++;
  return n;
}
export const upsIn = (hand: Card[]) => hand.filter((c) => c.k === "upgrade").length;
/** 不能出的原因；空字符串表示能出。ups 是一起出（或手里能拿来配）的升级张数：德文版规则书写明按翻倍后的价比 */
export function whyNot(t: Table, c: Card, ups = 0): string {
  switch (c.k) {
    case "wc": return "";
    case "coffee": return t.served.every(Boolean) ? "" : `还没上过${CATS.filter((i) => !t.served[i]).map((i) => CAT_NAME[i]).join("、")}，不能喝咖啡`;
    case "tip": return "别人买单的时候才能加小费";
    case "half": case "split": return "你自己买单的时候才能用";
    case "upgrade": return "先选一道菜，再点「升级」一起出";
  }
  if (t.coffee) return "已经喝上咖啡了，只能出咖啡或上厕所";
  if (c.k === "dish") {
    if (t.locked[c.c!]) return `${CAT_NAME[c.c!]}烧焦了，这顿不能再点`;
    if (needUps(t, c) > ups) return `${CAT_NAME[c.c!]}要点 ${t.top[c.c!]} 以上的`;
  }
  if (c.k === "burnt" && t.locked.every(Boolean)) return "三类菜都烧焦了";
  return "";
}
export const canPlay = (t: Table, c: Card, ups = 0) => whyNot(t, c, ups) === "";
/** 手里现在能出的牌，算上配升级才够价的菜 */
export const playable = (t: Table, hand: Card[]) => { const ups = upsIn(hand); return hand.filter((c) => canPlay(t, c, ups)); };

export interface LCPlayer {
  name: string; money: number; hand: Card[];
  /** 手牌上限增加了几张 */
  extra: number;
  wc: boolean; birthday: boolean;
  /** 本场统计，结算页用 */
  stats: { calls: number; grabs: number; paid: number; biggest: number; tipped: number; plays: number };
}
export type Phase = "TURN" | "TIPS" | "SPLIT" | "CLEANUP" | "FINISHED";
export type PayMode = "all" | "half" | "split";
export interface Bill {
  payer: number;
  /** 牌数够了才喊的：能换手牌、手牌上限加一 */
  reward: boolean;
  /** 自己没牌可出，被迫买单 */
  forced: boolean;
  base: number;
  tipEach: number;
  tips: Tip[];
  done: number[];
  total: number;
  mode: PayMode | null;
  /** 已经打出的分账牌。小费和分账不分先后，亮出分账牌后大家还能再加一次小费 */
  plan: { mode: "half" | "split"; target?: number } | null;
  pays: { seat: number; amount: number; left: number }[];
}
export type LCEvent = { seq: number } & (
  | { t: "round"; round: number; seat: number }
  | { t: "redeal"; seat: number }
  | { t: "play"; seat: number; card: Card; x: number; ups: number; cat?: Cat; amount: number }
  | { t: "pass"; seat: number }
  | { t: "call"; seat: number; forced: boolean; grab: boolean }
  | { t: "tip"; seat: number; amount: number }
  | { t: "pay"; mode: PayMode; pays: { seat: number; amount: number; left: number }[] }
  | { t: "cleanup"; seat: number; dropped: number; extra: boolean }
  | { t: "finish"; winners: number[] }
);
export interface LCState {
  rules: LCRules;
  players: LCPlayer[];
  deck: Card[]; discard: Card[];
  rngState: number;
  round: number; turn: number; dir: 1 | -1;
  phase: Phase;
  table: Table;
  bill: Bill | null;
  ranking: number[] | null; winners: number[];
  log: LCEvent[]; seq: number;
}
export type Command =
  | { type: "PLAY"; actor: number; id: number; ups?: number; cat?: Cat }
  /** 只有寿星能跳过：规则书写的是「可以不出牌」，不是不能出 */
  | { type: "PASS"; actor: number }
  | { type: "CALL"; actor: number; seen?: number }
  | { type: "TIP"; actor: number }
  | { type: "TIP_DONE"; actor: number }
  | { type: "CLOSE_TIPS"; actor: number }
  | { type: "PAY"; actor: number; mode: PayMode; target?: number }
  | { type: "CLEANUP"; actor: number; drop?: number[] };

const LOG_MAX = 40;
type NewEvent = LCEvent extends infer E ? (E extends unknown ? Omit<E, "seq"> : never) : never;
const bad = (msg: string): never => { throw new Error(msg); };

function random(s: LCState): number {
  s.rngState = (s.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rngState ^ (s.rngState >>> 15), 1 | s.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s: LCState, cards: Card[]) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
const log = (s: LCState, e: NewEvent) => {
  s.log.push({ ...e, seq: ++s.seq } as LCEvent);
  if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX);
};
export const handLimit = (p: { extra: number }) => Math.min(HAND_MAX, HAND_BASE + p.extra);
function refill(s: LCState, seat: number) {
  const p = s.players[seat];
  while (p.hand.length < handLimit(p)) {
    if (!s.deck.length) {
      if (!s.discard.length) return;
      s.deck = shuffle(s, s.discard);
      s.discard = [];
    }
    p.hand.push(s.deck.pop()!);
  }
}
const from = (s: LCState, start: number) => s.players.map((_, k) => (start + k) % s.players.length);

export function createLC(names: string[], opts: { seed: number; start?: number; rules?: Partial<LCRules> }): LCState {
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) bad("人数不对");
  const rules = normalizeRules(opts.rules ?? {});
  const s: LCState = {
    rules, deck: [], discard: [], rngState: opts.seed | 0, round: 0, turn: 0, dir: 1, phase: "TURN",
    players: names.map((name) => ({
      name, money: startMoney(names.length, rules.short), hand: [], extra: 0, wc: false, birthday: false,
      stats: { calls: 0, grabs: 0, paid: 0, biggest: 0, tipped: 0, plays: 0 },
    })),
    table: emptyTable(), bill: null, ranking: null, winners: [], log: [], seq: 0,
  };
  s.deck = shuffle(s, buildDeck());
  const start = opts.start ?? 0;
  for (const i of from(s, start)) refill(s, i);
  startRound(s, start);
  return s;
}

function startRound(s: LCState, seat: number) {
  s.round += 1;
  s.table = emptyTable();
  s.bill = null;
  s.dir = 1;
  s.phase = "TURN";
  s.turn = seat;
  for (const p of s.players) { p.wc = false; p.birthday = false; }
  log(s, { t: "round", round: s.round, seat });
  // 开轮的人一张都出不了：全部弃掉重抽，直到有牌能出
  const p = s.players[seat];
  while (!playable(s.table, p.hand).length) {
    s.discard.push(...p.hand);
    p.hand = [];
    refill(s, seat);
    log(s, { t: "redeal", seat });
  }
}

/** 寿星有牌能出才停下来问他出不出，没有就直接跳过 */
function advance(s: LCState) {
  const n = s.players.length;
  do {
    s.turn = (s.turn + s.dir + n) % n;
    s.players[s.turn].wc = false;
  } while (s.players[s.turn].birthday && !playable(s.table, s.players[s.turn].hand).length);
}

/** 牌数够了，任何在座的人都能喊（ownTurn 时只有轮到的人能喊）；不够时只有轮到你又没牌可出才行 */
export function callState(s: Pick<LCState, "phase" | "turn" | "table" | "rules"> & { players: { wc: boolean; birthday: boolean }[] }, seat: number, hand: Card[]): "no" | "grab" | "forced" {
  const p = s.players[seat];
  if (s.phase !== "TURN" || !p || p.wc || p.birthday) return "no";
  if (s.turn === seat && !playable(s.table, hand).length) return "forced";
  if (s.rules.ownTurn && s.turn !== seat) return "no";
  return s.table.count >= s.players.length ? "grab" : "no";
}
export const canTip = (s: { bill: { payer: number; tipEach: number } | null; players: { wc: boolean }[] }, seat: number) =>
  !!s.bill && s.bill.payer !== seat && s.bill.tipEach > 0 && !s.players[seat].wc;
/** 能被拉来一起付钱的人 */
export const sharers = (s: { players: { wc: boolean; birthday: boolean }[] }, payer: number) =>
  s.players.map((_, i) => i).filter((i) => i !== payer && !s.players[i].wc && !s.players[i].birthday);

function takeCard(p: LCPlayer, kind: Card["k"]): Card {
  const i = p.hand.findIndex((c) => c.k === kind);
  if (i < 0) bad("手里没有这张牌");
  return p.hand.splice(i, 1)[0];
}

function play(s: LCState, cmd: Extract<Command, { type: "PLAY" }>) {
  if (s.phase !== "TURN" || s.turn !== cmd.actor) bad("还没轮到你");
  const p = s.players[cmd.actor];
  const card = p.hand.find((c) => c.id === cmd.id) ?? bad("手里没有这张牌");
  const ups = cmd.ups ?? 0;
  if (!Number.isInteger(ups) || ups < 0) bad("操作无效。");
  const reason = whyNot(s.table, card, ups);
  if (reason) bad(reason);
  if (ups && card.k !== "dish" && card.k !== "burnt") bad("升级只能和菜或「烧焦了」一起出");
  if (p.hand.filter((c) => c.k === "upgrade").length < ups) bad("升级牌不够");
  let cat: Cat | undefined;
  if (card.k === "dish") cat = card.c;
  if (card.k === "burnt") {
    cat = cmd.cat;
    if (cat !== 0 && cat !== 1 && cat !== 2) bad("先选哪一类菜烧焦了");
    if (s.table.locked[cat!]) bad(`${CAT_NAME[cat!]}已经烧焦了`);
  }
  p.hand.splice(p.hand.indexOf(card), 1);
  const upCards = Array.from({ length: ups }, () => takeCard(p, "upgrade"));
  const placed: Placed = { card, x: 2 ** ups, by: cmd.actor, ups: upCards, ...(cat === undefined ? {} : { cat }) };
  const t = s.table;
  t.placed.push(placed);
  t.count += 1 + ups;
  p.stats.plays += 1;
  if (card.k === "dish") { t.top[cat!] = amountOf(placed); t.served[cat!] = true; }
  else if (card.k === "burnt") t.locked[cat!] = true;
  else if (card.k === "wine") t.bottles += 1;
  else if (card.k === "reverse") s.dir = s.dir === 1 ? -1 : 1;
  else if (card.k === "coffee") t.coffee = true;
  else if (card.k === "wc") p.wc = true;
  else if (card.k === "cake") p.birthday = true;
  const amount = card.k === "wine" ? wineTotal(t.bottles) - wineTotal(t.bottles - 1) : amountOf(placed);
  log(s, { t: "play", seat: cmd.actor, card, x: placed.x, ups, ...(cat === undefined ? {} : { cat }), amount });
  advance(s);
}

function call(s: LCState, actor: number, seen?: number) {
  const p = s.players[actor];
  if (s.phase !== "TURN") bad("已经有人买单了");
  const how = callState(s, actor, p.hand);
  if (how === "no") bad(p.wc ? "你在厕所里，买不了单" : p.birthday ? "你今天过生日，不用买单" : s.rules.ownTurn && s.turn !== actor ? "这桌只能在自己回合买单" : "桌上的牌还不够，不能主动买单");
  const total = tableTotal(s.table);
  if (seen !== undefined && !s.rules.blind && seen !== Math.max(0, total)) bad("价格变了，看清楚再点一次");
  s.bill = {
    payer: actor, reward: s.table.count >= s.players.length, forced: how === "forced",
    base: total, tipEach: tipValue(s.table), tips: [], done: [], total, mode: null, plan: null, pays: [],
  };
  p.stats.calls += 1;
  if (how === "grab") p.stats.grabs += 1;
  log(s, { t: "call", seat: actor, forced: how === "forced", grab: how === "grab" && s.turn !== actor });
  openTips(s);
}
function openTips(s: LCState) {
  s.bill!.done = [];
  if (s.players.some((_, i) => canTip(s, i))) s.phase = "TIPS";
  else closeTips(s);
}

function closeTips(s: LCState) {
  const b = s.bill!, p = s.players[b.payer];
  if (b.plan) return settle(s, b.plan.mode, b.plan.target);
  const helpers = p.hand.some((c) => c.k === "half" || c.k === "split");
  if (b.total > 0 && helpers && sharers(s, b.payer).length) s.phase = "SPLIT";
  else settle(s, "all");
}

/** 付钱的人决定怎么付。打出分账牌后先再开一次小费，收完才真正扣钱 */
function choosePay(s: LCState, mode: PayMode, target?: number) {
  if (mode === "all") return settle(s, "all");
  const b = s.bill!, payer = s.players[b.payer];
  if (mode === "half" && (target === undefined || !sharers(s, b.payer).includes(target))) bad("不能找这个人一起付");
  s.discard.push(takeCard(payer, mode));
  b.plan = mode === "half" ? { mode, target } : { mode };
  openTips(s);
}

function settle(s: LCState, mode: PayMode, target?: number) {
  const b = s.bill!, total = Math.max(0, b.total);
  const shares: [number, number][] = [];
  if (mode === "all") shares.push([b.payer, total]);
  else if (mode === "half") {
    shares.push([b.payer, Math.ceil(total / 2)], [target!, Math.floor(total / 2)]);
  } else {
    const others = sharers(s, b.payer);
    const each = Math.ceil(total / (others.length + 1));
    for (const seat of [b.payer, ...others]) shares.push([seat, each]);
  }
  b.mode = mode;
  b.pays = shares.map(([seat, amount]) => {
    const p = s.players[seat];
    p.stats.paid += Math.min(p.money, amount);
    p.money = Math.max(0, p.money - amount);
    p.stats.biggest = Math.max(p.stats.biggest, amount);
    return { seat, amount, left: p.money };
  });
  log(s, { t: "pay", mode, pays: b.pays });
  if (s.players.some((p) => p.money <= 0)) {
    s.ranking = s.players.map((_, i) => i).sort((x, y) => s.players[y].money - s.players[x].money || x - y);
    const best = s.players[s.ranking[0]].money;
    s.winners = s.ranking.filter((i) => s.players[i].money === best);
    s.phase = "FINISHED";
    log(s, { t: "finish", winners: s.winners });
  } else s.phase = "CLEANUP";
}

function cleanup(s: LCState, actor: number, drop: number[] = []) {
  const b = s.bill!, p = s.players[actor];
  const ids = b.reward ? new Set(drop) : new Set(p.hand.map((c) => c.id));
  if (b.reward && [...ids].some((id) => !p.hand.some((c) => c.id === id))) bad("手里没有这张牌");
  s.discard.push(...p.hand.filter((c) => ids.has(c.id)));
  p.hand = p.hand.filter((c) => !ids.has(c.id));
  const extra = b.reward && handLimit(p) < HAND_MAX;
  if (extra) p.extra += 1;
  for (const x of s.table.placed) s.discard.push(x.card, ...x.ups);
  s.table = emptyTable();
  log(s, { t: "cleanup", seat: actor, dropped: ids.size, extra });
  for (const i of from(s, actor)) refill(s, i);
  startRound(s, actor);
}

export function reduceLC(state: LCState, cmd: Command): LCState {
  const s = structuredClone(state);
  if (s.phase === "FINISHED") bad("这一场已经结束了");
  if (cmd.type !== "CLOSE_TIPS" && !s.players[cmd.actor]) bad("操作无效。");
  switch (cmd.type) {
    case "PLAY": play(s, cmd); break;
    case "PASS":
      if (s.phase !== "TURN" || s.turn !== cmd.actor) bad("还没轮到你");
      if (!s.players[cmd.actor].birthday) bad("只有寿星可以不出牌");
      log(s, { t: "pass", seat: cmd.actor });
      advance(s);
      break;
    case "CALL": call(s, cmd.actor, cmd.seen); break;
    case "TIP": {
      if (s.phase !== "TIPS" || !canTip(s, cmd.actor)) bad("现在不能加小费");
      const b = s.bill!;
      // 小费牌随本轮桌上的牌一起弃掉
      s.discard.push(takeCard(s.players[cmd.actor], "tip"));
      b.tips.push({ by: cmd.actor, amount: b.tipEach });
      b.total += b.tipEach;
      s.players[cmd.actor].stats.tipped += b.tipEach;
      log(s, { t: "tip", seat: cmd.actor, amount: b.tipEach });
      break;
    }
    case "TIP_DONE":
      if (s.phase !== "TIPS" || !canTip(s, cmd.actor)) bad("现在不能加小费");
      if (!s.bill!.done.includes(cmd.actor)) s.bill!.done.push(cmd.actor);
      break;
    case "CLOSE_TIPS":
      if (s.phase !== "TIPS") bad("操作无效。");
      closeTips(s);
      break;
    case "PAY":
      if (s.phase !== "SPLIT" || s.bill!.payer !== cmd.actor) bad("现在不能分账");
      if (!["all", "half", "split"].includes(cmd.mode)) bad("操作无效。");
      choosePay(s, cmd.mode, cmd.target);
      break;
    case "CLEANUP":
      if (s.phase !== "CLEANUP" || s.bill!.payer !== cmd.actor) bad("还没轮到你");
      if (cmd.drop !== undefined && !Array.isArray(cmd.drop)) bad("操作无效。");
      cleanup(s, cmd.actor, cmd.drop);
      break;
    default: bad("操作无效。");
  }
  return s;
}

/** 还有没有人能加小费又没表态；全都表态了就不必等满时间 */
export const tipsPending = (s: LCState) =>
  s.phase === "TIPS" && s.players.some((p, i) => canTip(s, i) && !s.bill!.done.includes(i) && p.hand.some((c) => c.k === "tip"));

export interface LCView {
  rules: LCRules;
  round: number; turn: number; dir: 1 | -1; phase: Phase;
  players: { name: string; money: number; count: number; limit: number; wc: boolean; birthday: boolean; stats: LCPlayer["stats"] | null }[];
  hand: Card[];
  /** 盲账单时，出牌阶段 placed 只剩每摞最上面一张 */
  table: Table;
  /** 桌面总价（负数按 0 显示）；盲账单出牌阶段为 null */
  total: number | null;
  bill: (Omit<Bill, "done"> & { doneByMe: boolean }) | null;
  ranking: number[] | null; winners: number[];
  deckCount: number;
  log: LCEvent[];
}
export const laneOf = (p: Placed): number | null => p.cat ?? (p.card.k === "wine" ? 3 : null);
export function viewForLC(s: LCState, seat: number): LCView {
  const hidden = s.rules.blind && s.phase === "TURN";
  const over = s.phase === "FINISHED";
  const table = structuredClone(s.table);
  if (hidden) {
    const seen = new Set<number>();
    table.placed = [...table.placed].reverse().filter((p) => {
      const lane = laneOf(p);
      if (lane === null || seen.has(lane)) return false;
      seen.add(lane);
      return true;
    }).reverse();
  }
  const { done = [], ...bill } = s.bill ?? {};
  return {
    rules: s.rules, round: s.round, turn: s.turn, dir: s.dir, phase: s.phase,
    players: s.players.map((p) => ({ name: p.name, money: p.money, count: p.hand.length, limit: handLimit(p), wc: p.wc, birthday: p.birthday, stats: over ? p.stats : null })),
    hand: s.players[seat]?.hand ?? [],
    table, total: hidden ? null : Math.max(0, tableTotal(s.table)),
    bill: s.bill ? { ...(bill as Omit<Bill, "done">), doneByMe: done.includes(seat) } : null,
    ranking: s.ranking, winners: s.winners, deckCount: s.deck.length,
    log: s.log,
  };
}
