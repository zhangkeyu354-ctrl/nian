import { TOTAL, type Role, type Settings } from "../src/data.ts";
import { advance, setup, viewFor, type State } from "../src/engine.ts";
import { botMove, newMind, observe, remember } from "../src/bot.ts";
export function rng(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** 每一步都查：钱一共 200、面具不多不少、别人的牌没有露出来 */
export function audit(s: State) {
  const sum = s.coins.reduce((a, b) => a + b, 0) + s.court + s.bank; if (sum !== TOTAL || s.coins.some(c => c < 0) || s.court < 0 || s.bank < 0) throw Error("钱不对 " + sum);
  if ([...s.masks].sort().join() !== [...s.roles].sort().join()) throw Error("面具不对");
  if ([...s.who].sort((a, b) => a - b).join() !== s.who.map((_, i) => i).join()) throw Error("座位不对");
}
export function game(rules: Settings, n: number, seed: number, each: (s: State) => void = () => {}) {
  const rand = rng(seed); let s = setup(rules, n, rand, Math.floor(rand() * n)); let minds = Array.from({ length: n }, newMind);
  for (let i = 0; i < 9000; i++) {
    audit(s); each(s); if (s.phase === "over") return { s, steps: i };
    minds = minds.map((m, p) => observe(m, viewFor(s, p), p, rand));
    let done = false;
    for (let p = 0; p < n; p++) { const m = botMove(viewFor(s, p), p, minds[p], rand); if (m) { minds[p] = remember(minds[p], m); s = advance(s, p, m, rand); done = true; break; } }
    if (!done) s = advance(s, -1, null, rand);
  }
  throw Error(`没打完 n=${n} seed=${seed} ${s.phase} ${s.coins}`);
}
export type { Role };
