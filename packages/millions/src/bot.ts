import { ORDER, type Role } from "./data.ts";
import { targetOf, type Move, type View } from "./engine.ts";

/** 电脑只看自己座位收到的 View，和真人知道的一样多。mind 是它这一轮的脾气和已经开过几次口。 */
export type Mind = { round: number; /** 0 好说话，1 死撑 */ nerve: number; turns: number; lied: boolean; /** 每份上次出的价 */ raised: Record<number, number> };
type Rand = () => number;
export const newMind = (round = -1, rand: Rand = () => .5): Mind => ({ round, nerve: rand(), turns: 0, lied: false, raised: {} });
export const observe = (m: Mind, v: View, rand: Rand): Mind => m.round === v.round ? m : newMind(v.round, rand);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const best = <T>(a: T[], f: (x: T) => number) => a.reduce((x, y) => f(y) > f(x) ? y : x);

/** 这个身份唯一留下来，大约能进账多少 */
function worth(v: View, role: Role): number {
  const e = v.rules.edition, t = targetOf(e, v.target), kinds = Math.max(2, new Set(v.line).size || v.roles.length), bonus = t.bonus[role] ?? 0;
  if (e === "old") { const share = (t.face + 1) / (kinds - .5); return share + bonus + { driver: kinds - 2, crook: v.line.includes("brute") ? 1.6 : .4, brute: .4, mastermind: 1, snitch: .6 }[role as "driver"]; }
  const pool = v.phase === "choose" ? t.face + 2 * v.slots.length : v.pool, share = (pool + bonus) / Math.max(1.8, kinds - .8);
  return share - t.ante + ({ acrobat: 5, brute: 2, driver: kinds - 1, mentalist: 1.8, tech: 1, brain: t.face / kinds } as Partial<Record<Role, number>>)[role]!;
}
/** 我留到最后没有撞上别人的把握 */
export function alone(v: View, me: number, slot: number): number {
  const role = v.slots[slot].role!, faces = v.line.filter(r => r === role).length, all = v.slots.length, others = v.slots.map((x, i) => ({ x, i })).filter(({ x, i }) => i !== slot && x.who !== me);
  // 翻开 all-1 张，盖着一张。翻开里有几张是我的身份，减去我自己那张（我那张有 1/all 的可能正盖着）
  const rivals = Math.max(0, faces - (faces ? (all - 1) / all : 0)) + 1 / all / v.roles.length, hint = ({ x }: { x: View["slots"][number] }) => x.role === role ? 6 : x.role ? 0 : x.said === role ? 2.2 : x.said ? .7 : 1, total = sum(others.map(hint)) || 1;
  const left = others.filter(o => o.x.fate === "in").reduce((a, o) => a + hint(o) / total * rivals, 0); return Math.max(0, Math.min(1, Math.exp(-left * 1.5)));
}
export function botMove(v: View, me: number, mind: Mind, rand: Rand): Move | null {
  if (!v.waiting.includes(me)) return null;
  const mine = v.slots.flatMap((x, i) => x.who === me ? [i] : []), here = mine.filter(i => v.slots[i].fate === "in"), e = v.rules.edition, noise = (n: number) => (rand() - .5) * n;
  switch (v.phase) {
    case "choose": { const k = v.n === 3 ? 2 : 1, list = [...v.can].map(r => ({ r, s: Math.sqrt(Math.max(.5, worth(v, r))) + noise(2.4) })).sort((a, b) => b.s - a.s); return { type: "CHOOSE", roles: list.slice(0, k).map(x => x.r) }; }
    case "say": { const i = mine.find(x => v.slots[x].said === null); if (i === undefined) return { type: "SAID" }; return { type: "SAY", slot: i, role: rand() < .22 + mind.nerve * .3 ? v.roles[Math.floor(rand() * v.roles.length)] : v.slots[i].role }; }
    case "vote": return { type: "BALLOT", yes: v.ready[me] || here.length === 0 || mind.turns > 3 };
    case "talk": {
      if (!here.length) return null;
      // 先看有没有值得收的钱
      for (const i of here) {
        const x = v.slots[i], p = alone(v, me, i), stay = p * worth(v, x.role!) - (1 - p) * (e === "old" && x.role === "brute" ? 0 : x.ante), floor = Math.max(2, Math.round(stay * (.8 + mind.nerve * .4) + worth(v, x.role!) * .45 * mind.nerve + 1)), got = sum(x.bids);
        if (got >= floor) return { type: "TAKE", slot: i, n: got };
      }
      if (v.ready[me]) return null;
      const i = best(here, x => -alone(v, me, x)), x = v.slots[i], p = alone(v, me, i), gain = worth(v, x.role!), turns = mind.turns;
      if (turns >= 5 + Math.floor(mind.nerve * 3)) return p < .3 && mind.nerve < .4 ? { type: "QUIT", slot: i } : { type: "READY", on: true };
      if (e === "old" && v.threats[me] && turns < 2 && p < .7) { const at = v.slots.flatMap((y, j) => y.who !== me && y.fate === "in" && !v.peeked.includes(j) ? [j] : []); if (at.length) return { type: "PEEK", slot: at[Math.floor(rand() * at.length)] }; }
      if (e === "old" && turns === 0) return { type: "SAY", slot: i, role: rand() < .25 + mind.nerve * .3 ? v.line[Math.floor(rand() * v.line.length)] : x.role };
      if (p > .75) return turns < 2 && rand() < .4 ? { type: "WORD", word: [0, 4][Math.floor(rand() * 2)] } : { type: "READY", on: true };
      const rivals = v.slots.flatMap((y, j) => y.who !== me && y.fate === "in" && (y.role === x.role || !y.role) ? [j] : []);
      if (rivals.length && rand() < .35 + mind.nerve * .5) {
        const at = best(rivals, j => (v.slots[j].role === x.role ? 9 : v.slots[j].said === x.role ? 3 : 0) + (mind.raised[j] ? 1 : 0) + rand()), now = v.slots[at].bids[me], others = sum(v.slots.map(y => y.bids[me])) - now, most = Math.min(Math.floor(gain * (.3 + mind.nerve * .35)), v.cash[me] - others);
        if (most > now) return { type: "BID", slot: at, n: Math.min(most, now + 1 + Math.floor(rand() * 2)) };
      }
      if (x.ask === null && mind.nerve < .8) return { type: "ASK", slot: i, n: Math.max(1, Math.round(gain * (.3 + mind.nerve * .5))) };
      return { type: "WORD", word: [0, 1, 2, 3, 5, 6][Math.floor(rand() * 6)] };
    }
    case "name": { const mark = v.call!.role, c = v.nameable.filter(r => r !== mark); if (!c.length) return { type: "NAME", role: v.nameable[0] }; return { type: "NAME", role: best(c, r => v.line.filter(z => z === r).length === 1 ? 2 + ORDER[e].indexOf(r) * .2 + rand() : rand()) }; }
    case "steal": { const list = v.marks.filter(i => v.slots[i].who !== me), from = list.length ? list : v.marks; return { type: "STEAL", slot: best(from, i => v.cash[v.slots[i].who] + rand()) }; }
    case "tally": return { type: "NEXT" };
    default: return null;
  }
}
export const remember = (m: Mind, move: Move, v: View): Mind => v.phase !== "talk" ? m : { ...m, turns: m.turns + 1, raised: move.type === "BID" ? { ...m.raised, [move.slot]: move.n } : m.raised };
