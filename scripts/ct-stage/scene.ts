// 录屏用的收官局面：电脑先打一阵子，挑一局轮到 0 号时差几步就赢的，手牌换成刚好够演完：骑士、强盗、掷骰、换牌、升城市、最长路、获胜
import { think, answer } from "../../packages/catan/src/bot.ts";
import { apply, open, longest, roadSpots, setup, sum, waiting, zero, type Five, type State } from "../../packages/catan/src/engine.ts";
export function finale(n = 4): State {
  for (let seed = 1; seed < 20000; seed++) {
    let k = seed; const r = (m: number) => { k = Math.imul(k ^ k >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((k ^ k >>> 13) >>> 0) % m; }, s = setup(n, { random: true, goal: 10 }, r);
    for (let i = 0; i < 900 && s.win === null; i++) {
      if (s.phase === "roll" && s.turn === 0 && s.round >= 9 && s.longest === null && s.len[0] === 4 && open({ ...s, army: null }, 0) === 5 && s.builds.some(b => b.by === 0 && !b.city) && s.builds.some(b => b.by === 0 && b.city) && s.builds.length >= 11 && roadSpots({ ...s, phase: "main" }, 0).some(e => longest({ ...s, roads: { ...s.roads, [e]: 0 } }, 0).length === 5)) {
        s.army = null; s.players.forEach((p, i) => { p.knights = i ? Math.min(p.knights, 2) : 2; p.dev = i ? [] : [{ k: "knight", t: -1 }]; p.res = (i === 0 ? [1, 1, 2, 2, 3] : i === n - 1 ? zero() : i === 1 ? [2, 1, 0, 1, 0] : [1, 2, 0, 0, 1]) as Five; }); s.bank = s.bank.map((_, x) => 19 - sum(s.players.map(p => p.res[x]))) as Five;
        s.turn = n - 1; s.phase = "main"; s.free = 0; s.offer = null; s.news = []; return s;
      }
      if (s.offer) for (let p = 0; p < n; p++) if (p !== s.offer?.by && s.offer?.ans[p] === null) apply(s, p, answer(s, p)!, r); const p = waiting(s)[0]; apply(s, p, think(s, p, r)!, r);
    }
  }
  throw new Error("没挑到合适的局面");
}
