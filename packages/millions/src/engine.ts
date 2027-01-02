import { EDITION, ORDER, TARGETS, THREATS, crew, hands, problem, type Edition, type Role, type Settings, type Target } from "./data.ts";
import type { Phase } from "./pace.ts";

/**
 * 一“份”是一个人派出去的一个身份。3 个人时每人两份，别的人数每人一份。
 * 旧版：入场金压在自己的身份上，战利品分赃时才从公款拿。新版：入场费和战利品都在中央的 pool。
 */
export type Purse = number | "bank" | "pool";
export type Cash = { from: Purse; to: Purse; n: number };
/** in 在场；quit 谈判时退出；clash 撞身份；named 被点名 */
export type Fate = "in" | "quit" | "clash" | "named";
export type Slot = { who: number; role: Role | null; ante: number; fate: Fate; /** 已经亮给大家看 */ open: boolean; /** 自称是谁，可以说谎 */ said: Role | null; /** 开价多少就退出 */ ask: number | null; /** 每个人答应给多少劝他退出 */ bids: number[] };
export type Call = { role: Role; /** 哪几份是这个身份（留在场上的） */ slots: number[]; kind: "none" | "clash" | "named" | "act" | "alone"; cash: Cash[]; named?: Role; at?: number; threat?: boolean };
export type Split = { loot: number; bonus: { role: Role; n: number; slot: number }[]; count: number; each: number; rest: number; cash: Cash[]; kind: "share" | "nobody" | "solo" };
/** 谈判桌上刚发生的事，画面靠 id 认新旧 */
export type News = { id: number; k: "deal" | "quit" | "word" | "peek" | "vote"; who: number; slot?: number; n?: number; word?: number; ok?: boolean; cash?: Cash[] };
export type Log = { round: number; k: "target" | "say" | "deal" | "quit" | "peek" | "vote" | "call" | "split" | "end"; who?: number; slot?: number; to?: number; n?: number; role?: Role | null; named?: Role; kind?: string; id?: string };
export type State = {
  schema: 1; n: number; rules: Settings; roles: Role[];
  cash: number[]; threats: number[]; stock: number; deck: string[]; round: number; leader: number; pool: number;
  step: number; phase: Phase; picks: (Role[] | null)[]; slots: Slot[];
  /** 翻开给大家看的身份，和盖着的那一张 */
  line: Role[]; dark: Role | null;
  saying: number; ready: boolean[]; votes: (boolean | null)[] | null; called: number; news: News[]; seq: number;
  /** 谁偷看过哪一份，只有他自己知道 */
  peeks: { by: number; slot: number }[]; threatUsed: number[];
  /** 还没叫到的身份；named 被点名的压到最后 */
  queue: Role[]; named: Role | null; call: Call | null; split: Split | null; before: number[]; next: number | null;
  /** 上一轮每个人用过的身份 */
  used: Role[][]; log: Log[]; over: { winners: number[]; why: "goal" | "rounds" } | null;
};
export type Move =
  | { type: "CHOOSE"; roles: Role[] } | { type: "SAY"; slot: number; role: Role | null } | { type: "SAID" }
  | { type: "BID"; slot: number; n: number } | { type: "ASK"; slot: number; n: number | null } | { type: "TAKE"; slot: number; n: number } | { type: "QUIT"; slot: number }
  | { type: "READY"; on: boolean } | { type: "WORD"; word: number } | { type: "PEEK"; slot: number } | { type: "VOTE" } | { type: "BALLOT"; yes: boolean }
  | { type: "NAME"; role: Role } | { type: "STEAL"; slot: number } | { type: "NEXT" };
/** 谈判时能说的现成话 */
export const WORDS = ["我不退", "你退，我给钱", "给多少？", "咱俩撞了", "信我一次", "再加点", "你在骗人", "成交"] as const;
type Rand = () => number;
const fail = (m: string): never => { throw Error(m); };
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const shuffle = <T>(a: T[], rand: Rand) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const edition = (s: { rules: Settings }): Edition => s.rules.edition;
export const targetOf = (e: Edition, id: string): Target => TARGETS[e].find(t => t.id === id)!;
export const target = (s: State) => targetOf(s.rules.edition, s.deck[s.round]);
const inside = (s: State) => s.slots.flatMap((x, i) => x.fate === "in" ? [i] : []);
const staying = (s: State) => [...new Set(inside(s).map(i => s.slots[i].who))];

export function setup(rules: Settings, n: number, rand: Rand, first: number): State {
  const why = problem(rules, n); if (why) fail(why);
  const e = EDITION[rules.edition], s: State = {
    schema: 1, n, rules: { ...rules }, roles: crew(rules.edition, n), cash: Array(n).fill(e.cash), threats: Array(n).fill(0), stock: THREATS,
    deck: shuffle(TARGETS[rules.edition].map(t => t.id), rand).slice(0, e.rounds), round: -1, leader: first, pool: 0, step: 0, phase: "target", picks: [], slots: [], line: [], dark: null,
    saying: 0, ready: [], votes: null, called: 0, news: [], seq: 0, peeks: [], threatUsed: [], queue: [], named: null, call: null, split: null, before: [], next: first, used: range(n).map(() => []), log: [], over: null,
  };
  open(s); return s;
}
function go(s: State, phase: Phase) { s.phase = phase; s.step++; }
function write(s: State, e: Omit<Log, "round">) { s.log.push({ round: s.round, ...e }); if (s.log.length > 260) s.log.splice(0, s.log.length - 260); }
function tell(s: State, e: Omit<News, "id">) { s.news.push({ id: ++s.seq, ...e }); if (s.news.length > 12) s.news.shift(); }
/** 银行（公款）当作取不完，实际钞票张数资料里没有 */
function pay(s: State, from: Purse, to: Purse, n: number, out: Cash[]) {
  const have = from === "bank" ? n : from === "pool" ? s.pool : s.cash[from], k = Math.max(0, Math.min(n, have)); if (!k) return 0;
  if (from === "pool") s.pool -= k; else if (from !== "bank") s.cash[from] -= k;
  if (to === "pool") s.pool += k; else if (to !== "bank") s.cash[to] += k;
  if (from !== to) out.push({ from, to, n: k }); return k;
}
/** 翻下一张目标 */
function open(s: State) {
  s.leader = s.next ?? s.leader; s.next = null; s.round++; s.slots = []; s.picks = Array(s.n).fill(null); s.line = []; s.dark = null; s.ready = Array(s.n).fill(false); s.votes = null; s.called = 0; s.news = []; s.peeks = []; s.threatUsed = []; s.queue = []; s.named = null; s.call = null; s.split = null; s.before = [...s.cash];
  if (edition(s) === "new") s.pool += target(s).face;
  write(s, { k: "target", id: target(s).id, who: s.leader }); go(s, "target");
}
/** 这个人这轮能选哪些 */
export const choices = (s: { rules: Settings; n: number; roles: Role[]; used: Role[][] }, who: number) => s.rules.edition === "old" && s.rules.fresh && s.n > 3 ? s.roles.filter(r => !s.used[who].includes(r)) : s.roles;
function deal(s: State, rand: Rand) {
  const e = edition(s), need = target(s).ante;
  s.slots = s.picks.flatMap((p, who) => p!.map(role => ({ who, role, ante: 0, fate: "in" as Fate, open: false, said: null, ask: null, bids: Array(s.n).fill(0) })));
  for (const x of s.slots) {
    const have = s.cash[x.who], own = have >= need ? need : e === "old" && s.rules.cover === "full" ? 0 : have, bank = e === "old" || s.rules.broke === "bank" ? need - own : 0;
    s.cash[x.who] -= own; x.ante = own + bank; if (e === "new") s.pool += x.ante;
  }
  const cards = shuffle(s.slots.map(x => x.role!), rand); s.dark = cards.pop()!; s.line = cards.sort((a, b) => ORDER[e].indexOf(a) - ORDER[e].indexOf(b));
  go(s, "line");
}
/** 谈妥或自愿退出：先付钱，再拿回入场金 */
function leave(s: State, i: number, cash: Cash[]) {
  const x = s.slots[i]; if (edition(s) === "new") pay(s, "pool", x.who, x.ante, cash); else { s.cash[x.who] += x.ante; }
  x.ante = 0; x.fate = "quit"; x.ask = null; x.bids.fill(0);
  if (!staying(s).includes(x.who)) s.ready[x.who] = true;
  trim(s);
}
/** 身上的钱变少了，答应出的价也跟着缩 */
function trim(s: State) { for (const p of range(s.n)) { let room = s.cash[p]; for (const x of s.slots) { x.bids[p] = Math.min(x.bids[p], room); room -= x.bids[p]; } } }
function take(s: State, i: number) {
  const x = s.slots[i], cash: Cash[] = [], n = sum(x.bids);
  for (const p of range(s.n)) pay(s, p, x.who, x.bids[p], cash);
  write(s, { k: "deal", who: x.who, slot: i, n }); leave(s, i, cash); tell(s, { k: "deal", who: x.who, slot: i, n, cash });
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
function endTalk(s: State) { s.votes = null; for (const x of s.slots) { x.ask = null; x.bids.fill(0); } s.queue = [...s.roles]; go(s, "close"); }
const checkReady = (s: State) => { const left = staying(s); if (s.phase === "talk" && left.every(p => s.ready[p])) endTalk(s); };
const voters = (s: State) => s.rules.votes === "all" ? range(s.n) : staying(s);

/** 叫下一个身份 */
function callNext(s: State) {
  const role = s.queue.shift(); if (!role) return s.named ? callNamed(s) : split(s);
  if (role === s.named) return callNext(s);
  const e = edition(s), mine = inside(s).filter(i => s.slots[i].role === role), cash: Cash[] = [], c: Call = { role, slots: mine, kind: mine.length > 1 ? "clash" : mine.length ? "act" : "none", cash };
  s.call = c; for (const i of mine) s.slots[i].open = true;
  if (!mine.length) { write(s, { k: "call", role, kind: "none" }); return go(s, "call"); }
  if (role === "brute") brute(s, mine, cash);
  if (mine.length > 1) { out(s, mine, "clash"); write(s, { k: "call", role, kind: "clash", n: mine.length }); return go(s, "call"); }
  const i = mine[0], me = s.slots[i].who;
  if (role === "tech" || role === "snitch") return go(s, nameable(s).length ? "name" : "call");
  if (role === "mentalist") { if (marks(s).length) return go(s, "steal"); c.kind = "alone"; }
  if (role === "acrobat") pay(s, "pool", me, 5, cash);
  if (role === "brain") pay(s, "bank", "pool", target(s).face, cash);
  if (role === "driver" && e === "new") pay(s, "pool", me, inside(s).length, cash);
  if (role === "brute" && e === "old" && s.stock > 0) { s.stock--; s.threats[me]++; c.threat = true; }
  write(s, { k: "call", role, kind: c.kind, who: me, n: sum(cash.map(x => x.n)) }); go(s, "call");
}
/** 被点名的身份最后亮 */
function callNamed(s: State) {
  const role = s.named!, mine = inside(s).filter(i => s.slots[i].role === role), cash: Cash[] = []; s.named = null;
  for (const i of mine) s.slots[i].open = true; if (role === "brute") brute(s, mine, cash); out(s, mine, "named");
  s.call = { role, slots: mine, kind: mine.length ? "named" : "none", cash }; write(s, { k: "call", role, kind: s.call.kind, n: mine.length }); go(s, "call");
}
/** 新版打手就算出局也先拿 2M */
function brute(s: State, mine: number[], cash: Cash[]) { if (edition(s) === "new") for (const i of mine) pay(s, "pool", s.slots[i].who, 2, cash); }
function out(s: State, list: number[], fate: Fate) {
  for (const i of list) { const x = s.slots[i]; x.fate = fate; if (edition(s) === "old") { if (x.role === "brute") s.cash[x.who] += x.ante; x.ante = 0; } }
}
/** 能点的身份：已经翻开的 */
export function nameable(s: { rules: Settings; line: Role[]; call: Call | null }): Role[] { return [...new Set(s.line)].filter(r => s.rules.self || r !== s.call?.role); }
/** 精神师能偷的：还在场的打手、技师、杂技师 */
const marks = (s: State) => inside(s).filter(i => ["brute", "tech", "acrobat"].includes(s.slots[i].role!));
function name(s: State, role: Role) {
  const c = s.call!, e = edition(s); if (!nameable(s).includes(role)) fail("请选翻开的身份"); c.named = role;
  write(s, { k: "call", role: c.role, kind: "name", who: s.slots[c.slots[0]].who, named: role });
  // 旧版压到最后才亮；新版当场亮出来淘汰，打手照样拿 2M
  if (e === "old") s.named = role;
  else { const mine = inside(s).filter(i => s.slots[i].role === role); for (const i of mine) s.slots[i].open = true; if (role === "brute") brute(s, mine, c.cash); out(s, mine, "named"); s.queue = s.queue.filter(r => r !== role); }
  go(s, "call");
}
function split(s: State) {
  const e = edition(s), left = inside(s), cash: Cash[] = [], face = target(s).face, bonus: Split["bonus"] = [], at = (r: Role) => left.find(i => s.slots[i].role === r);
  s.call = null; for (const i of left) s.slots[i].open = true;
  const done = (x: Partial<Split>) => { s.split = { loot: 0, bonus, count: left.length, each: 0, rest: 0, cash, kind: "share", ...x }; write(s, { k: "split", n: s.split.each, kind: s.split.kind }); go(s, "split"); };
  const only = left.length === 1 ? s.slots[left[0]] : null;
  if (e === "old") {
    for (const i of left) { const x = s.slots[i]; s.cash[x.who] += x.ante; x.ante = 0; }
    if (!left.length) return done({ kind: "nobody" });
    if (only?.role === "snitch") { pay(s, only.who, "bank", 3, cash); return done({ kind: "solo" }); }
    const loot = face + (at("mastermind") !== undefined ? 2 : 0), each = Math.floor(loot / left.length);
    for (const i of left) pay(s, "bank", s.slots[i].who, each, cash);
    const d = at("driver"); if (d !== undefined) for (const i of left) pay(s, s.slots[i].who, s.slots[d].who, 1, cash);
    const c = at("crook"), b = at("brute"); if (c !== undefined && b !== undefined) pay(s, s.slots[b].who, s.slots[c].who, 2, cash);
    for (const r of Object.keys(target(s).bonus) as Role[]) { const i = at(r); if (i !== undefined) { const n = target(s).bonus[r]!; pay(s, "bank", s.slots[i].who, n, cash); bonus.push({ role: r, n, slot: i }); } }
    return done({ loot, each, rest: loot % left.length });
  }
  for (const x of s.slots) x.ante = 0;
  if (!left.length) { const loot = s.pool; if (s.rules.empty === "bank") pay(s, "pool", "bank", s.pool, cash); return done({ loot, kind: "nobody" }); }
  if (only?.role === "tech") { const loot = s.pool; pay(s, only.who, "bank", 5, cash); pay(s, "pool", "bank", s.pool, cash); return done({ loot, kind: "solo" }); }
  for (const r of Object.keys(target(s).bonus) as Role[]) { const i = at(r); if (i !== undefined) { const n = target(s).bonus[r]!; pay(s, "bank", "pool", n, []); bonus.push({ role: r, n, slot: i }); } }
  const loot = s.pool, each = Math.ceil(loot / left.length), rest = each * left.length - loot; s.pool += rest;
  for (const i of left) pay(s, "pool", s.slots[i].who, each, cash); done({ loot, each, rest });
}
/** 分完赃：看结束没有，定下一位领队 */
function tally(s: State, rand: Rand) {
  const e = edition(s), { goal, rounds } = EDITION[e], top = (list: number[]) => list.filter(p => s.cash[p] === Math.max(...list.map(x => s.cash[x])));
  const shared = s.split!.kind === "share" ? staying(s) : [], hit = (e === "old" ? shared : range(s.n)).filter(p => s.cash[p] >= goal);
  if (hit.length || s.round === rounds - 1) {
    let winners = top(hit.length ? hit : range(s.n));
    if (e === "new") { const far = (p: number) => { const d = (p - s.leader + s.n) % s.n; return s.rules.near === "next" && !d ? s.n : d; }; winners = [winners.reduce((a, b) => far(b) < far(a) ? b : a)]; }
    s.over = { winners, why: hit.length ? "goal" : "rounds" };
  } else if (e === "old") s.next = (s.leader + 1) % s.n;
  else {
    const low = Math.min(...s.cash), poor = range(s.n).map(i => (s.leader + 1 + i) % s.n).filter(p => s.cash[p] === low);
    s.next = s.rules.poorest === "random" ? poor[Math.floor(rand() * poor.length)] : poor[0];
  }
  s.used = range(s.n).map(p => s.picks[p] ?? []); s.ready = Array(s.n).fill(false); go(s, "tally");
}
/** 现在等哪些人 */
export function actors(s: State): number[] {
  switch (s.phase) {
    case "choose": return range(s.n).filter(p => !s.picks[p]);
    case "say": return [(s.leader + s.saying) % s.n];
    case "talk": return range(s.n);
    case "vote": return voters(s).filter(p => s.votes![p] === null);
    case "name": case "steal": return [s.slots[s.call!.slots[0]].who];
    case "tally": return range(s.n).filter(p => !s.ready[p]);
    default: return [];
  }
}
const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
function talk(s: State, me: number, m: Move) {
  const slot = (mine: boolean) => { const i = (m as { slot: number }).slot, x = s.slots[i]; if (!whole(i) || !x) return fail("请选一个人"); if (x.fate !== "in") return fail("这份已经退出了"); if (mine !== (x.who === me)) return fail(mine ? "这不是你的身份" : "这是你自己的身份"); return x; };
  const mute = edition(s) === "old" && !staying(s).includes(me);
  switch (m.type) {
    case "SAY": { if (mute) fail("你已经退出，这轮不能再说话"); const x = slot(true); if (m.role !== null && !s.roles.includes(m.role)) fail("请选一个身份"); x.said = m.role; write(s, { k: "say", who: me, slot: m.slot, role: m.role }); return; }
    case "BID": { if (mute) fail("你已经退出，这轮不能再谈"); const x = slot(false); if (!whole(m.n)) fail("请重新出价"); const other = sum(s.slots.map(y => y.bids[me])) - x.bids[me]; if (m.n + other > s.cash[me]) fail(`你只有 ${s.cash[me]}M`); x.bids[me] = m.n; if (x.ask !== null && x.ask > 0 && sum(x.bids) >= x.ask) take(s, m.slot); break; }
    case "ASK": { const x = slot(true); if (m.n !== null && (!whole(m.n) || m.n < 1 || m.n > 99)) fail("请重新开价"); x.ask = m.n; if (m.n !== null && sum(x.bids) >= m.n) take(s, m.slot); break; }
    case "TAKE": { const x = slot(true), n = sum(x.bids); if (!n) fail("还没有人出价"); if (n !== m.n) fail("出价刚变了，再看一眼"); take(s, m.slot); break; }
    case "QUIT": { slot(true); const cash: Cash[] = []; leave(s, m.slot, cash); write(s, { k: "quit", who: me, slot: m.slot }); tell(s, { k: "quit", who: me, slot: m.slot, cash }); break; }
    case "READY": if (typeof m.on !== "boolean") fail("请重试"); if (!staying(s).includes(me)) fail("你已经退出了"); s.ready[me] = m.on; break;
    case "WORD": if (mute) fail("你已经退出，这轮不能再说话"); if (!WORDS[m.word]) fail("请选一句话"); tell(s, { k: "word", who: me, word: m.word }); return;
    case "PEEK": { if (edition(s) !== "old" || !s.threats[me]) fail("你没有威吓卡"); if (mute) fail("你已经退出，这轮不能再谈"); slot(false); if (s.peeks.some(p => p.by === me && p.slot === m.slot)) fail("这张你看过了"); s.threats[me]--; if (s.rules.threats === "reuse") s.stock++; s.peeks.push({ by: me, slot: m.slot }); write(s, { k: "peek", who: me, slot: m.slot, to: s.slots[m.slot].who }); tell(s, { k: "peek", who: me, slot: m.slot }); return; }
    case "VOTE": if (edition(s) !== "new" || me !== s.leader) fail("只有领队能发起表决"); if (s.called >= 3) fail("这轮已经表决过三次"); s.called++; s.votes = Array(s.n).fill(null); go(s, "vote"); ballot(s, me, true); return;
    default: fail("现在不能这样操作");
  }
  checkReady(s);
}
function ballot(s: State, p: number, yes: boolean) {
  const list = voters(s); if (list.includes(p)) s.votes![p] = yes;
  const ok = list.filter(x => s.votes![x]).length * 2 >= list.length, wait = list.some(x => s.votes![x] === null); if (!ok && wait) return;
  write(s, { k: "vote", kind: ok ? "yes" : "no" }); tell(s, { k: "vote", who: s.leader, ok });
  if (ok) endTalk(s); else { s.votes = null; go(s, "talk"); }
}
/** 有人操作（m 不是 null），或者时间到（m 是 null）。返回新的局面。 */
export function advance(old: State, player: number, m: Move | null, rand: Rand): State {
  const s = structuredClone(old), me = player; if (s.phase === "over") fail("这局已经结束");
  if (m && !actors(s).includes(me)) fail("现在不用你操作");
  const any = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  switch (s.phase) {
    case "target": go(s, "choose"); return s;
    case "choose": {
      const k = hands(s.n);
      if (m) { if (m.type !== "CHOOSE" || !Array.isArray(m.roles) || m.roles.length !== k || new Set(m.roles).size !== k) return fail(k > 1 ? "请选两个不同的身份" : "请选一个身份"); const can = choices(s, me); if (m.roles.some(r => !can.includes(r))) fail("这轮不能选这个身份"); s.picks[me] = [...m.roles]; }
      else for (const p of actors(s)) s.picks[p] = shuffle([...choices(s, p)], rand).slice(0, k);
      if (!s.picks.includes(null)) deal(s, rand); return s;
    }
    case "line": s.saying = 0; go(s, edition(s) === "new" ? "say" : "talk"); return s;
    case "say": {
      const who = actors(s)[0];
      if (m?.type === "SAY") { const x = s.slots[m.slot]; if (!x || x.who !== me || m.role !== null && !s.roles.includes(m.role)) fail("请选一个身份"); x.said = m.role; if (s.slots.some(y => y.who === me && y.said === null) && m.role !== null) return s; }
      else if (m && m.type !== "SAID") fail("先报身份");
      for (const [i, x] of s.slots.entries()) if (x.who === who) write(s, { k: "say", who, slot: i, role: x.said });
      s.saying++; go(s, s.saying >= s.n ? "talk" : "say"); return s;
    }
    case "talk": if (m) talk(s, me, m); else endTalk(s); return s;
    case "vote": if (m) { if (m.type !== "BALLOT" || typeof m.yes !== "boolean") return fail("请先表决"); ballot(s, me, m.yes); } else { for (const p of actors(s)) s.votes![p] = false; ballot(s, -1, false); } return s;
    case "close": case "call": callNext(s); return s;
    case "name": if (m && m.type !== "NAME") fail("请点一个身份"); name(s, m?.type === "NAME" ? m.role : any(nameable(s))); return s;
    case "steal": {
      if (m && m.type !== "STEAL") fail("请挑一个人"); const can = marks(s), c = s.call!, by = s.slots[c.slots[0]].who, i = m?.type === "STEAL" ? m.slot : any(can.filter(x => s.slots[x].who !== by).length ? can.filter(x => s.slots[x].who !== by) : can);
      if (!can.includes(i)) fail("只能挑在场的打手、技师或杂技师"); s.slots[i].open = true; c.at = i; const n = pay(s, s.slots[i].who, by, 2, c.cash); write(s, { k: "call", role: "mentalist", kind: "steal", who: by, to: s.slots[i].who, n }); go(s, "call"); return s;
    }
    case "split": tally(s, rand); return s;
    case "tally": if (m) { if (m.type !== "NEXT") fail("先看结果"); s.ready[me] = true; if (s.ready.includes(false)) return s; } if (s.over) { write(s, { k: "end", who: s.over.winners[0] }); go(s, "over"); } else open(s); return s;
    default: return fail("现在不能这样操作");
  }
}
export type SeenSlot = Omit<Slot, "role"> & { role: Role | null };
export type View = Omit<State, "deck" | "picks" | "dark" | "peeks" | "slots" | "queue" | "schema" | "used"> & {
  target: string; chosen: boolean[]; slots: SeenSlot[]; can: Role[]; waiting: number[]; marks: number[]; nameable: Role[]; used: Role[][] | null; mine: Role[] | null; dark: Role | null; peeked: number[];
};
/** 某个座位能看到的。me 是 -1 就是旁观。 */
export function viewFor(s: State, me: number): View {
  const { deck: _d, picks, dark, peeks, slots, queue: _q, schema: _s, used, ...rest } = s, end = s.phase === "over", fresh = s.rules.edition === "old" && s.rules.fresh && s.n > 3;
  const peeked = peeks.filter(p => p.by === me).map(p => p.slot);
  return structuredClone({
    ...rest, target: s.deck[s.round], chosen: picks.map(p => !!p), mine: picks[me] ?? null,
    slots: slots.map((x, i) => ({ ...x, role: x.open || x.who === me || peeked.includes(i) ? x.role : null })),
    can: me >= 0 ? choices(s, me) : [], waiting: actors(s), marks: s.phase === "steal" ? marks(s) : [], nameable: s.phase === "name" ? nameable(s) : [], used: fresh ? used : null, dark: end ? dark : null, peeked,
  });
}
