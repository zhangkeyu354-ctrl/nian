/** 续作的电脑对手和「我可能是谁」的推算，只用本人看得到的画面。 */
import type { Rng } from "./rules.ts";
import { COPIES, ROLES, type WhoMove, type WhoView } from "./who.ts";

/** 每种身份还有几张没露面（自己这张就在里面） */
export function whoUnseen(v: WhoView, seat: number): number[] {
  const left = [0, ...ROLES.map(n => COPIES[n]!)];
  for (const n of v.shown) left[n]!--;
  v.seats.forEach((p, i) => { if (i !== seat && p.card) left[p.card]!--; });
  return left;
}
export function whoBot(v: WhoView, seat: number, rng: Rng): WhoMove {
  const left = whoUnseen(v, seat), total = left.reduce((a, b) => a + b, 0) || 1, p = left.map(c => c / total), me = v.seats[seat]!;
  const foes = v.seats.flatMap((x, i) => i !== seat && x.hp > 0 ? [i] : []), need = 7 - me.gems, stone = (n: number) => n >= need ? 9 : n * 1.8;
  const pain = (d: number) => d >= me.hp ? 5 : d * (1 + (5 - me.hp) * .15);
  const sting = (i: number, d: number) => Math.min(d, v.seats[i]!.hp) * .55 + (d >= v.seats[i]!.hp ? foes.length === 1 ? stone(3) : 1.6 : 0) + v.seats[i]!.gems * .03 * d;
  const gain = (n: number) => n === 1 ? .3 : n === 2 ? stone(1) : n === 3 ? foes.reduce((a, i) => a + sting(i, 1), 0) + (me.hp < 5 ? .7 : 0) : n === 4 ? foes.reduce((a, i) => a + sting(i, 2), 0) : n === 5 ? stone(2) : stone(3);
  const look = ROLES.map(n => ({ n, ev: p[n]! ? p[n]! * gain(n) - (1 - p[n]!) * pain(1) + rng(100) / 700 : -99 })).sort((a, b) => b.ev - a.ev)[0]!;
  const fight = (i: number) => { const c = v.seats[i]!.card!; return ROLES.reduce((a, n) => a + p[n]! * (n === 1 && c === 6 || n === 2 && c === 5 ? stone(1) + sting(i, 5) : c === 1 && n === 6 || c === 2 && n === 5 ? -pain(5) - 1 : n === c ? sting(i, 1) - pain(1) : n > c ? sting(i, n - c) : -pain(c - n)), 0); };
  if (v.dare?.refused) return { type: "GUESS", n: look.n };
  if (v.dare) return fight(v.turn) > look.ev ? { type: "ACCEPT" } : { type: "REFUSE" };
  const duel = foes.map(i => ({ i, ev: fight(i) + rng(100) / 700 })).sort((a, b) => b.ev - a.ev)[0]!;
  return duel.ev > look.ev ? { type: "DUEL", to: duel.i } : { type: "GUESS", n: look.n };
}
