import { beats, plays, power, rank, suit, weigh, type Play } from "./cards.ts";
import { giveable, teamOf, type Move, type Rng, type State } from "./engine.ts";
import { neat, worth } from "./sort.ts";
/** 到点没动：能不要就不要，领出就出最小的一手 */
export function safe(s: State, p: number): Move | null {
  if (s.phase === "score") return { type: "NEXT" }; if (s.phase === "gift") return { type: "GIVE", card: giveback(s, p) }; if (s.phase !== "play") return null; if (s.last) return { type: "PASS" };
  const low = [...s.hands[p]].sort((a, b) => weigh(a, s.level) - weigh(b, s.level)); return { type: "PLAY", cards: [low[0]] };
}
/** 还牌：拆了最不心疼的一张 */
function giveback(s: State, p: number) {
  const hand = s.hands[p], can = giveable(hand, s.level), kinds = can.filter((c, i) => can.findIndex(x => x % 54 === c % 54) === i), mate = s.gifts.find(g => g.to === p && g.back === null)!.from, ours = teamOf(s, mate) === teamOf(s, p);
  // 还给对手时尽量不送 10 和 5（好凑顺子），还给搭档就反过来
  return kinds.map(c => ({ c, v: neat(hand.filter(x => x !== c), s.level, s.decks).cost + (rank(c) === 10 || rank(c) === 5 ? ours ? -.12 : .12 : 0) + rank(c) * (ours ? -.01 : .01) })).sort((a, b) => a.v - b.v)[0].c;
}
/** 只用自己的手牌和桌面上看得见的：谁剩几张（十张以内才报）、出过什么 */
export function think(s: State, p: number, rng: Rng): Move | null {
  if (s.phase !== "play") return safe(s, p); const hand = s.hands[p], lv = s.level, d = s.decks, team = teamOf(s, p), left = s.hands.map(h => h.length > 10 ? 27 : h.length), foes = s.ring.filter(q => teamOf(s, q) !== team && left[q]), mates = s.ring.filter(q => q !== p && teamOf(s, q) === team && left[q]);
  const danger = Math.min(27, ...foes.map(q => left[q])), base = neat(hand, lv, d), go = (x: Play): Move => ({ type: "PLAY", cards: x.cards, pick: undefined });
  const can = plays(hand, lv, s.last?.play ?? null, d), end = can.filter(x => x.cards.length === hand.length); if (end.length) return go(end[0]);
  /** 这手牌出去，敌人压得住的可能有多大（粗估） */
  const safeness = (x: Play) => power(x, d) ? .9 : x.k === "one" ? x.key === 17 ? .8 : x.key / 26 : x.k === "two" ? x.key > 15 ? .85 : x.key / 21 : .35 + x.key / 30;
  if (!s.last) {
    const mate = mates.length ? Math.min(...mates.map(q => left[q])) : 27, sets = [...base.sets], soft = sets.filter(x => !power(x, d));
    // 只剩两三手：先出压得住的，最后一手留最弱的
    if (sets.length <= 2) return go([...sets].sort((a, b) => safeness(b) - safeness(a) || b.cards.length - a.cards.length)[0]);
    const pool = soft.length ? soft : sets;
    const score = (x: Play) => { let v = 1.5 - safeness(x) * 1.6 + x.cards.length * .13; const big = x.key >= 14 ? .5 : 0; v -= big; if (danger === x.cards.length && x.cards.length <= 6) v -= danger === 1 ? 3 - x.key / 6 : 1.6 - x.key / 12; if (danger <= 3 && x.cards.length > danger) v += .8; if (mate <= 2 && mate === x.cards.length && x.key < 11 && danger > mate) v += 1.6; if (power(x, d)) v -= 1; return v + rng(100) / 900; };
    return go([...pool].sort((a, b) => score(b) - score(a))[0]);
  }
  const by = s.last.by, ours = teamOf(s, by) === team, t = s.last.play; if (!can.length) return { type: "PASS" };
  // 同一手牌换个花色也许更好：单张和对子多试几种
  const more = can.flatMap(x => { if (x.k !== "one" && x.k !== "two" || x.key > 15) return [x]; const same = hand.filter(c => weigh(c, lv) === x.key), kinds = same.filter((c, i) => same.findIndex(y => suit(y) === suit(c)) === i); if (kinds.length < 2) return [x]; if (x.k === "one") return kinds.map(c => ({ ...x, cards: [c], face: [c % 54] })); return kinds.slice(0, 3).map(c => { const o = same.find(y => y !== c && !kinds.slice(0, kinds.indexOf(c)).includes(y)) ?? same.find(y => y !== c)!; return { ...x, cards: [c, o], face: [c % 54, o % 54] }; }); });
  const list = more.map(x => { const a = neat(hand.filter(c => !x.cards.includes(c)), lv, d); return { x, sets: a.sets.length, delta: a.cost - base.cost, boom: power(x, d) > 0 }; });
  if (ours) { // 搭档占着：只在顺手垫小牌、或者自己快走完时才接
    const near = foes.length && danger <= 2 && t.cards.length <= 2 && t.key < 14, soft = list.filter(q => !q.boom && beats(q.x, t, d)).sort((a, b) => a.delta - b.delta)[0];
    if (soft && (soft.sets <= 1 || near && soft.x.key >= 14 || soft.delta < -.6 && t.key < 10 && soft.x.key < 13 && left[by] > 6)) return go(soft.x); return { type: "PASS" };
  }
  const tol = danger <= 2 ? 2.2 : danger <= 5 ? 1.35 : danger <= 10 ? .55 : .12, foe = left[by];
  const pick = list.map(q => { let v = q.delta + (q.boom ? .25 : 0) + (q.x.k === "one" || q.x.k === "two" ? q.x.key * .012 : 0); if (q.sets <= 2) v -= 1.2; else if (q.sets <= 3) v -= .5; if (foe <= 6 && !q.boom && q.x.key >= 14) v -= .3; if (foe > 15 && q.boom && q.sets > 5) v += .6; return { ...q, v }; }).sort((a, b) => a.v - b.v)[0];
  return pick.v <= tol ? go(pick.x) : { type: "PASS" };
}
export { worth };
