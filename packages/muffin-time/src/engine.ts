import { at, CARDS, COLORS, deckOf, type Ctx, type Def, type Hit, type Kind, type Pack } from "./cards.ts";

/** 吸爆松饼的规则。一张牌打出来先变成一张「谁挨什么」的单子，大家反击时改的是这张单子，都不反击了才照单执行。
 *  所有状态都是普通数据，存盘、读回都不丢。 */
export type Rnd = (n: number) => number;
export type Opts = { packs: Pack[]; live: boolean };
export type Trap = { c: number; up?: boolean };
export type Play = { id: number; c: number; /** 实际照哪张牌的效果做（同步、坏果酱会借别人的） */ d: number; kind: Kind | "call"; by: number; to: number; to2: number; v: number; cs: number[]; m: number[]; hits: Hit[]; off: boolean; over: number | null; home: number | "heap" | "gone" | "none"; extra: number[]; twice: boolean; pass: number[] };
export type Ask =
  | { k: "window"; p: number; wait: number[] }
  | { k: "drop"; need: Record<number, number>; g: Record<number, number> }
  | { k: "pick"; who: number; f: string; cards: number[]; min: number; max: number; t: number }
  | { k: "seat"; who: number; f: string }
  | { k: "poll"; p: number; q: string; a: string[]; ans: (number | null)[] }
  | { k: "admit"; who: number; by: number; c: number; vow?: true }
  | { k: "vote"; who: number; by: number; c: number; vow?: true; ans: (number | null)[] }
  | { k: "game"; p: number; g: "race" | "stop" | "duel" | "quiz" | "lie" | "guesslie" | "pose" | "rps" | "point"; who: number[]; ans: (number | null)[]; q?: string; a?: string[]; ok?: number; round?: number };
type Op = ["win" | "fx" | "end" | "live" | "aim", number] | ["hits", Hit[], number, number] | ["turn", number] | ["next"] | ["spring", number, number, number];
export type News = { id: number; k: string; by?: number; c?: number; w?: number; t?: number; n?: number; cs?: number[]; s?: string; ans?: (number | null)[] };
export interface State {
  n: number; opts: Opts; host: number; deck: number[]; heap: number[]; gone: number[]; hands: number[][]; traps: Trap[][]; /** 不受三张上限的陷阱也放这里 */
  turn: number; dir: 1 | -1; round: number; set: boolean; did: boolean; acts: number; must: boolean[]; skips: number[]; goal: number; called: boolean[];
  nowin: number[]; noact: number[]; nocounter: number[]; open: number[]; safe: number[]; ends: { k: "most" | "least" | "shoot"; by: number }[]; vows: { by: number; who: number }[]; sticks: { c: number; by: number }[]; bait: { c: number; by: number } | null; peel: boolean; fan: { by: number; left: number } | null;
  used: Record<number, number>; lost: number[]; last: number | null; plays: Play[]; pid: number; q: Op[]; ask: Ask | null; asks: number; news: News[]; seq: number; notes: { seat: number; id: number; s: string; cs: number[] }[]; win: number | null; steps: number;
}
export type Params = { to?: number; to2?: number; v?: number; cs?: number[]; m?: number[]; /** 坏果酱要一起打的那张 */ with?: number };
export type Move =
  | { type: "SET"; c: number; out?: number }
  | { type: "DRAW" } | { type: "END" } | { type: "CALL" } | { type: "PASS" }
  | ({ type: "PLAY"; c: number } & Params)
  | ({ type: "FLIP"; c: number } & Params)
  | { type: "POINT"; who: number } | { type: "CATCH"; who: number }
  | { type: "ANS"; v?: number; cs?: number[] };

const fail = (m: string): never => { throw Error(m); };
export const def = (c: number): Def => CARDS[c];
const id = Object.fromEntries(CARDS.map((c, i) => [c.id, i])) as Record<string, number>;
const shuffle = <T,>(a: T[], r: Rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const step = (s: State, i: number, d = s.dir as number) => (i + d + s.n * 2) % s.n;
export const size = (s: State, i: number) => s.hands[i].length;
const say = (s: State, x: Omit<News, "id">) => { s.news.push({ id: ++s.seq, ...x }); if (s.news.length > 80) s.news.splice(0, s.news.length - 80); };
const tell = (s: State, seat: number, t: string, cs: number[]) => { s.notes.push({ seat, id: ++s.seq, s: t, cs }); if (s.notes.length > 60) s.notes.shift(); };
export const idle = (s: State) => !s.ask && !s.q.length && s.win === null;
export const playOf = (s: State, p: number) => s.plays.find(x => x.id === p)!;
const pull = (a: number[], c: number) => { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); return i >= 0; };

export function setup(n: number, opts: Opts, r: Rnd, host = 0, first = r(n)): State {
  if (!Number.isInteger(n) || n < 2 || n > 8) fail("吸爆松饼要 2 到 8 个人");
  const deck = shuffle(deckOf(opts), r), hands = Array.from({ length: n }, () => deck.splice(-3)), z = <T,>(v: T) => Array<T>(n).fill(v);
  const s: State = { n, opts: { packs: [...opts.packs], live: opts.live }, host, deck, heap: [], gone: [], hands, traps: Array.from({ length: n }, () => []), turn: first, dir: 1, round: 1, set: false, did: false, acts: 1, must: z(false), skips: z(0), goal: 10, called: z(false), nowin: [], noact: [], nocounter: [], open: [], safe: [], ends: [], vows: [], sticks: [], bait: null, peel: false, fan: null, used: {}, lost: z(0), last: null, plays: [], pid: 0, q: [], ask: null, asks: 0, news: [], seq: 0, notes: [], win: null, steps: 0 };
  say(s, { k: "start", by: first }); return s;
}
const ctx = (s: State, p: Pick<Play, "by" | "to" | "to2" | "v">): Ctx => { const all = Array.from({ length: s.n }, (_, i) => i); return { me: p.by, to: p.to, to2: p.to2, v: p.v, all, foes: Array.from({ length: s.n - 1 }, (_, i) => step(s, p.by, s.dir * (i + 1)  % s.n)).filter((x, i, a) => x !== p.by && a.indexOf(x) === i), next: step(s, p.by), prev: step(s, p.by, -s.dir), size: i => size(s, i) }; };

// ───── 挪牌 ─────
/** 手牌数变了，喊过的「松饼时间」就不算了 */
const settle = (s: State) => { for (let i = 0; i < s.n; i++) if (s.called[i] && size(s, i) !== s.goal) { s.called[i] = false; say(s, { k: "uncall", w: i }); } };
function refill(s: State, r: Rnd) { if (s.deck.length || !s.heap.length) return; s.deck = shuffle(s.heap.splice(0), r); say(s, { k: "reshuffle" }); }
function draw(s: State, w: number, n: number, r: Rnd, bottom = false) {
  const got: number[] = []; let slip = false;
  for (let i = 0; i < n; i++) { refill(s, r); if (!s.deck.length) break; const c = bottom ? s.deck.shift()! : s.deck.pop()!; if (c === id["BASE-088"] && s.peel) { s.peel = false; slip = true; } got.push(c); }
  if (got.length) { s.hands[w].push(...got); say(s, { k: "draw", w, n: got.length }); }
  if (slip) { say(s, { k: "slip", w, c: id["BASE-088"] }); s.q.unshift(["hits", [{ k: "drop", w, n: 3 }], w, -1]); }
  if (got.length && !bottom && s.bait && s.bait.by !== w) { const b = s.bait; s.bait = null; s.q.unshift(["spring", b.c, b.by, w]); }
  return got;
}
const toss = (s: State, w: number, cs: number[], g = -1) => { for (const c of cs) pull(s.hands[w], c); if (!cs.length) return; s.lost[w] += cs.length; if (g >= 0 && g !== w) { s.hands[g].push(...cs); say(s, { k: "scoop", w, t: g, n: cs.length }); } else { s.heap.push(...cs); say(s, { k: "drop", w, cs: [...cs] }); } };
/** 单抽一张牌的后果：抽到「来追我呀」就弃光 */
function moved(s: State, from: number, to: number, cs: number[]) { s.lost[from] += cs.length; const j = id["RAINBOW-022"]; if (cs.includes(j) && from !== to) { say(s, { k: "chase", w: to, c: j }); s.q.unshift(["hits", [{ k: "drop", w: to, n: 99 }], from, -1]); } }
function steal(s: State, w: number, t: number, n: number, r: Rnd) {
  if (w === t) return []; const cs: number[] = []; for (let i = 0; i < n && s.hands[w].length; i++) cs.push(s.hands[w].splice(r(s.hands[w].length), 1)[0]); if (!cs.length) return cs;
  s.hands[t].push(...cs); say(s, { k: "steal", w, t, n: cs.length }); tell(s, t, "你抽到了", cs); tell(s, w, "被抽走了", cs); moved(s, w, t, cs); return cs;
}
const untrap = (s: State, w: number, list: number[], to: "heap" | "hand", t = w) => { const x = list.map(i => s.traps[w][i]).filter(Boolean); s.traps[w] = s.traps[w].filter(y => !x.includes(y)); const cs = x.map(y => y.c); if (!cs.length) return; if (to === "heap") { s.heap.push(...cs); say(s, { k: "untrap", w, cs }); } else { s.hands[t].push(...cs); say(s, { k: "backtrap", w, t, n: cs.length }); } };
const setAsk = (s: State, a: Ask) => { s.ask = a; s.asks++; };
const pick = (s: State, who: number, f: string, cards: number[], min: number, max: number, t = who) => { const m = Math.min(min, cards.length); if (!cards.length) return; setAsk(s, { k: "pick", who, f, cards: [...cards], min: m, max: Math.min(max, cards.length), t }); };

/** 牌面上那些只有一张牌会做的事 */
const DO: Record<string, (s: State, w: number, t: number, n: number, p: Play | undefined, r: Rnd) => void> = {
  give: (s, w, t, n) => { if (w !== t) pick(s, w, "give", s.hands[w], n, n, t); },
  spin: (s, _w, _t, n) => { const h = s.hands.map(x => x); s.hands = h.map((_, i) => h[(i + n + s.n) % s.n]); say(s, { k: "spin", n }); },
  nip: (s, _w, _t, _n, _p, r) => { const g = s.hands.map((h, i) => h.length ? [i, h[r(h.length)]] : null).filter(x => x !== null); for (const [i, c] of g) { pull(s.hands[i], c); s.lost[i]++; const t = (i + 1) % s.n; s.hands[t].push(c); say(s, { k: "steal", w: i, t, n: 1 }); if (c === id["RAINBOW-022"]) moved(s, i, t, [c]), s.lost[i]--; } },
  nowin: (s, w) => { s.nowin.push(w); }, noact: (s, w) => { s.noact.push(w); }, nocounter: (s, w) => { s.nocounter.push(w); },
  open: (s, w) => { s.open.push(w); },
  swap: (s, w, t) => { [s.hands[w], s.hands[t]] = [s.hands[t], s.hands[w]]; say(s, { k: "swap", w, t }); },
  host: (s, w, _t, _n, _p, r) => { steal(s, s.host, w, 3, r); },
  renew: (s, w, _t, _n, _p, r) => { const n = size(s, w); toss(s, w, [...s.hands[w]]); draw(s, w, n, r); },
  fetch: (s, w, _t, _n, p) => { const c = p?.cs[0]; if (c !== undefined && pull(s.heap, c)) { s.hands[w].push(c); say(s, { k: "fetch", w, cs: [c] }); } },
  jump: (s, w) => { s.q = s.q.filter(o => o[0] !== "next"); s.q.push(["turn", w]); say(s, { k: "jump", w }); },
  share: (s, w, t, _n, _p, r) => { const g = draw(s, w, 2, r); if (g.length) pick(s, w, "give", g, 1, 1, t); },
  more: (s) => { s.acts += 2; },
  bear: (s, w, _t, _n, _p, r) => { const g = draw(s, w, 3, r); if (g.includes(id["BASE-016"])) { say(s, { k: "bear", w }); draw(s, w, 3, r); } },
  card: (s, w, _t, _n, p) => { if (p) p.home = w; },
  look5: (s, w, _t, _n, _p, r) => { refill(s, r); pick(s, w, "look5", s.deck.slice(-5), 1, 1); },
  untrap: (s, w) => untrap(s, w, s.traps[w].map((_, i) => i), "heap"), untrap2: (s, w) => untrap(s, w, s.traps[w].map((_, i) => i), "hand"),
  downto: (s, w, _t, n) => { const k = size(s, w) - n; if (k > 0) askDrop(s, { [w]: k }); },
  exact: (s, w, _t, n, _p, r) => { const k = size(s, w) - n; if (k > 0) askDrop(s, { [w]: k }); else if (k < 0) draw(s, w, -k, r); },
  top3: (s, w) => { const c = s.heap.splice(-3); if (c.length) { s.hands[w].push(...c); say(s, { k: "fetch", w, cs: c }); } },
  banana: (s, _w, _t, _n, p, r) => { if (!p || p.c !== id["BASE-088"]) return; p.home = "none"; s.deck.splice(r(s.deck.length + 1), 0, p.c); s.peel = true; say(s, { k: "banana" }); },
  taketrap: (s, w, t, _n, p) => untrap(s, w, [(p?.cs[0] ?? 0) % 100], "hand", t),
  restart: (s, w, _t, _n, _p, r) => { const f = setup(s.n, s.opts, r, s.host, step(s, w)), keep = { seq: s.seq, asks: s.asks, pid: s.pid, steps: s.steps, news: s.news, round: s.round }; Object.assign(s, f, keep); say(s, { k: "restart", by: w }); },
  turnabout: s => { s.dir = s.dir === 1 ? -1 : 1; say(s, { k: "reverse" }); },
  rps: (s, w, t, _n, p) => setAsk(s, { k: "game", p: p?.id ?? -1, g: "rps", who: [t, w], ans: [null, null], round: 1 }),
  gift: (s, w, t, _n, p) => { const cs = (p?.cs ?? []).filter(c => pull(s.hands[w], c)); if (cs.length) { s.hands[t].push(...cs); say(s, { k: "gift", w, t, n: cs.length }); tell(s, t, "你收到了", cs); } },
  point: (s, _w, _t, _n, p) => setAsk(s, { k: "game", p: p?.id ?? -1, g: "point", who: Array.from({ length: s.n }, (_, i) => i), ans: Array(s.n).fill(null) }),
  lemon: (s, w, _t, _n, _p, r) => { const x = s.hands.findIndex((h, i) => i !== w && h.includes(id["BASE-103"])); if (x < 0) say(s, { k: "nolemon" }); else steal(s, x, w, 99, r); },
  most: (s, w) => { s.ends.push({ k: "most", by: w }); }, least: (s, w) => { s.ends.push({ k: "least", by: w }); }, shootme: (s, w) => { s.ends.push({ k: "shoot", by: w }); },
  heap: s => { s.deck.push(...s.heap.splice(0)); say(s, { k: "heapback" }); },
  bury: (s, w, _t, _n, _p, r) => { const h = s.hands[w].splice(0); s.lost[w] += h.length; for (const c of h) s.deck.splice(r(s.deck.length + 1), 0, c); say(s, { k: "bury", w, n: h.length }); },
  gunman: (s, w) => setAsk(s, { k: "seat", who: w, f: "gunman" }),
  rob: (s, w, _t, _n, p, r) => { p?.m.forEach((n, i) => { if (i !== w && n > 0) steal(s, i, w, n, r); }); },
  rejects: (s, w, _t, _n, _p, r) => { const g = Array.from({ length: s.n }, (_, i) => i).filter(i => i !== w).flatMap(i => steal(s, i, w, 1, r)); if (g.length > 1) pick(s, w, "keep1", g, 1, 1); },
  shoot: (s, _w, _t, _n, p) => { const by: Record<number, number[]> = {}; for (const x of p?.cs ?? []) (by[Math.floor(x / 100)] ??= []).push(x % 100); for (const [w, l] of Object.entries(by)) untrap(s, +w, l, "heap"); },
  confess: (s, w, _t, _n, _p, r) => { const g = draw(s, w, 3, r); say(s, { k: "show", w, cs: g }); },
  pool: (s, w, _t, _n, _p, r) => { const a = shuffle(s.hands.flat(), r), k = Math.floor(a.length / s.n); s.hands = s.hands.map(() => a.splice(0, k)); s.heap.push(...a); say(s, { k: "pool", by: w, n: k }); },
  chair: s => { s.traps = s.traps.map((_, i) => s.traps[(i + 1) % s.n]); say(s, { k: "chair" }); },
  show1: (s, w, _t, _n, _p, r) => { const d = s.traps[w].filter(x => !x.up); if (d.length) { const x = d[r(d.length)]; x.up = true; say(s, { k: "show", w, cs: [x.c] }); } },
  showall: (s, w) => { s.traps[w].forEach(x => { x.up = true; }); if (s.traps[w].length) say(s, { k: "show", w, cs: s.traps[w].map(x => x.c) }); },
  lose1: (s, w) => pick(s, w, "lose1", s.traps[w].map(x => x.c), 1, 1),
  blind: (s, w, _t, _n, _p, r) => { const x: number[] = []; let hit = -1; for (let i = 0; i < 300; i++) { refill(s, r); if (!s.deck.length) break; const c = s.deck.pop()!; if (c === id["BASE-088"]) s.peel = false; if (def(c).kind === "action") { hit = c; break; } x.push(c); } if (x.length) { s.heap.push(...x); say(s, { k: "drop", w, cs: x }); } if (hit >= 0) { s.hands[w].push(hit); forced(s, w, hit); } },
  peek: (s, w, t) => pick(s, t, "peek", s.hands[w], 1, 1, w),
  coin: (s, w, _t, _n, _p, r) => { const up = r(2) === 0; say(s, { k: "coin", w, n: +up }); s.q.unshift(["hits", [up ? { k: "draw", w, n: 3 } : { k: "drop", w, n: 3 }], w, -1]); },
  toss: (s, w, _t, _n, p) => toss(s, w, (p?.cs ?? []).filter(c => s.hands[w].includes(c))),
  purge: (s, w, _t, n) => { const k = (["action", "trap", "counter"] as const)[n]; toss(s, w, s.hands[w].filter(c => def(c).kind === k)); },
  sentence: (s, w) => setAsk(s, { k: "pick", who: w, f: "sentence", cards: [], min: 0, max: 0, t: w }),
  doctor: (s, w, _t, _n, _p, r) => { if (s.lost[w]) draw(s, w, s.lost[w], r); },
  unwant: (s, w, t, _n, p, r) => { steal(s, w, t, 1, r); if (p) p.home = w; },
  bottom: (s, w, _t, _n, _p, r) => { draw(s, w, 3, r, true); },
  layall: (s, w) => { const c = s.hands[w].filter(x => def(x).kind === "trap"); for (const x of c) { pull(s.hands[w], x); s.traps[w].push({ c: x }); } if (c.length) say(s, { k: "set", w, n: c.length }); },
  force: (s, w, t) => { const c = s.hands[w].filter(x => def(x).kind === "action"); tell(s, t, "对方的手牌", s.hands[w]); pick(s, t, "force", c, 1, 1, w); },
  guess: (s, w, t, _n, p) => { const c = s.hands[w].filter(x => def(x).kind === "action"), ok = c.length === p?.v; say(s, { k: "guess", w, t, n: c.length, s: ok ? "ok" : "no" }); if (ok && c.length) { for (const x of c) pull(s.hands[w], x); s.hands[t].push(...c); say(s, { k: "steal", w, t, n: c.length }); moved(s, w, t, c); } },
  trick: (s, w, _t, _n, _p, r) => { refill(s, r); pick(s, w, "trick", [...s.deck].sort((a, b) => a - b), 1, 1); },
  must: (s, w) => { s.must[w] = true; },
  wish: (s, w, t, _n, p) => { const k = (["action", "trap", "counter"] as const)[p?.v ?? 0], c = s.hands[w].filter(x => def(x).kind === k); if (c.length) pick(s, w, "give", c, 1, 1, t); else say(s, { k: "nowish", w }); },
  pony: (s, w) => { const c = id["RAINBOW-008"]; if (pull(s.heap, c)) { s.hands[w].push(c); say(s, { k: "fetch", w, cs: [c] }); } },
  halves: (s, w, t, _n, _p, r) => { if (w === t) return; const a = shuffle([...s.hands[w], ...s.hands[t]], r), k = Math.floor(a.length / 2); s.hands[w] = a.splice(0, k); s.hands[t] = a; say(s, { k: "halves", w, t }); },
  fan: (s, w) => { s.fan = { by: w, left: 4 }; },
  spy: (s, w) => { const c = s.traps.flatMap((x, i) => { const d = i === w ? undefined : x.find(y => !y.up); return d ? [d.c] : []; }); if (c.length) tell(s, w, "偷看到的陷阱", c); },
  giveall: (s, w, t) => { const h = s.hands[w].splice(0); s.hands[t].push(...h); say(s, { k: "gift", w, t, n: h.length }); },
  goal: (s, w, _t, _n, p) => { s.goal = p?.v || 10; say(s, { k: "goal", by: w, n: s.goal }); },
  // 还没有上一张行动牌可照抄，就什么也不发生
  again: () => {},
  win: (s, w, _t, _n, p) => finish(s, w, p?.c),
};
/** 这三张是先打出去、等一圈才算赢的 */
const MOST = id["BASE-108"], LEAST = id["BASE-119"], SHOOT = id["PIE-039"];
function finish(s: State, w: number, by?: number) { for (const o of s.q) if (o[0] === "end") { const p = playOf(s, o[1]); if (p && p.c >= 0 && p.home !== "none") s.heap.push(p.c, ...p.extra); } else if (o[0] === "spring") s.heap.push(o[1]);
  s.win = w; s.ask = null; s.q = []; say(s, { k: "win", w, ...(by === undefined || by < 0 ? {} : { c: by }) }); }
function askDrop(s: State, need: Record<number, number>, g: Record<number, number> = {}) {
  for (const k of Object.keys(need)) { const w = +k; if (need[w] >= size(s, w)) { toss(s, w, [...s.hands[w]], g[w] ?? -1); delete need[w]; } }
  if (!Object.keys(need).length) return;
  // 已经在问别人弃牌了，合到一起问
  if (s.ask?.k === "drop") { Object.assign(s.ask.need, need); Object.assign(s.ask.g, g); } else setAsk(s, { k: "drop", need, g });
}
/** 被逼着打出一张牌：目标随对方自己选 */
function forced(s: State, w: number, c: number) { if (def(c).need || c === id["BASE-046"]) setAsk(s, { k: "pick", who: w, f: "aim", cards: [c], min: 0, max: 0, t: w }); else launch(s, w, c, {}, null); }

// ───── 打出一张牌 ─────
export function whyNeed(s: State, me: number, d: number, x: Params, c = d): string | null {
  const need = def(d).need, foe = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < s.n && i !== me, seat = (i: unknown) => foe(i) || i === me, mine = (l: unknown): l is number[] => Array.isArray(l) && new Set(l).size === l.length && l.every(y => y !== c && s.hands[me].includes(y)), trap = (y: number) => !!s.traps[Math.floor(y / 100)]?.[y % 100];
  switch (need) {
    case undefined: return null;
    case "foe": return foe(x.to) ? null : "先选一个人";
    case "any": return seat(x.to) ? null : "先选一个人";
    case "two": return seat(x.to) && seat(x.to2) && x.to !== x.to2 ? null : "先选两个人";
    case "opt2": return x.v === 1 || x.v === 0 && foe(x.to) ? null : x.v === 0 ? "先选一个人" : "先选一种";
    case "mine1": case "mine2": { const k = Math.min(2, size(s, me) - +s.hands[me].includes(c)); return !mine(x.cs) || x.cs.length !== k ? `先挑 ${k} 张手牌` : foe(x.to) ? null : "再选送给谁"; }
    case "mineAny": return !mine(x.cs) ? "先挑手牌" : d !== id["RAINBOW-020"] || foe(x.to) ? null : "再选送给谁";
    case "used": { const l = s.heap.filter(y => s.used[y] === me); return !l.length || l.includes(x.cs?.[0] ?? -1) ? null : "先从弃牌堆挑一张你用过的"; }
    case "last10": return !s.heap.length || s.heap.slice(-10).includes(x.cs?.[0] ?? -1) ? null : "先从弃牌堆挑一张";
    case "goal": return Number.isInteger(x.v) && x.v! >= 1 && x.v! <= 20 ? null : "先选一个数";
    case "traps3": return Array.isArray(x.cs) && x.cs.length <= 3 && new Set(x.cs).size === x.cs.length && x.cs.every(trap) && (x.cs.length > 0 || !s.traps.flat().length) ? null : "先挑要拆的陷阱";
    case "trap1": { const some = s.traps.some((t, i) => i !== me && t.length); return !some || x.cs?.length === 1 && trap(x.cs[0]) && Math.floor(x.cs[0] / 100) !== me && x.to === Math.floor(x.cs[0] / 100) ? null : "先挑一张别人的陷阱"; }
    case "map": return Array.isArray(x.m) && x.m.length === s.n && x.m.every(y => Number.isInteger(y) && y >= 0 && y <= 99) ? null : "先选每个人抽几张";
    case "count": return Number.isInteger(x.v) && x.v! >= 0 && x.v! <= 99 && (d === id["KS-025"] || foe(x.to)) && (d !== id["RAINBOW-023"] || x.v! < 3) ? null : "先选人和数";
    case "color": return Number.isInteger(x.v) && !!COLORS[x.v!] ? null : "先选一种颜色";
    case "with": { const w = x.with; if (w === undefined || w === c || !s.hands[me].includes(w) || def(w).kind !== "action" || def(w).need === "with") return "先挑另一张行动牌一起打"; return whyNeed(s, me, real(s, w), x, w); }
    case "again": return s.last === null ? null : whyNeed(s, me, s.last, x, c);
  }
}
const real = (s: State, c: number) => c === id["BASE-046"] && s.last !== null ? s.last : c;
/** 把牌从手里拿出来，变成一次出牌 */
function launch(s: State, me: number, c: number, x: Params, over: number | null, trap = false) {
  if (!pull(s.hands[me], c) && trap) { const i = s.traps[me].findIndex(t => t.c === c); if (i >= 0) s.traps[me].splice(i, 1); }
  const w = def(c).need === "with" ? x.with! : undefined; if (w !== undefined) pull(s.hands[me], w);
  const d = real(s, w ?? c), D = def(d), p: Play = { id: ++s.pid, c, d, kind: def(c).kind, by: me, to: x.to ?? -1, to2: x.to2 ?? -1, v: x.v ?? 0, cs: x.cs ?? [], m: x.m ?? [], hits: [], off: false, over, home: "heap", extra: w === undefined ? [] : [w], twice: w !== undefined, pass: [] };
  s.plays.push(p); say(s, { k: "play", by: me, c, ...(p.to >= 0 ? { t: p.to } : {}), ...(d !== c ? { n: d } : {}) });
  const live = def(c).kind === "action" && D.live && D.live.k !== "say", ops: Op[] = [["fx", p.id], ["end", p.id]];
  if (def(c).kind !== "counter" && !live) load(s, p);
  if (live) s.q.unshift(["live", p.id], ["win", p.id], ...ops); else s.q.unshift(["win", p.id], ...ops);
  return p;
}
function load(s: State, p: Play, hits = def(p.d).fx?.(ctx(s, p)) ?? []) {
  if (p.twice) hits = hits.map(h => "n" in h && h.n !== undefined && h.n < 99 && h.k !== "do" ? { ...h, n: h.n * 2 } : h);
  p.hits = p.kind === "trap" ? hits.filter(h => !s.safe.includes(h.w)) : hits;
}

// ───── 谁能反击 ─────
export function answers(s: State, i: number, p: Play): number[] {
  if (p.off) return []; const opp = p.by !== i; if (p.kind === "call") return opp ? s.traps[i].filter(t => t.c === id["BASE-004"]).map(t => t.c) : [];
  const D = def(p.c), name = D.id, A = p.kind === "action", T = p.kind === "trap", K = p.kind === "counter", H = p.hits;
  if (D.game || D.hard) return [];
  const on = H.some(h => h.w === i), stolen = H.some(h => h.k === "steal" && h.w === i && h.t !== i), dropped = H.some(h => h.k === "drop" && h.w === i), drawn = H.some(h => h.k === "draw" && h.w === i), solo = H.length > 0 && H.every(h => h.w === i), under = p.over === null ? undefined : playOf(s, p.over);
  const ok = (c: number): boolean => {
    switch (def(c).id) {
      case "BASE-007": case "BASE-075": case "BASE-036": case "KS-010": return stolen;
      case "KS-014": return stolen && s.n > 2;
      case "PIE-001": return opp && H.some(h => h.k === "steal");
      case "BASE-010": case "BASE-032": case "BASE-038": case "BASE-064": case "BASE-117": case "KS-022": case "PIE-035": case "RAINBOW-009": return A && opp;
      case "BASE-013": case "RAINBOW-012": return opp;
      case "BASE-023": return opp && (A || T);
      case "BASE-035": case "BASE-072": return opp && on && (A || T) && s.n > 1;
      case "BASE-105": return opp && on && (A || T);
      case "BASE-045": return opp && name === "BASE-120"; case "BASE-115": return opp && name === "BASE-042"; case "RAINBOW-011": return opp && name === "RAINBOW-008"; case "KS-025": return opp && name === "KS-021";
      case "BASE-047": case "BASE-100": case "BASE-085": return A && opp && solo;
      case "BASE-052": return T && opp; case "BASE-060": case "BASE-118": return K && opp;
      case "BASE-111": case "PIE-014": case "RAINBOW-001": case "PIE-016": return T && opp && on;
      case "KS-007": return A && !opp && solo && H.some(h => h.k !== "do");
      case "KS-017": case "PIE-012": return dropped;
      case "PIE-024": return H.some(h => h.k === "drop" && h.w !== i);
      case "PIE-009": return opp && (A || T) && !on && H.some(h => h.k !== "do" && !(h.k === "steal" && h.t === i));
      case "PIE-029": return A && s.n > 2 && new Set(H.map(h => h.w)).size >= s.n - 1 && H.every(h => h.k !== "do");
      case "RAINBOW-013": return opp && (drawn || stolen);
      case "BASE-069": return H.some(h => h.k === "drop" && h.w !== i && h.g === undefined);
      case "BASE-071": return K && opp && under?.by === i;
      case "BASE-076": case "KS-012": return opp && dropped;
      case "KS-008": return opp && (drawn || stolen);
      case "KS-023": return stolen;
      case "KS-026": return opp && dropped && H.filter(h => h.k === "drop").every(h => h.w === i);
      case "PIE-020": return T && !opp && p.c !== c;
      case "RAINBOW-003": case "RAINBOW-015": return opp && !!D.baby;
      default: return false;
    }
  };
  return [...(s.nocounter.length ? [] : s.hands[i].filter(c => def(c).kind === "counter" && ok(c))), ...s.traps[i].filter(t => ok(t.c)).map(t => t.c)];
}
const COUNT = (h: Hit) => h.k === "steal" || h.k === "drop" || h.k === "draw" ? h.n : 0;
/** 反击生效：改下面那张牌 */
function respond(s: State, R: Play, p: Play, r: Rnd) {
  const me = R.by, by = p.by, swap = (to: number | ((h: Hit) => number)) => { p.hits = p.hits.map(h => h.w === me ? { ...h, w: typeof to === "number" ? to : to(h) } : h).filter(h => !(h.k === "steal" && h.w === h.t)); }, also = (to: number[]) => { p.hits.push(...p.hits.filter(h => h.w === me).flatMap(h => to.map(w => ({ ...h, w }))).filter(h => !(h.k === "steal" && h.w === h.t))); }, no = (f: (h: Hit) => boolean) => { p.hits = p.hits.filter(h => !f(h)); }, add = (...h: Hit[]) => { p.hits.push(...h); }, now = (...h: Hit[]) => { s.q.unshift(["hits", h, me, R.id]); }, mine = p.hits.filter(h => h.w === me), off = () => { p.off = true; }, lose = Math.max(0, ...mine.filter(h => h.k === "drop").map(COUNT)), take = Math.max(0, ...mine.filter(h => h.k === "steal").map(COUNT)), real = (n: number) => Math.min(n, size(s, me));
  switch (def(R.c).id) {
    case "BASE-007": no(h => h.k === "steal" && h.w === me); s.skips[me]++; break;
    case "BASE-010": off(); now({ k: "drop", w: by, n: 3 }); break;
    case "BASE-013": case "BASE-052": case "BASE-060": case "BASE-071": off(); break;
    case "BASE-023": off(); s.skips[by]++; break;
    case "BASE-032": off(); now({ k: "draw", w: me, n: 1 }); break;
    case "BASE-035": swap(R.to); break;
    case "BASE-036": p.hits = p.hits.map(h => h.k === "steal" && h.w === me ? { ...h, w: h.t, t: me } : h); break;
    case "BASE-038": case "BASE-118": off(); p.home = me; break;
    case "BASE-045": off(); now({ k: "draw", w: me, n: 5 }); break;
    case "BASE-047": p.hits = p.hits.map(h => h.k === "steal" ? { ...h, w: h.t, t: me } : h.k === "do" && h.t === by ? { ...h, w: by, t: me } : { ...h, w: by }); break;
    case "BASE-064": off(); now({ k: "do", f: "untrap", w: me }); break;
    case "BASE-072": also([R.to]); break;
    case "BASE-075": no(h => h.k === "steal" && h.w === me); break;
    case "BASE-100": also(Array.from({ length: s.n }, (_, i) => i).filter(i => i !== me)); break;
    case "BASE-105": swap(step(s, me)); break;
    case "BASE-111": case "BASE-085": also([by]); break;
    case "BASE-115": off(); now({ k: "draw", w: me, n: 3 }); break;
    case "BASE-117": off(); s.q = s.q.filter(o => o[0] !== "next" && o[0] !== "turn"); s.q.push(["turn", me]); break;
    case "KS-007": p.hits = p.hits.map(h => h.k !== "do" && h.k !== "skip" && h.n < 99 ? { ...h, n: h.n * 2 } : h); break;
    case "KS-010": p.hits = p.hits.map(h => h.k === "steal" && h.w === me ? { k: "drop", w: me, n: h.n } : h); break;
    case "KS-014": p.hits = p.hits.map(h => h.k === "steal" && h.w === me ? { ...h, w: R.to } : h).filter(h => !(h.k === "steal" && h.w === h.t)); break;
    case "KS-017": p.hits = p.hits.map(h => h.k === "drop" && h.w === me ? { ...h, n: Math.max(0, real(h.n) - 2) } : h); break;
    case "KS-022": off(); now({ k: "drop", w: by, n: 99 }); break;
    case "KS-025": off(); if (R.v) now({ k: "steal", w: by, t: me, n: R.v }); break;
    case "PIE-001": no(h => h.k === "steal"); break;
    case "PIE-009": { const h = p.hits.find(h => h.k !== "do" && !(h.k === "steal" && h.t === me)); if (h) add({ ...h, w: me }); break; }
    case "PIE-012": p.hits = p.hits.map(h => h.k === "drop" && h.w === me ? { k: "draw", w: me, n: real(h.n) } : h); break;
    case "PIE-014": no(h => h.w === me); s.safe.push(me); break;
    case "PIE-024": no(h => h.k === "drop" && h.w !== me); break;
    case "PIE-029": no(h => h.w !== R.to); break;
    case "PIE-035": off(); p.home = "gone"; break;
    case "RAINBOW-001": no(h => h.w === me); break;
    case "RAINBOW-009": off(); s.skips[me]++; break;
    case "RAINBOW-011": off(); now({ k: "draw", w: me, n: 4 }); break;
    case "RAINBOW-012": off(); p.home = by; break;
    case "RAINBOW-013": no(h => (h.k === "steal" || h.k === "draw") && h.w === me); break;
    case "BASE-069": p.hits = p.hits.map(h => h.k === "drop" && h.w !== me ? { ...h, g: me } : h); break;
    case "BASE-076": add({ k: "drop", w: by, n: real(lose) }); break;
    case "KS-008": add({ k: "draw", w: by, n: Math.max(real(take), ...mine.filter(h => h.k === "draw").map(COUNT)) }); break;
    case "KS-012": add(...Array.from({ length: s.n }, (_, i) => i).filter(i => i !== me).map(w => ({ k: "drop" as const, w, n: real(lose) }))); break;
    case "KS-023": { const t = p.hits.find(h => h.k === "steal" && h.w === me); if (t?.k === "steal") add({ k: "drop", w: t.t, n: 5 }); break; }
    case "KS-026": add(...Array.from({ length: s.n }, (_, i) => i).filter(i => i !== me).map(w => ({ k: "drop" as const, w, n: 1 }))); break;
    case "PIE-016": swap(by); break;
    case "PIE-020": now(...Array.from({ length: s.n }, (_, i) => i).filter(i => i !== me).map(w => ({ k: "steal" as const, w, t: me, n: 1 }))); break;
    case "RAINBOW-003": add({ k: "drop", w: by, n: 3 }); break;
    case "RAINBOW-015": add({ k: "steal", w: by, t: me, n: 3 }); break;
    case "BASE-004": now({ k: "drop", w: by, n: 3 }); break;
  }
  void r; p.pass = [];
}

// ───── 一步一步往下走 ─────
function begin(s: State, w: number) {
  s.plays = []; s.turn = w; s.round++; s.set = false; s.did = false; s.acts = 1;
  if (s.skips[w] > 0) { s.skips[w]--; say(s, { k: "skip", w }); s.q.push(["next"]); return; }
  const past = (l: number[]) => l.filter(i => i !== w);
  s.nowin = past(s.nowin); s.noact = past(s.noact); s.nocounter = past(s.nocounter); s.open = past(s.open); s.safe = past(s.safe); s.vows = s.vows.filter(v => v.by !== w);
  say(s, { k: "turn", w }); const free = (i: number) => s.nowin.every(b => b === i);
  for (const e of s.ends.filter(e => e.by === w)) {
    if (e.k === "shoot") { s.ends.splice(s.ends.indexOf(e), 1); if (size(s, w) && free(w)) return finish(s, w, SHOOT); continue; }
    const v = s.hands.map(h => h.length), m = Math[e.k === "most" ? "max" : "min"](...v), l = v.map((x, i) => x === m ? i : -1).filter(i => i >= 0); if (l.length === 1 && free(l[0])) return finish(s, l[0], e.k === "most" ? MOST : LEAST); say(s, { k: "tie", s: e.k });
  }
  if (s.called[w] && size(s, w) === s.goal) { if (free(w)) return finish(s, w); say(s, { k: "held", w }); }
  for (const x of s.sticks.filter(x => x.by === w)) { s.sticks.splice(s.sticks.indexOf(x), 1); s.q.push(["spring", x.c, w, -1]); }
}
function runHits(s: State, hits: Hit[], by: number, pid: number, r: Rnd) {
  const p = s.plays.find(x => x.id === pid);
  while (hits.length && !s.ask && s.win === null) {
    const h = hits.shift()!;
    if (h.k === "drop") { const need = { [h.w]: h.n }, g: Record<number, number> = h.g === undefined ? {} : { [h.w]: h.g }; while (hits[0]?.k === "drop" && need[hits[0].w] === undefined) { const x = hits.shift() as Extract<Hit, { k: "drop" }>; need[x.w] = x.n; if (x.g !== undefined) g[x.w] = x.g; } if (hits.length) s.q.unshift(["hits", hits, by, pid]); for (const k of Object.keys(need)) if (need[+k] <= 0) delete need[+k]; askDrop(s, need, g); return; }
    const before = s.q.length; if (h.k === "steal") steal(s, h.w, h.t, h.n, r); else if (h.k === "draw") draw(s, h.w, h.n, r); else if (h.k === "skip") { s.skips[h.w]++; say(s, { k: "willskip", w: h.w }); } else DO[h.f](s, h.w, h.t ?? -1, h.n ?? 0, p, r);
    // 半路冒出来的事（踩到香蕉皮、抽到「来追我呀」、要人挑牌）先办，剩下的排在后面
    if (hits.length && (s.ask || s.q.length > before)) { s.q.splice(Math.max(0, s.q.length - before), 0, ["hits", hits, by, pid]); return; }
  }
}
const quiz = (s: State, p: Play, names: string[] | undefined, r: Rnd): Pick<Extract<Ask, { k: "game" }>, "q" | "a" | "ok"> => {
  const D = def(p.d).id, mix = (ok: string, no: string[]) => { const a = shuffle([ok, ...[...new Set(no)].filter(x => x !== ok).slice(0, 3)], r); return { a, ok: a.indexOf(ok) }; };
  if (D === "KS-009") { const ar = ["↑", "↓", "←", "→"], seq = () => Array.from({ length: 5 }, () => ar[r(4)]).join(" "), ok = seq(); return { q: "记住：" + ok, ...mix(ok, Array.from({ length: 12 }, seq)) }; }
  const nm = Array.from(names?.[p.to] ?? ""); if (D === "BASE-086" && new Set(nm).size > 1) { const back = [...nm].reverse().join(""), no = Array.from({ length: 24 }, () => shuffle([...nm], r).join("")); const m = mix(back, no); if (m.a.length > 1) return { q: "哪个是你的昵称倒过来？", ...m }; }
  const i = 3 + r(23), L = (k: number) => String.fromCharCode(65 + k); return { q: `字母表倒着背，${L(i)} 后面接哪个？`, ...mix(L(i - 1), [L(i - 2), L(i - 3), L(Math.min(25, i + 1))]) };
};
function run(s: State, r: Rnd, names?: string[]) {
  let guard = 0;
  while (s.q.length && !s.ask && s.win === null) {
    if (++guard > 4000) throw Error("结算停不下来");
    const o = s.q.shift()!;
    if (o[0] === "win") { const p = playOf(s, o[1]); if (p.off || p.kind === "action" && (def(p.c).game || def(p.c).hard) || !p.hits.length && p.kind === "action" && p.hits.length === 0 && def(p.d).live) continue; setAsk(s, { k: "window", p: p.id, wait: Array.from({ length: s.n }, (_, i) => i).filter(i => !p.pass.includes(i) && answers(s, i, p).length) }); }
    else if (o[0] === "live") {
      const p = playOf(s, o[1]), l = def(p.d).live!, g = (g: Extract<Ask, { k: "game" }>["g"], who: number[], x: object = {}) => setAsk(s, { k: "game", p: p.id, g, who, ans: who.map(() => null), ...x }), all = Array.from({ length: s.n }, (_, i) => i);
      if (l.k === "poll") setAsk(s, { k: "poll", p: p.id, q: l.q.replace("{c}", COLORS[p.v] ?? "红色"), a: [...l.a], ans: all.map(() => null) });
      else if (l.k === "race" || l.k === "stop" || l.k === "pose") g(l.k, all); else if (l.k === "duel") g("duel", [p.by, p.to]); else if (l.k === "lie") g("lie", [p.by]); else if (l.k === "quiz") g("quiz", [p.to], quiz(s, p, names, r)); else if (l.k === "vow") { s.vows.push({ by: p.by, who: p.to }); }
    }
    else if (o[0] === "fx") {
      const p = playOf(s, o[1]); if (p.off) { say(s, { k: "blocked", by: p.by, c: p.c }); continue; }
      if (p.kind === "action") s.last = p.d;
      if (p.over !== null) { const u = playOf(s, p.over); if (u && !u.off) respond(s, p, u, r); } else if (p.hits.length) runHits(s, p.hits.map(h => ({ ...h })), p.by, p.id, r);
    }
    else if (o[0] === "end") {
      const p = playOf(s, o[1]); if (!p || p.kind === "call") continue; if (p.kind === "action") s.used[p.c] = p.by;
      if (p.kind === "action" && s.fan && p.home === "heap" && --s.fan.left < 3) { p.home = s.fan.by; } if (s.fan && s.fan.left <= 0) s.fan = null;
      for (const [i, c] of [p.c, ...p.extra].entries()) { const h = i && p.home !== "gone" && typeof p.home !== "number" ? "heap" : p.home; if (h === "heap") s.heap.push(c); else if (h === "gone") s.gone.push(c); else if (typeof h === "number") { s.hands[h].push(c); say(s, { k: "keep", w: h, c }); } }
    }
    else if (o[0] === "hits") runHits(s, o[1], o[2], o[3], r);
    else if (o[0] === "spring") { const [, c, by, w] = o; const p: Play = { id: ++s.pid, c, d: c, kind: "trap", by, to: w, to2: -1, v: 0, cs: [], m: [], hits: [], off: false, over: null, home: "heap", extra: [], twice: false, pass: [] }; s.plays.push(p); load(s, p); say(s, { k: "play", by, c, ...(w >= 0 ? { t: w } : {}) }); s.q.unshift(["win", p.id], ["fx", p.id], ["end", p.id]); }
    else if (o[0] === "next") { s.lost[s.turn] = 0; begin(s, step(s, s.turn)); }
    else if (o[0] === "turn") { s.lost[s.turn] = 0; begin(s, o[1]); }
    settle(s);
  }
  settle(s);
  // 出过牌、又没有别的行动牌可打了，自动轮到下一家
  if (idle(s) && s.did && !canAct(s, s.turn)) { s.q.push(["next"]); run(s, r, names); }
}
export const blocked = (s: State, i: number) => s.noact.some(b => b !== i);
const canAct = (s: State, i: number) => s.acts > 0 && !blocked(s, i) && s.hands[i].some(c => playable(s, i, c));
/** 这张行动牌现在打得出来吗（不看目标） */
export const playable = (s: State, i: number, c: number): boolean => def(c).kind === "action" && !(def(c).need === "with" && !s.hands[i].some(x => x !== c && def(x).kind === "action" && def(x).need !== "with"));
export const SELF = ["BASE-043", "BASE-116", "RAINBOW-025"], HIDE = ["BASE-022", "BASE-049"], BAIT = "BASE-024";
/** 自己主动翻开的陷阱现在翻不翻得了 */
export function flippable(s: State, i: number, c: number): boolean { const d = def(c); return d.live?.k === "say" || HIDE.includes(d.id) || d.id === BAIT && !s.bait || d.id === "RAINBOW-025" && size(s, i) > 10 || (d.id === "BASE-043" || d.id === "BASE-116") && !size(s, i); }

export function waitingFor(s: State): number[] {
  if (s.win !== null) return []; const a = s.ask; if (!a) return [s.turn];
  switch (a.k) { case "window": return a.wait; case "drop": return Object.keys(a.need).map(Number); case "pick": case "seat": case "admit": return [a.who]; case "poll": case "vote": return a.ans.flatMap((x, i) => x === null ? [i] : []); case "game": return a.who.filter((_, i) => a.ans[i] === null); }
}
/** 没人能反击的时候，过一小会儿由服务器往下推 */
export function beat(s: State, r: Rnd, names?: string[]) { if (s.ask?.k !== "window" || s.ask.wait.length) return false; s.ask = null; run(s, r, names); return true; }

export function apply(s: State, me: number, m: Move, r: Rnd, names?: string[]) {
  if (s.win !== null) fail("这一局已经打完了"); if (!(me >= 0 && me < s.n)) fail("请先坐下"); s.steps++;
  const a = s.ask, mine = () => { if (a || s.q.length) fail("先等这张牌结算完"); if (s.turn !== me) fail("还没轮到你"); }, go = () => run(s, r, names);
  /** 随时能插的动作：没人在做决定，或者正在问反击 */
  const cut = () => { if (a && a.k !== "window") fail("先等大家选完"); if (a?.k === "window") { s.q.unshift(["win", a.p]); s.ask = null; } };
  switch (m.type) {
    case "SET": {
      mine(); if (s.set) fail("一回合只能布 1 张陷阱"); if (s.did) fail("出过牌就不能再布陷阱了"); if (!s.hands[me].includes(m.c) || def(m.c).kind !== "trap") fail("这张不是陷阱");
      if (s.traps[me].length >= 3) { if (!Number.isInteger(m.out) || !s.traps[me][m.out!]) fail("最多布 3 张，先选一张换掉"); untrap(s, me, [m.out!], "heap"); }
      pull(s.hands[me], m.c); s.traps[me].push({ c: m.c }); s.set = true; say(s, { k: "set", w: me, n: 1 }); settle(s); return;
    }
    case "DRAW": mine(); if (s.did) fail("出过牌就不能再摸牌了"); if (s.must[me] && canAct(s, me)) fail("这一回合必须打行动牌"); s.must[me] = false; draw(s, me, 1, r); s.q.push(["next"]); go(); return;
    case "END": mine(); if (!s.did) fail("要先摸牌或者出牌"); s.q.push(["next"]); go(); return;
    case "CALL": {
      if (size(s, me) !== s.goal) fail(`手牌正好 ${s.goal} 张才能喊`); if (s.called[me]) fail("你已经喊过了"); cut(); s.called[me] = true; say(s, { k: "call", w: me });
      const p: Play = { id: ++s.pid, c: -1, d: -1, kind: "call", by: me, to: -1, to2: -1, v: 0, cs: [], m: [], hits: [], off: false, over: null, home: "none", extra: [], twice: false, pass: [] }; s.plays.push(p); s.q.unshift(["win", p.id]); go(); return;
    }
    case "PASS": { if (a?.k !== "window" || !a.wait.includes(me)) fail("现在不用你决定"); const w = a as Extract<Ask, { k: "window" }>; playOf(s, w.p).pass.push(me); w.wait = w.wait.filter(i => i !== me); if (!w.wait.length) { s.ask = null; go(); } return; }
    case "PLAY": {
      const d = def(m.c); if (!d) fail("没有这张牌");
      if (a?.k === "window") {
        const p = playOf(s, a.p); if (p.pass.includes(me) || !answers(s, me, p).includes(m.c)) fail("这张牌现在用不上"); const why = whyNeed(s, me, m.c, m); if (why) fail(why);
        s.ask = null; s.q.unshift(["win", p.id]); launch(s, me, m.c, m, p.id, d.kind === "trap"); go(); return;
      }
      mine(); if (!s.hands[me].includes(m.c)) fail("这张牌不在你手里"); if (d.kind !== "action") fail(d.kind === "trap" ? "陷阱要先布下" : "反击要等别人出牌时才能用");
      if (s.acts < 1) fail("这一回合不能再出牌了"); if (blocked(s, me)) fail("现在不能打行动牌"); if (!playable(s, me, m.c)) fail("要有另一张行动牌一起打"); const why = whyNeed(s, me, m.c, m); if (why) fail(why);
      s.acts--; s.did = true; s.must[me] = false; launch(s, me, m.c, m, null); go(); return;
    }
    case "FLIP": {
      const i = s.traps[me].findIndex(t => t.c === m.c); if (i < 0) fail("这张陷阱不在你面前"); if (!flippable(s, me, m.c)) fail("还没到翻开它的时候"); const d = def(m.c);
      if (d.live?.k === "say") { if (!Number.isInteger(m.to) || m.to === me || !s.hands[m.to!]) fail("先选抓到了谁"); if (a) fail("先等这张牌结算完"); s.traps[me].splice(i, 1); say(s, { k: "accuse", by: me, w: m.to, c: m.c }); setAsk(s, { k: "admit", who: m.to!, by: me, c: m.c }); return; }
      if (HIDE.includes(d.id)) { if (a) fail("先等这张牌结算完"); s.traps[me].splice(i, 1); s.sticks.push({ c: m.c, by: me }); return; }
      if (d.id === BAIT) { if (a) fail("先等这张牌结算完"); s.traps[me].splice(i, 1); s.bait = { c: m.c, by: me }; return; }
      const why = whyNeed(s, me, m.c, m); if (why) fail(why); cut(); launch(s, me, m.c, m, null, true); go(); return;
    }
    case "POINT": { if (m.who === me) fail("不能点自己"); if (a) fail("先等这张牌结算完"); const x = s.sticks.find(x => x.by === m.who); if (!x) fail("对方头上什么都没有"); s.sticks.splice(s.sticks.indexOf(x!), 1); s.heap.push(x!.c); say(s, { k: "spotted", by: me, w: m.who, c: x!.c }); return; }
    case "CATCH": { if (a || !s.vows.some(v => v.by === me && v.who === m.who)) fail("现在抓不了"); const c = id["BASE-041"]; s.vows = s.vows.filter(v => !(v.by === me && v.who === m.who)); say(s, { k: "accuse", by: me, w: m.who, c }); setAsk(s, { k: "admit", who: m.who, by: me, c, vow: true }); return; }
    case "ANS": if (!a) fail("现在没有问题要答"); answer(s, me, a!, m, r); go(); return;
    default: fail("没有这个操作");
  }
}
function guilty(s: State, a: { who: number; by: number; c: number; vow?: true }, yes: boolean) {
  s.ask = null; say(s, { k: yes ? "guilty" : "innocent", w: a.who, by: a.by, c: a.c });
  if (a.vow) { if (yes) s.q.unshift(["hits", [{ k: "steal", w: a.who, t: a.by, n: 3 }], a.by, -1]); }
  else if (yes) s.q.unshift(["spring", a.c, a.by, a.who]); else s.heap.push(a.c);
}
function answer(s: State, me: number, a: Ask, m: Extract<Move, { type: "ANS" }>, r: Rnd) {
  if (!waitingFor(s).includes(me) || a.k === "window") fail("现在不用你决定"); const v = m.v ?? -1, cs = m.cs ?? [], int = (lo: number, hi: number) => { if (!Number.isInteger(v) || v < lo || v > hi) fail("没有这个选项"); };
  switch (a.k) {
    case "drop": { const n = a.need[me]; if (new Set(cs).size !== n || cs.length !== n || !cs.every(c => s.hands[me].includes(c))) fail(`要挑 ${n} 张`); delete a.need[me]; toss(s, me, cs, a.g[me] ?? -1); if (!Object.keys(a.need).length) s.ask = null; return; }
    case "seat": { int(0, s.n - 1); s.ask = null; say(s, { k: "aimed", by: me, w: v }); s.q.unshift(["hits", [{ k: "drop", w: v, n: 99 }], me, -1]); return; }
    case "pick": {
      if (a.f === "sentence") { int(0, 1); s.ask = null; s.q.unshift(["hits", [v === 0 ? { k: "skip", w: me } : { k: "drop", w: me, n: 3 }], me, -1]); return; }
      if (a.f === "aim") { const c = a.cards[0], x = m as Params, why = whyNeed(s, me, c, x); if (why) fail(why); s.ask = null; launch(s, me, c, x, null); return; }
      if (new Set(cs).size !== cs.length || cs.length < a.min || cs.length > a.max || !cs.every(c => a.cards.includes(c))) fail(`要挑 ${a.min} 张`); s.ask = null; const c = cs[0];
      if (a.f === "give") { pull(s.hands[me], c); s.hands[a.t].push(c); say(s, { k: "gift", w: me, t: a.t, n: 1 }); tell(s, a.t, "你收到了", [c]); }
      else if (a.f === "peek") { pull(s.hands[a.t], c); s.hands[me].push(c); say(s, { k: "steal", w: a.t, t: me, n: 1 }); moved(s, a.t, me, [c]); }
      else if (a.f === "keep1") toss(s, me, a.cards.filter(x => x !== c && s.hands[me].includes(x)));
      else if (a.f === "lose1") untrap(s, me, [s.traps[me].findIndex(t => t.c === c)], "heap");
      else if (a.f === "look5" || a.f === "trick") { pull(s.deck, c); if (c === id["BASE-088"]) s.peel = false; s.hands[me].push(c); shuffle(s.deck, r); say(s, { k: "fetch", w: me, n: 1 }); }
      else if (a.f === "force") { say(s, { k: "forced", by: me, w: a.t, c }); forced(s, a.t, c); }
      return;
    }
    case "poll": { int(-1, a.a.length - 1); a.ans[me] = v; if (a.ans.includes(null)) return; const ans = a.ans.map(x => x === -1 ? null : x), p = playOf(s, a.p), l = def(p.d).live!; s.ask = null; say(s, { k: "poll", c: p.d, s: a.q, ans }); if (l.k === "poll") load(s, p, l.f(ans, ctx(s, p))); return; }
    case "admit": { int(0, 1); if (v === 1) guilty(s, a, true); else if (s.n < 3) guilty(s, a, false); else { s.ask = null; setAsk(s, { k: "vote", who: a.who, by: a.by, c: a.c, ...(a.vow ? { vow: true as const } : {}), ans: Array.from({ length: s.n }, (_, i) => i === a.who || i === a.by ? -1 : null) }); } return; }
    case "vote": { int(-1, 1); a.ans[me] = v; if (!a.ans.includes(null)) guilty(s, a, a.ans.filter(x => x === 1).length > a.ans.filter(x => x === 0).length); return; }
    case "game": {
      const i = a.who.indexOf(me), ms = ["race", "stop", "duel"].includes(a.g); int(ms ? 0 : a.g === "quiz" ? -1 : 0, ms ? 99999 : a.g === "quiz" ? a.a!.length - 1 : a.g === "rps" ? 2 : a.g === "point" ? s.n - 1 : a.g === "pose" ? 5 : 1); if (a.g === "point" && v === me) fail("不能指自己");
      a.ans[i] = v; if (a.ans.includes(null)) return; const R = a.ans as number[], p = playOf(s, a.p), hits: Hit[] = []; s.ask = null;
      const best = (score: (x: number) => number) => a.who.filter((_, j) => score(R[j]) === Math.min(...R.map(score)));
      if (a.g !== "lie") say(s, { k: "game", s: a.g, c: p.d, ans: a.g === "guesslie" ? [...R, a.ok!] : R, cs: a.who });
      if (a.g === "race") { const l = Math.max(...R), z = a.who.filter((_, j) => R[j] === l); hits.push({ k: "drop", w: z[r(z.length)], n: 3 }); }
      else if (a.g === "stop") { const z = best(x => Math.abs(x - 8000)); if (z.length < s.n) for (const w of z) hits.push({ k: "draw", w, n: 3 }); }
      else if (a.g === "duel") { const z = best(x => x); if (z.length === 1) hits.push({ k: "draw", w: z[0], n: 3 }); }
      else if (a.g === "rps") { const d = (R[0] - R[1] + 3) % 3; if (d) hits.push({ k: "draw", w: a.who[d === 1 ? 0 : 1], n: 3 }); else if ((a.round ?? 1) < 3) { setAsk(s, { ...a, ans: [null, null], round: (a.round ?? 1) + 1 }); return; } }
      else if (a.g === "point") { const c = s.hands.map((_, w) => R.filter(x => x === w).length), t = Math.max(...c); c.forEach((x, w) => { if (x === t) hits.push({ k: "drop", w, n: 3 }); }); }
      else if (a.g === "quiz") { if (v !== a.ok) hits.push(def(p.d).id === "KS-005" ? { k: "drop", w: me, n: 3 } : { k: "steal", w: me, t: p.by, n: 3 }); }
      else if (a.g === "lie") { setAsk(s, { k: "game", p: a.p, g: "guesslie", who: [p.to], ans: [null], ok: v }); return; }
      else if (a.g === "guesslie") { if (v !== a.ok) hits.push({ k: "steal", w: me, t: p.by, n: 3 }); }
      if (hits.length) s.q.unshift(["hits", hits, p.by, p.id]); return;
    }
  }
}

// ───── 给每个人看的那一份 ─────
export type View = Omit<State, "deck" | "hands" | "traps" | "bait" | "notes" | "q" | "ask" | "sticks" | "used"> & { deck: number; peelOn: boolean; busy: boolean; hands: (number[] | null)[]; sizes: number[]; traps: (Trap | null)[][]; bait: boolean; notes: State["notes"]; sticks: { by: number; c: number | null }[]; used: number[]; ask: (Ask & { can?: number[] }) | null; waiting: number[] };
export function viewFor(s: State, me: number): View {
  const { deck, hands, traps, bait, notes, q, ask, sticks, used, ...rest } = s, a = ask && structuredClone(ask) as Ask & { can?: number[] };
  if (a?.k === "window") { a.can = a.wait.includes(me) ? answers(s, me, playOf(s, a.p)) : []; a.wait = a.can.length ? [me] : []; }
  if (a?.k === "pick" && a.who !== me) a.cards = [];
  if (a && "ans" in a) a.ans = a.ans.map((x, i) => x === null || (a.k === "game" ? a.who[i] : i) === me ? x : -9);
  if (a?.k === "game") delete a.ok;
  // Parameters may name unplayed cards in a hand (e.g. a gift). Keep them out of
  // every other player's snapshot, including spectators and rejoining players.
  const plays = s.plays.map(p => ({ ...p, cs: p.by === me ? p.cs : [], pass: p.pass.filter(w => w === me) }));
  return structuredClone({ ...rest, plays, deck: deck.length, peelOn: s.peel, busy: q.length > 0, sizes: hands.map(h => h.length), hands: hands.map((h, i) => i === me || s.open.length ? h : null), traps: traps.map((t, i) => t.map(x => i === me || x.up ? x : null)), bait: bait?.by === me, sticks: sticks.map(x => ({ by: x.by, c: x.by === me ? x.c : null })), used: s.heap.filter(c => used[c] === me), notes: notes.filter(x => x.seat === me).slice(-12), ask: a, waiting: ask?.k === "window" ? (a as { can: number[] }).can.length ? [me] : [] : waitingFor(s) });
}
