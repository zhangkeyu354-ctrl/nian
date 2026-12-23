/**
 * 电脑对手：把这回合能做的事在副本上试一遍，挑估分最高的。
 * 副本里的牌堆会先打乱，电脑不会偷看还没翻开的牌。
 */
import {
  actCost, apply, canGoal, isRival, canKey, canPass, canTakeAny, checkinCells, complete, count, danceSeats, danced, dieQuote, doable, finalLines, floorOf, FOOD, goalMet, guest, guestCost, hireCost, ITEMS,
  colorAt, missing, occupied, orderSize, roomCells, roomCost, staff, tables, tile, total, vacant, waiting, type Move, type Rng, type State, type Todo,
} from "./engine.ts";
import { BOARDS, type Item } from "./cards.ts";
import { REHEARSALS } from "./boards.ts";

const noRng: Rng = max => Math.floor(Math.random() * max);
function shuffled<T>(a: T[], rng: Rng) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rng(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; }
/** 员工留在手里/打出来的大致价值。 */
function staffWorth(s: State, who: number, id: number) {
  const left = 8 - s.round, c = staff(id);
  if (c.when === "end") return 0;
  if (c.when === "round") return left * W.staff * ([4, 129, 122].includes(id) ? 1.3 : 1);
  if (c.when === "bell") return s.players[who].spent.includes(id) ? 0 : Math.min(7, left * 1.5);
  if (c.when === "perm") return left * ([15, 17, 16, 19, 24, 25].includes(id) ? 1.7 : 1.2);
  return 0;
}
/** 估分权重：用自我对局调出来的。 */
export const W = { money: 0.55, food: 0.5, emp: 0.55, group: 0.8, ready: 1.3, floor: 0.75, guest: 6, fx: 3, seat: 0.35, miss: 0.5, goal: 0.35, pass: 0.4, staff: 1.8, stock: 0.9, sent: 3 };
/** 局面估分：已得的分、终局会得的分，加上还没兑现的东西。 */
export function evaluate(s: State, who: number): number {
  const p = s.players[who], left = 7 - s.round + (s.phase === "turn" ? (2 - p.dice.length) / 2 : 0), far = left / 7;
  if (s.phase === "over") return p.vp;
  let v = p.vp + finalLines(s, who).reduce((n, l) => n + l.vp, 0) + 5 * p.cafe.length;
  for (const id of p.staff) v += staffWorth(s, who, id);
  v += Math.min(p.hand.length, 6) * 0.25 * far;
  // 钱和餐饮在中前期更值钱
  v += Math.min(p.money, 12) * W.money * far + (p.money < 2 ? -2 * far : 0);
  v += ITEMS.reduce((n, k) => n + Math.min(3, p.kitchen[k]), 0) * W.food * far;
  // 皇帝：看下一次计分会落在哪
  const k = s.round <= 3 ? 0 : s.round <= 5 ? 1 : 2, need = [3, 5, 7][k], gap = [3, 5, 7][k] - s.round, at = p.emperor;
  if (!(s.phase === "emperor" || s.phase === "review")) {
    const land = at - need, chance = Math.max(0, 1 - gap * 0.28);
    v += Math.min(at, 13) * (W.emp + 0.35 * chance) + (land >= 3 ? 5 * chance : land <= 0 ? -5 * chance + land * 0.35 * chance : 0);
  } else v += at * 0.6;
  // 房间
  const boards = BOARDS[p.board];
  for (const g of boards.groups) {
    const occ = g.filter(c => p.rooms[c] === 2).length, ready = g.filter(c => p.rooms[c] === 1).length;
    if (occ < g.length) v += (occ * occ * W.group + ready * 0.4) * (left > 0.4 ? 1 : 0);
  }
  p.rooms.forEach((r, c) => { if (r === 1) v += left > 0 ? W.ready + floorOf(c) * W.floor : 0; });
  // 送走的客人腾出了桌子，比上齐了还坐着的更好
  v += p.sent.length * (W.guest + W.sent * Math.min(1, left)) + p.rooms.filter(r => r === 2).length * W.ready * (left > 0 ? 1 : 0);
  // 坐着的客人：越接近上齐越值钱，没有对应房间要打折
  // 厨房里正好对得上的，只差花 1 克朗端过去
  const stock = { ...p.kitchen }, seats = p.cafe.map(t => ({ t, m: missing(t) })).sort((x, y) => total(x.m) - total(y.m));
  for (const { t, m } of seats) {
    let short = 0; for (const k of ITEMS) { const use = Math.min(m[k], stock[k]); stock[k] -= use; short += m[k] - use; }
    const g = guest(t.id), miss = short + (total(m) - short) * W.stock, size = g.order.length, room = checkinCells(p, t.id).length > 0 || (s.opts.m1 && !g.roomOnly && danceSeats(s, who).length > 0);
    const worth = g.vp + W.guest + g.fx.length * W.fx, time = left * 2 + 0.5;
    v += miss / 1.8 > time ? -5 : worth * (W.seat + (0.95 - W.seat) * (size - miss) / size) * (room ? 1 : 0.75) - miss * W.miss - (left <= 0 ? 5 : 0);
  }
  if (p.cafe.length >= tables(p) && left > 0) v -= 1;
  if (s.opts.m1) {
    v += p.kitchen.H * 0.9 * Math.min(1, left);
    s.halls.forEach((h, i) => {
      const at = [3, 5, 7][i]; if (s.round > at || s.round === at && s.phase === "review") return;
      const mine = h.rows.flat().filter(x => x === who).length + (i === 2 ? s.balcony.filter(x => x === who).length : 0), others = Math.max(0, ...s.players.map((_, j) => j === who ? 0 : h.rows.flat().filter(x => x === j).length));
      const est = h.id === "odeon" ? Math.min(25, mine * mine) : h.id === "bridge" ? 3.4 * mine : h.id === "apollo" ? 2.2 * mine : mine > others ? 10 : mine * 2.5;
      v += mine ? est : -5 * Math.max(0.3, 1 - (at - s.round) * 0.2);
    });
    if (p.rehearsal >= 0) p.rest.forEach((r, i) => { v += (REHEARSALS[p.rehearsal][i].length * 1.6) * (1 - r / (i + 1)); });
  }
  // 目标：完成就拿，快到了给一点
  s.objectives.forEach((o, i) => { if (!p.goals.includes(i) && o.marks.length < 3) { if (goalMet(s, who, o.id)) v += [15, 10, 5][o.marks.length] * 0.9; else v += near(s, who, o.id) * [15, 10, 5][o.marks.length] * W.goal * far; } });
  p.own.forEach(o => { if (!o.done) v += (goalMet(s, who, o.id) ? 0.9 : near(s, who, o.id) * 0.35 * far) * (s.round <= 3 ? 15 : s.round <= 5 ? 10 : 5); });
  return v;
}
function near(s: State, who: number, id: string): number {
  const p = s.players[who], occ = (c: string) => occupied(p, c);
  switch (id) {
    case "money": return p.money / 20; case "emperor": return p.emperor / 10; case "staff": return p.staff.length / 6; case "room": return p.rooms.filter(Boolean).length / 12;
    case "champagne": return p.kitchen.H / 7; case "dancers": return danced(s, who) / 7;
    case "green": return p.sent.filter(x => guest(x.id).color === "G").length / 4; case "big": return p.sent.filter(x => orderSize(x.id) >= 3).length / 5;
    case "kitchen": return FOOD.reduce((n, k) => n + Math.min(3, p.kitchen[k]), 0) / 12; case "top": return p.rooms.slice(15).filter(r => r === 2).length / 3;
    case "each": return (Math.min(3, occ("B")) + Math.min(3, occ("R")) + Math.min(3, occ("Y"))) / 9;
    case "ry": return (Math.min(4, occ("R")) + Math.min(3, occ("Y"))) / 7; case "yb": return (Math.min(4, occ("Y")) + Math.min(3, occ("B"))) / 7; case "br": return (Math.min(4, occ("B")) + Math.min(3, occ("R"))) / 7;
    default: return occupied(p) / 14;
  }
}

/** 把手上的餐饮分给客人：优先能上齐的、再优先差得少的。 */
export function assign(s: State, who: number, have: Partial<Record<Item, number>>, max = 99) {
  const p = s.players[who], left = { S: 0, C: 0, W: 0, K: 0, H: 0, ...have }, moves: { table: number; item: Item }[] = [];
  const order = p.cafe.map((t, table) => ({ table, m: missing(t) })).sort((a, b) => {
    const fill = (x: typeof a) => ITEMS.every(k => x.m[k] <= left[k]) ? 0 : 1;
    return fill(a) - fill(b) || total(a.m) - total(b.m) || guest(p.cafe[b.table].id).vp - guest(p.cafe[a.table].id).vp;
  });
  for (const o of order) for (const k of ITEMS) while (o.m[k] > 0 && left[k] > 0 && moves.length < max) { o.m[k]--; left[k]--; moves.push({ table: o.table, item: k }); }
  return moves;
}
/** 选 n 份：先补客人缺的，再补厨房少的。 */
function wish(s: State, who: number, n: number, allowed: Item[]) {
  const p = s.players[who], need = { S: 0, C: 0, W: 0, K: 0, H: 0 }, out: Item[] = [];
  for (const t of p.cafe) { const m = missing(t); for (const k of ITEMS) need[k] += m[k]; }
  while (out.length < n) { const k = [...allowed].sort((a, b) => (need[b] - p.kitchen[b]) - (need[a] - p.kitchen[a]) || p.kitchen[a] - p.kitchen[b])[0]; out.push(k); need[k]--; }
  return out;
}
function dancing(s: State, who: number, disc: number) {
  const p = s.players[who], sections = p.rest.flatMap((r, i) => r ? [i] : []).sort((a, b) => p.rest[a] - p.rest[b]).slice(0, 2);
  return danceSeats(s, who, disc).flatMap(x => sections.map(section => ({ hall: x.hall, row: x.row, section })));
}
function choices(s: State, who: number, t: Todo): Move[] {
  const p = s.players[who], d = (x: object): Move => ({ type: "DO", id: t.id, ...x }) as Move, out: Move[] = [];
  if (!t.must) out.push({ type: "SKIP", id: t.id });
  if (!doable(s, who, t)) return out;
  switch (t.kind) {
    case "place": out.push(d({ moves: assign(s, who, t.items!) })); break;
    case "any": out.push(d({ items: wish(s, who, t.n, FOOD) })); break;
    case "one": for (const k of t.opts!) out.push(d({ items: [k] })); break;
    case "dishes": case "drinks": {
      const [a, b] = (t.kind === "dishes" ? ["S", "C"] : ["W", "K"]) as Item[];
      for (let h = 0; h <= (s.opts.m1 ? t.n : 0); h++) for (let y = h; y + h <= t.n; y++) { const x = t.n - y - h; if (x >= y) out.push(d({ items: [...Array(x).fill(a), ...Array(y).fill(b), ...Array(h).fill("H")] })); }
      break;
    }
    case "split": for (let m = 0; m <= t.n; m++) out.push(d({ money: m })); break;
    case "room": {
      const cells = roomCells(s, who, t.disc, t.maxFloor), want = p.cafe.map(c => guest(c.id).color);
      cells.sort((a, b) => roomScore(b) - roomScore(a));
      function roomScore(c: number) { const col = colorAt(p, c); return (want.includes(col) ? 3 : 0) + floorOf(c) * 0.8 - roomCost(s, who, c, t.disc) * 0.8 - (vacant(p).filter(x => colorAt(p, x) === col).length); }
      out.push(...cells.slice(0, 5).map(cell => d({ cell }))); break;
    }
    case "occ": out.push(...vacant(p, t.maxFloor).map(cell => d({ cell }))); break;
    case "hire": out.push(...p.hand.filter(c => hireCost(c, t.disc) <= p.money).map(card => d({ card }))); break;
    case "draw3": out.push(...t.cards!.filter(c => hireCost(c, t.disc) <= p.money).map(card => d({ card }))); break;
    case "guest": s.queue.forEach((x, slot) => { if (x != null) out.push(d({ slot })); }); break;
    case "dance": out.push(...dancing(s, who, t.disc ?? 0).map(d)); break;
    case "act": for (const v of [1, 2, 3, 4, 5, 6]) if (count(s, v)) for (const as of actCost(s, v) > p.money ? [] : v === 6 ? [1, 2, 3, 4, 5] : [v]) out.push(d({ v, as })); break;
    case "fill": p.cafe.forEach((c, table) => { if (total(missing(c))) out.push(d({ table })); }); break;
    case "dove": out.push(...p.doves.map(pick => d({ pick }))); break;
    case "pay": out.push(d({ pay: true }), d({ pay: false })); break;
    case "return": out.push(d({ card: [...p.hand].sort((a, b) => staff(b).cost - staff(a).cost)[0] })); break;
    case "demolish": out.push(...t.from!.map(cell => d({ cell }))); break;
    case "fire": out.push(...t.from!.map(card => d({ card }))); break;
    case "recall": for (const row of [0, 1, 2]) if (s.halls[t.hall!].rows[row].includes(who) || t.hall === 2 && row === 2 && s.balcony.includes(who)) out.push(d({ row })); break;
    case "payItem": out.push(d({ items: [[...FOOD].filter(k => p.kitchen[k]).sort((a, b) => p.kitchen[b] - p.kitchen[a])[0]] })); break;
    case "gift": out.push(...t.from!.map(table => d({ table }))); break;
    case "bin": out.push(...s.dice.map(x => d({ v: x.c }))); break;
    default: out.push(d({}));
  }
  return out;
}
/** 骰子以外、随时能做的事。 */
function extras(s: State, who: number): Move[] {
  const p = s.players[who], out: Move[] = [], T = s.turn;
  p.cafe.forEach((t, table) => {
    if (!complete(s, who, t)) return;
    const cells = checkinCells(p, t.id); cells.sort((a, b) => floorOf(b) - floorOf(a));
    out.push(...cells.slice(0, 5).map(cell => ({ type: "CHECKIN" as const, table, cell })));
    if (s.opts.m1 && !guest(t.id).roomOnly) out.push(...dancing(s, who, 0).map(x => ({ type: "BALL" as const, table, ...x })));
  });
  s.objectives.forEach((_, slot) => { if (canGoal(s, who, slot)) out.push({ type: "GOAL", slot }); });
  p.own.forEach((o, slot) => { if (!o.done && goalMet(s, who, o.id)) out.push({ type: "OWN_GOAL", slot }); });
  for (const id of p.staff) {
    if (staff(id).when !== "round" || id === 133 || p.used.includes(id)) continue;
    const rich = [...FOOD].sort((a, b) => p.kitchen[b] - p.kitchen[a]);
    if (id === 128) { if (p.kitchen[rich[0]]) out.push({ type: "USE", staff: id, spend: [rich[0]] }); }
    else if (id === 175) { const sp = rich.flatMap(k => Array(p.kitchen[k]).fill(k)).slice(0, 2) as Item[]; if (sp.length === 2) out.push({ type: "USE", staff: id, spend: sp, gain: wish(s, who, 2, FOOD.filter(k => !sp.includes(k))) }); }
    else out.push({ type: "USE", staff: id });
  }
  const max = p.staff.includes(24) ? 40 : 3, moves = assign(s, who, p.kitchen, max);
  if (moves.length && (p.money > 0 || max > 3)) out.push({ type: "SERVE", moves });
  if (p.entrance === "wray" && !T.wray) for (const id of p.wray) if (p.emperor >= { A: 1, B: 2, C: 3 }[tile(id).group]) out.push({ type: "WRAY", tile: id });
  return out;
}
/** 局面是纯 JSON，手写复制比 structuredClone 快好几倍，电脑思考时服务器不会卡。 */
function copy<T>(v: T): T {
  if (Array.isArray(v)) { const a = new Array(v.length); for (let i = 0; i < v.length; i++) { const x = v[i]; a[i] = x !== null && typeof x === "object" ? copy(x) : x; } return a as T; }
  const o: Record<string, unknown> = {}; for (const k in v) { const x = v[k]; o[k] = x !== null && typeof x === "object" ? copy(x) : x; } return o as T;
}
const attempt = (s: State, who: number, m: Move, rng: Rng) => { const c = copy(s); c.log = []; try { apply(c, who, m, rng); return c; } catch { return null; } };
const mine = (s: State, who: number) => s.phase === "turn" && s.actor === who;
/** 把待办按估分最高的选法做完。 */
function resolve(s: State, who: number, rng: Rng): State {
  let cur = s;
  for (let guard = 0; guard < 24 && cur.players[who].todo.length && waiting(cur).includes(who); guard++) {
    const m = pickTodo(cur, who, rng); if (!m) break;
    const next = attempt(cur, who, m, rng); if (!next) break; cur = next;
  }
  return cur;
}
function best(s: State, who: number, moves: Move[], rng: Rng, score: (c: State) => number): { move: Move; score: number } | null {
  let top: { move: Move; score: number } | null = null;
  for (const move of moves) { const c = attempt(s, who, move, rng); if (!c) continue; const v = score(c); if (!top || v > top.score) top = { move, score: v }; }
  return top;
}
const ORDER = ["place", "bell", "dove", "pay", "fill", "one", "any", "dishes", "drinks", "split", "guest", "occ", "act", "room", "dance", "draw3", "hire", "money", "gift"];
function pickTodo(s: State, who: number, rng: Rng): Move | null {
  const p = s.players[who], list = [...p.todo].filter(t => s.phase !== "rooms0" || t.must || !p.todo.some(x => x.must)).sort((a, b) => rank(a) - rank(b));
  function rank(t: Todo) { return (doable(s, who, t) ? 0 : 100) + ORDER.indexOf(t.kind); }
  for (const t of list) {
    const b = best(s, who, choices(s, who, t), rng, c => potential(c, who));
    if (b) return b.move;
  }
  return null;
}
/** 还有待办没做时，大致算上它们的价值，免得电脑把奖励跳过。 */
function potential(s: State, who: number) {
  let v = evaluate(s, who);
  for (const t of s.players[who].todo) if (doable(s, who, t)) v += t.kind === "place" ? t.n * 1.2 : t.kind === "any" ? t.n * 1.6 : t.kind === "hire" ? 1 + Math.min(3, t.disc ?? 0) * 0.6 : t.kind === "guest" ? 1.2 : 1.8;
  return v;
}
function finishTurn(s: State, who: number, rng: Rng) {
  let cur = resolve(s, who, rng);
  for (let i = 0; i < 5 && mine(cur, who) && !cur.players[who].todo.length; i++) {
    const now = evaluate(cur, who), b = best(cur, who, extras(cur, who), rng, c => potential(c, who));
    if (!b || b.score <= now + 0.05) break;
    const next = attempt(cur, who, b.move, rng); if (!next) break; cur = resolve(next, who, rng);
  }
  return evaluate(cur, who);
}

/** 电脑的下一步。真局面不会被改。 */
export function botMove(real: State, who: number, rng: Rng = noRng): Move | null {
  if (!waiting(real).includes(who)) return null;
  if (real.phase === "review") return { type: "READY" };
  if (isRival(real, who)) return { type: "SOLO" };
  const s = copy(real); s.log = []; s.guestDeck = shuffled(s.guestDeck, rng); s.staffDeck = shuffled(s.staffDeck, rng);
  const p = s.players[who];
  if (s.phase === "draft" && s.solo) return { type: "KEEP", cards: [...s.packs[who]].sort((a, b) => worth(b) - worth(a)).slice(0, 6) };
  if (s.phase === "draft") return { type: "DRAFT", card: [...s.packs[who]].sort((a, b) => worth(b) - worth(a))[0] };
  if (p.todo.length) return pickTodo(s, who, rng);
  if (s.phase === "auction" && s.solo) return { type: "HOTEL", hotel: s.entrances[rng(s.entrances.length)] };
  if (s.phase === "auction") {
    const limit = 2 + Math.floor((who * 7 + s.entrances.length * 3) % 3);
    if (!s.auction) return { type: "BID", hotel: s.entrances[rng(s.entrances.length)], bid: 0 };
    return s.auction.bid < Math.min(limit, p.money) ? { type: "BID", bid: s.auction.bid + 1 } : { type: "BID_PASS" };
  }
  if (s.phase === "rehearsal") return { type: "REHEARSAL", board: s.rehearsals[rng(s.rehearsals.length)] };
  // 先看有没有白赚的事
  const now = evaluate(s, who), ex = best(s, who, extras(s, who), rng, c => evaluate(resolve(c, who, rng), who));
  if (ex && ex.score > now + 0.6) return ex.move;
  if (s.turn.die) return ex && ex.score > now + 0.05 ? ex.move : { type: "END" };
  const trials: { move: Move; score: number }[] = [], add = (move: Move, base = s, bonus = 0) => { const c = attempt(base, who, move, rng); if (c) trials.push({ move, score: finishTurn(c, who, rng) + bonus }); };
  // 接客
  if (s.turn.guest < (p.entrance === "kaufman" ? 2 : 1) && p.cafe.length < tables(p)) {
    const g = best(s, who, s.queue.flatMap((x, slot) => x != null && guestCost(s, who, slot) <= p.money - (p.money > 2 ? 1 : 0) ? [{ type: "GUEST" as const, slot }] : []), rng, c => evaluate(c, who));
    if (g && g.score > now + 0.3) return g.move;
  }
  for (const v of [1, 2, 3, 4, 5, 6]) for (const color of [null, 0, 1, 2]) {
    if (!s.dice.some(d => d.v === v && (d.c ?? null) === color)) continue;
    const q = dieQuote(s, who, v, color); if (q.cost > p.money && canTakeAny(s, who)) continue;
    for (const as of v === 6 ? [1, 2, 3, 4, 5] : [v]) { add({ type: "DIE", v, color, as }); if (p.money > q.cost && as !== 3) add({ type: "DIE", v, color, as, boost: true }); }
  }
  if (canKey(s, who)) for (const as of [1, 2, 4]) add({ type: "KEY", item: wish(s, who, 1, FOOD)[0], as }, s, 1);
  trials.sort((a, b) => b.score - a.score);
  if (!trials.length) return canPass(s, who) ? { type: "PASS" } : null;
  // 收益太低就过，等重掷（骰子还多时才值得）
  if (canPass(s, who) && trials[0].score < now + W.pass && s.dice.length > 3) return { type: "PASS" };
  return trials[0].move;
}
const worth = (id: number) => { const c = staff(id); return (c.when === "round" ? 4 : c.when === "perm" ? 3 : c.when === "end" ? 2 : 1) - c.cost * 0.3; };

/** 离线托管或电脑想不出时的保底：一定给出一步合法操作。 */
export function safeMove(s: State, who: number, rng: Rng = noRng): Move | null {
  if (!waiting(s).includes(who)) return null;
  const p = s.players[who], list: Move[] = [];
  if (s.phase === "review") return { type: "READY" };
  if (isRival(s, who)) return { type: "SOLO" };
  if (s.phase === "draft" && s.solo) return { type: "KEEP", cards: s.packs[who].slice(0, 6) };
  if (s.phase === "draft") return { type: "DRAFT", card: s.packs[who][0] };
  if (p.todo.length) for (const t of p.todo) list.push(...choices(s, who, t));
  else if (s.phase === "auction") list.push(s.solo ? { type: "HOTEL", hotel: s.entrances[0] } : s.auction ? { type: "BID_PASS" } : { type: "BID", hotel: s.entrances[0], bid: 0 });
  else if (s.phase === "rehearsal") list.push({ type: "REHEARSAL", board: s.rehearsals[0] });
  else { list.push({ type: "END" }); for (const d of s.dice) for (const as of d.v === 6 ? [1, 2, 3, 4, 5] : [d.v]) list.push({ type: "DIE", v: d.v, color: d.c ?? null, as }); list.push({ type: "PASS" }); }
  return list.find(m => attempt(s, who, m, rng)) ?? null;
}
