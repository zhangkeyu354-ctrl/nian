import { EQUIPS, fits, MIX, type Answer, type Choice, type EquipId, type Kind, type Move, type PromoId, type Rnd, type Side, type Slot, type Spec, type View } from "./engine.ts";

const any: Rnd = n => Math.floor(Math.random() * n);
const pick = <T>(l: T[], rnd: Rnd) => l[rnd(l.length)];
/** 按要求随便凑一个合规的答案 */
export function randomAnswer(spec: Spec, rnd: Rnd = any): Answer {
  if (spec.k === "pick") return { pick: pick(spec.picks, rnd) };
  const n = spec.min + rnd(spec.max - spec.min + 1);
  if (spec.k === "seat") { const l = [...spec.seats], out: number[] = []; while (out.length < n) out.push(...l.splice(rnd(l.length), 1)); return { seats: out }; }
  let l = [...spec.slots]; const out: Slot[] = []; while (out.length < n && l.length) { const x = pick(l, rnd); out.push(x); l = l.filter(y => spec.apart ? y[0] !== x[0] : y !== x); } return { slots: out };
}
/** 现在能走的步子，每种挑一个随机对象；测试和乱点脚本也用它。 */
export function moves(v: View, rnd: Rnd = any): Move[] {
  const me = v.me, out: Move[] = [], first = (c: Choice) => c.spec ? { first: randomAnswer(c.spec, rnd) } : {}; if (me < 0 || v.step === "over") return out;
  if (v.ask) { if (v.ask.skip) out.push({ type: "ANSWER", id: v.ask.id, answer: null }); out.push({ type: "ANSWER", id: v.ask.id, answer: randomAnswer(v.ask, rnd) }); return out; }
  if (v.step === "arrange") return v.ready.includes(me) ? out : [{ type: "READY" }];
  for (const [card, c] of Object.entries(v.usable) as [EquipId, Choice][]) if (c.ok) out.push({ type: "USE", card, ...first(c) });
  if (v.mayPass) out.push({ type: "PASS" });
  if (v.step === "react" && !v.asking && v.stirred && v.action?.by === me && !v.action.forced && !v.action.void) out.push({ type: "CHANGE" });
  if (v.step === "aim" && !v.asking && v.actor === me) v.players.forEach((p, i) => { if (i !== me && !p.out && (!v.players[me].zombie || i !== v.bitten || v.players.filter(q => !q.out).length < 3)) out.push({ type: "AIM", seat: i }); });
  if (v.skill?.c.ok) out.push({ type: "SKILL", id: v.skill.id, ...first(v.skill.c) });
  if (v.acts) for (const [a, c] of Object.entries(v.acts)) { if (!c.ok) continue; const x = c.spec ? randomAnswer(c.spec, rnd).slots![0] : null; if (a === "inv") out.push({ type: "ACT", a, seat: x![0], at: x![1] }); else if (a === "arm" || a === "equip") out.push({ type: "ACT", a, ...(x ? { at: x[1] } : {}) }); else out.push({ type: "ACT", a: a as "shoot" | "bite" }); }
  for (const [promo, c] of Object.entries(v.promos) as [PromoId, Choice][]) if (c.ok) out.push({ type: "ACT", a: "promo", promo, ...first(c) });
  if (v.rest && !Object.values(v.promos).some(c => c?.ok)) out.push({ type: "REST" }); return out;
}

/** 根据自己看得到的牌，估每个人是哪边、是不是首领。别人说的话只信一点。 */
export interface Guess { agent: number; king: number; honest: number; wounded: boolean; dark: number }
export function read(v: View): Guess[] {
  const all = v.players.flatMap(p => p.cards), known = (k: Kind) => all.filter(c => c.k === k).length, left = (k: Kind) => MIX[v.n] - known(k), h = left("honest") / Math.max(1, left("honest") + left("crooked"));
  const claims = new Map<string, Kind | "good" | "bad">(); for (const e of v.events) if (e.t === "say" && e.p !== v.me) claims.set(e.q + ":" + e.at, e.k as Kind);
  const lead: number[][] = v.players.map((p, i) => p.cards.map((c, at) => { const s = claims.get(i + ":" + at); return c.k ? 0 : s === "agent" ? 2.5 : 1; })), tot = Math.max(1, lead.flat().reduce((a, b) => a + b, 0));
  return v.players.map((p, i) => {
    const planted = p.table.includes("PlantedEvidence"), u = lead[i].reduce((a, b) => a + b, 0) / tot, agent = p.cards.some(c => c.k === "agent") ? 1 : known("agent") ? 0 : u, king = p.cards.some(c => c.k === "kingpin") ? 1 : known("kingpin") ? 0 : u;
    let dist: number[] = [1]; p.cards.forEach((c, at) => { if (c.k === "agent" || c.k === "kingpin") return; const s = claims.get(i + ":" + at); let q = c.k ? ((c.as ?? c.k) === "honest" ? 1 : 0) : Math.min(.9, Math.max(.1, h + (s === "honest" ? .22 : s === "crooked" ? -.22 : 0))); if (!c.k && (!!c.taint !== planted)) q = 1 - q; const n = Array(dist.length + 1).fill(0) as number[]; dist.forEach((w, j) => { n[j] += w * (1 - q); n[j + 1] += w * q; }); dist = n; });
    const plain = dist.slice(2).reduce((a, b) => a + b, 0), honest = agent === 1 ? 1 : king === 1 ? 0 : agent + (1 - agent - king) * plain; return { agent, king, honest, wounded: p.cards.some(c => c.wound), dark: p.cards.filter(c => !c.k).length };
  });
}
/** 打中这个人对我这边有多好。负数就是打了自己人。 */
export function worth(v: View, g: Guess[], seat: number, side: Side = v.players[v.me].side ?? "honest"): number {
  const p = v.players[seat], q = g[seat]; if (p.out) return -9;
  if (side === "zombie") return p.zombie ? -3 : q.wounded ? 30 : (q.agent + q.king) * 9 + 2;
  if (p.zombie) return 1.6; const enemy = side === "honest" ? 1 - q.honest : q.honest, foe = side === "honest" ? q.king : q.agent, boss = side === "honest" ? q.agent : q.king, w = q.wounded ? 3 : 1;
  return foe * 9 * w + Math.max(0, enemy - foe) * 2.6 - boss * 13 * w - Math.max(0, 1 - enemy - boss) * 3.4;
}
const best = (l: number[], f: (x: number) => number, rnd: Rnd) => l.map(x => [f(x) + rnd(100) / 260, x]).sort((a, b) => b[0] - a[0])[0]?.[1];
/** 查哪张最有用 */
const probe = (v: View, g: Guess[], l: Slot[], rnd: Rnd) => { const fresh = l.filter(([i, at]) => !v.players[i].cards[at].k); return best((fresh.length ? fresh : l).map((_, i) => i), j => { const [i] = (fresh.length ? fresh : l)[j], q = g[i]; return q.agent + q.king > .99 ? -2 : 1 - Math.abs(q.honest - .5) + (3 - q.dark) * .35 + (v.players[v.me].aim === i ? .5 : 0); }, rnd); };
const probed = (v: View, g: Guess[], l: Slot[], rnd: Rnd) => { const fresh = l.filter(([i, at]) => !v.players[i].cards[at].k); return (fresh.length ? fresh : l)[probe(v, g, l, rnd)]; };
/** 翻自己哪张：首领尽量藏着 */
const showing = (v: View, rnd: Rnd) => { const p = v.players[v.me], l = p.cards.flatMap((c, i) => c.up ? [] : [i]); return best(l, i => ["agent", "kingpin"].includes(p.cards[i].k!) ? -9 : 0, rnd); };

/** 有要挑的东西时怎么挑。good：选中的人会得好处；bad：会吃亏；look：查底细。 */
function choose(v: View, g: Guess[], spec: Spec, mood: "good" | "bad" | "look" | "any", rnd: Rnd): Answer {
  if (spec.k === "pick" || mood === "any") return randomAnswer(spec, rnd); const w = (i: number) => (i === v.me ? -8 : worth(v, g, i)) * (mood === "good" ? -1 : 1);
  if (spec.k === "seat") { const l = [...spec.seats].map(i => [w(i) + rnd(100) / 200, i]).sort((a, b) => b[0] - a[0]), n = Math.max(spec.min, Math.min(spec.max, l.filter(x => x[0] > 0).length)); return { seats: l.slice(0, n).map(x => x[1]) }; }
  if (mood === "look") { const a = probed(v, g, spec.slots, rnd); if (spec.max === 1) return { slots: [a] }; const rest = spec.slots.filter(x => x[0] !== a[0]); return { slots: rest.length ? [a, probed(v, g, rest, rnd)] : [a] }; }
  const l = [...spec.slots].map(x => [w(x[0]) + rnd(100) / 200, x] as const).sort((a, b) => b[0] - a[0]); if (spec.max === 1) return { slots: [l[0][1]] }; return randomAnswer(spec, rnd);
}
const LOOK: EquipId[] = ["Wiretap", "MetalDetector", "SecurityWand", "TwoWayMirror", "TruthSerum", "SurveillanceCamera", "InspectionGloves", "DuffelBag"];
function gear(v: View, g: Guess[], rnd: Rnd): Move | null {
  const me = v.me, p = v.players[me], mine = v.actor === me && v.step === "act", boss = p.cards.some(c => c.k === "agent" || c.k === "kingpin"), side = p.side!, shot = v.step === "react" && (v.action?.k === "shoot" || v.action?.k === "bite"), w = (i: number) => i === me ? boss ? -20 : -7 : worth(v, g, i);
  const danger = shot ? (v.action!.targets ?? []).reduce((a, i) => a + w(i), 0) : 0, use = (card: EquipId, mood: "good" | "bad" | "look" | "any" = "any"): Move => { const c = v.usable[card]!; return { type: "USE", card, ...(c.spec ? { first: choose(v, g, c.spec, mood, rnd) } : {}) }; };
  for (const card of p.hand ?? []) {
    const c = v.usable[card]; if (!c?.ok) continue;
    if (EQUIPS[card].when === "shot") { if (card === "ExplodingRounds") { if (rnd(2)) return use(card); } else if (danger < -3 && (card !== "Gunshield" || v.action!.by !== me)) return use(card); continue; }
    if (shot) {
      const by = v.action!.gun ?? v.action!.by;
      if (danger < -3 && card === "K9Unit" && !v.players[by].zombie) return { type: "USE", card, first: { seats: [by] } };
      if (danger < -3 && (card === "WalkieTalkie" || card === "Baton")) { const to = best(v.players.flatMap((q, i) => q.out || i === by ? [] : [i]), w, rnd); if (to !== undefined && w(to) > danger + 3) { if (card === "WalkieTalkie") return { type: "USE", card, first: { seats: [to] } }; return { type: "USE", card, first: { seats: [by] } }; } }
      if (danger < -3 && card === "MedKit") { const at = (c.spec as { slots: Slot[] }).slots.find(([i]) => w(i) < 0); if (at) return { type: "USE", card, first: { slots: [at] } }; }
      continue;
    }
    if (card === "MedKit") { const at = (c.spec as { slots: Slot[] }).slots.find(([i]) => i === me || w(i) < 0); if (at && side !== "zombie") return { type: "USE", card, first: { slots: [at] } }; continue; }
    if (card === "Defibrillator") { const at = (c.spec as { seats: number[] }).seats.find(i => v.players[i].out && (side === "honest" ? g[i].honest > .6 : g[i].honest < .4)); if (at !== undefined && mine) return { type: "USE", card, first: { seats: [at] } }; continue; }
    if (card === "Crossbow") { const at = (c.spec as { seats: number[] }).seats.find(i => w(i) > 1); if (at !== undefined) return { type: "USE", card, first: { seats: [at] } }; continue; }
    if (!mine) continue;
    if (LOOK.includes(card)) { if (rnd(3)) return use(card, card === "DuffelBag" ? "good" : "look"); continue; }
    if (card === "Polygraph") { if (!boss && rnd(2)) return use(card, "look"); continue; }
    if (card === "Coffee") { if (p.aim !== null && w(p.aim) > 1.5 || !rnd(5)) return use(card); continue; }
    if (card === "Taser" || card === "K9Unit") { const at = (c.spec as { seats: number[] }).seats.find(i => i !== me && w(i) > .5 && v.players[i].aim !== null && w(v.players[i].aim!) < 0); if (at !== undefined) return { type: "USE", card, first: { seats: [at] } }; continue; }
    if (card === "Disguise") { if (boss || !rnd(4)) return { type: "USE", card, first: { seats: [me] } }; continue; }
    if (card === "Machete") { const at = (c.spec as { seats: number[] }).seats.find(i => w(i) > 2); if (at !== undefined) return { type: "USE", card, first: { seats: [at] } }; continue; }
    if (card === "Chainsaw") { const at = (c.spec as { slots: Slot[] }).slots.find(([i, a]) => ["agent", "kingpin"].includes(v.players[i].cards[a].k ?? "")); if (at) return { type: "USE", card, first: { slots: [at] } }; continue; }
    if (card === "WalkieTalkie") { const to = best(v.players.flatMap((q, i) => q.out ? [] : [i]), w, rnd); if (to !== undefined && w(to) > 3) return { type: "USE", card, first: { seats: [to] } }; continue; }
    if (card === "ZombieSerum" && boss) continue; if (!rnd(9)) return use(card, "bad");
  }
  return null;
}
const MOOD: Record<string, "good" | "bad" | "look"> = { inv: "look", more: "look", spy: "look", share: "good", deal: "good", loot: "bad", guard: "good", loan: "bad", aim: "bad", reaim: "bad", saw: "bad", shield: "bad", boom: "bad", pierce: "bad", crateAim: "bad", crateGun: "bad", handover: "good", honor: "good", bagTo: "good", ambassador: "good", maskTo: "good" };
const LIKE: Partial<Record<EquipId, number>> = { SecretPlans: 9, RiotShield: 7, RestrainingOrder: 7, MedKit: 6, Helmet: 7, Gunshield: 6, Wiretap: 5, Defibrillator: 5, PenetratingRounds: 6 };

export function botMove(v: View, rnd: Rnd = any): Move | null {
  const me = v.me, list = moves(v, rnd); if (!list.length) return null; const p = v.players[me], g = read(v), w = (i: number) => worth(v, g, i);
  if (v.ask) {
    const a = v.ask, no: Move = { type: "ANSWER", id: a.id, answer: null }, yes = (answer: Answer): Move => ({ type: "ANSWER", id: a.id, answer });
    if (a.why === "limit" && a.k === "pick") return yes({ pick: [...a.picks].sort((x, y) => (LIKE[x as EquipId] ?? 3) - (LIKE[y as EquipId] ?? 3))[0] });
    if (a.why === "deal" || a.why === "offer") return a.why === "offer" ? yes({ pick: "yes" }) : w(a.about!) < -.5 ? yes({ pick: "yes" }) : no;
    if (["share", "steal", "cart", "wandHide"].includes(a.why) && a.skip && rnd(3)) return no; if (a.why === "show" || a.why === "cover") return yes({ slots: [[me, showing(v, rnd)!]] });
    if (a.why === "serum") return yes({ pick: g[me].agent === 1 ? "kingpin" : g[me].king === 1 ? "agent" : p.side === "honest" ? "kingpin" : "agent" }); if (a.why === "loan" && a.skip && p.hand?.length && rnd(2)) return no;
    if (a.why === "pierce" && a.k === "seat") { const t = a.seats.find(i => w(i) > 2); return t === undefined ? no : yes({ seats: [t] }); }
    const answer = choose(v, g, a, MOOD[a.why] ?? "any", rnd); return fits(a, answer) ? yes(answer) : list[list.length - 1];
  }
  if (v.step === "arrange") return { type: "READY" };
  const tool = gear(v, g, rnd); if (tool) return tool;
  if (v.mayPass) return { type: "PASS" };
  if (v.step === "react") return null;
  if (v.step === "aim" && v.actor === me) { const l = list.flatMap(m => m.type === "AIM" ? [m.seat] : []); const to = best(l, w, rnd); return to === undefined ? null : { type: "AIM", seat: to }; }
  if (!v.acts) return null;
  if (v.skill?.c.ok) {
    const c = v.skill.c;
    if (v.skill.id === "Sniper") { const to = best((c.spec as { seats: number[] }).seats, w, rnd); if (to !== undefined && w(to) > w(p.aim!) + .8) return { type: "SKILL", id: "Sniper", first: { seats: [to] } }; }
    else if (v.skill.id === "Mole") { const l = (c.spec as { slots: Slot[] }).slots; return { type: "SKILL", id: "Mole", first: { slots: [l.find(([, at]) => ["agent", "kingpin"].includes(p.cards[at].k!)) ?? l[0]] } }; }
    else if (!rnd(4)) return { type: "SKILL", id: v.skill.id, ...(c.spec ? { first: randomAnswer(c.spec, rnd) } : {}) };
  }
  // 给每个行动打分
  const score: [number, Move][] = [], noise = () => rnd(100) / 100, foes = v.players.flatMap((q, i) => i !== me && !q.out ? [w(i)] : []), top = Math.max(...foes, -9);
  for (const m of list) {
    if (m.type === "REST") return m; if (m.type !== "ACT") continue;
    if (m.a === "shoot" || m.a === "bite") score.push([w(p.aim!) * 1.5 + (m.a === "bite" ? 3 : 0) + Math.min(3, v.turn / v.n * .35), m]);
    else if (m.a === "arm") score.push([1.2 + Math.max(0, top) * .55 + Math.min(1.4, v.turn / v.n * .4) - (p.cards.filter(c => !c.up).every(c => ["agent", "kingpin"].includes(c.k!)) && p.cards.some(c => !c.up) ? 1.4 : 0) + noise(), { ...m, ...(m.at !== undefined ? { at: showing(v, rnd)! } : {}) }]);
    else if (m.a === "equip") score.push([(p.held ? .2 : 1.3) + (p.zombie ? 1 : 0) - (p.cards.filter(c => !c.up).length < 2 ? 0 : .4) + noise(), { ...m, ...(m.at !== undefined ? { at: showing(v, rnd)! } : {}) }]);
    else if (m.a === "inv") { const [seat, at] = probed(v, g, (v.acts.inv.spec as { slots: Slot[] }).slots, rnd), dark = v.players[seat].cards[at].k ? 0 : 1; score.push([dark * (2.3 - Math.min(1.4, v.turn / v.n * .22)) + noise(), { type: "ACT", a: "inv", seat, at }]); }
    else if (m.a === "promo") {
      const c = v.promos[m.promo]!, mood = ({ Sharpshooter: "bad", Deputy: "any", Instructor: "good", Inspector: "look", LabTechnician: "look", Translator: "look", Prosecutor: "look", Paramedic: "good", Warden: "bad", Negotiator: "bad", PaperPusher: "good" } as Record<string, "good" | "bad" | "look" | "any">)[m.promo] ?? "any", first = c.spec ? { first: choose(v, g, c.spec, mood, rnd) } : {}, x: Move = { ...m, ...first };
      if (m.promo === "Sharpshooter") score.push([w(first.first!.seats![0]) * 1.5 + 1, x]); else if (m.promo === "Sheriff") score.push([w(p.aim!) * 1.5 + .5, x]); else if (m.promo === "Deputy") score.push([w(v.players[first.first!.seats![0]].aim!) * 1.4, x]); else if (m.promo === "Decoy") score.push([-1, x]); else if (["Inspector", "LabTechnician", "Translator"].includes(m.promo)) score.push([2.7 - Math.min(1.4, v.turn / v.n * .2) + noise(), x]); else score.push([.6 + noise(), x]);
    }
  }
  score.sort((a, b) => b[0] - a[0]); return score[0]?.[1] ?? list[0];
}
/** 倒计时到点替人走：不替他打装备，能不选就不选。 */
export function safeMove(v: View, rnd: Rnd = any): Move | null { if (v.mayPass) return { type: "PASS" }; if (v.ask?.skip) return { type: "ANSWER", id: v.ask.id, answer: null }; const m = botMove({ ...v, usable: {} }, rnd); return m; }
/** 电脑看完底细以后说一句。自己人就实说，要紧的事会骗人。 */
export function botSay(v: View, rnd: Rnd = any): Move | null {
  const e = [...v.events].reverse().find(x => x.t === "peek" && x.p === v.me && !x.mirror); if (!e || !e.k || v.events.some(x => x.t === "say" && x.p === v.me && x.n > e.n) || rnd(100) > 38) return null;
  const g = read(v), seat = e.q as number, k = e.k as Kind, mine = v.players[v.me].side!, ally = mine === "zombie" ? .5 : mine === "honest" ? g[seat].honest : 1 - g[seat].honest, boss = k === "agent" || k === "kingpin";
  const flip: Record<Kind, Kind> = { honest: "crooked", crooked: "honest", agent: "honest", kingpin: "crooked" }; return { type: "SAY", seat, at: e.at as number, k: boss && ally > .5 || !rnd(4) ? flip[k] : k };
}
