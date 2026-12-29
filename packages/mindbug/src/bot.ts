import { apply, canAttack, kws, power, viewFor, type Move, type Rng, type State, type Unit } from "./engine.ts";
/** 电脑：把每种走法在桌面上往后推几步，挑最划算的。只数对手手牌的张数，不看是什么牌。 */
const LIFE = [-400, 0, 7, 12, 15, 17.5, 19.5], bodyOf = (s: State) => ({ ids: s.ids, units: s.units, turn: s.turn, round: s.round, life: (i: number) => s.players[i].life });
const PLUS = { hunter: .9, sneaky: 1.3, frenzy: 1.6, poisonous: 1.5, tough: 1.5 };
function body(s: State, u: Unit) { const b = bodyOf(s); let v = 1.3 + Math.min(11, power(b, u)) * .42; for (const k of kws(b, u)) if (k !== "tough" || !u.hurt) v += PLUS[k]; const id = s.ids[u.c]; if ([4, 30, 34, 44, 22, 31].includes(id)) v += 1.4; if ([6, 24, 32, 36, 39].includes(id)) v += 1; return v; }
function worth(s: State, me: number) {
  if (s.win !== null) return s.win === me ? 900 : -900; let v = 0;
  for (const i of [0, 1]) { const p = s.players[i], k = i === me ? 1 : -1; v += k * ((LIFE[p.life] ?? 19.5 + (p.life - 6)) + p.bugs * 3.6 + Math.min(p.hand.length, 7) * 1.1 + p.deck.length * .35); } for (const u of s.units) v += (u.by === me ? 1 : -1) * body(s, u); return v;
}
const copy = (s: State): State => ({ ...s, quiet: true, players: s.players.map(p => ({ ...p, hand: [...p.hand], deck: [...p.deck], pile: [...p.pile] })), units: s.units.map(u => ({ ...u })), todo: s.todo.map(t => ({ ...t })), ask: s.ask && { ...s.ask, list: [...s.ask.list] }, news: [] });
const still: Rng = () => 0;
/** 一次思考最多推多少步。同一个进程里还有别的桌，不能想太久 */
const BUDGET = 700; let fuel = 0;
const after = (s: State, m: Move) => { fuel--; const n = copy(s); apply(n, s.ask!.who, m, still); return n; };
/** 眼前这一问能怎么答 */
function answers(s: State, who: number, blind: boolean): Move[] {
  const a = s.ask!, pick = (cs: number[]): Move => ({ type: "PICK", cs }); if (blind && ["drop", "give"].includes(a.k)) return [pick(a.list.slice(0, a.min))]; const out: Move[] = a.min === 0 ? [pick([])] : [];
  if (a.max <= 1) return [...out, ...a.list.map(c => pick([c]))];
  // 要选几张：手牌先丢力量小的，场上的两两组合
  if (a.k === "drop") { const v = (c: number) => [...s.players[who].hand].sort((x, y) => value(s, x) - value(s, y)).indexOf(c); return [pick([...a.list].sort((x, y) => v(x) - v(y)).slice(0, a.min))]; }
  for (let i = 0; i < a.list.length; i++) { if (a.min <= 1) out.push(pick([a.list[i]])); for (let j = i + 1; j < a.list.length; j++) out.push(pick([a.list[i], a.list[j]])); } return out;
}
const value = (s: State, c: number) => { const u: Unit = { c, by: 0 }; return body({ ...s, units: [u] }, u); };
/** 往后推：自己挑最好的，对手挑对我最糟的；轮到下一次正常行动就停下来估分 */
function look(s: State, me: number, deep: number, reply: boolean): number {
  if (s.win !== null) return worth(s, me); const a = s.ask!, mine = a.who === me;
  if (a.k === "act") { const base = worth(s, me); if (mine || reply) return base; let low = base; if (fuel > 0) for (const u of s.units) if (u.by === a.who && canAttack(s, u)) low = Math.min(low, look(after(s, { type: "ATTACK", c: u.c }), me, 3, true)); return base * .3 + low * .7; }
  if (deep <= 0 || fuel <= 0) return worth(s, me); let best = mine ? -1e9 : 1e9; for (const m of answers(s, a.who, !mine)) { const v = look(after(s, m), me, deep - 1, reply); best = mine ? Math.max(best, v) : Math.min(best, v); } return best;
}
export function think(s: State, who: number, r: Rng): Move | null {
  const a = s.ask; if (!a || a.who !== who) return null; let all: Move[];
  if (a.k === "act") { const v = viewFor(s, who); all = [...v.hand!.map((c): Move => ({ type: "PLAY", c })), ...v.can.map((c): Move => ({ type: "ATTACK", c }))]; } else all = answers(s, who, false);
  let best: Move | null = null, top = -1e9;
  for (const m of all) { fuel = BUDGET / all.length; const n = after(s, m); let v = look(n, who, 4, false) + r(100) / 160;
    // 用掉一只虫要赚得够多，早早用完后面没得防
    if (a.k === "bug" && m.type === "PICK" && m.cs.length) v -= s.players[who].bugs === 1 ? 1.2 : .4;
    if (v > top) { top = v; best = m; } }
  return best;
}
/** 到点没选、或者想出来的走不通：最稳的一步 */
export function safe(s: State, who: number): Move | null { const a = s.ask; if (!a || a.who !== who) return null; if (a.k !== "act") return { type: "PICK", cs: a.list.slice(0, a.min) }; const p = s.players[who], u = s.units.find(x => x.by === who && canAttack(s, x)); return p.hand.length ? { type: "PLAY", c: [...p.hand].sort((x, y) => value(s, y) - value(s, x))[0] } : u ? { type: "ATTACK", c: u.c } : null; }
