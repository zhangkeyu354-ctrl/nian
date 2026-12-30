import { expect, it } from "vitest";
import { safe, think } from "../src/bot.ts";
import { apply, DEFAULT, setup, viewFor } from "../src/engine.ts";
const rng = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 0x7fffffff * n) % n; };
it("电脑能打完整局，而且明显赢过乱打的", () => {
  let won = 0, slow = 0; const N = 24; for (let g = 0; g < N; g++) { const r = rng(g * 91 + 5), s = setup(DEFAULT, r); let k = 0;
    while (s.win === null) { expect(++k).toBeLessThan(500); const a = s.ask!, w = a.who; if (w === g % 2) { const t = performance.now(); apply(s, w, think(s, w, r)!, r); slow = Math.max(slow, performance.now() - t); } else if (a.k === "act") { const v = viewFor(s, w), o = [...v.hand!.map(c => ({ type: "PLAY" as const, c })), ...v.can.map(c => ({ type: "ATTACK" as const, c }))]; apply(s, w, o[r(o.length)], r); } else apply(s, w, r(2) ? safe(s, w)! : { type: "PICK", cs: a.list.slice(0, a.max) }, r); }
    if (s.win === g % 2) won++; }
  expect(won).toBeGreaterThanOrEqual(N * .8); expect(slow).toBeLessThan(400);
});
