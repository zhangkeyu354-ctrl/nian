/**
 * 出包魔法师（Abraca…What?，2014）规则引擎。来源和本站裁定见 docs/abraca/规则.md。
 * 36 颗法术石：编号 n 有 n 颗。自己的石头自己看不到，念对了才拿掉。
 */
import { need, shuffle, type Rng, type Rules } from "./rules.ts";
import { whatBot } from "./what-bot.ts";

export const SPELLS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const LIFE = 6, HAND = 5, VAULT = 4, GOAL = 8;
/** 开局翻开放到法术板上的石头数 */
export const REMOVED: Record<number, number> = { 2: 12, 3: 6, 4: 0, 5: 0 };
export interface WhatOptions { /** 官方简易玩法：接着念不用从小到大 */ easy: boolean; /** 官方「最后幸存」玩法 */ last: boolean }
export interface Stone { id: number; n: number; /** 已经证明不是这些数字（念错过） */ not: number[] }
export interface Seat { hp: number; score: number; stones: Stone[]; secrets: number[]; /** 整局念中、念错的次数 */ tally: [number, number] }
export type WhatEvent =
  | { id: number; t: "cast"; seat: number; n: number; ok: boolean; foul?: true; roll?: number; stone?: number; hurt: [number, number][]; heal: number; owl?: boolean; out: number[] }
  | { id: number; t: "end"; seat: number; drew: number; why: "stop" | "miss" | "foul" };
export interface RoundResult { reason: "empty" | "kill" | "backfire" | "last"; winner: number | null; gains: number[]; bonus: number[]; /** 这一轮开始时在第几层 */ from: number[]; hp: number[]; champions: number[] }
export interface WhatState {
  opts: WhatOptions; phase: "play" | "review" | "over"; round: number; turn: number;
  /** 这一回合上一个念对的数字 */
  chain: number | null; seats: Seat[]; pool: Stone[]; vault: Stone[]; removed: number[]; cast: number[];
  log: WhatEvent[]; nextId: number; ready: number[]; result: RoundResult | null;
}
export type WhatMove = { type: "CAST"; n: number } | { type: "STOP" } | { type: "READY" };
export type SeatView = { hp: number; score: number; stones: { id: number; n: number | null; not: number[] }[]; secrets: number; known: number[] | null; tally: [number, number] };
export type WhatView = Omit<WhatState, "seats" | "pool" | "vault" | "nextId"> & { seats: SeatView[]; pool: number; vault: number };

export const alive = (s: { seats: { hp: number }[] }) => s.seats.flatMap((p, i) => p.hp > 0 ? [i] : []);
/** 左边 = 下家，右边 = 上家；最后幸存玩法里跳过已经倒下的人（本站裁定）。 */
export function neighbour(s: { seats: { hp: number }[] }, seat: number, dir: 1 | -1) {
  const n = s.seats.length; let i = seat;
  do i = (i + dir + n) % n; while (i !== seat && s.seats[i]!.hp <= 0);
  return i;
}
/** 这个法术会伤到谁 */
export function targets(s: { seats: { hp: number }[] }, seat: number, n: number): number[] {
  if (n === 1 || n === 2) return alive(s).filter(i => i !== seat);
  const l = neighbour(s, seat, 1), r = neighbour(s, seat, -1);
  return (n === 5 ? [...new Set([l, r])] : n === 6 ? [l] : n === 7 ? [r] : []).filter(i => i !== seat);
}

function deal(s: WhatState, rng: Rng) {
  const bag = shuffle(SPELLS.flatMap(n => Array<number>(n).fill(n)), rng).map((n, id): Stone => ({ id, n, not: [] }));
  for (const p of s.seats) { p.hp = LIFE; p.secrets = []; p.stones = bag.splice(0, HAND); }
  s.removed = bag.splice(0, REMOVED[s.seats.length]!).map(x => x.n).sort((a, b) => a - b);
  s.vault = bag.splice(0, VAULT); s.pool = bag;
  s.cast = []; s.log = []; s.chain = null; s.ready = []; s.result = null; s.phase = "play";
}
type Fresh = WhatEvent extends infer E ? E extends { id: number } ? Omit<E, "id"> : never : never;
const push = (s: WhatState, e: Fresh) => { s.log.push({ ...e, id: s.nextId++ } as WhatEvent); };
const D3 = (rng: Rng) => 1 + rng(3);

function endTurn(s: WhatState, seat: number, why: "stop" | "miss" | "foul") {
  const p = s.seats[seat]!; let drew = 0;
  if (p.hp > 0) while (p.stones.length < HAND && s.pool.length) { p.stones.push(s.pool.shift()!); drew++; }
  push(s, { t: "end", seat, drew, why });
  s.chain = null; s.turn = neighbour(s, seat, 1);
}
/** 一轮结束：算分、看有没有人到塔顶 */
function settle(s: WhatState, seat: number, reason: RoundResult["reason"], winner: number | null) {
  const n = s.seats.length, up = alive(s), gains = Array<number>(n).fill(0), bonus = Array<number>(n).fill(0);
  if (s.opts.last) { gains[winner!] = 2; bonus[winner!] = s.seats[winner!]!.secrets.length; }
  else if (reason === "empty") { gains[seat] = 3; bonus[seat] = s.seats[seat]!.secrets.length; }
  else for (const i of up) { gains[i] = i === winner ? 3 : 1; bonus[i] = s.seats[i]!.secrets.length; }
  // 石头念光时，其他人的生命都算 0
  const hp = s.seats.map((p, i) => reason === "empty" && i !== seat ? 0 : p.hp);
  const from = s.seats.map(p => p.score);
  s.seats.forEach((p, i) => { p.score = Math.min(GOAL, p.score + gains[i]! + bonus[i]!); });
  // 先到塔顶的人里，先比这一轮拿的分，再比剩下的生命，还一样就一起赢
  let top = s.seats.flatMap((p, i) => p.score >= GOAL ? [i] : []);
  for (const f of [(i: number) => gains[i]! + bonus[i]!, (i: number) => hp[i]!]) { const best = Math.max(...top.map(f)); top = top.filter(i => f(i) === best); }
  s.result = { reason, winner, gains, bonus, from, hp, champions: top };
  s.phase = top.length ? "over" : "review"; s.chain = null; s.ready = []; s.turn = seat;
}
function cast(s: WhatState, seat: number, n: number, rng: Rng) {
  const me = s.seats[seat]!; need(SPELLS.includes(n as 1), "没有这个法术");
  const lose = (list: number[], amount: number) => {
    const hurt: [number, number][] = [], out: number[] = [];
    for (const i of list) { const p = s.seats[i]!, d = Math.min(p.hp, amount); if (!d) continue; p.hp -= d; hurt.push([i, d]); if (!p.hp) out.push(i); }
    return { hurt, out };
  };
  const foul = !s.opts.easy && s.chain !== null && n < s.chain, own = foul ? [] : me.stones.filter(x => x.n === n);
  if (!own.length) {
    me.tally[1]++;
    const roll = !foul && n === 1 ? D3(rng) : undefined, { hurt, out } = lose([seat], roll ?? 1);
    if (!foul) for (const x of me.stones) if (!x.not.includes(n)) x.not.push(n);
    push(s, { t: "cast", seat, n, ok: false, ...(foul ? { foul: true as const } : {}), ...(roll ? { roll } : {}), hurt, heal: 0, out });
    endTurn(s, seat, foul ? "foul" : "miss");
    if (out.length) {
      if (!s.opts.last) settle(s, seat, "backfire", null);
      else if (alive(s).length === 1) settle(s, seat, "last", alive(s)[0]!);
    }
    return;
  }
  // 有几颗一样的就随机拿走一颗，免得从拿走的位置猜出别的石头
  const gone = own[rng(own.length)]!; me.stones.splice(me.stones.indexOf(gone), 1); s.cast.push(n); s.chain = n; me.tally[0]++;
  const roll = n === 1 || n === 3 ? D3(rng) : undefined;
  const { hurt, out } = lose(targets(s, seat, n), n === 1 ? roll! : 1);
  const cure = n === 2 || n === 8 ? 1 : n === 3 ? roll! : 0, heal = Math.min(LIFE - me.hp, cure); me.hp += heal;
  let owl: boolean | undefined;
  if (n === 4) { const x = s.vault.shift(); owl = !!x; if (x) me.secrets.push(x.n); }
  push(s, { t: "cast", seat, n, ok: true, stone: gone.id, ...(roll ? { roll } : {}), hurt, heal, ...(owl === undefined ? {} : { owl }), out });
  // 同一个法术既念光石头又打倒人：先算念光石头（本站裁定）
  if (!me.stones.length) settle(s, seat, "empty", seat);
  else if (out.length && !s.opts.last) settle(s, seat, "kill", seat);
  else if (alive(s).length === 1) settle(s, seat, "last", seat);
}

export const what: Rules<WhatState, WhatMove, WhatOptions, WhatView> = {
  game: "ab", title: "出包魔法师", min: 2, max: 5, defaults: { easy: false, last: false },
  options(raw, old) {
    const next = { ...old };
    for (const k of ["easy", "last"] as const) if (raw[k] !== undefined) { need(typeof raw[k] === "boolean", "开局选项无效"); next[k] = raw[k]; }
    return next;
  },
  setup(n, opts, starter, rng) {
    need(n >= 2 && n <= 5, "出包魔法师需要 2–5 人");
    const s: WhatState = { opts: { easy: opts.easy, last: opts.last }, phase: "play", round: 1, turn: starter, chain: null, seats: Array.from({ length: n }, () => ({ hp: LIFE, score: 0, stones: [], secrets: [], tally: [0, 0] })), pool: [], vault: [], removed: [], cast: [], log: [], nextId: 1, ready: [], result: null };
    deal(s, rng); return s;
  },
  apply(s, seat, move, rng) {
    if (move.type === "READY") {
      need(s.phase === "review", "这一轮还没结束"); need(!s.ready.includes(seat), "你已经点过继续了");
      s.ready.push(seat); if (s.ready.length < s.seats.length) return;
      // 从上一轮最后行动的人的下一位开始
      s.turn = (s.turn + 1) % s.seats.length; s.round++; deal(s, rng); return;
    }
    need(s.phase === "play", "这一轮已经结束"); need(s.turn === seat, "还没轮到你");
    if (move.type === "STOP") { need(s.chain !== null, "每回合至少要念一个法术"); endTurn(s, seat, "stop"); return; }
    need(move.type === "CAST", "操作无效"); cast(s, seat, move.n, rng);
  },
  view(s, seat) {
    const { pool, vault, nextId: _, ...rest } = structuredClone(s), open = s.phase !== "play", player = seat >= 0 && seat < s.seats.length, out = player && s.seats[seat]!.hp <= 0;
    return {
      ...rest, pool: pool.length, vault: vault.length,
      // 自己的石头只给编号；旁观的人谁的都看不到，免得拿另一台手机偷看自己的
      seats: rest.seats.map((p, i) => ({ hp: p.hp, score: p.score, tally: p.tally, secrets: p.secrets.length, known: open || i === seat ? p.secrets : null,
        stones: p.stones.map(x => ({ id: x.id, n: open || player && (i !== seat || out) ? x.n : null, not: x.not })) })),
    };
  },
  waiting: s => s.phase === "play" ? [s.turn] : s.phase === "review" ? s.seats.flatMap((_, i) => s.ready.includes(i) ? [] : [i]) : [],
  phase: s => s.phase, round: s => s.round,
  bot: (s, seat, rng) => s.phase === "review" ? { type: "READY" } : whatBot(what.view(s, seat), seat, rng),
  idle: (s, seat, rng) => s.phase === "play" && s.chain !== null ? { type: "STOP" } : what.bot(s, seat, rng),
  beat(s) {
    if (s.phase === "review") return 0; if (!s.log.length) return 2600;
    const at = s.log.findLastIndex(e => e.t === "cast"), e = s.log[at]!, tail = s.log.length - 1 - at;
    return e.t !== "cast" ? 900 : (e.ok ? e.roll ? 4700 : 3000 : e.roll ? 3100 : 2100) + tail * 600 + e.out.length * 500;
  },
  ranking(s) {
    if (s.phase !== "over") return null; const r = s.result!, all = s.seats.map((_, i) => i), won = (i: number) => Number(r.champions.includes(i));
    return { winners: r.champions, order: all.sort((a, b) => won(b) - won(a) || s.seats[b]!.score - s.seats[a]!.score || r.gains[b]! + r.bonus[b]! - r.gains[a]! - r.bonus[a]! || a - b) };
  },
};
