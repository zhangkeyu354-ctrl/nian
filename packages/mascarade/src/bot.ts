import { GOAL, type Role } from "./data.ts";
import type { Move, View } from "./engine.ts";

/**
 * 电脑只看自己座位收到的 View，和真人知道的一样多。
 * 它脑子里放着几十种“面具可能在哪”的摆法，看到换面具、亮面具就跟着改。
 */
export type Mind = { step: number; real: boolean | null; ways: Role[][] };
type Rand = () => number;
const WAYS = 36;
export const newMind = (): Mind => ({ step: -1, real: null, ways: [] });
/** 把 pos 的面具改成 role，和原来放着它的位置对调，整副面具不会多也不会少 */
function force(way: Role[], pos: number, role: Role, rand: Rand) { if (way[pos] === role) return; const at = way.flatMap((r, i) => r === role ? [i] : []), j = at[Math.floor(rand() * at.length)]; if (j !== undefined) { way[j] = way[pos]; way[pos] = role; } }
export function observe(mind: Mind, v: View, me: number, rand: Rand): Mind {
  if (mind.step === v.step) return mind;
  const m: Mind = { step: v.step, real: null, ways: mind.ways.map(w => [...w]) }, seen = v.faces.flatMap((r, p) => r ? [[p, r] as const] : []);
  if (!m.ways.length) for (let i = 0; i < WAYS; i++) { const w = [...v.roles]; for (let k = w.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [w[k], w[j]] = [w[j], w[k]]; } m.ways.push(w); }
  if (v.phase === "swap" && v.fx?.k === "swap") { const { a, b, by } = v.fx, mine = v.who[by] === me; for (const w of m.ways) if (mine && mind.real !== null ? mind.real : rand() < .5) [w[a], w[b]] = [w[b], w[a]]; }
  // 两遍：先放好的可能被后面的挪走
  for (let k = 0; k < 2; k++) for (const w of m.ways) for (const [p, r] of seen) force(w, p, r, rand);
  // 自称没人质疑，多半有点把握
  if (v.phase === "claim" && v.claim && v.who[v.claim.by] !== me) for (const w of m.ways) if (rand() < .18) force(w, v.claim.by, v.claim.role, rand);
  return m;
}
export const odds = (m: Mind, pos: number, role: Role) => m.ways.length ? m.ways.filter(w => w[pos] === role).length / m.ways.length : 0;
/** 用这个能力大约赚多少 */
function worth(v: View, me: number, role: Role): number {
  const c = v.coins, mine = c[me], rest = c.filter((_, i) => i !== me), top = Math.max(...rest), near = (i: number) => Math.min(1, c[(me + i + v.n) % v.n]);
  let gain = 0, extra = 0;
  switch (role) {
    case "judge": gain = v.court; break; case "empress": case "patron": gain = 3; break; case "king": gain = 2; break; case "widow": gain = Math.max(0, 10 - mine); break;
    case "trickster": gain = 2; extra = .8; break; case "thief": gain = near(1) + near(-1); extra = .4; break; case "cheater": return mine >= 10 ? 25 : 0; case "sorceress": gain = Math.max(0, top - mine); extra = gain * .5; break;
    case "beggar": gain = rest.filter(x => x > mine).length * .8; break; case "fool": gain = 1; extra = .5; break; case "spy": return 1.2; case "princess": gain = 2; extra = .3; break;
    case "puppeteer": gain = 2; extra = .5; break; case "guru": gain = 2.2; break; case "peasant": gain = 1; extra = .3; break; case "gamer": gain = 1.4; break;
  }
  return gain + extra + (mine + gain >= GOAL ? 18 : 0);
}
/** 最近十来次自称里，这个角色被叫过几回：老叫同一个就该有人不信，也该换个花样 */
const stale = (v: View, role: Role) => v.log.filter(l => l.k === "claim").slice(-10).filter(l => l.role === role).length;
const best = <T>(list: T[], score: (x: T) => number) => list.reduce((a, b) => score(b) > score(a) ? b : a);

export function botMove(v: View, player: number, mind: Mind, rand: Rand): Move | null {
  if (!v.waiting.includes(player)) return null;
  const me = v.who.indexOf(player), roles = [...new Set(v.roles)], rest = Array.from({ length: v.n }, (_, i) => i).filter(i => i !== me), rich = [...rest].sort((a, b) => v.coins[b] - v.coins[a] || rand() - .5), noise = (n: number) => (rand() - .5) * n;
  switch (v.phase) {
    case "memo": return { type: "READY" };
    case "look": return { type: "DONE" };
    case "act": {
      const want = best(roles, r => worth(v, me, r) + noise(1)), spots = [...rest, ...v.roles.map((_, i) => i).filter(i => i >= v.n)];
      const swap = (): Move => { const at = best(spots, p => odds(mind, p, want) + noise(.5)); return { type: "SWAP", at, real: rand() < .35 + .6 * Math.max(0, odds(mind, at, want) - odds(mind, me, want)) + .15 }; };
      if (v.count < 4) return swap();
      const sure = Math.max(...roles.map(r => odds(mind, me, r))), look = (1 - sure) * 3.1 + noise(.7), move = .55 + noise(.7);
      let top = -9, role = roles[0];
      if (!v.barred.includes(player)) for (const r of roles) {
        const p = odds(mind, me, r), doubt = Math.min(.85, .12 + .7 * Math.max(...rest.map(q => odds(mind, q, r)))), risk = v.coins[me] <= 1 ? 6 : 1;
        const score = worth(v, me, r) * .9 ** stale(v, r) * (p + (1 - p) * (1 - doubt)) - (1 - p) * doubt * risk * 1.3 + noise(1); if (score > top) { top = score; role = r; }
      }
      if (top >= look && top >= move) return { type: "CLAIM", role };
      return look > move ? { type: "LOOK" } : swap();
    }
    case "poll": {
      const { role, by } = v.claim!, p = odds(mind, me, role), his = odds(mind, by, role), danger = worth(v, by, role) >= 15, risk = v.coins[me] <= 1 ? 8 : 1.15;
      const score = p * worth(v, me, role) - (1 - p) * risk + (danger ? 4 * (1 - his) : .35 * (1 - his)) + .14 * stale(v, role) * (1 - his) + noise(.7);
      return { type: "SAY", deny: score > 0 };
    }
    case "pick": {
      const p = v.pick!, from = (list: number[]) => list.filter(x => p.from.includes(x)), order = from(rich);
      if (p.role === "sorceress" && v.coins[order[0]] <= v.coins[me]) return { type: "SKIP" };
      const at = p.role === "fool" ? [...order].sort(() => rand() - .5).slice(0, 2) : p.role === "guru" ? [best(order, x => -Math.max(...roles.map(r => odds(mind, x, r))) + noise(.4))] : order.slice(0, p.count);
      return { type: "PICK", at, ...(p.real ? { real: rand() < .5 } : {}), ...(p.hide ? { hide: 1 + Math.floor(rand() * 3) } : {}) };
    }
    case "peek": { const a = v.faces[me], b = v.fx?.k === "peek" ? v.faces[v.fx.at] : null; return { type: "PEEK", real: !!a && !!b && worth(v, me, b) + noise(.6) > worth(v, me, a) }; }
    case "guess": return v.guess!.role === "guru" ? { type: "GUESS", role: best(roles, r => odds(mind, me, r) + rand() * .02) } : { type: "GUESS", n: 1 + Math.floor(rand() * 3) };
    default: return null;
  }
}
/** 记住自己刚才是真换还是假换 */
export const remember = (m: Mind, move: Move): Mind => move.type === "SWAP" || move.type === "PEEK" ? { ...m, real: move.real } : move.type === "PICK" && typeof move.real === "boolean" ? { ...m, real: move.real } : m;
