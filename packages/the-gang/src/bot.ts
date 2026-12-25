import { best, catOf, isJoker, JACK, muscle, rankOf, score, suitOf, type Card } from "./poker.ts";
import { stacksOf, toolSwap, type Chip, type Move, type Rng, type State, type View } from "./engine.ts";

type Pool = Card[];
/** 从这个座位看，还有哪些牌没露面 */
function unseen(v: View): Pool {
  const seen = new Set<Card>([...(v.hand ?? []), ...v.board.flat(), ...v.open.flat(2), ...v.edge.flat(2), ...v.peeks.map(p => p.card), ...v.night.map(p => p.card), ...v.memo.flatMap(m => m.how === "redraw" ? m.cards : [])]); for (const h of v.hands) if (h) for (const c of h) seen.add(c); return Array.from({ length: 52 }, (_, i) => i).filter(c => !seen.has(c));
}
const known = (v: View, seat: number) => [...v.peeks.filter(p => p.from === seat), ...v.night.filter(p => p.seat === seat)].map(p => p.card).filter((c, i, a) => a.indexOf(c) === i);
/** 前几轮桌上看得到的牌，用来体会别人那时候为什么拿这枚筹码 */
function was(v: View, r: number): Pick<View, "opts" | "n" | "board" | "open" | "edge"> {
  const f = v.opts.flow, cut = <T,>(x: T[], k: number) => x.slice(0, k); return { opts: v.opts, n: v.n, board: f === "vote" ? v.board : cut(v.board, [0, 0, 3, 4, 5][r]), open: v.open.map(x => cut(x, r)), edge: v.edge.map(x => cut(x, Math.max(0, r - 1))) };
}
const full = (v: View) => v.opts.flow === "stud" ? 4 : v.opts.flow === "banana" ? 3 : 5;
export interface Read { /** 大概排第几，0 是最弱，n−1 是最强 */ rank: number; /** 自己最后是最强一手时，各点数、各牌型出现的多少；给猜牌用 */ topRanks?: number[]; topCats?: number[] }
/** 抽很多种可能的牌面，看自己平均排第几。别人前面几轮拿的筹码越说得通，这种可能越算数。 */
export function read(v: View, seat: number, rng: Rng, times = 160, about = -1): Read {
  const omaha = v.opts.flow === "omaha", pool = unseen(v), n = v.n, M = omaha ? Math.min(times, 60) : times, others = Array.from({ length: n }, (_, i) => i).filter(i => i !== seat), know = Array.from({ length: n }, (_, i) => known(v, i)), prev = [3, 2, 1].filter(r => (r < v.round || r <= v.round && v.step !== "chips") && v.chips[r]?.some(c => c.hold !== null)), last = v.step === "guess" ? 4 : prev[0], old = last ? was(v, last) : null, starOf = (i: number) => v.chips[last!]?.find(c => c.hold === i)?.star ?? -1, stars = last ? Array.from({ length: n }, (_, i) => starOf(i)) : [];
  let sum = 0, all = 0; const ranks = Array(15).fill(0) as number[], cats = Array(11).fill(0) as number[];
  for (let t = 0; t < M; t++) {
    const d = pool.slice(), pull = () => { const i = rng(d.length), c = d[i]; d[i] = d[d.length - 1]; d.pop(); return c; }, hands = Array.from({ length: n }, (_, i) => { if (v.hands[i]) return v.hands[i]!; if (i === seat) return v.hand!; const h = know[i].slice(0, v.counts[i]); for (const c of h) { const at = d.indexOf(c); if (at >= 0) d.splice(at, 1); } while (h.length < v.counts[i]) h.push(pull()); return h; });
    if (v.muscle === null && v.opts.flow === "dealer1" && v.dealer !== null) for (const h of [hands[v.dealer]]) if (h.length > v.counts[(v.dealer + 1) % n]) h.length = v.counts[(v.dealer + 1) % n];
    const need = full(v), w = { opts: v.opts, n, board: v.board.slice(), open: v.open.map(x => x.slice()), edge: v.edge.map(x => x.slice()) };
    if (v.opts.flow === "stud") for (const x of w.open) while (x.length < need) x.push([pull()]); else if (v.opts.flow === "banana") for (const x of w.edge) while (x.length < need) x.push([pull()]); else while (w.board.length < need) w.board.push([pull()]);
    const key = (x: typeof w, i: number) => { const k = best(hands[i], stacksOf(x, i), omaha).key; return v.muscle === i ? muscle(k) : k; }, keys = hands.map((_, i) => key(w, i)); let weight = 1;
    if (old) { const ks = hands.map((_, i) => key(old as typeof w, i)); let gap = 0, m = 0; for (const i of others) { if (stars[i] < 0) continue; let r = 0; for (let j = 0; j < n; j++) if (j !== i) r += ks[j] < ks[i] ? 1 : ks[j] === ks[i] ? .5 : 0; const want = v.chips[last!].filter(c => c.star < stars[i]).length; gap += Math.abs(r - want); m++; } if (m) weight = Math.exp(-gap * .4); }
    // 最后一轮：桌上现在谁拿着哪枚红筹码，也是线索
    if (v.round === 4 && v.step === "chips") { let gap = 0; for (const i of others) { const c = v.chips[4].find(c => c.hold === i); if (!c) continue; let r = 0; for (let j = 0; j < n; j++) if (j !== i) r += keys[j] < keys[i] ? 1 : keys[j] === keys[i] ? .5 : 0; gap += Math.abs(r - v.chips[4].filter(x => x.star < c.star).length); } weight *= Math.exp(-gap); }
    let r = 0; for (const i of others) r += keys[i] < keys[seat] ? 1 : keys[i] === keys[seat] ? .5 : 0; sum += r * weight; all += weight;
    if (about >= 0) { cats[catOf(keys[about])] += weight; for (const x of new Set(hands[about].map(rankOf))) ranks[x] += weight; }
  }
  return { rank: all ? sum / all : 0, ...(about >= 0 ? { topRanks: ranks, topCats: cats } : {}) };
}
/** 想拿第几小的筹码。把 n 枚按星数排好，rank 就是下标 */
export const spotOf = (list: Chip[], id: number) => list[id].star === 0 ? list.filter(c => c.star === 0).length / 2 - .5 : list.findIndex(c => c.star === list[id].star);
/** 拿哪枚。fights 是这一轮已经换过几次，换多了就让一让，免得来回抢 */
export function chipMove(v: View, seat: number, rank: number, fights: number, human: (i: number) => boolean): Move | null {
  const list = v.chips[v.round], mine = list.findIndex(c => c.hold === seat), cost = (id: number) => Math.abs(spotOf(list, id) - rank); if (mine >= 0 && list[mine].dark) return null;
  const free = list.flatMap((c, id) => c.hold === null ? [id] : []).sort((a, b) => cost(a) - cost(b))[0], held = list.flatMap((c, id) => c.hold !== null && c.hold !== seat && !c.dark ? [id] : []).sort((a, b) => cost(a) - cost(b))[0], now = mine >= 0 ? cost(mine) : free === undefined ? 99 : cost(free);
  // 从别人手里拿：越觉得这枚该是自己的，越肯多抢几次；真人手里的多让着点
  if (held !== undefined) { const gain = now - cost(held), need = (v.round === 4 ? .25 : .8) + fights * (v.round === 4 ? .15 : .5) + (human(list[held].hold!) ? .2 + (v.round === 4 ? fights * .25 : 0) : 0); if (gain > need && fights < (v.round === 4 ? human(list[held].hold!) ? 3 : 6 : 2)) return { type: "TAKE", round: v.round, id: held, from: list[held].hold }; }
  if (free !== undefined && (mine < 0 || fights < 8 && cost(free) < now - .3)) return { type: "TAKE", round: v.round, id: free, from: null }; return null;
}
/** 该不该拿退出筹码：排在中间、最说不准的人先走 */
export function exitMove(v: View, seat: number, rank: number, sure: number): Move | null {
  if (v.round !== 4 || !v.exits.length || v.exits.some(c => c.hold === seat)) return null; const id = v.exits.findIndex(c => c.hold === null); if (id < 0) return null;
  const chip = v.chips[4].findIndex(c => c.hold === seat); if (chip < 0) return null; return Math.abs(spotOf(v.chips[4], chip) - rank) + (1 - sure) > .55 ? { type: "EXIT", id, from: null } : null;
}
const low = (h: Card[]) => [...h].filter(c => c !== JACK).sort((a, b) => rankOf(a) - rankOf(b));
/** 留哪些牌最好：扔掉哪张以后剩下的最强 */
function worst(v: View, seat: number, hand: Card[], ok: (c: Card) => boolean = () => true) {
  const st = stacksOf(v, seat), value = (h: Card[]) => best(h, st, v.opts.flow === "omaha").key + h.reduce((a, c) => a + rankOf(c) * 3, 0) + (h.length > 1 && suitOf(h[0]) === suitOf(h[1]) ? 8 : 0); return hand.filter(ok).map(c => ({ c, k: value(hand.filter(x => x !== c)) })).sort((a, b) => b.k - a.k)[0].c;
}
/** 除了筹码以外要电脑决定的事。没有就返回 null */
export function chore(v: View, seat: number, rng: Rng, human: (i: number) => boolean): Move | null {
  if (!v.waiting.includes(seat)) return null; const hand = v.hand!;
  if (v.step === "joker") { const good = v.joker!.filter(c => !isJoker(c)); return { type: "JOKER", card: good.sort((a, b) => score([...hand, b, ...v.board.map(x => x[0])]) - score([...hand, a, ...v.board.map(x => x[0])]))[0] }; }
  if (v.plan) return { type: "AGREE" };
  if (v.task) return { type: "CARD", card: v.task.k === "show" ? low(hand)[low(hand).length - 1] ?? hand[0] : worst(v, seat, hand, c => v.task!.id !== 7 || c !== JACK) };
  switch (v.step) {
    case "pass": return { type: "PICK", v: rng(2) ? low(hand)[0] : hand[rng(hand.length)] };
    case "mix": case "over": return { type: "READY" };
    case "vote": { // 换掉对自己最没用的一张
      const k = v.board.map((_, i) => best(hand, v.board.filter((_, j) => j !== i)).key); return { type: "PICK", v: k.indexOf(Math.max(...k)) };
    }
    case "deal": { const d = v.deal!, from = d.cards!; if (!d.own) { const c = [...from].sort(() => rng(3) - 1); return { type: "DEAL", cards: c.slice(0, d.need) }; }
      const pairs = from.flatMap((a, i) => from.slice(i + 1).map(b => [a, b])).map(p => ({ p, k: score([...p, ...from.filter(c => !p.includes(c)), ...v.board.map(x => x[0])]) - score([...from.filter(c => !p.includes(c)), ...v.board.map(x => x[0])]) + rankOf(p[0]) + rankOf(p[1]) })).sort((a, b) => b.k - a.k)[0].p; const rest = from.filter(c => !pairs.includes(c)); return { type: "DEAL", cards: rest.slice(0, d.need) }; }
    case "last": { const t = v.tool, danger = v.alarms >= v.max - 1; if (t && !v.spent[seat]) { if (t === "jam" && danger) return { type: "TOOL", id: "jam" }; if (t === "bar" && !danger && v.need - v.wins >= 2 && read(v, seat, rng, 60).rank > v.n - 1.6) return { type: "TOOL", id: "bar" }; } return { type: "KEEP" }; }
    case "tool": return reveal(v, seat);
    case "guess": {
      // 有真人在猜就跟着多数人；全是电脑就自己算
      const seen = v.votes.map((x, i) => [x, i] as const).filter(([x, i]) => x !== null && human(i)).map(([x]) => x!); if (seen.length) { const c = seen.sort((a, b) => seen.filter(x => x === b).length - seen.filter(x => x === a).length)[0]; return { type: "PICK", v: c }; } return null;
    }
  }
  return null;
}
/** 电脑自己猜最强的人：所有电脑算法一样，用固定的抽法，答案才会一致 */
export function guess(v: View): number {
  let x = v.heist * 7919 + v.seq; const rng: Rng = n => { x = (x * 1103515245 + 12345) & 0x7fffffff; return (x >> 8) % n; }, seat = v.order[0] ?? 0, open = { ...v, hand: v.hands[seat] ?? v.hand, me: seat, peeks: [], memo: [] }, r = read(open, seat, rng, 400, v.top!), list = v.ask === "rank" ? r.topRanks! : r.topCats!; return list.indexOf(Math.max(...list));
}
/** 轮到自己亮牌：比前面的人小，就看工具能不能救 */
function reveal(v: View, seat: number): Move {
  const hand = v.hand!, me = v.me, star = v.chips[4].find(c => c.hold === seat)?.star ?? 0, floor = Math.max(0, ...v.order.slice(0, v.shown).filter(i => (v.chips[4].find(c => c.hold === i)?.star ?? 0) < star).map(i => v.keys[i] ?? 0)), st = stacksOf(v, me), omaha = v.opts.flow === "omaha", value = (h: Card[]) => { const k = best(h, st, omaha).key; return v.muscle === seat ? muscle(k) : k; }; if (value(hand) >= floor) return { type: "KEEP" };
  const s = { ...v, tools: [], hands: v.hands.map((h, i) => i === seat ? hand : h ?? []) } as unknown as State, tries: Move[] = v.tool === "pick" ? hand.flatMap(c => ([1, -1] as const).map(d => ({ type: "TOOL" as const, id: "pick" as const, cards: [c], d }))) : [0, 1, 2, 3].flatMap(suit => [...hand.map(c => [c]), ...hand.flatMap((a, i) => hand.slice(i + 1).map(b => [a, b]))].map(cards => ({ type: "TOOL" as const, id: "smoke" as const, cards, suit })));
  const good = tries.flatMap(m => { const w = toolSwap(s, seat, m as Extract<Move, { type: "TOOL" }>); if (typeof w === "string") return []; const k = value(hand.map(c => w.find(x => x[0] === c)?.[1] ?? c)); return k >= floor ? [{ m, k }] : []; }).sort((a, b) => a.k - b.k)[0]; return good?.m ?? { type: "KEEP" };
}
