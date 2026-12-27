import { GOAL, START, TOTAL, deck, problem, type Role, type Settings } from "./data.ts";
import type { Phase } from "./pace.ts";

/**
 * 位置（座位）和人分开：面具、钱属于位置，操偶师换的是坐在位置上的人。
 * 位置 0..n-1 是座位，n 之后是桌子中央。所有 pos 都是位置，who[pos] 是坐在那里的人。
 */
export type Purse = number | "bank" | "court";
export type Coin = { from: Purse; to: Purse; n: number };
export type Fx =
  | { k: "swap"; a: number; b: number; by: number }
  | { k: "power"; role: Role; by: number[]; coins: Coin[]; at?: number; note?: "none" | "skip" }
  | { k: "seats"; a: number; b: number; by: number }
  | { k: "peek"; by: number; at: number }
  | { k: "told"; role: "guru"; by: number; at: number; said: Role; real: Role; ok: boolean; coins: Coin[] }
  | { k: "told"; role: "gamer"; by: number; at: number; said: number; real: number; ok: boolean; coins: Coin[] }
  | { k: "fine"; coins: Coin[] };
export type Log = { turn: number; who: number; k: "swap" | "look" | "claim" | "deny" | "true" | "false" | "coins" | "seats" | "show" | "guess" | "power" | "end"; role?: Role; to?: number; n?: number; ok?: boolean };
/** 正在用能力的人还要选什么 */
export type Pick = { role: Role; by: number; from: number[]; count: 1 | 2; /** 能不用 */ skip: boolean; /** 要选真换假换 */ real: boolean; /** 要藏几枚 */ hide: boolean };
export type State = {
  schema: 1; n: number; limit: boolean; note: boolean; roles: Role[];
  masks: Role[]; who: number[]; coins: number[]; court: number; bank: number;
  step: number; phase: Phase; turn: number; count: number; ready: boolean[];
  /** 上一回合、这一回合亮过面具的人 */
  barred: number[]; exposed: number[];
  claim: { role: Role; by: number; order: number[]; at: number; said: (boolean | null)[]; pre: (boolean | null)[] } | null;
  /** 正摆在桌上给大家看的面具 */
  open: number[]; shown: number | null;
  pick: Pick | null; target: number | null; hidden: number;
  fx: Fx | null; liars: number[]; log: Log[]; over: { winners: number[]; why: "goal" | "broke" | "cheater" } | null;
};
export type Move =
  | { type: "READY" } | { type: "SWAP"; at: number; real: boolean } | { type: "LOOK" } | { type: "DONE" } | { type: "CLAIM"; role: Role }
  | { type: "SAY"; deny: boolean } | { type: "PRE"; deny: boolean | null }
  | { type: "PICK"; at: number[]; real?: boolean; hide?: number } | { type: "SKIP" } | { type: "PEEK"; real: boolean } | { type: "GUESS"; role?: Role; n?: number };
type Rand = () => number;
const fail = (m: string): never => { throw Error(m); };
const seats = (s: State) => Array.from({ length: s.n }, (_, i) => i);
export const place = (s: { who: number[] }, player: number) => s.who.indexOf(player);

export function setup(rules: Settings, n: number, rand: Rand, first: number): State {
  const why = problem(rules, n); if (why) fail(why);
  const d = deck(rules, n), masks = [...d];
  for (let i = masks.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [masks[i], masks[j]] = [masks[j], masks[i]]; }
  return {
    schema: 1, n, limit: rules.limit, note: rules.note, roles: d, masks, who: Array.from({ length: n }, (_, i) => i), coins: Array(n).fill(START), court: 0, bank: TOTAL - START * n,
    step: 0, phase: "memo", turn: first, count: 0, ready: Array(n).fill(false), barred: [], exposed: [], claim: null, open: [], shown: null, pick: null, target: null, hidden: 0, fx: null, liars: [], log: [], over: null,
  };
}

function go(s: State, phase: Phase) { s.phase = phase; s.step++; }
function write(s: State, e: Omit<Log, "turn">) { s.log.push({ turn: s.count, ...e }); if (s.log.length > 160) s.log.splice(0, s.log.length - 160); }
const expose = (s: State, pos: number) => { const p = s.who[pos]; if (!s.exposed.includes(p)) s.exposed.push(p); };
const left = (s: State, purse: Purse) => purse === "bank" ? s.bank : purse === "court" ? s.court : s.coins[purse];
const add = (s: State, purse: Purse, n: number) => { if (purse === "bank") s.bank += n; else if (purse === "court") s.court += n; else s.coins[purse] += n; };
/** 付不够就有多少付多少 */
function pay(s: State, from: Purse, to: Purse, n: number, out: Coin[]) { const k = Math.min(n, left(s, from)); if (k <= 0) return; add(s, from, -k); add(s, to, k); out.push({ from, to, n: k }); }
/** 有人到 13 枚，或有人一枚不剩 */
function finished(s: State): boolean {
  if (s.over) return true;
  const top = Math.max(...s.coins), hit = top >= GOAL;
  if (!hit && !s.coins.some(c => c <= 0)) return false;
  s.over = { why: hit ? "goal" : "broke", winners: seats(s).filter(p => hit ? s.coins[p] >= GOAL : s.coins[p] === top).map(p => s.who[p]) };
  return true;
}
function end(s: State) { s.pick = null; s.claim = null; s.open = []; s.shown = null; s.liars = []; write(s, { who: s.over!.winners[0], k: "end" }); go(s, "over"); }
function nextTurn(s: State) {
  s.barred = s.exposed; s.exposed = []; s.claim = null; s.open = []; s.shown = null; s.pick = null; s.target = null; s.hidden = 0; s.fx = null; s.liars = [];
  s.turn = (s.turn + 1) % s.n; s.count++; go(s, "act");
}
/** 能力用完了：收罚款，再换下一位 */
function settle(s: State) {
  s.pick = null; s.target = null; s.hidden = 0; s.shown = null;
  if (finished(s)) return end(s);
  if (!s.liars.length) return nextTurn(s);
  const coins: Coin[] = [];
  for (const p of s.liars) pay(s, p, "court", 1, coins);
  s.liars = []; s.open = []; s.fx = { k: "fine", coins }; go(s, "fine");
}
const swapMasks = (s: State, a: number, b: number) => { [s.masks[a], s.masks[b]] = [s.masks[b], s.masks[a]]; };
/** 记录里写人不写位置；桌子中央的面具从 n 开始编号 */
const spot = (s: State, pos: number) => pos < s.n ? s.who[pos] : pos;
const others = (s: State, by: number) => seats(s).filter(p => p !== by);
/** 从左邻开始顺时针一圈 */
export const around = (n: number, by: number) => Array.from({ length: n - 1 }, (_, i) => (by + 1 + i) % n);

function power(s: State, role: Role, by: number[]) {
  const me = by[0], coins: Coin[] = [], show = (extra: Partial<Extract<Fx, { k: "power" }>> = {}) => { s.fx = { k: "power", role, by, coins, ...extra }; const n = coins.filter(c => c.to === me).reduce((a, c) => a + c.n, 0); write(s, { who: s.who[me], k: "power", role, n }); go(s, "fx"); };
  const ask = (p: Partial<Pick>) => { s.pick = { role, by: me, from: others(s, me), count: 1, skip: false, real: false, hide: false, ...p }; };
  switch (role) {
    case "judge": pay(s, "court", me, s.court, coins); return show(coins.length ? {} : { note: "none" });
    case "empress": pay(s, "bank", me, 3, coins); return show();
    case "king": pay(s, "bank", me, 2, coins); return show();
    case "widow": if (s.coins[me] < 10) pay(s, "bank", me, 10 - s.coins[me], coins); return show(coins.length ? {} : { note: "none" });
    case "peasant": for (const p of by) pay(s, "bank", p, by.length > 1 ? 2 : 1, coins); return show();
    case "thief": pay(s, (me + 1) % s.n, me, 1, coins); pay(s, (me + s.n - 1) % s.n, me, 1, coins); return show();
    case "patron": pay(s, "bank", me, 3, coins); pay(s, "bank", (me + 1) % s.n, 1, coins); pay(s, "bank", (me + s.n - 1) % s.n, 1, coins); return show();
    case "beggar": for (const p of around(s.n, me)) if (s.coins[p] > s.coins[me]) pay(s, p, me, 1, coins); return show(coins.length ? {} : { note: "none" });
    case "cheater": if (s.coins[me] >= 10) s.over = { why: "cheater", winners: [s.who[me]] }; return show(s.over ? {} : { note: "none" });
    case "trickster": {
      const top = Math.max(...others(s, me).map(p => s.coins[p])), rich = others(s, me).filter(p => s.coins[p] === top);
      if (rich.length > 1) { ask({ from: rich }); return go(s, "pick"); }
      pay(s, rich[0], me, 2, coins); return show({ at: rich[0] });
    }
    case "sorceress": ask({ skip: true }); return go(s, "pick");
    case "puppeteer": ask({ count: 2 }); return go(s, "pick");
    case "spy": ask({}); return go(s, "pick");
    case "guru": ask({}); return go(s, "pick");
    case "gamer": ask({ hide: true }); return go(s, "pick");
    // 先拿钱，再选人
    case "fool": pay(s, "bank", me, 1, coins); ask({ count: 2, real: true }); return show();
    case "princess": pay(s, "bank", me, 2, coins); ask({}); return show();
  }
}
function chosen(s: State, m: Extract<Move, { type: "PICK" }>) {
  const p = s.pick!, me = p.by, coins: Coin[] = [], at = m.at;
  if (!Array.isArray(at) || at.length !== p.count || new Set(at).size !== at.length || at.some(x => !p.from.includes(x))) fail("请选亮着的人");
  if (p.real && typeof m.real !== "boolean") fail("请选真换还是假装换");
  if (p.hide && ![1, 2, 3].includes(m.hide as number)) fail("请选藏几枚");
  s.pick = null;
  switch (p.role) {
    case "trickster": pay(s, at[0], me, 2, coins); s.fx = { k: "power", role: "trickster", by: [me], coins, at: at[0] }; write(s, { who: s.who[me], k: "coins", role: "trickster", to: s.who[at[0]], n: 2 }); return go(s, "fx");
    case "sorceress": { const a = s.coins[me], b = s.coins[at[0]]; s.coins[me] = b; s.coins[at[0]] = a; coins.push({ from: me, to: at[0], n: a }, { from: at[0], to: me, n: b }); s.fx = { k: "power", role: "sorceress", by: [me], coins, at: at[0] }; write(s, { who: s.who[me], k: "coins", role: "sorceress", to: s.who[at[0]] }); return go(s, "fx"); }
    case "puppeteer": {
      for (const x of at) pay(s, x, me, 1, coins);
      s.fx = { k: "power", role: "puppeteer", by: [me], coins }; write(s, { who: s.who[me], k: "coins", role: "puppeteer", n: coins.length });
      // 先收钱；没人因此赢或破产，再换座位
      if (!finished(s)) s.pick = { ...p, from: at };
      return go(s, "fx");
    }
    case "fool": { if (m.real) swapMasks(s, at[0], at[1]); s.fx = { k: "swap", a: at[0], b: at[1], by: me }; write(s, { who: s.who[me], k: "swap", role: "fool", to: s.who[at[0]], n: s.who[at[1]] }); return go(s, "swap"); }
    case "spy": s.target = at[0]; s.fx = { k: "peek", by: me, at: at[0] }; write(s, { who: s.who[me], k: "look", role: "spy", to: s.who[at[0]] }); return go(s, "peek");
    case "princess": s.shown = at[0]; expose(s, at[0]); write(s, { who: s.who[me], k: "show", to: s.who[at[0]] }); return go(s, "show");
    case "guru": s.target = at[0]; return go(s, "guess");
    case "gamer": s.target = at[0]; s.hidden = m.hide!; return go(s, "guess");
    default: fail("当前不能这样操作");
  }
}
/** 轮到该表态的人；都表过态就结算 */
function ask(s: State) {
  const c = s.claim!;
  if (c.at < c.order.length) return go(s, "poll");
  const claimers = [c.by, ...c.order.filter(p => c.said[p])];
  if (claimers.length === 1) return power(s, c.role, [c.by]);
  s.open = claimers; for (const p of claimers) { expose(s, p); }
  s.liars = claimers.filter(p => s.masks[p] !== c.role);
  for (const p of claimers) write(s, { who: s.who[p], k: s.liars.includes(p) ? "false" : "true", role: s.note ? s.masks[p] : c.role });
  go(s, "reveal");
}
function say(s: State, deny: boolean) {
  const c = s.claim!, p = c.order[c.at]; c.said[p] = deny; c.pre[p] = null; c.at++;
  if (deny) write(s, { who: s.who[p], k: "deny", role: c.role });
  go(s, "said");
}
/** 现在等哪些人（玩家编号） */
export function actors(s: State): number[] {
  switch (s.phase) {
    case "memo": return s.ready.flatMap((r, i) => r ? [] : [i]);
    case "act": case "look": return [s.who[s.turn]];
    case "poll": return [s.who[s.claim!.order[s.claim!.at]]];
    case "pick": return [s.who[s.pick!.by]];
    case "peek": return [s.who[(s.fx as Extract<Fx, { k: "peek" }>).by]];
    case "guess": return [s.who[s.target!]];
    default: return [];
  }
}
/** 有人操作（m 不是 null），或者时间到（m 是 null）。返回新的局面。 */
export function advance(old: State, player: number, m: Move | null, rand: Rand): State {
  const s = structuredClone(old), n = s.n;
  if (s.over && s.phase === "over") fail("这局已经结束");
  if (m?.type === "PRE") {
    const c = s.claim, pos = place(s, player), k = c ? c.order.indexOf(pos) : -1;
    if (!c || !["claim", "poll", "said"].includes(s.phase) || k < c.at || m.deny !== null && typeof m.deny !== "boolean") fail("现在不用表态");
    if (s.phase === "poll" && k === c!.at) { if (m.deny !== null) say(s, m.deny); return s; }
    c!.pre[pos] = m.deny; return s;
  }
  if (m && !actors(s).includes(player)) fail("还没轮到你");
  switch (s.phase) {
    case "memo":
      if (m) { if (m.type !== "READY") fail("先记住面具"); s.ready[player] = true; if (s.ready.includes(false)) return s; }
      s.ready.fill(true); go(s, "act"); return s;
    case "act": {
      const me = s.turn, move: Move = m ?? { type: "SWAP", at: (me + 1) % n, real: false };
      if (move.type === "SWAP") {
        if (!Number.isInteger(move.at) || move.at < 0 || move.at >= s.masks.length || move.at === me || typeof move.real !== "boolean") fail("请选要换的面具");
        if (move.real) swapMasks(s, me, move.at);
        s.fx = { k: "swap", a: me, b: move.at, by: me }; write(s, { who: s.who[me], k: "swap", to: spot(s, move.at) }); go(s, "swap"); return s;
      }
      if (s.count < 4) fail("前四个回合只能换面具");
      if (move.type === "LOOK") { write(s, { who: s.who[me], k: "look" }); go(s, "look"); return s; }
      if (move.type !== "CLAIM" || !s.roles.includes(move.role)) return fail("当前不能这样操作");
      if (s.barred.includes(s.who[me])) fail("上一回合你的面具亮过，这回合不能自称");
      s.claim = { role: move.role, by: me, order: around(n, me), at: 0, said: Array(n).fill(null), pre: Array(n).fill(null) };
      write(s, { who: s.who[me], k: "claim", role: move.role }); go(s, "claim"); return s;
    }
    case "swap": s.fx?.k === "swap" && s.claim ? settle(s) : nextTurn(s); return s;
    case "look": if (m && m.type !== "DONE") fail("先把面具盖回去"); nextTurn(s); return s;
    case "claim": ask(s); return s;
    case "poll": if (m && (m.type !== "SAY" || typeof m.deny !== "boolean")) fail("请选让过还是质疑"); say(s, m?.type === "SAY" && m.deny); return s;
    case "said": { const c = s.claim!, pre = c.at < c.order.length ? c.pre[c.order[c.at]] : null; if (pre === null) ask(s); else say(s, pre); return s; }
    case "reveal": { const c = s.claim!, real = s.open.filter(p => s.masks[p] === c.role); s.open = []; if (real.length) power(s, c.role, real); else settle(s); return s; }
    case "fx":
      if (finished(s)) { end(s); return s; }
      if (s.fx?.k === "power" && s.fx.role === "puppeteer" && s.pick) { const [a, b] = s.pick.from, by = s.pick.by; s.pick = null; [s.who[a], s.who[b]] = [s.who[b], s.who[a]]; s.fx = { k: "seats", a, b, by }; write(s, { who: s.who[by], k: "seats", to: s.who[a], n: s.who[b] }); go(s, "told"); return s; }
      if (s.pick) go(s, "pick"); else settle(s); return s;
    case "pick": {
      const p = s.pick!;
      if (m?.type === "PICK") { chosen(s, m); return s; }
      if (m && (m.type !== "SKIP" || !p.skip)) fail("请先选人");
      if (p.skip) { s.pick = null; s.fx = { k: "power", role: p.role, by: [p.by], coins: [], note: "skip" }; go(s, "fx"); return s; }
      // 到点了替他选：从左邻开始数，换面具一律假换
      chosen(s, { type: "PICK", at: around(n, p.by).filter(x => p.from.includes(x)).slice(0, p.count), real: false, hide: 1 + Math.floor(rand() * 3) }); return s;
    }
    case "peek": { const f = s.fx as Extract<Fx, { k: "peek" }>; if (m && (m.type !== "PEEK" || typeof m.real !== "boolean")) fail("请选真换还是假装换"); if (m?.type === "PEEK" && m.real) swapMasks(s, f.by, f.at); s.target = null; s.fx = { k: "swap", a: f.by, b: f.at, by: f.by }; write(s, { who: s.who[f.by], k: "swap", role: "spy", to: s.who[f.at] }); go(s, "swap"); return s; }
    case "show": settle(s); return s;
    case "guess": {
      const at = s.target!, by = s.claim!.role, coins: Coin[] = [], g = m?.type === "GUESS" ? m : null, me = executor(s);
      if (m && !g) fail("请先猜");
      if (by === "guru") {
        const said = g ? g.role! : s.roles[Math.floor(rand() * s.roles.length)]; if (!s.roles.includes(said)) fail("请选一个角色");
        const real = s.masks[at], ok = said === real; if (!ok) pay(s, at, me, 4, coins);
        expose(s, at); s.open = [at]; s.fx = { k: "told", role: "guru", by: me, at, said, real, ok, coins }; write(s, { who: s.who[at], k: "guess", role: said, ok, n: coins[0]?.n });
      } else {
        const said = g ? g.n! : 1 + Math.floor(rand() * 3); if (![1, 2, 3].includes(said)) fail("请选 1 到 3");
        const real = s.hidden, ok = said === real; pay(s, "bank", ok ? at : me, real, coins); s.fx = { k: "told", role: "gamer", by: me, at, said, real, ok, coins }; write(s, { who: s.who[at], k: "guess", n: said, ok });
      }
      s.target = null; s.hidden = 0; go(s, "told"); return s;
    }
    case "told": s.open = []; settle(s); return s;
    case "fine": if (finished(s)) end(s); else nextTurn(s); return s;
    case "over": return s;
  }
}
/** 宗师和玩家要等对方猜，这时能力属于谁 */
const executor = (s: State) => { const c = s.claim!, real = [c.by, ...c.order.filter(p => c.said[p])]; return real.length === 1 ? c.by : real.find(p => s.masks[p] === c.role)!; };

export type View = {
  step: number; phase: Phase; n: number; note: boolean; roles: Role[]; who: number[]; coins: number[]; court: number; bank: number; turn: number; count: number;
  /** 现在等哪些人（玩家编号） */ waiting: number[]; ready: boolean[]; barred: number[];
  /** 这个人现在看得见的面具，看不见的是 null */ faces: (Role | null)[];
  claim: { role: Role; by: number; said: (boolean | null)[]; asking: number | null } | null; pre: boolean | null; open: number[]; liars: number[]; shown: number | null;
  /** 只有要选的人知道细节，别人只知道他在选 */ pick: Pick | null; picking: { role: Role; by: number } | null; guess: { role: "guru" | "gamer"; by: number; at: number } | null;
  fx: Fx | null; log: Log[]; over: State["over"];
};
/** player 不给就是旁观 */
export function viewFor(s: State, player = -1): View {
  const pos = player < 0 ? -1 : place(s, player), fx = s.fx, mine = pos >= 0;
  const faces = s.masks.map((r, p) => {
    if (s.phase === "memo" || s.phase === "over" || s.open.includes(p) && (s.phase === "reveal" || s.phase === "told")) return r;
    if (s.phase === "look" && p === s.turn && pos === p) return r;
    if (s.phase === "peek" && fx?.k === "peek" && mine && pos === fx.by && (p === pos || p === fx.at)) return r;
    if (s.phase === "show" && p === s.shown && pos !== p) return r;
    return null;
  });
  const c = s.claim, polling = ["claim", "poll", "said"].includes(s.phase);
  return {
    step: s.step, phase: s.phase, n: s.n, note: s.note, roles: s.roles, who: s.who, coins: s.coins, court: s.court, bank: s.bank, turn: s.turn, count: s.count, waiting: actors(s), ready: s.ready, barred: s.barred, faces,
    claim: c && { role: c.role, by: c.by, said: c.said, asking: s.phase === "poll" ? c.order[c.at] : null }, pre: polling && mine ? c!.pre[pos] : null,
    open: s.open, liars: s.phase === "reveal" ? s.liars : [], shown: s.phase === "show" ? s.shown : null,
    pick: s.phase === "pick" && pos === s.pick!.by ? s.pick : null, picking: s.phase === "pick" ? { role: s.pick!.role, by: s.pick!.by } : null, guess: s.phase === "guess" ? { role: c!.role as "guru" | "gamer", by: executor(s), at: s.target! } : null,
    fx, log: s.log, over: s.over,
  };
}
