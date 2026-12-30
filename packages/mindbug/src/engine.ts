import { build, card, type Kw, type Pack } from "./cards.ts";
/** 夺心魔虫双人规则。所有要做的事排成一摞（todo），最上面的先做；要人选时停在 ask 上。 */
export type Rng = (n: number) => number;
export interface Unit { c: number; by: number; hurt?: boolean; /** 这一回合获得潜行 / 不能挡，写的是回合号 */ sneak?: number; stay?: number }
export interface Opts { packs: Pack[]; life: number; bugs: number }
type Todo =
  | { k: "act"; by: number } | { k: "enter"; c: number; by: number; stolen?: boolean } | { k: "end" }
  | { k: "fx"; c: number; by: number } | { k: "deaths"; list: { c: number; by: number }[] } | { k: "rise"; by: number; list: number[] }
  | { k: "hunt"; c: number; nth: number; want?: number } | { k: "guard"; c: number; nth: number } | { k: "clash"; c: number; to: number | null; nth: number; forced?: boolean } | { k: "again"; c: number };
export type Why = "act" | "bug" | "hunt" | "guard" | "frenzy" | "first" | "rise" | "board" | "pile" | "drop" | "give" | "keep";
/** 在等谁选什么。list 是能选的牌；min–max 是要选几张。src 是哪张牌要他选的 */
export interface Ask { k: Why; who: number; list: number[]; min: number; max: number; src?: number; to?: number; id: number }
export interface Beat { units: { c: number; by: number; hurt: boolean; p: number; kw: Kw[]; stay?: boolean }[]; life: number[]; bugs: number[]; hand: number[]; deck: number[]; pile: number[][]; turn: number }
export type NewsKind = "open" | "turn" | "play" | "bug" | "nobug" | "enter" | "fx" | "mute" | "attack" | "hunt" | "guard" | "pass" | "clash" | "hit" | "lose" | "heal" | "hurt" | "dead" | "take" | "drop" | "steal" | "give" | "back" | "stay" | "sneak" | "revive" | "win" | "rest";
export interface News { id: number; k: NewsKind; by?: number; c?: number; to?: number; n?: number; cs?: number[]; /** 只有这两位玩家看得到的牌，旁观的人看不到 */ sec?: boolean; b: Beat }
export interface State {
  ids: number[]; n: 2; opts: Opts; turn: number; round: number; players: { life: number; bugs: number; hand: number[]; deck: number[]; pile: number[] }[];
  units: Unit[]; todo: Todo[]; ask: Ask | null; asks: number; win: number | null; how: "life" | "stuck" | "quit" | null; news: News[]; seq: number; open: number[][]; /** 电脑推演时不记动静 */ quiet?: boolean;
}
export type Move = { type: "PLAY"; c: number } | { type: "ATTACK"; c: number; to?: number } | { type: "PICK"; cs: number[] } | { type: "QUIT" };
const no = (m: string): never => { throw Error(m); };
export const DEFAULT: Opts = { packs: ["FC", "NS"], life: 3, bugs: 2 };
export const defOf = (s: Pick<State, "ids">, c: number) => card(s.ids[c]);
type Board = Pick<State, "ids" | "units" | "turn" | "round"> & { life: (i: number) => number };
const board = (s: State): Board => ({ ids: s.ids, units: s.units, turn: s.turn, round: s.round, life: i => s.players[i].life });
const mates = (b: Board, u: Unit) => b.units.filter(x => x.by === u.by && x !== u);
const isA = (b: Board, u: Unit, id: number) => b.ids[u.c] === id;
/** 现在的力量：印的数字加上各种常驻加成，最低是 1 */
export function power(b: Board, u: Unit) {
  const id = b.ids[u.c], m = mates(b, u), mine = b.turn === u.by; let p = card(id).power;
  if (id === 11 && mine) p += 6; if (id === 17 && !m.length) p += 5; if (id === 33 && b.life(u.by) === 1) p += 8; if (id === 37) p += 2 * m.length;
  for (const x of m) { if (isA(b, x, 24)) p += 1; if (isA(b, x, 32) && mine) p += 2; }
  return Math.max(1, p);
}
export function kws(b: Board, u: Unit, mirror = true): Set<Kw> {
  const id = b.ids[u.c], k = new Set<Kw>(card(id).kw), m = mates(b, u);
  if (id === 17 && !m.length) k.add("frenzy"); if (u.sneak === b.round) k.add("sneaky");
  if (m.some(x => isA(b, x, 26)) && power(b, u) <= 4) { k.add("hunter"); k.add("poisonous"); }
  if (id === 23 && mirror) for (const x of b.units) if (x.by !== u.by) for (const w of kws(b, x, false)) if (w !== "tough") k.add(w);
  return k;
}
const pw = (s: State, u: Unit) => power(board(s), u), kw = (s: State, u: Unit) => kws(board(s), u);
const unit = (s: State, c: number) => s.units.find(u => u.c === c);
const side = (s: State, by: number) => s.units.filter(u => u.by === by);
/** 能不能攻击：对面有仓鼠狮时，力量最低的不行 */
export function canAttack(s: State, u: Unit) { const foe = side(s, 1 - u.by); return !foe.some(x => s.ids[x.c] === 39) || pw(s, u) > Math.min(...side(s, u.by).map(x => pw(s, x))); }
/** 能不能挡。forced 是被猎手点名：不看潜行，也不看“对手不能派”这类限制，但“不能挡”的点了也没用 */
export function canGuard(s: State, a: Unit, g: Unit, forced = false) {
  if (g.stay === s.round) return false; const mine = side(s, a.by), p = pw(s, g);
  if (mine.some(x => s.ids[x.c] === 36) && p === Math.max(...side(s, g.by).map(x => pw(s, x)))) return false;
  if (s.ids[a.c] === 2 && p <= 6) return false; if (forced) return true;
  if (mine.some(x => s.ids[x.c] === 7) && p <= 4) return false; return !kw(s, a).has("sneaky") || kw(s, g).has("sneaky");
}
const beat = (s: State): Beat => ({ units: s.units.map(u => ({ c: u.c, by: u.by, hurt: !!u.hurt, p: pw(s, u), kw: [...kw(s, u)], ...(u.stay === s.round ? { stay: true } : {}) })), life: s.players.map(p => p.life), bugs: s.players.map(p => p.bugs), hand: s.players.map(p => p.hand.length), deck: s.players.map(p => p.deck.length), pile: s.players.map(p => [...p.pile]), turn: s.turn });
function say(s: State, k: NewsKind, x: Partial<News> = {}) { if (s.quiet) return; s.news.push({ id: ++s.seq, k, ...x, b: beat(s) }); if (s.news.length > 60) s.news.splice(0, s.news.length - 60); }
/** 手牌少于 5 张马上补到 5 张，牌堆空了就算了 */
function refill(s: State) { for (const p of s.players) while (p.hand.length < 5 && p.deck.length) p.hand.push(p.deck.pop()!); }
function shuffle(a: number[], r: Rng) { for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function setup(opts: Opts, r: Rng): State {
  const ids = build(opts.packs), all = shuffle(ids.map((_, i) => i), r), deal = () => { const x = all.splice(0, 10); return { life: opts.life, bugs: opts.bugs, hand: x.splice(0, 5), deck: x, pile: [] as number[] }; };
  const players = [deal(), deal()], open: number[][] = []; let turn = -1;
  while (turn < 0) { const two = all.splice(0, 2); if (two.length < 2) { turn = r(2); break; } open.push(two); const [a, b] = two.map(c => card(ids[c]).power); if (a !== b) turn = a > b ? 0 : 1; }
  const s: State = { ids, n: 2, opts, turn, round: 1, players, units: [], todo: [{ k: "act", by: turn }], ask: null, asks: 0, win: null, how: null, news: [], seq: 0, open };
  say(s, "open", { by: turn }); say(s, "turn", { by: turn }); run(s, r); return s;
}
function ask(s: State, a: Omit<Ask, "id">) { s.ask = { ...a, id: ++s.asks }; }
function win(s: State, w: number, how: State["how"]) { if (s.win !== null) return; s.win = w; s.how = how; s.todo = []; s.ask = null; say(s, "win", { by: w }); }
/** 扣生命。扣完如果弃牌堆里有浴火鬣狗，等手上这个效果做完就问要不要打出来 */
function lose(s: State, by: number, n: number, k: "hit" | "lose", c?: number) {
  const p = s.players[by]; if (n <= 0) return; p.life = Math.max(0, p.life - n); say(s, k, { by, n, ...(c === undefined ? {} : { c }) }); if (!p.life) return win(s, 1 - by, "life");
  const list = p.pile.filter(x => s.ids[x] === 41); if (list.length) s.todo.push({ k: "rise", by, list });
}
function kill(s: State, list: Unit[]) {
  const dead: Unit[] = []; for (const u of list) if (kw(s, u).has("tough") && !u.hurt) { u.hurt = true; say(s, "hurt", { c: u.c, by: u.by }); } else dead.push(u);
  if (!dead.length) return; s.units = s.units.filter(u => !dead.includes(u)); for (const u of dead) s.players[u.by].pile.push(u.c); say(s, "dead", { cs: dead.map(u => u.c), by: dead[0].by });
  const after = dead.filter(u => defOf(s, u.c).when === "dead").map(u => ({ c: u.c, by: u.by })); if (after.length) s.todo.push({ k: "deaths", list: after });
}
function drop(s: State, by: number, cs: number[]) { const p = s.players[by]; p.hand = p.hand.filter(c => !cs.includes(c)); p.pile.push(...cs); say(s, "drop", { by, cs }); }
function take(s: State, by: number, cs: number[]) { const got = cs.map(c => unit(s, c)).filter((u): u is Unit => !!u && u.by !== by); for (const u of got) u.by = by; if (got.length) say(s, "take", { by, cs: got.map(u => u.c) }); }
/** 发动一张牌的效果。登场、攻击、阵亡都走这里 */
function effect(s: State, c: number, by: number, r: Rng) {
  const id = s.ids[c], foe = 1 - by, me = s.players[by], he = s.players[foe], pick = (f: (u: Unit) => boolean, max = 1, min = 1) => { const list = s.units.filter(f).map(u => u.c); if (list.length) ask(s, { k: "board", who: by, list, min: Math.min(min, list.length), max: Math.min(max, list.length), src: c }); };
  const hand = (n: number) => { const k = Math.min(n, he.hand.length); if (!k) return; if (k === he.hand.length) drop(s, foe, [...he.hand]); else ask(s, { k: "drop", who: foe, list: [...he.hand], min: k, max: k, src: c }); };
  say(s, "fx", { c, by });
  switch (id) {
    case 1: me.life += 2; say(s, "heal", { by, n: 2, c }); break;
    case 3: { const f = (u: Unit) => pw(s, u) >= 6; if (s.units.some(u => u.by === foe && f(u))) pick(f); break; }
    case 4: case 16: lose(s, foe, 1, "lose", c); break;
    case 5: if (me.pile.length) ask(s, { k: "pile", who: by, list: [...me.pile], min: 1, max: 1, src: c, to: by }); break;
    case 13: if (he.pile.length) ask(s, { k: "pile", who: by, list: [...he.pile], min: 1, max: 1, src: c, to: foe }); break;
    case 8: pick(() => true); break;
    case 9: hand(2); break;
    case 10: if (me.pile.length) { const cs = me.pile.splice(0); me.hand.push(...cs); say(s, "back", { by, cs }); } break;
    case 14: pick(u => u.by === foe && pw(s, u) <= 5, 2, 0); break;
    case 15: { const list = side(s, foe).filter(u => pw(s, u) <= 4); if (list.length) kill(s, list); break; }
    case 19: { const d = he.life - me.life; if (d > 0) { me.life = he.life; say(s, "heal", { by, n: d, c }); } else lose(s, by, -d, "lose", c); break; }
    case 22: pick(u => u.by === foe && pw(s, u) >= 6); break;
    case 25: if (side(s, by).length < side(s, foe).length) pick(() => true); break;
    case 28: { const got: number[] = []; for (let i = 0; i < 2 && he.hand.length; i++) got.push(...he.hand.splice(r(he.hand.length), 1)); if (got.length) { me.hand.push(...got); say(s, "steal", { by, n: got.length, cs: got, sec: true }); } break; }
    case 29: pick(u => u.by === foe && pw(s, u) >= 7); break;
    case 30: lose(s, foe, he.life - 1, "lose", c); break;
    case 31: hand(1); break;
    case 34: lose(s, by, 1, "lose", c); if (s.win === null) pick(() => true); break;
    case 38: lose(s, by, 1, "lose", c); break;
    case 40: if (he.hand.length) ask(s, { k: "give", who: foe, list: [...he.hand], min: 1, max: 1, src: c }); break;
    case 42: { const low = Math.min(...s.units.map(u => pw(s, u))); kill(s, s.units.filter(u => pw(s, u) === low)); break; }
    case 43: { const u = unit(s, c); if (u && side(s, by).length > side(s, foe).length) { u.sneak = s.round; say(s, "sneak", { c, by }); } break; }
    case 44: pick(() => true); break;
  }
}
/** 选好以后怎么落地 */
function settle(s: State, a: Ask, cs: number[], r: Rng) {
  const by = a.who, id = a.src === undefined ? 0 : s.ids[a.src];
  if (a.k === "board") {
    if (id === 3 || id === 14) take(s, by, cs); else if (id === 44) { const u = unit(s, cs[0])!; u.stay = s.round; say(s, "stay", { c: u.c, by }); } else kill(s, cs.map(c => unit(s, c)!));
  } else if (a.k === "drop") drop(s, by, cs);
  else if (a.k === "pile") { const p = s.players[a.to!]; p.pile = p.pile.filter(c => c !== cs[0]); s.todo.push({ k: "enter", c: cs[0], by }); say(s, "revive", { c: cs[0], by }); }
  else if (a.k === "give") { const p = s.players[by]; p.hand = p.hand.filter(c => c !== cs[0]); const to = 1 - by; s.players[to].hand.push(cs[0]); say(s, "give", { by, c: cs[0], sec: true }); ask(s, { k: "keep", who: to, list: [cs[0]], min: 0, max: 1, src: a.src }); }
  else if (a.k === "keep") { if (cs.length) { const p = s.players[by]; p.hand = p.hand.filter(c => c !== cs[0]); s.todo.push({ k: "enter", c: cs[0], by }); say(s, "play", { c: cs[0], by }); } }
  else if (a.k === "rise") { if (cs.length) { const p = s.players[by], rest = a.list.filter(c => c !== cs[0]); p.pile = p.pile.filter(c => c !== cs[0]); if (rest.length) s.todo.push({ k: "rise", by, list: rest }); s.todo.push({ k: "enter", c: cs[0], by }); say(s, "revive", { c: cs[0], by }); } }
  void r;
}
export const canAct = (s: State, by: number) => s.players[by].hand.length > 0 || side(s, by).some(u => canAttack(s, u));
/** 一件一件往下做，直到要人选或者分出胜负 */
function run(s: State, r: Rng) {
  for (let guard = 0; s.win === null; guard++) {
    if (guard > 4000) no("结算停不下来"); if (!s.ask || s.ask.k !== "keep") refill(s); if (s.ask) return; const t = s.todo.pop(); if (!t) { s.todo.push({ k: "end" }); continue; }
    if (t.k === "end") { s.turn = 1 - s.turn; s.round++; say(s, "turn", { by: s.turn }); s.todo.push({ k: "act", by: s.turn }); }
    else if (t.k === "act") { if (!canAct(s, t.by)) win(s, 1 - t.by, "stuck"); else ask(s, { k: "act", who: t.by, list: [], min: 0, max: 0 }); }
    else if (t.k === "enter") {
      s.units.push({ c: t.c, by: t.by }); say(s, "enter", { c: t.c, by: t.by }); if (defOf(s, t.c).when !== "play") continue;
      if (side(s, 1 - t.by).some(u => s.ids[u.c] === 6)) say(s, "mute", { c: t.c, by: t.by }); else effect(s, t.c, t.by, r);
    } else if (t.k === "fx") effect(s, t.c, t.by, r);
    else if (t.k === "deaths") { if (t.list.length === 1) effect(s, t.list[0].c, t.list[0].by, r); else { s.todo.push(t); ask(s, { k: "first", who: s.turn, list: t.list.map(x => x.c), min: 1, max: 1 }); } }
    else if (t.k === "rise") { const list = t.list.filter(c => s.players[t.by].pile.includes(c)); if (list.length) ask(s, { k: "rise", who: t.by, list, min: 0, max: 1, src: list[0] }); }
    else if (t.k === "hunt") {
      const a = unit(s, t.c); if (!a) continue; const list = kw(s, a).has("hunter") ? side(s, 1 - a.by).filter(g => canGuard(s, a, g, true)).map(g => g.c) : [], forced = (to: number) => { say(s, "hunt", { c: t.c, to, by: a.by }); s.todo.push({ k: "clash", c: t.c, to, nth: t.nth, forced: true }); };
      if (!list.length) s.todo.push({ k: "guard", c: t.c, nth: t.nth }); else if (t.want !== undefined && t.want >= 0 && list.includes(t.want)) forced(t.want); else if (t.want === -1) s.todo.push({ k: "guard", c: t.c, nth: t.nth });
      else { s.todo.push(t); ask(s, { k: "hunt", who: a.by, list, min: 0, max: 1, src: t.c }); }
    } else if (t.k === "guard") {
      const a = unit(s, t.c); if (!a) continue; const list = side(s, 1 - a.by).filter(g => canGuard(s, a, g)).map(g => g.c); s.todo.push(t);
      if (!list.length) { s.todo.pop(); s.todo.push({ k: "clash", c: t.c, to: null, nth: t.nth }); } else ask(s, { k: "guard", who: 1 - a.by, list, min: 0, max: 1, src: t.c });
    } else if (t.k === "clash") {
      const a = unit(s, t.c); if (!a) continue; if (t.nth === 1) s.todo.push({ k: "again", c: t.c });
      if (t.to === null) { lose(s, 1 - a.by, 1, "hit", t.c); continue; } const g = unit(s, t.to); if (!g) continue;
      const pa = pw(s, a), pg = pw(s, g), ka = kw(s, a), kg = kw(s, g), out: Unit[] = []; if (pg >= pa || kg.has("poisonous")) out.push(a); if (pa >= pg || ka.has("poisonous")) out.push(g); say(s, "clash", { c: a.c, to: g.c, by: a.by }); kill(s, out);
    } else if (t.k === "again") { const a = unit(s, t.c); if (a && a.by === s.turn && kw(s, a).has("frenzy") && canAttack(s, a)) { s.todo.push(t); ask(s, { k: "frenzy", who: a.by, list: [t.c], min: 0, max: 1, src: t.c }); } }
  }
}
function strike(s: State, u: Unit, nth: number, want?: number) {
  say(s, "attack", { c: u.c, by: u.by, n: nth }); s.todo.push({ k: "hunt", c: u.c, nth, ...(want === undefined ? {} : { want }) }); if (defOf(s, u.c).when === "attack") s.todo.push({ k: "fx", c: u.c, by: u.by });
}
export function apply(s: State, who: number, m: Move, r: Rng) {
  if (s.win !== null) no("这一局已经结束了"); if (m?.type === "QUIT") { win(s, 1 - who, "quit"); return; } const a = s.ask ?? no("正在结算，请稍等"); if (a.who !== who) no("还没轮到你");
  if (m?.type === "PLAY" || m?.type === "ATTACK") {
    if (a.k !== "act") no("先把眼前这件事定下来");
    if (m.type === "PLAY") {
      const p = s.players[who]; if (!p.hand.includes(m.c)) no("你手里没有这张牌"); s.ask = null; p.hand = p.hand.filter(c => c !== m.c); refill(s); say(s, "play", { c: m.c, by: who });
      if (s.players[1 - who].bugs > 0) ask(s, { k: "bug", who: 1 - who, list: [m.c], min: 0, max: 1, src: m.c }); else s.todo.push({ k: "enter", c: m.c, by: who });
    } else { const u = unit(s, m.c); if (!u || u.by !== who) return no("这不是你的生物"); if (!canAttack(s, u)) no("对面有仓鼠狮，力量最低的不能攻击"); if (m.to !== undefined && !Number.isInteger(m.to)) no("没有这个目标"); s.ask = null; strike(s, u, 1, m.to); }
  } else if (m?.type === "PICK") {
    const cs = Array.isArray(m.cs) ? [...new Set(m.cs)] : no("请求格式错误"); if (a.k === "act") no("请选一张牌打出，或者派一只生物攻击"); if (cs.some(c => !a.list.includes(c))) no("这个不能选"); if (cs.length < a.min) no(`要选 ${a.min} 个`); if (cs.length > a.max) no(`最多选 ${a.max} 个`); s.ask = null;
    const top = s.todo[s.todo.length - 1];
    if (a.k === "bug") {
      const c = a.list[0]; if (cs.length) { s.players[who].bugs--; say(s, "bug", { c, by: who }); s.todo.push({ k: "act", by: 1 - who }, { k: "enter", c, by: who, stolen: true }); } else { say(s, "nobug", { c, by: who }); s.todo.push({ k: "enter", c, by: 1 - who }); }
    } else if (a.k === "hunt") { const t = top as Extract<Todo, { k: "hunt" }>; s.todo.pop(); s.todo.push({ ...t, want: cs.length ? cs[0] : -1 }); }
    else if (a.k === "guard") { const t = top as Extract<Todo, { k: "guard" }>; s.todo.pop(); say(s, cs.length ? "guard" : "pass", { by: who, c: t.c, ...(cs.length ? { to: cs[0] } : {}) }); s.todo.push({ k: "clash", c: t.c, to: cs[0] ?? null, nth: t.nth }); }
    else if (a.k === "frenzy") { s.todo.pop(); if (cs.length) strike(s, unit(s, cs[0])!, 2); }
    else if (a.k === "first") { const t = top as Extract<Todo, { k: "deaths" }>, x = t.list.find(y => y.c === cs[0])!; t.list = t.list.filter(y => y !== x); s.todo.push({ k: "fx", ...x }); }
    else settle(s, a, cs, r);
  } else no("请求格式错误");
  run(s, r);
}
export type View = ReturnType<typeof viewFor>;
/** 每个人只拿到自己该看到的。手牌、牌堆里的牌不外传；ids 只给公开过或自己手里的 */
export function viewFor(s: State, me: number) {
  const shown = new Set<number>([...s.units.map(u => u.c), ...s.players.flatMap(p => p.pile), ...s.open.flat(), ...(me < 0 ? [] : s.players[me].hand)]); const a = s.ask;
  if (a && a.k === "bug") shown.add(a.list[0]); const news = s.news.slice(-34).map(q => { if (q.sec && me < 0) { const { cs: _, c: __, ...x } = q; return x as News; } if (q.c !== undefined) shown.add(q.c); q.cs?.forEach(c => shown.add(c)); q.b.units.forEach(u => shown.add(u.c)); return q; });
  const mine = a && a.who === me && me >= 0, ask_ = a ? { ...a, list: mine || !["drop", "give", "keep"].includes(a.k) ? a.list : [] } : null;
  return { me, turn: s.turn, round: s.round, win: s.win, how: s.how, opts: s.opts, open: s.open, seq: s.seq, asks: s.asks, news, now: beat(s), ask: ask_, hand: me < 0 ? null : [...s.players[me].hand], ids: Object.fromEntries([...shown].map(c => [c, s.ids[c]])) as Record<number, number>,
    /** 轮到我时哪些能攻击；猎手能点名谁 */
    can: mine && a.k === "act" ? side(s, me).filter(u => canAttack(s, u)).map(u => u.c) : [],
    prey: mine && a.k === "act" ? Object.fromEntries(side(s, me).filter(u => kw(s, u).has("hunter") && canAttack(s, u)).map(u => [u.c, side(s, 1 - me).filter(g => canGuard(s, u, g, true)).map(g => g.c)])) as Record<number, number[]> : {} };
}
