/** 电脑对手和「还有几颗没露面」的推算。只吃玩家自己看得到的画面（WhatView），不碰真实手牌。 */
import type { Rng } from "./rules.ts";
import type { WhatMove, WhatView } from "./what.ts";

/** 每种法术还有几颗没露面：总数减去法术板上的、别人面前的和自己手里的秘密石 */
export function unseen(v: WhatView, seat: number): number[] {
  const left = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (const n of [...v.cast, ...v.removed]) left[n]!--;
  v.seats.forEach((p, i) => { if (i !== seat) for (const x of p.stones) if (x.n) left[x.n]!--; });
  for (const n of v.seats[seat]?.known ?? []) left[n]!--;
  return left;
}
/** 自己手里至少有一颗 n 的大致把握 */
export function chances(v: WhatView, seat: number): number[] {
  const left = unseen(v, seat), miss = Array<number>(9).fill(1);
  for (const x of v.seats[seat]?.stones ?? []) {
    const total = left.reduce((a, c, n) => a + (x.not.includes(n) ? 0 : c), 0); if (!total) continue;
    for (let n = 1; n <= 8; n++) if (!x.not.includes(n)) miss[n]! *= 1 - left[n]! / total;
  }
  return miss.map((m, n) => n && left[n]! > 0 ? 1 - m : 0);
}
export function whatBot(v: WhatView, seat: number, rng: Rng): WhatMove {
  const p = chances(v, seat), me = v.seats[seat]!, n = v.seats.length, room = 6 - me.hp, foes = v.seats.flatMap((x, i) => i !== seat && x.hp > 0 ? [i] : []);
  const next = (d: number) => { let i = seat; do i = (i + d + n) % n; while (v.seats[i]!.hp <= 0); return i; }, L = next(1), R = next(-1);
  const hit = (list: number[], d: number) => list.reduce((a, i) => a + Math.min(d, v.seats[i]!.hp) * .8 + (v.seats[i]!.hp <= d ? 4 : 0) + v.seats[i]!.score * .04, 0);
  const worth = (k: number) => k === 1 ? hit(foes, 2) : k === 2 ? hit(foes, 1) + Math.min(1, room) * .8 : k === 3 ? Math.min(2, room) * .9 : k === 4 ? (v.vault ? 1.3 : 0) : k === 5 ? hit([...new Set([L, R])], 1) : k === 6 ? hit([L], 1) : k === 7 ? hit([R], 1) : Math.min(1, room) * .8;
  // 手里石头越少，念光的机会越近
  const progress = [0, 5, 2.4, 1.3, .9, .7][me.stones.length] ?? .7;
  let best: { k: number; ev: number } | null = null;
  for (let k = 1; k <= 8; k++) {
    if (!v.opts.easy && v.chain !== null && k < v.chain || !p[k]) continue;
    const pain = k === 1 ? 2 : 1, cost = me.hp <= pain ? 6 : pain * (1 + room * .15);
    const ev = p[k]! * (worth(k) + progress + (8 - k) * .05) - (1 - p[k]!) * cost + rng(100) / 900;
    if (!best || ev > best.ev) best = { k, ev };
  }
  if (v.chain !== null && (!best || best.ev < .35)) return { type: "STOP" };
  return { type: "CAST", n: best?.k ?? 8 };
}
