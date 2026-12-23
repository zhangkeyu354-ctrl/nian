/**
 * Abraca Who?（2026，出包魔法师续作）规则引擎。来源和本站裁定见 docs/abraca/规则.md。
 * 每人一张自己看不到的身份牌：要么猜自己是谁，要么找人决斗。
 */
import { need, shuffle, type Rng, type Rules } from "./rules.ts";
import { whoBot } from "./who-bot.ts";

export const ROLES = [1, 2, 3, 4, 5, 6] as const;
/** 每种身份的张数：清洁工 6、厨师 5、管家 4、活铠甲 3、吸血鬼 2、幽灵 1 */
export const COPIES: Record<number, number> = { 1: 6, 2: 5, 3: 4, 4: 3, 5: 2, 6: 1 };
export const WHO_LIFE = 5, WHO_GOAL = 7;
export type WhoOptions = Record<string, never>;
export interface WhoSeat { hp: number; gems: number; card: number | null; /** 整局猜中、猜错的次数 */ tally: [number, number] }
export type WhoEvent =
  | { id: number; t: "guess"; seat: number; n: number; card: number; ok: boolean; forced?: true; hurt: [number, number][]; heal: number; gem: number; out: number[]; /** 清洁工偷看到的牌，只发给本人 */ peek?: number }
  | { id: number; t: "dare"; seat: number; to: number }
  | { id: number; t: "refuse"; seat: number; to: number }
  | { id: number; t: "duel"; seat: number; to: number; cards: [number, number]; hurt: [number, number][]; out: number[]; gem: number | null }
  | { id: number; t: "draw"; seat: number };
export interface WhoResult { reason: "last" | "both" | "deck" | "goal"; gains: number[]; champions: number[]; cards: (number | null)[] }
export interface WhoState {
  opts: WhoOptions; phase: "play" | "review" | "over"; round: number;
  /** 这一回合是谁的；被挑战的人另记在 dare 里 */
  turn: number; dare: { to: number; refused: boolean } | null;
  seats: WhoSeat[]; deck: number[];
  /** 已经翻开、放在桌子中间的身份牌（幽灵不会留在这里） */
  shown: number[]; log: WhoEvent[]; nextId: number; ready: number[]; result: WhoResult | null;
}
export type WhoMove = { type: "GUESS"; n: number } | { type: "DUEL"; to: number } | { type: "ACCEPT" } | { type: "REFUSE" } | { type: "READY" };
export type WhoView = Omit<WhoState, "deck" | "nextId"> & { deck: number };

const alive = (s: { seats: { hp: number }[] }) => s.seats.flatMap((p, i) => p.hp > 0 ? [i] : []);
type Fresh = WhoEvent extends infer E ? E extends { id: number } ? Omit<E, "id"> : never : never;
const push = (s: WhoState, e: Fresh) => { s.log.push({ ...e, id: s.nextId++ } as WhoEvent); };
function deal(s: WhoState, rng: Rng) {
  s.deck = shuffle(ROLES.flatMap(n => Array<number>(COPIES[n]!).fill(n)), rng); s.shown = []; s.log = []; s.dare = null; s.ready = []; s.result = null; s.phase = "play";
  for (const p of s.seats) { p.hp = WHO_LIFE; p.card = s.deck.shift()!; }
}
/** 身份牌翻开后离手：幽灵洗回牌库，其他的放到桌子中间 */
function reveal(s: WhoState, seat: number, rng: Rng) {
  const p = s.seats[seat]!, c = p.card!; p.card = null;
  if (c === 6) { s.deck.push(6); shuffle(s.deck, rng); } else s.shown.push(c);
  return c;
}
function hurtAll(s: WhoState, list: number[], amount: number) {
  const hurt: [number, number][] = [], out: number[] = [];
  for (const i of list) { const p = s.seats[i]!, d = Math.min(p.hp, amount); if (!d) continue; p.hp -= d; hurt.push([i, d]); if (!p.hp) out.push(i); }
  return { hurt, out };
}
function finish(s: WhoState, reason: WhoResult["reason"], gains: number[]) {
  gains.forEach((g, i) => { s.seats[i]!.gems += g; });
  const best = Math.max(...s.seats.map(p => p.gems)), champions = best >= WHO_GOAL ? s.seats.flatMap((p, i) => p.gems === best ? [i] : []) : [];
  s.result = { reason, gains, champions, cards: s.seats.map(p => p.card) }; s.phase = champions.length ? "over" : "review"; s.ready = []; s.dare = null;
}
/** 结算完一步：先看有没有人够 7 颗，再看还剩几个人，再补牌（补到最后一张立刻结束），最后换人 */
function after(s: WhoState, drawers: number[], both: number[] | null) {
  const none = s.seats.map(() => 0), up = alive(s);
  if (s.seats.some(p => p.gems >= WHO_GOAL)) { finish(s, "goal", none); return; }
  if (up.length === 1) { finish(s, "last", none.map((_, i) => i === up[0] ? 3 : 0)); return; }
  if (!up.length) { finish(s, "both", none.map((_, i) => both?.includes(i) ? 1 : 0)); return; }
  for (const i of drawers) if (s.seats[i]!.hp > 0) {
    s.seats[i]!.card = s.deck.shift()!; push(s, { t: "draw", seat: i });
    if (!s.deck.length) { finish(s, "deck", none.map((_, k) => up.includes(k) ? 1 : 0)); return; }
  }
  s.dare = null; do s.turn = (s.turn + 1) % s.seats.length; while (s.seats[s.turn]!.hp <= 0);
}
function guess(s: WhoState, seat: number, n: number, rng: Rng) {
  need(ROLES.includes(n as 1), "没有这个身份");
  const me = s.seats[seat]!, others = alive(s).filter(i => i !== seat), ok = me.card === n; let heal = 0, gem = 0, peek: number | undefined, hit: ReturnType<typeof hurtAll> = { hurt: [], out: [] };
  const card = reveal(s, seat, rng); me.tally[ok ? 0 : 1]++;
  if (!ok) hit = hurtAll(s, [seat], 1);
  else if (n === 1) { peek = s.deck.shift()!; s.deck.push(peek); }
  else if (n === 2) gem = 1;
  else if (n === 3) { heal = Math.min(1, WHO_LIFE - me.hp); hit = hurtAll(s, others, 1); }
  else if (n === 4) hit = hurtAll(s, others, 2);
  else if (n === 5) gem = 2;
  else hit = hurtAll(s, others, WHO_LIFE);
  me.hp += heal; me.gems += gem;
  push(s, { t: "guess", seat, n, card, ok, ...(s.dare ? { forced: true as const } : {}), hurt: hit.hurt, heal, gem, out: hit.out, ...(peek ? { peek } : {}) });
  for (const i of hit.out) if (i !== seat) reveal(s, i, rng);
  after(s, [seat], null);
}
function duel(s: WhoState, a: number, b: number, rng: Rng) {
  const cards: [number, number] = [s.seats[a]!.card!, s.seats[b]!.card!], [x, y] = cards;
  const beats = (p: number, q: number) => p === 1 && q === 6 || p === 2 && q === 5;
  let gem: number | null = null, hit: ReturnType<typeof hurtAll>;
  if (beats(x, y) || beats(y, x)) { gem = beats(x, y) ? a : b; hit = hurtAll(s, [gem === a ? b : a], WHO_LIFE); s.seats[gem]!.gems++; }
  else hit = x === y ? hurtAll(s, [a, b], 1) : hurtAll(s, [x < y ? a : b], Math.abs(x - y));
  reveal(s, a, rng); reveal(s, b, rng);
  push(s, { t: "duel", seat: a, to: b, cards, hurt: hit.hurt, out: hit.out, gem });
  after(s, [a, b], [a, b]);
}

export const who: Rules<WhoState, WhoMove, WhoOptions, WhoView> = {
  game: "aw", title: "出包魔法师：我是谁", min: 3, max: 6, defaults: {},
  options: () => ({}),
  setup(n, _opts, starter, rng) {
    need(n >= 3 && n <= 6, "这款需要 3–6 人");
    const s: WhoState = { opts: {}, phase: "play", round: 1, turn: starter, dare: null, seats: Array.from({ length: n }, () => ({ hp: WHO_LIFE, gems: 0, card: null, tally: [0, 0] })), deck: [], shown: [], log: [], nextId: 1, ready: [], result: null };
    deal(s, rng); return s;
  },
  apply(s, seat, move, rng) {
    if (move.type === "READY") {
      need(s.phase === "review", "这一轮还没结束"); need(!s.ready.includes(seat), "你已经点过继续了"); s.ready.push(seat);
      // 上一轮最后行动的人先手
      if (s.ready.length === s.seats.length) { s.round++; deal(s, rng); }
      return;
    }
    need(s.phase === "play", "这一轮已经结束"); need(who.waiting(s)[0] === seat, "还没轮到你");
    if (move.type === "GUESS") { need(!s.dare || s.dare.refused, "先决定要不要应战"); guess(s, seat, move.n, rng); }
    else if (move.type === "DUEL") {
      need(!s.dare, "先处理这次挑战"); need(Number.isInteger(move.to) && move.to !== seat && (s.seats[move.to]?.hp ?? 0) > 0, "请选一位还在场的对手");
      s.dare = { to: move.to, refused: false }; push(s, { t: "dare", seat, to: move.to });
    } else {
      need((move.type === "ACCEPT" || move.type === "REFUSE") && s.dare && !s.dare.refused, "现在没有人挑战你");
      if (move.type === "ACCEPT") duel(s, s.turn, seat, rng); else { s.dare.refused = true; push(s, { t: "refuse", seat, to: s.turn }); }
    }
  },
  view(s, seat) {
    const { deck, nextId: _, ...rest } = structuredClone(s), open = s.phase !== "play", player = seat >= 0 && seat < s.seats.length;
    return { ...rest, deck: deck.length, seats: rest.seats.map((p, i) => ({ ...p, card: p.card === null ? null : open || player && i !== seat ? p.card : 0 })),
      log: rest.log.map(e => { if (e.t !== "guess" || e.peek === undefined || e.seat === seat) return e; const { peek: _p, ...e2 } = e; return e2; }) };
  },
  waiting: s => s.phase === "play" ? [s.dare ? s.dare.to : s.turn] : s.phase === "review" ? s.seats.flatMap((_, i) => s.ready.includes(i) ? [] : [i]) : [],
  phase: s => s.phase, round: s => s.round,
  bot: (s, seat, rng) => s.phase === "review" ? { type: "READY" } : whoBot(who.view(s, seat), seat, rng),
  idle: (s, seat, rng) => who.bot(s, seat, rng),
  beat(s) {
    if (s.phase === "review") return 0; if (!s.log.length) return 2600;
    const at = s.log.findLastIndex(e => e.t !== "draw"), e = s.log[at]!;
    return e.t === "duel" ? 4300 + (e.gem === null ? 0 : 500) + e.out.length * 500 : e.t === "guess" ? (!e.ok ? 3100 : e.n === 1 ? 5300 : e.n === 3 ? 3900 : 3300) + e.out.length * 400 : 1300;
  },
  ranking(s) {
    if (s.phase !== "over") return null; const r = s.result!, won = (i: number) => Number(r.champions.includes(i));
    return { winners: r.champions, order: s.seats.map((_, i) => i).sort((a, b) => won(b) - won(a) || s.seats[b]!.gems - s.seats[a]!.gems || a - b) };
  },
};
