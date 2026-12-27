/** 无间风云的规则。纯函数加一份能存盘的状态，不碰网络、不看时间。出处和裁定见 docs/good-cop/规则.md。 */
import { ARMS, COVER_IDS, deckOf, EQUIPS, gunSupply, MAX, MEDALS, MIN, MIX, PROMO_IDS, type CoverId, type EquipId, type Kind, type Module, type PromoId, type Side } from "./data.ts";
export * from "./data.ts";

export interface Card { id: number; k: Kind; up: boolean; wound?: true; taint?: true }
export interface Player { cards: Card[]; hand: EquipId[]; table: EquipId[]; gun: { aim: number; hot: number } | null; arms: number | null; out: boolean; cover: { id: CoverId; at: number } | null; promos: PromoId[]; medals: number; knows: number[] }
export interface Options { module: Module; smuggler: boolean; firstPromo: boolean; classicGuns?: boolean }
export type Slot = [seat: number, at: number];
/** 要挑什么：人、底细、二选一，或几个写好的选项 */
export type Spec = { k: "seat"; seats: number[]; min: number; max: number } | { k: "slot"; slots: Slot[]; min: number; max: number; apart?: true } | { k: "pick"; picks: string[] };
export interface Answer { seats?: number[]; slots?: Slot[]; pick?: string }
export type Ask = Spec & { id: number; seat: number; why: string; skip?: true; card?: EquipId; seen?: Slot; promo?: PromoId; about?: number };
export type ActKind = "inv" | "arm" | "equip" | "shoot" | "bite" | "promo";
export interface Action { k: ActKind; by: number; seat?: number; at?: number; promo?: PromoId; first?: Answer; /** 谁的枪（副警长能让别人的枪响） */ gun?: number; redirect?: number; extra?: number[]; boom?: true; back?: true; void?: true; sheriff?: true; forced?: true }
type Op = { op: string; by: number; [key: string]: unknown };
export type Ev = { n: number; t: string; p: number; only?: number[]; x?: Record<string, unknown>; [key: string]: unknown };
export type Step = "arrange" | "act" | "react" | "aim" | "award" | "over";
export interface State {
  n: number; opts: Options; players: Player[]; deck: EquipId[]; discard: EquipId[]; spare: number; dir: 1 | -1; turn: number; actor: number; doer: number; step: Step;
  ready: number[]; action: Action | null; stirred: boolean; passed: number[]; ask: Ask | null; queue: Op[]; next: number[]; began: boolean; used: string[]; bitten: number | null;
  promoDeck: PromoId[]; result: { side: Side | null; winners: number[]; why: "leader" | "bite" | "both"; fallen?: number } | null; events: Ev[]; seq: number; askSeq: number; first: number;
}
export type Move =
  | { type: "READY" } | { type: "ARRANGE"; order: number[] } | { type: "COVER"; at: number }
  | { type: "ACT"; a: "inv"; seat: number; at: number } | { type: "ACT"; a: "arm" | "equip"; at?: number } | { type: "ACT"; a: "shoot" | "bite" } | { type: "ACT"; a: "promo"; promo: PromoId; first?: Answer }
  | { type: "REST" } | { type: "SKILL"; id: CoverId; first?: Answer } | { type: "USE"; card: EquipId; first?: Answer } | { type: "PASS" } | { type: "CHANGE" } | { type: "AIM"; seat: number }
  | { type: "ANSWER"; id: number; answer: Answer | null } | { type: "SAY"; seat: number; at: number; k: Kind | "bad" | "good" };
export type Rnd = (n: number) => number;

const fail = (m: string): never => { throw Error(m); };
export const shuffle = <T>(list: T[], rnd: Rnd) => { for (let i = list.length - 1; i > 0; i--) { const j = rnd(i + 1); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const uniq = <T>(l: T[]) => [...new Set(l)];

// ── 看局面 ──
export const leaderAt = (p: Player) => p.cards.findIndex(c => c.k === "agent" || c.k === "kingpin");
/** 一张普通底细现在算哪边：做手脚的证物、栽赃各翻一次 */
export const counts = (p: Player, c: Card): Kind => c.k === "agent" || c.k === "kingpin" ? c.k : !!c.taint !== p.table.includes("PlantedEvidence") ? c.k === "honest" ? "crooked" : "honest" : c.k;
export function sideOf(s: State, i: number): Side { const p = s.players[i]; if (p.arms !== null) return "zombie"; if (p.cards.some(c => c.k === "agent")) return "honest"; if (p.cards.some(c => c.k === "kingpin")) return "crooked"; return p.cards.filter(c => counts(p, c) === "honest").length >= 2 ? "honest" : "crooked"; }
const live = (s: State) => s.players.flatMap((p, i) => p.out ? [] : [i]);
const others = (s: State, me: number) => live(s).filter(i => i !== me);
export const armed = (p: Player) => !p.out && (!!p.gun || p.arms !== null);
export const aimOf = (p: Player) => p.gun ? p.gun.aim : p.arms;
export const handLimit = (p: Player) => p.promos.includes("SwatOfficer") ? 2 : 1;
const hidden = (p: Player) => p.cards.flatMap((c, i) => c.up ? [] : [i]);
/** 能调查的底细：盖着、没被卧底盖住、这个人没伪装 */
export const probe = (s: State, seat: number, skip: number[] = []) => { const p = s.players[seat]; return p.out || p.table.includes("Disguise") ? [] : hidden(p).filter(i => p.cover?.at !== i && !skip.includes(i)); };
const probes = (s: State, me: number) => others(s, me).flatMap(i => probe(s, i).map(at => [i, at] as Slot));
export const beside = (s: State, seat: number) => { const f = (d: number) => { let i = seat; do i = (i + d + s.n) % s.n; while (s.players[i].out && i !== seat); return i; }; return uniq([f(-1), f(1)]).filter(i => i !== seat); };
const gunsLeft = (s: State) => gunSupply(s.n, s.opts.classicGuns === true) - s.players.filter(p => p.gun).length;
const canDraw = (s: State) => s.deck.length + s.discard.length > 0;
const canHide = (c: Card) => c.up && !c.wound;
export const shooterOf = (a: Action) => a.gun ?? a.by;
export const targetOf = (s: State, a: Action) => a.redirect ?? aimOf(s.players[shooterOf(a)]) ?? -1;
/** 这一枪会打到谁，顺序就是结算顺序 */
export const targetsOf = (s: State, a: Action) => uniq([targetOf(s, a), ...(a.extra ?? [])]).filter(i => i >= 0 && !s.players[i].out);
const isShot = (a: Action | null) => a?.k === "shoot" || a?.k === "bite";
const has = (s: State, seat: number, id: CoverId) => s.players[seat].cover?.id === id;
const loanTargets = (s: State, seat: number) => has(s, seat, "LoanShark") && s.players[seat].hand.length ? others(s, seat).filter(i => s.players[i].gun) : [];

// ── 记事 ──
function ev(s: State, t: string, p: number, more: Record<string, unknown> = {}) { s.events.push({ n: ++s.seq, t, p, ...more }); if (s.events.length > 160) s.events.splice(0, s.events.length - 160); }
/** 只有 only 里的人看得到 x */
const secret = (s: State, t: string, p: number, only: number[], x: Record<string, unknown>, more: Record<string, unknown> = {}) => ev(s, t, p, { ...more, only, x });

// ── 动牌 ──
function learn(s: State, who: number, c: Card) { const k = s.players[who].knows; if (!k.includes(c.id)) k.push(c.id); }
function reveal(s: State, seat: number, at: number) { const c = s.players[seat].cards[at]; if (c.up) return; c.up = true; ev(s, "up", seat, { at, k: c.k }); }
function hide(s: State, seat: number, at: number, by = seat) { const c = s.players[seat].cards[at]; if (!canHide(c)) return; c.up = false; s.players.forEach((_, i) => learn(s, i, c)); ev(s, "down", seat, { at, by }); }
function mixHidden(s: State, seat: number, rnd: Rnd) {
  const p = s.players[seat], slots = hidden(p), cards = shuffle(slots.map(i => p.cards[i]), rnd); slots.forEach((i, j) => { p.cards[i] = cards[j]; });
  for (const [i, q] of s.players.entries()) if (i !== seat) q.knows = q.knows.filter(id => !cards.some(c => c.id === id)); ev(s, "mix", seat);
}
function swap(s: State, [a, i]: Slot, [b, j]: Slot, by: number) { const x = s.players[a], y = s.players[b]; learn(s, a, x.cards[i]); learn(s, b, y.cards[j]); [x.cards[i], y.cards[j]] = [y.cards[j], x.cards[i]]; ev(s, "swap", by, { a: [a, i], b: [b, j] }); }
function draw(s: State, seat: number, rnd: Rnd, n = 1) {
  const got: EquipId[] = [];
  for (let k = 0; k < n; k++) { if (!s.deck.length) { s.deck = shuffle(s.discard, rnd); s.discard = []; if (s.deck.length) ev(s, "reshuffle", seat); } const c = s.deck.pop(); if (c) got.push(c); }
  if (got.length) { s.players[seat].hand.push(...got); secret(s, "draw", seat, [seat], { cards: got }, { c: got.length }); } return got;
}
function toss(s: State, seat: number, id: EquipId, quiet = false) { const h = s.players[seat].hand, i = h.indexOf(id); if (i < 0) return; h.splice(i, 1); s.discard.push(id); if (!quiet) ev(s, "toss", seat, { card: id }); }
function drop(s: State, seat: number) { const p = s.players[seat]; if (p.arms !== null) { p.arms = seat; ev(s, "aim", seat, { to: seat, auto: true }); } else if (p.gun) { p.gun = null; ev(s, "drop", seat); } }
function takeGun(s: State, seat: number, from: number | null, hot = -1) { if (from !== null) s.players[from].gun = null; s.players[seat].gun = { aim: seat, hot }; ev(s, "gun", seat, { from }); }
function point(s: State, seat: number, to: number, by = seat) { const p = s.players[seat]; if (p.gun) p.gun.aim = to; else if (p.arms !== null) p.arms = to; else return; ev(s, "aim", seat, { to, ...(by !== seat ? { by } : {}) }); }
function medal(s: State, seat: number, n = 1) { const left = MEDALS - s.players.reduce((a, p) => a + p.medals, 0), got = Math.min(left, n); if (got > 0) { s.players[seat].medals += got; ev(s, "medal", seat, { c: got }); } }
function finish(s: State, side: Side | null, winners: number[], why: "leader" | "bite" | "both", fallen?: number) {
  if (s.result) return; s.result = { side, winners, why, ...(fallen !== undefined ? { fallen } : {}) }; s.queue = []; s.ask = null; s.action = null; ev(s, "end", winners[0] ?? 0, { side, winners, why });
  if (s.opts.module !== "promoted") { s.step = "over"; return; }
  s.step = "award"; s.players.forEach((p, i) => p.hand.forEach(c => { if (c === "SecretPlans") medal(s, i); })); winners.forEach(i => medal(s, i));
  const chief = winners.find(i => !s.players[i].out && leaderAt(s.players[i]) >= 0); if (chief !== undefined) s.queue.push({ op: "honor", by: chief }); s.queue.push({ op: "promote", by: s.first, i: 0 });
}
/** 中枪、被咬、被装备打中，都走这里 */
function hit(s: State, seat: number, by: number, how: "gun" | "bite" | "gear", rnd: Rnd) {
  const p = s.players[seat]; if (p.out || s.result) return;
  if (p.arms !== null) { p.arms = seat; ev(s, "hit", seat, { by, how, res: "zombie" }); return; }
  const at = leaderAt(p), c = p.cards[at], res = c ? c.wound ? "dead" : "wound" : s.opts.module === "zombies" ? "turn" : "out"; ev(s, "hit", seat, { by, how, res }); p.cards.forEach((_, i) => reveal(s, seat, i));
  if (c && !c.wound) { c.wound = true; ev(s, "wound", seat, { at }); draw(s, seat, rnd); return; }
  if (!c && s.opts.module === "zombies" && s.players.filter(q => q.arms !== null).length < ARMS) { if (p.gun) drop(s, seat); p.arms = seat; ev(s, "zombie", seat); return; }
  p.out = true; p.gun = null; if (p.hand.includes("SecretPlans")) p.hand.forEach(x => { if (x === "SecretPlans") medal(s, seat); }); [...p.hand].forEach(x => toss(s, seat, x)); p.cover = null; ev(s, "out", seat);
  if (c) { if (how === "bite") finish(s, "zombie", s.players.flatMap((_, i) => sideOf(s, i) === "zombie" ? [i] : []), "bite", seat); else { const side: Side = c.k === "agent" ? "crooked" : "honest"; finish(s, side, s.players.flatMap((_, i) => sideOf(s, i) === side ? [i] : []), "leader", seat); } }
}
function peek(s: State, by: number, seat: number, at: number, more: Record<string, unknown> = {}) { const c = s.players[seat].cards[at]; learn(s, by, c); secret(s, "peek", by, [by], { k: c.k, taint: c.taint }, { q: seat, at, ...more }); }

// ── 问人 ──
type Run = (s: State, o: Op, rnd: Rnd, a?: Answer | null) => void;
const again = Symbol("ask");
function ask(s: State, o: Op, seat: number, why: string, spec: Spec, more: Partial<Ask> = {}): never { s.queue.unshift(o); s.ask = { ...spec, id: ++s.askSeq, seat, why, ...more } as Ask; throw again; }
const seats = (l: number[], min = 1, max = 1): Spec => ({ k: "seat", seats: l, min, max }), slots = (l: Slot[], min = 1, max = 1, apart = false): Spec => ({ k: "slot", slots: l, min, max, ...(apart ? { apart: true as const } : {}) }), picks = (l: string[]): Spec => ({ k: "pick", picks: l });
const own = (seat: number, l: number[]) => l.map(i => [seat, i] as Slot);
/** 核对答案合不合要求 */
export function fits(spec: Spec, a: Answer | null | undefined): boolean {
  if (!a) return false;
  if (spec.k === "pick") return typeof a.pick === "string" && spec.picks.includes(a.pick);
  if (spec.k === "seat") { const l = a.seats; return Array.isArray(l) && l.length >= spec.min && l.length <= spec.max && new Set(l).size === l.length && l.every(x => spec.seats.includes(x)); }
  const l = a.slots; if (!Array.isArray(l) || l.length < spec.min || l.length > spec.max || !l.every(x => Array.isArray(x) && spec.slots.some(q => q[0] === x[0] && q[1] === x[1]))) return false;
  return new Set(l.map(String)).size === l.length && (!spec.apart || new Set(l.map(x => x[0])).size === l.length);
}

// ── 一步一步结算 ──
/** 排在最前面的先做。 */
const first = (s: State, ...ops: Op[]) => s.queue.unshift(...ops);
const OPS: Record<string, Run> = {
  /** 调查一张。seat 定了 at 没定就问；mirror 是监控引出来的，不再引一次 */
  inv(s, o, _r, a) {
    const seat = o.seat as number, seen = (o.seen ?? []) as number[]; if (s.players[seat].out || s.players[o.by].out) return;
    const can = probe(s, seat, seen); if (!can.length) return; let at = o.at as number | undefined;
    if (a?.slots) at = a.slots[0][1]; else if (at === undefined || !can.includes(at)) { if (can.length > 1 && !o.auto) ask(s, o, o.by, "inv", slots(own(seat, can)), { about: seat }); at = can[0]; }
    peek(s, o.by, seat, at!, o.mirror ? { mirror: true } : {}); (s.players[seat].cards[at!].id); const after: Op[] = [], p = s.players[seat];
    if (p.cover && p.cover.at !== at) { p.cover.at = at!; ev(s, "cover", seat, { at }); }
    for (const w of (o.show ?? []) as number[]) if (!s.players[w].out && w !== seat) peek(s, w, seat, at!, { from: o.by });
    if (p.table.includes("SurveillanceCamera") && !o.mirror) after.push({ op: "inv", by: seat, seat: o.by, mirror: true });
    if (has(s, o.by, "Infiltrator") && p.hand.length) secret(s, "hand", o.by, [o.by], { cards: [...p.hand] }, { q: seat });
    if (has(s, o.by, "Informant")) after.push({ op: "share", by: o.by, seat, at });
    if (o.share) after.push({ op: "share", by: o.by, seat, at, max: o.share });
    if (has(s, o.by, "IdentityThief") && ["honest", "crooked"].includes(p.cards[at!].k)) after.push({ op: "steal", by: o.by, seat, at });
    if (o.act && has(s, o.by, "Interrogator") && !o.twice) after.push({ op: "more", by: o.by, seat, at });
    if (o.act && has(s, o.by, "ArmsDealer")) after.push({ op: "deal", by: o.by, seat }); if (o.all) after.push({ ...o, at: undefined, seen: [...seen, at!] }); first(s, ...after);
  },
  more(s, o, _r, a) { const can = probe(s, o.seat as number, [o.at as number]); if (!can.length) return; if (a === undefined) ask(s, o, o.by, "more", slots(own(o.seat as number, can)), { skip: true, about: o.seat as number }); if (a?.slots) first(s, { op: "inv", by: o.by, seat: o.seat, at: a.slots[0][1], act: true, twice: true }); },
  share(s, o, _r, a) { const q = o.seat as number, l = others(s, o.by).filter(i => i !== q); if (!l.length) return; if (a === undefined) ask(s, o, o.by, "share", seats(l, 1, Math.min(l.length, (o.max as number) ?? 9)), { skip: true, seen: [q, o.at as number] }); for (const w of a?.seats ?? []) peek(s, w, q, o.at as number, { from: o.by }); },
  steal(s, o, _r, a) { if (a === undefined) ask(s, o, o.by, "steal", slots(own(o.by, [0, 1, 2])), { skip: true, seen: [o.seat as number, o.at as number] }); if (a?.slots) swap(s, [o.seat as number, o.at as number], a.slots[0], o.by); },
  deal(s, o, _r, a) { const q = o.seat as number; if (s.players[q].gun || s.players[q].out || !gunsLeft(s)) return; if (a === undefined) ask(s, o, o.by, "deal", picks(["yes"]), { skip: true, about: q }); if (a) first(s, { op: "offer", by: o.by, seat: q }); },
  offer(s, o, _r, a) { const q = o.seat as number; if (a === undefined) ask(s, o, q, "offer", picks(["yes"]), { skip: true, about: o.by }); if (a) first(s, { op: "arm", by: q }); },
  /** 翻开自己一张盖着的 */
  show(s, o, _r, a) { const p = s.players[o.by], l = hidden(p); if (!l.length) return; let at = o.at as number | undefined; if (a?.slots) at = a.slots[0][1]; else if (at === undefined || !l.includes(at)) { if (l.length > 1) ask(s, o, o.by, "show", slots(own(o.by, l))); at = l[0]; } reveal(s, o.by, at!); },
  arm(s, o, _r, a) {
    const p = s.players[o.by]; if (p.gun || p.out || p.arms !== null) return;
    const trade = loanTargets(s, o.by);
    if (!gunsLeft(s) && !trade.length) return;
    if (trade.length && a === undefined) ask(s, o, o.by, "loan", seats(trade), gunsLeft(s) ? { skip: true } : {});
    if (!gunsLeft(s) && !a?.seats?.length) return;
    if (!has(s, o.by, "Smuggler")) { const l = hidden(p); if (l.length) first(s, { op: "show", by: o.by, at: o.at }, { op: "arm2", by: o.by, from: a?.seats?.[0], hot: o.hot, act: o.act }); else first(s, { op: "arm2", by: o.by, from: a?.seats?.[0], hot: o.hot, act: o.act }); } else first(s, { op: "arm2", by: o.by, from: a?.seats?.[0], hot: o.hot, act: o.act });
  },
  arm2(s, o) { const p = s.players[o.by], from = o.from as number | undefined; if (from !== undefined && s.players[from].gun && p.hand.length) { give(s, o.by, from, p.hand[0]); takeGun(s, o.by, from, (o.hot as number) ?? -1); } else if (gunsLeft(s)) takeGun(s, o.by, null, (o.hot as number) ?? -1); else return; if (o.act && o.by === s.actor) s.used.push("aimed"); first(s, { op: "aim", by: o.by, seat: o.by }); },
  /** by 决定 seat 的枪指谁 */
  aim(s, o, _r, a) { const seat = o.seat as number, p = s.players[seat]; if (!armed(p)) return; const cur = aimOf(p), l = (o.any ? live(s) : others(s, seat)).filter(i => !(o.fresh && i === cur)); if (!l.length) return; if (!a?.seats) { if (l.length > 1) ask(s, o, o.by, seat === o.by ? "aim" : "reaim", seats(l), { about: seat }); a = { seats: l }; } const to = a.seats![0]; point(s, seat, to, o.by); if (seat === o.by) first(s, ...glance(s, seat, to, cur !== to)); },
  equip(s, o, rnd, a) {
    const p = s.players[o.by], l = hidden(p);
    if (has(s, o.by, "Looter") && !o.asked) { const v = others(s, o.by).filter(i => s.players[i].hand.length); if (v.length) { if (a === undefined) ask(s, o, o.by, "loot", seats(v), { skip: true }); if (a?.seats) { first(s, ...(l.length ? [{ op: "show", by: o.by, at: o.at }] : []), { op: "loot", by: o.by, seat: a.seats[0] }); return; } } }
    let to = o.by; if (has(s, o.by, "Bodyguard")) { if (a === undefined) ask(s, o, o.by, "guard", seats(others(s, o.by)), { skip: true }); if (a?.seats) to = a.seats[0]; }
    void rnd; first(s, ...(l.length ? [{ op: "show", by: o.by, at: o.at }] : []), { op: "draw", by: to, c: o.c ?? 1 });
  },
  draw(s, o, rnd) { draw(s, o.by, rnd, o.c as number); },
  loot(s, o, rnd) { const h = s.players[o.seat as number].hand; if (h.length) give(s, o.seat as number, o.by, h[rnd(h.length)]); },
  limit(s, o, _r, a) { const p = s.players[o.by]; if (p.hand.length <= handLimit(p)) return; if (!a?.pick) ask(s, o, o.by, "limit", picks(uniq(p.hand))); toss(s, o.by, a!.pick as EquipId); },
  cover(s, o, _r, a) { const p = s.players[o.by]; if (!p.cover) return; const l = hidden(p); if (!l.length) { ev(s, "blown", o.by, { id: p.cover.id }); p.cover = null; return; } if (!a?.slots && l.length > 1) ask(s, o, o.by, "cover", slots(own(o.by, l))); p.cover.at = a?.slots ? a.slots[0][1] : l[0]; ev(s, "cover", o.by, { at: p.cover.at }); },
  /** 开枪或咬人，响应都结束以后 */
  shoot(s, o, rnd) {
    const a = o.a as Action, who = shooterOf(a), p = s.players[who], hits = targetsOf(s, a), bite = a.k === "bite";
    ev(s, bite ? "bite" : "shot", who, { to: hits, by: a.by, void: a.void });
    if (a.void) { if (bite) s.bitten = hits[0]; else drop(s, who); p.cards.forEach((_, i) => reveal(s, who, i)); return; }
    const keep = !bite && s.players[hits[0]]?.arms != null; if (bite) s.bitten = hits[0];
    const pierce = !bite && a.by === who && p.hand.includes("PenetratingRounds"); if (!keep && !bite && !a.sheriff) drop(s, who);
    for (const h of hits) hit(s, h, who, bite ? "bite" : "gun", rnd); if (s.result) return;
    first(s, ...(pierce ? [{ op: "pierce", by: who, to: hits }] : []), ...(a.back ? [{ op: "back", by: who, from: hits[0] }] : []), ...(a.sheriff ? [{ op: "handover", by: who }] : []));
  },
  pierce(s, o, rnd, a) { const l = (o.to as number[]).filter(i => !s.players[i].out); if (!l.length || s.players[o.by].out || !s.players[o.by].hand.includes("PenetratingRounds")) return; if (a === undefined) ask(s, o, o.by, "pierce", seats(l), { skip: true }); if (a?.seats) { toss(s, o.by, "PenetratingRounds", true); ev(s, "use", o.by, { card: "PenetratingRounds", to: a.seats[0] }); hit(s, a.seats[0], o.by, "gun", rnd); } },
  back(s, o, rnd) { hit(s, o.by, o.from as number, "gun", rnd); },
  handover(s, o, _r, a) { const p = s.players[o.by]; if (!p.gun) return; const l = others(s, o.by).filter(i => !s.players[i].gun); if (p.out || !l.length) { drop(s, o.by); return; } if (!a?.seats) ask(s, o, o.by, "handover", seats(l)); takeGun(s, a!.seats![0], o.by); first(s, { op: "aim", by: a!.seats![0], seat: a!.seats![0] }); },
  // ── 装备 ──
  gear(s, o, rnd, a) { GEAR[o.card as EquipId]!.run(s, o, rnd, a); },
  crate(s, o, _r, a) { const seat = o.by, p = s.players[seat]; if (p.out || hidden(p).length || !armed(p) && !gunsLeft(s)) return; if (a === undefined) ask(s, o, seat, armed(p) ? "crateAim" : "crateGun", seats(others(s, seat)), { skip: true }); if (a?.seats) { if (!armed(p)) { if (!gunsLeft(s)) return; takeGun(s, seat, null, s.turn); } point(s, seat, a.seats[0]); } },
  wandHide(s, o, _r, a) { const l = s.players[o.by].cards.flatMap((c, i) => canHide(c) ? [i] : []); if (!l.length) return; if (a === undefined) ask(s, o, o.by, "wandHide", slots(own(o.by, l)), { skip: true }); if (a?.slots) hide(s, o.by, a.slots[0][1]); },
  sawHit(s, o, rnd, a) { const l = live(s).filter(i => !s.players[i].cards.some(c => c.wound)); if (!l.length) return; if (!a?.seats) ask(s, o, o.by, "saw", seats(l)); hit(s, a!.seats![0], o.by, "gear", rnd); },
  serumName(s, o, _r, a) { if (!a?.pick) ask(s, o, o.by, "serum", picks(["agent", "kingpin"])); s.players.forEach((p, i) => p.cards.forEach((c, at) => { if (c.k === a!.pick) { ev(s, "named", i, { k: c.k, by: o.by }); reveal(s, i, at); } })); },
  sideShot(s, o, _r, a) { const act = s.action; if (!act) return; const who = targetOf(s, act), l = beside(s, who); if (!l.length) return; if (!a?.seats && l.length > 1) ask(s, o, who, "shield", seats(l)); act.redirect = a?.seats?.[0] ?? l[0]; act.extra = act.extra?.filter(i => i !== act.redirect); ev(s, "redirect", who, { to: act.redirect }); },
  boom(s, o, _r, a) { const act = s.action; if (!act) return; const l = beside(s, targetOf(s, act)).filter(i => i !== o.by); if (!l.length) return; if (!a?.seats && l.length > 1) ask(s, o, o.by, "boom", seats(l)); act.extra = [a?.seats?.[0] ?? l[0]]; act.boom = true; },
  // ── 晋升 ──
  promo(s, o, rnd, a) { PROMO[o.id as PromoId]!.run!(s, o, rnd, a); },
  ambassador(s, o, _r, a) { const card = o.card as EquipId; if (!a?.seats) ask(s, o, o.by, "ambassador", seats(live(s)), { card }); const to = a!.seats![0]; s.players[to].hand.push(card); secret(s, "gift", o.by, uniq([o.by, to]), { card }, { q: to }); },
  honor(s, o, _r, a) { const l = s.players.map((_, i) => i).filter(i => i !== o.by); if (!a?.seats) ask(s, o, o.by, "honor", seats(l)); medal(s, a!.seats![0]); ev(s, "honor", o.by, { q: a!.seats![0] }); },
  promote(s, o, rnd, a) {
    let i = o.i as number;
    if (a !== undefined && o.got) { const p = s.players[(s.first + i) % s.n], got = o.got as PromoId; if (a?.pick && a.pick !== got) { const j = p.promos.indexOf(a.pick as PromoId); s.promoDeck.unshift(p.promos[j]); p.promos[j] = got; ev(s, "promoted", (s.first + i) % s.n, { id: got }); } else s.promoDeck.unshift(got); i++; }
    for (; i < s.n; i++) {
      const seat = (s.first + i) % s.n, p = s.players[seat]; if (p.medals < 2) continue; p.medals -= 2; const got = s.promoDeck.pop(); if (!got) continue;
      if (p.promos.length < 2) { p.promos.push(got); ev(s, "promoted", seat, { id: got }); } else ask(s, { ...o, i, got }, seat, "third", picks([...p.promos, got]), { promo: got });
    }
    void rnd; s.step = "over"; ev(s, "over", 0);
  },
};
function give(s: State, from: number, to: number, id: EquipId) { const h = s.players[from].hand, i = h.indexOf(id); if (i < 0) return; h.splice(i, 1); s.players[to].hand.push(id); secret(s, "gift", from, uniq([from, to]), { card: id }, { q: to }); }
/** 换了瞄准以后，渗透者看装备、间谍查新目标 */
function glance(s: State, seat: number, to: number, changed: boolean): Op[] {
  if (has(s, seat, "Infiltrator") && s.players[to].hand.length && to !== seat) secret(s, "hand", seat, [seat], { cards: [...s.players[to].hand] }, { q: to });
  return changed && has(s, seat, "Spy") && probe(s, to).length ? [{ op: "spy", by: seat, seat: to }] : [];
}
OPS.spy = (s, o, _r, a) => { const l = probe(s, o.seat as number); if (!l.length) return; if (a === undefined) ask(s, o, o.by, "spy", slots(own(o.seat as number, l)), { skip: true, about: o.seat as number }); if (a?.slots) first(s, { op: "inv", by: o.by, seat: o.seat, at: a.slots[0][1] }); };
OPS.cart = (s, o, _r, a) => { const l = coverMoves(s); if (!l.length) return; if (a === undefined) ask(s, o, o.by, "cart", slots(l), { skip: true }); if (a?.slots) moveCover(s, a.slots[0], o.by); };
const coverMoves = (s: State): Slot[] => live(s).flatMap(i => { const p = s.players[i]; return p.cover ? own(i, hidden(p).filter(at => at !== p.cover!.at)) : []; });
const moveCover = (s: State, [seat, at]: Slot, by: number) => { s.players[seat].cover!.at = at; ev(s, "cover", seat, { at, by }); };

/** 装备。first 返回第一步要挑什么；null 是不用挑；字符串是现在不能用的原因 */
type Gear = { first(s: State, by: number): Spec | null | string; run: Run };
const anySlots = (s: State, f: (c: Card, seat: number, at: number) => boolean) => live(s).flatMap(i => s.players[i].cards.flatMap((c, at) => f(c, i, at) ? [[i, at] as Slot] : []));
const G = (g: Gear["first"], run: Run): Gear => ({ first: g, run });
const none = (l: unknown[], why: string, spec: Spec) => l.length ? spec : why;
const shotBy = (s: State, f: (a: Action) => string | null): string | null => { const a = s.action; return !isShot(a) || s.step !== "react" ? "有人开枪时才能用" : f(a!); };
export const GEAR: Partial<Record<EquipId, Gear>> = {
  Blackmail: G((s, by) => { const l = anySlots(s, (_c, i) => i !== by && s.players[i].arms === null); return new Set(l.map(x => x[0])).size < 2 ? "场上不够两个能换牌的人" : slots(l, 2, 2, true); }, (s, o, _r, a) => { swap(s, a!.slots![0], a!.slots![1], o.by); }),
  Coffee: G(() => null, (s, o) => { s.next.push(o.by); ev(s, "coffee", o.by); }),
  Defibrillator: G((s, by) => { const l = s.players.flatMap((p, i) => i !== by && (p.out || p.arms !== null) ? [i] : []); return none(l, "还没有人出局", seats(l)); }, (s, _o, _r, a) => { revive(s, a!.seats![0]); }),
  Disguise: G(s => seats(live(s).filter(i => !s.players[i].table.includes("Disguise"))), (s, _o, _r, a) => { s.players[a!.seats![0]].table.push("Disguise"); ev(s, "worn", a!.seats![0], { card: "Disguise" }); }),
  EvidenceBag: G((s, by) => { const l = live(s).filter(i => s.players[i].hand.length && others(s, by).some(j => j !== i)); return none(l.filter(i => i !== by), "别人手里都没有装备", seats(l.filter(i => i !== by))); }, (s, o, rnd, a) => { bag(s, o, rnd, a, "bagTo"); }),
  K9Unit: G(s => { const l = live(s).filter(i => armed(s.players[i])); return none(l, "现在没人拿着枪", seats(l)); }, (s, _o, _r, a) => drop(s, a!.seats![0])),
  MedKit: G(s => { const l = anySlots(s, c => !!c.wound); return none(l, "现在没人受伤", slots(l)); }, (s, _o, _r, a) => { const [i, at] = a!.slots![0]; delete s.players[i].cards[at].wound; ev(s, "heal", i, { at }); }),
  MetalDetector: G((s, by) => others(s, by).some(i => armed(s.players[i]) && probe(s, i).length) ? null : "没有拿枪又查得了的人", (s, o) => first(s, ...ring(s, o.by).filter(i => armed(s.players[i])).map(i => ({ op: "inv", by: o.by, seat: i })))),
  PlantedEvidence: G(s => seats(live(s)), (s, _o, _r, a) => { s.players[a!.seats![0]].table.push("PlantedEvidence"); ev(s, "worn", a!.seats![0], { card: "PlantedEvidence" }); }),
  Polygraph: G((s, by) => { const l = others(s, by).filter(i => probe(s, i).length); return none(l, "没有能查的人", seats(l)); }, (s, o, _r, a) => first(s, { op: "inv", by: o.by, seat: a!.seats![0], all: true, auto: true, mirror: true }, { op: "inv", by: a!.seats![0], seat: o.by, all: true, auto: true, mirror: true })),
  RestrainingOrder: G(s => shotBy(s, a => others(s, shooterOf(a)).some(i => i !== targetOf(s, a)) ? null : "没有别人可以改瞄"), (s, o) => { const a = s.action!; const w = shooterOf(a); a.forced = true; delete a.redirect; delete a.extra; first(s, { op: "aim", by: w, seat: w, fresh: true }, ...(a.boom ? [{ op: "boom", by: w }] : [])); void o; }),
  RiotShield: G(s => shotBy(s, a => beside(s, targetOf(s, a)).length ? null : "旁边没有人"), (s, o) => first(s, { op: "sideShot", by: o.by })),
  SmokeGrenade: G(() => null, (s, o) => { s.dir = s.dir === 1 ? -1 : 1; ev(s, "smoke", o.by, { dir: s.dir }); }),
  SurveillanceCamera: G(() => null, (s, o) => { s.players[o.by].table.push("SurveillanceCamera"); ev(s, "worn", o.by, { card: "SurveillanceCamera" }); }),
  Taser: G((s, by) => { if (s.actor !== by || s.step === "react") return "只能在自己的回合用"; const p = s.players[by]; if (p.gun || p.arms !== null) return p.gun ? "你已经有枪了" : "僵尸不能拿枪"; const l = others(s, by).filter(i => s.players[i].gun); return none(l, "别人手里都没有枪", seats(l)); }, (s, o, _r, a) => { takeGun(s, o.by, a!.seats![0], s.turn); first(s, { op: "aim", by: o.by, seat: o.by }); }),
  TruthSerum: G(s => { const l = anySlots(s, c => !c.up); return none(l, "没有盖着的底细了", slots(l)); }, (s, _o, _r, a) => reveal(s, ...a!.slots![0])),
  WalkieTalkie: G(s => live(s).some(i => armed(s.players[i])) ? seats(live(s)) : "现在没人拿着枪", (s, o, _r, a) => { for (const i of [...ring(s, o.by), o.by]) if (armed(s.players[i])) { const old = aimOf(s.players[i]), to = a!.seats![0]; point(s, i, to, o.by); s.queue.push(...glance(s, i, to, old !== to)); } }),
  Wiretap: G((s, by) => { const l = probes(s, by); return new Set(l.map(x => x[0])).size < 2 ? none(l, "没有能查的人", slots(l)) : slots(l, 2, 2, true); }, (s, o, _r, a) => first(s, ...a!.slots!.map(([seat, at]) => ({ op: "inv", by: o.by, seat, at })))),
  Helmet: G(s => shotBy(s, () => null), s => { s.action!.void = true; }),
  InspectionGloves: G(s => { const l = live(s).filter(i => hidden(s.players[i]).some(at => at !== s.players[i].cover?.at)); return none(l, "没有能看的底细", seats(l)); }, (s, o, _r, a) => { const q = a!.seats![0], p = s.players[q], l = hidden(p).filter(at => at !== p.cover?.at); l.forEach(at => s.players.forEach((_, i) => learn(s, i, p.cards[at]))); ev(s, "flash", q, { by: o.by, ks: l.map(at => [at, p.cards[at].k]) }); }),
  SecurityWand: G((s, by) => { const l = probes(s, by); return none(l, "没有能查的人", slots(l)); }, (s, o, _r, a) => { const [seat, at] = a!.slots![0]; if (s.players[seat].hand.length) secret(s, "hand", o.by, [o.by], { cards: [...s.players[seat].hand] }, { q: seat }); first(s, { op: "inv", by: o.by, seat, at }, { op: "wandHide", by: o.by }); }),
  Baton: G(s => { const l = live(s).filter(i => armed(s.players[i])); return none(l, "现在没人拿着枪", seats(l)); }, (s, o, _r, a) => first(s, { op: "aim", by: o.by, seat: a!.seats![0], any: true, fresh: true })),
  DuffelBag: G((s, by) => canDraw(s) ? seats(others(s, by), 1, Math.min(2, others(s, by).length)) : "装备牌堆空了", (s, _o, rnd, a) => a!.seats!.forEach(i => draw(s, i, rnd))),
  ExplodingRounds: G((s, by) => shotBy(s, a => a.by !== by || shooterOf(a) !== by ? "你自己开枪时才能用" : beside(s, targetOf(s, a)).some(i => i !== by) ? null : "目标旁边没有人"), (s, o) => first(s, { op: "boom", by: o.by })),
  Gunshield: G((s, by) => shotBy(s, a => targetsOf(s, a).includes(by) ? null : "别人朝你开枪时才能用"), s => { s.action!.back = true; }),
  TaintedEvidence: G(s => slots(anySlots(s, c => !c.taint && !(c.up && (c.k === "agent" || c.k === "kingpin")))), (s, _o, _r, a) => { const [i, at] = a!.slots![0]; s.players[i].cards[at].taint = true; ev(s, "taint", i, { at }); }),
  Trenchcoats: G((s, by) => seats(others(s, by), 1, others(s, by).length), (s, o, rnd, a) => a!.seats!.forEach(i => { s.players[i].cards.forEach((_, at) => hide(s, i, at, o.by)); mixHidden(s, i, rnd); })),
  TwoWayMirror: G((s, by) => { const l = probes(s, by); return none(l, "没有能查的人", slots(l)); }, (s, o, _r, a) => first(s, { op: "inv", by: o.by, seat: a!.slots![0][0], at: a!.slots![0][1], share: MAX })),
  Chainsaw: G((s, by) => { const l = anySlots(s, (c, i) => i !== by && !c.up); return none(l, "没有盖着的底细了", slots(l)); }, (s, o, rnd, a) => { const [i, at] = a!.slots![0], k = s.players[i].cards[at].k; reveal(s, i, at); if (k === "agent" || k === "kingpin") first(s, { op: "sawHit", by: o.by }); else hit(s, o.by, o.by, "gear", rnd); }),
  Crossbow: G((s, by) => { const l = others(s, by).filter(i => armed(s.players[i]) && aimOf(s.players[i]) === by && !s.players[i].cards.some(c => c.wound)); return none(l, "没有人瞄准你", seats(l)); }, (s, o, rnd, a) => hit(s, a!.seats![0], o.by, "gear", rnd)),
  Flamethrower: G(s => s.players.some(p => p.arms !== null) ? null : "场上还没有僵尸", (s, o, rnd) => s.players.forEach((p, i) => { if (p.arms !== null) hit(s, i, o.by, "gear", rnd); })),
  Machete: G((s, by) => { const l = others(s, by).filter(i => armed(s.players[i]) && !s.players[i].cards.some(c => c.up && (c.k === "agent" || c.k === "kingpin"))); return none(l, "没有拿枪又没翻出首领的人", seats(l)); }, (s, o, rnd, a) => hit(s, a!.seats![0], o.by, "gear", rnd)),
  TransfusionTube: G(s => leaders(s).length === 2 ? null : "两张首领都翻开以后才能用", (s, o) => { const [a, b] = leaders(s); if (a && b && a[0] !== b[0]) swap(s, a, b, o.by); }),
  WeaponsCrate: G(s => live(s).some(i => !hidden(s.players[i]).length && (armed(s.players[i]) || gunsLeft(s) > 0)) ? null : "没有底细全翻开且能拿枪或改瞄的人", (s, o) => first(s, ...[o.by, ...ring(s, o.by)].map(i => ({ op: "crate", by: i })))),
  ZombieMask: G((s) => { const l = live(s).filter(i => s.players[i].arms !== null); return none(l, "场上还没有僵尸", seats(l)); }, (s, o, _r, a) => {
    if (o.z === undefined) { o = { ...o, z: a!.seats![0] }; a = undefined; } const z = o.z as number, l = others(s, z); if (!a?.seats) { if (l.length) ask(s, o, o.by, "maskTo", seats(l), { about: z }); return; }
    revive(s, z); const q = a.seats[0], x = s.players[z], y = s.players[q]; x.cards.forEach(c => learn(s, z, c)); y.cards.forEach(c => learn(s, q, c)); [x.cards, y.cards] = [y.cards, x.cards]; ev(s, "swap3", o.by, { a: z, b: q });
  }),
  ZombieSerum: G(() => null, (s, o, rnd) => { hit(s, o.by, o.by, "gear", rnd); if (!s.result) first(s, { op: "serumName", by: o.by }); }),
};
const leaders = (s: State) => anySlots(s, c => c.up && (c.k === "agent" || c.k === "kingpin"));
/** 从自己左手边起绕一圈 */
const ring = (s: State, by: number) => Array.from({ length: s.n - 1 }, (_, i) => (by + 1 + i) % s.n).filter(i => !s.players[i].out);
function revive(s: State, i: number) { const p = s.players[i]; p.out = false; p.arms = null; ev(s, "revive", i); }
function bag(s: State, o: Op, rnd: Rnd, a: Answer | null | undefined, why: string) {
  if (o.from === undefined) { o = { ...o, from: a!.seats![0] }; a = undefined; } const from = o.from as number, l = others(s, o.by).filter(i => i !== from); if (!l.length) return;
  if (!a?.seats) ask(s, o, o.by, why, seats(l), { about: from }); const h = s.players[from].hand; if (h.length) give(s, from, a!.seats![0], h[rnd(h.length)]);
}
/** 晋升牌：替换自己回合的行动 */
type Promo = { first(s: State, by: number): Spec | null | string; run?: Run };
const P = (g: Promo["first"], run?: Run): Promo => ({ first: g, ...(run ? { run } : {}) });
const gunNow = (s: State, by: number) => { const p = s.players[by]; return !p.gun ? "你手里没有枪" : p.gun.hot === s.turn ? "这把枪这回合不能开" : null; };
export const PROMO: Partial<Record<PromoId, Promo>> = {
  Ambassador: P(s => canDraw(s) ? null : "装备牌堆空了", (s, o, rnd) => { const got = draw(s, o.by, rnd)[0]; if (!got) return; const h = s.players[o.by].hand; h.splice(h.lastIndexOf(got), 1); first(s, { op: "ambassador", by: o.by, card: got }); }),
  Coroner: P((s, by) => { const l = s.players.flatMap((p, i) => p.out ? own(i, [0, 1, 2]) : []); return !l.length ? "还没有人出局" : s.players[by].cards.some(c => c.k === "honest" || c.k === "crooked") ? slots(l) : "你没有能换的底细"; }, (s, o, _r, a) => { if (!o.x) { o = { ...o, x: a!.slots![0] }; a = undefined; } if (!a?.slots) ask(s, o, o.by, "coroner", slots(own(o.by, s.players[o.by].cards.flatMap((c, i) => c.k === "honest" || c.k === "crooked" ? [i] : [])))); swap(s, o.x as Slot, a!.slots![0], o.by); }),
  CrimeSceneAnalyst: P((s, by) => { const l = live(s).filter(i => s.players[i].hand.length && others(s, by).some(j => j !== i)); return none(l, "谁手里都没有装备", seats(l)); }, (s, o, rnd, a) => bag(s, o, rnd, a, "bagTo")),
  Decoy: P(s => live(s).some(i => armed(s.players[i])) ? null : "现在没人拿着枪", (s, o) => { for (const i of live(s)) if (armed(s.players[i])) point(s, i, o.by, o.by); }),
  Deputy: P((s, by) => { if (!s.players[by].hand.length) return "你手里没有装备可以弃"; const l = live(s).filter(i => s.players[i].gun && s.players[i].gun!.hot !== s.turn && !s.players[s.players[i].gun!.aim].out); return none(l, "没有能开的枪", seats(l)); }),
  Dispatcher: P((s, by) => { const l = others(s, by).filter(i => canAct(s, i)); return none(l, "没有人能替你行动", seats(l)); }, (s, _o, _r, a) => { s.doer = a!.seats![0]; ev(s, "borrow", s.actor, { q: s.doer }); }),
  EvidenceManager: P(s => canDraw(s) ? null : "装备牌堆空了", (s, o) => first(s, { op: "equip", by: o.by, c: 2 })),
  Inspector: P((s, by) => GEAR.Wiretap!.first(s, by), (s, o, r, a) => GEAR.Wiretap!.run(s, o, r, a)),
  Instructor: P((s, by) => { const l = others(s, by).filter(i => !s.players[i].gun); return gunsLeft(s) ? none(l, "大家都有枪了", seats(l)) : "桌上没有枪了"; }, (s, _o, _r, a) => first(s, { op: "arm", by: a!.seats![0] })),
  LabTechnician: P((s, by) => { const l = probes(s, by); return none(l, "没有能查的人", slots(l)); }, (s, o, _r, a) => { const [seat, at] = a!.slots![0]; first(s, { op: "inv", by: o.by, seat, at }, { op: "inv", by: o.by, seat, seen: [at] }); }),
  Negotiator: P((s, by) => { const p = s.players[by]; if (p.gun) return "你已经有枪了"; if (!p.hand.length) return "你手里没有装备"; const l = others(s, by).filter(i => s.players[i].gun); return none(l, "别人手里都没有枪", seats(l)); }, (s, o, rnd, a) => { const q = a!.seats![0], h = s.players[o.by].hand; takeGun(s, o.by, q); give(s, o.by, q, h[rnd(h.length)]); first(s, { op: "aim", by: o.by, seat: o.by }); }),
  PaperPusher: P((s, by) => s.players[by].gun || s.players[by].hand.length ? seats(others(s, by)) : "你没有东西能交", (s, o, _r, a) => {
    if (o.q === undefined) { o = { ...o, q: a!.seats![0] }; a = undefined; } const q = o.q as number, p = s.players[o.by], l = [...(p.gun && !s.players[q].gun ? ["gun"] : []), ...(p.hand.length ? ["hand"] : [])]; if (l.length === 2) l.push("both"); if (!l.length) return;
    if (!a?.pick) { if (l.length > 1) ask(s, o, o.by, "push", picks(l), { about: q }); a = { pick: l[0] }; } if (a.pick !== "gun") [...p.hand].forEach(c => give(s, o.by, q, c)); if (a.pick !== "hand") { takeGun(s, q, o.by); first(s, { op: "aim", by: q, seat: q }); }
  }),
  Paramedic: P((s, by) => GEAR.Defibrillator!.first(s, by), (s, _o, _r, a) => revive(s, a!.seats![0])),
  PeaceOfficer: P((s, by) => { if (!s.players[by].gun) return "你手里没有枪"; const l = others(s, by).filter(i => s.players[i].gun); return none(l, "别人手里都没有枪", seats(l)); }, (s, o, _r, a) => { drop(s, o.by); drop(s, a!.seats![0]); }),
  Prosecutor: P((s, by) => GEAR.TruthSerum!.first(s, by), (s, _o, _r, a) => reveal(s, ...a!.slots![0])),
  Psychologist: P((s, by) => GEAR.Baton!.first(s, by), (s, o, r, a) => GEAR.Baton!.run(s, o, r, a)),
  Recruiter: P((s, by) => { if (!s.players[by].hand.length) return "你手里没有装备可以弃"; const l = anySlots(s, c => c.up && (c.k === "honest" || c.k === "crooked")); return new Set(l.map(x => x[0])).size < 2 ? "翻开的忠诚和变节还不够换" : slots(l, 2, 2, true); }, (s, o, _r, a) => { toss(s, o.by, s.players[o.by].hand[0]); swap(s, a!.slots![0], a!.slots![1], o.by); }),
  Sharpshooter: P((s, by) => gunNow(s, by) ?? seats(others(s, by))),
  Sheriff: P((s, by) => gunNow(s, by) ?? (s.players[s.players[by].gun!.aim].out ? "你瞄准的人已经出局" : null)),
  Translator: P((s, by) => { const l = probes(s, by); return none(l, "没有能查的人", slots(l)); }, (s, o, _r, a) => first(s, { op: "inv", by: o.by, seat: a!.slots![0][0], at: a!.slots![0][1], share: 2 })),
  Warden: P(s => { const l = live(s).filter(i => s.players[i].hand.length); return none(l, "谁手里都没有装备", seats(l)); }, (s, _o, _r, a) => { const q = a!.seats![0]; [...s.players[q].hand].forEach(c => toss(s, q, c)); }),
};

// ── 能做什么 ──
export interface Choice { ok: boolean; why?: string; spec?: Spec | null }
const choice = (r: Spec | null | string): Choice => typeof r === "string" ? { ok: false, why: r } : { ok: true, spec: r };
export function acts(s: State, me: number): Record<"inv" | "arm" | "equip" | "shoot" | "bite", Choice> {
  const p = s.players[me], no = (why: string): Choice => ({ ok: false, why }), hid: Spec | null = hidden(p).length ? slots(own(me, hidden(p))) : null, inv = probes(s, me), z = p.arms !== null;
  return {
    inv: z ? no("僵尸只能咬人或拿装备") : inv.length ? { ok: true, spec: slots(inv) } : no("没有能查的底细了"),
    arm: z ? no("僵尸不能拿枪") : p.gun ? no("你已经有枪了") : (gunsLeft(s) > 0 || loanTargets(s, me).length > 0) ? { ok: true, spec: has(s, me, "Smuggler") ? null : hid } : no("桌上没有枪了"),
    equip: canDraw(s) || has(s, me, "Looter") && others(s, me).some(i => s.players[i].hand.length) ? { ok: true, spec: hid } : no("装备牌堆空了"),
    shoot: z ? no("僵尸不能开枪") : !p.gun ? no("先拿枪才能开") : p.gun.hot === s.turn ? no("这把枪这回合不能开") : s.players[p.gun.aim].out ? no("你瞄准的人已经出局") : { ok: true, spec: null },
    bite: !z ? no("只有僵尸能咬人") : p.arms === me ? no("你的手还指着自己") : s.players[p.arms!].out ? no("你盯着的人已经出局") : { ok: true, spec: null },
  };
}
const canAct = (s: State, i: number) => Object.values(acts(s, i)).some(a => a.ok);
export const promoChoice = (s: State, me: number, id: PromoId): Choice => PROMO[id] ? choice(PROMO[id]!.first(s, me)) : { ok: false, why: "一直有效，不用自己发动" };
/** 现在能不能打出手里这张 */
export function usable(s: State, me: number, id: EquipId): Choice {
  const p = s.players[me], no = (why: string): Choice => ({ ok: false, why }), g = GEAR[id];
  if (p.out) return no("你已经出局"); if (!g) return no(id === "SecretPlans" ? "拿在手里就行，不用打出" : "开完枪会问你用不用");
  if (s.ask || s.queue.length) return no("等这一步做完"); if (!["act", "react", "aim"].includes(s.step)) return no("现在不能用"); return choice(g.first(s, me));
}
/** 回合开始时的卧底本事 */
export function skill(s: State, me: number): { id: CoverId; c: Choice } | null {
  const p = s.players[me], id = p.cover?.id; if (!id || s.step !== "act" || s.actor !== me || s.doer !== me || s.began || s.ask || s.used.includes(id)) return null;
  if (id === "Hustler") return { id, c: hidden(p).length > 1 ? { ok: true, spec: null } : { ok: false, why: "盖着的底细不到两张" } };
  if (id === "Mole") { const l = p.cards.flatMap((c, i) => canHide(c) ? [i] : []); return { id, c: choice(none(l, "没有能盖回去的底细", slots(own(me, l)))) }; }
  if (id === "Sniper") return { id, c: p.gun ? { ok: true, spec: seats(others(s, me).filter(i => i !== p.gun!.aim)) } : { ok: false, why: "拿着枪才能改瞄准" } };
  if (id === "Transporter") { const l = coverMoves(s); return { id, c: choice(none(l, "没有能挪的卧底牌", slots(l))) }; } return null;
}
/** 这一步要等谁 */
export function waiting(s: State): number[] {
  if (s.step === "over") return []; if (s.ask) return [s.ask.seat]; if (s.step === "arrange") return s.players.map((_, i) => i).filter(i => !s.ready.includes(i));
  if (s.step === "react") return responders(s).filter(i => !s.passed.includes(i)); return [s.step === "act" ? s.doer : s.actor];
}
/** 手里有装备的人都要问一声；谁有没有能用的，不公开 */
const responders = (s: State) => live(s).filter(i => s.players[i].hand.length && (isShot(s.action) || i !== s.action?.by));

// ── 推进 ──
export function setup(n: number, opts: Options, rnd: Rnd, start = 0, past?: { promos: PromoId[]; medals: number }[]): State {
  if (!MIX[n]) fail(`要 ${MIN} 到 ${MAX} 个人`);
  let id = 0; const mk = (k: Kind): Card => ({ id: id++, k, up: false }), pool = shuffle([...Array(MIX[n]).fill("honest"), ...Array(MIX[n]).fill("crooked")] as Kind[], rnd);
  // 两张首领混进 N−2 张普通底细，一人先发一张：保证首领不在同一个人手里
  const lead = shuffle([...pool.splice(0, n - 2), "agent", "kingpin"] as Kind[], rnd), deck = shuffle(deckOf(opts.module), rnd), covers = shuffle(COVER_IDS.filter(c => c !== "Smuggler" || opts.smuggler), rnd);
  const promo = opts.module === "promoted", held = past?.flatMap(p => p.promos) ?? [], promoDeck = promo ? shuffle(PROMO_IDS.filter(p => !held.includes(p)), rnd) : [];
  const players: Player[] = Array.from({ length: n }, (_, i) => ({ cards: shuffle([mk(lead[i]), mk(pool.pop()!), mk(pool.pop()!)], rnd), hand: [deck.pop()!], table: [], gun: null, arms: null, out: false, cover: opts.module === "undercover" ? { id: covers[i], at: 0 } : null, promos: promo ? [...past?.[i]?.promos ?? []] : [], medals: promo ? past?.[i]?.medals ?? 1 : 0, knows: [] }));
  if (promo && opts.firstPromo) players.forEach(p => { if (!p.promos.length) p.promos.push(promoDeck.pop()!); });
  const s: State = { n, opts, players, deck, discard: [], spare: pool.length, dir: 1, turn: 0, actor: start, doer: start, step: "arrange", ready: [], action: null, stirred: false, passed: [], ask: null, queue: [], next: [], began: false, used: [], bitten: null, promoDeck, result: null, events: [], seq: 0, askSeq: 0, first: start };
  ev(s, "deal", start); return s;
}
function begin(s: State, seat: number) { s.turn++; s.actor = s.doer = seat; s.step = "act"; s.began = false; s.used = []; s.bitten = null; s.action = null; ev(s, "turn", seat); }
function endTurn(s: State) {
  if (s.next.length) { const i = s.next.shift()!; if (!s.players[i].out) { begin(s, i); return; } return endTurn(s); }
  let i = s.actor; do i = (i + s.dir + s.n) % s.n; while (s.players[i].out); begin(s, i);
}
/** 把排着的事做完，停在要等人的地方 */
function run(s: State, rnd: Rnd) {
  for (let guard = 0; guard < 500; guard++) {
    if (s.ask || s.step === "over") return;
    if (!s.result) {
      const both = s.players.findIndex(p => !p.out && p.cards.some(c => c.k === "agent") && p.cards.some(c => c.k === "kingpin")); if (both >= 0) { finish(s, null, [both], "both"); continue; }
      const over = s.players.findIndex(p => !p.out && p.hand.length > handLimit(p)); if (over >= 0 && s.queue[0]?.op !== "limit") first(s, { op: "limit", by: over });
      const bare = s.players.findIndex(p => p.cover && !p.out && p.cards[p.cover.at].up); if (bare >= 0 && s.queue[0]?.op !== "cover") first(s, { op: "cover", by: bare });
    }
    const o = s.queue.shift(); if (o) { step(s, o, rnd); continue; }
    if (s.step === "react") { settle(s, rnd); if (s.step === "react" && !s.queue.length && !s.ask) return; continue; }
    if (s.used.includes("done")) { s.used = s.used.filter(x => x !== "done"); toAim(s); continue; }
    if (s.used.includes("end")) { endTurn(s); continue; }
    if (s.step === "act" && s.players[s.actor].out) { endTurn(s); continue; }
    if (s.step === "act" && s.players[s.doer].out) { s.used.push("done"); continue; }
    if (s.step === "aim" && !mustAim(s)) { leave(s); continue; }
    return;
  }
  throw Error("结算没有停下来");
}
function step(s: State, o: Op, rnd: Rnd, a?: Answer | null) { try { OPS[o.op](s, o, rnd, a); } catch (e) { if (e !== again) throw e; } }
const mustAim = (s: State) => armed(s.players[s.actor]) && others(s, s.actor).length > 0;
/** 回合最后可以改瞄。刚拿枪时已经瞄过、中间什么都没发生，就不再问一遍。 */
function toAim(s: State) { s.action = null; s.doer = s.actor; if (s.players[s.actor].out || !mustAim(s) || s.used.includes("aimed")) leave(s); else s.step = "aim"; }
function leave(s: State) { s.step = "aim"; s.used.push("end"); if (!s.players[s.actor].out && has(s, s.actor, "Transporter")) s.queue.push({ op: "cart", by: s.actor }); }
/** 宣布的行动现在还做得成吗 */
function valid(s: State, a: Action): boolean {
  const p = s.players[a.by]; if (p.out) return false;
  if (isShot(a)) { const w = s.players[shooterOf(a)]; return !w.out && (a.k === "bite" ? w.arms !== null : !!w.gun) && targetsOf(s, a).length > 0; }
  if (a.k === "promo") { const c = promoChoice(s, a.by, a.promo!); return c.ok && (!c.spec || fits(c.spec, a.first)); }
  if (a.k === "inv") return probe(s, a.seat!).includes(a.at!); return acts(s, a.by)[a.k as "arm" | "equip"].ok;
}
/** 宣布以后，等手里有装备的人都表过态再做 */
function settle(s: State, _rnd: Rnd) {
  const a = s.action; if (!a) { s.step = "act"; return; }
  if (!valid(s, a)) { ev(s, "fizzle", a.by, { k: a.k }); s.action = null; s.step = "act"; s.stirred = false; if (a.forced || a.void) s.used.push("done"); else if (!canAct(s, a.by)) s.used.push("done"); return; }
  if (responders(s).some(i => !s.passed.includes(i))) return;
  s.step = "act"; s.action = null; s.stirred = false; s.used.push("done"); const by = a.by;
  if (isShot(a)) first(s, { op: "shoot", by, a }); else if (a.k === "inv") first(s, { op: "inv", by, seat: a.seat, at: a.at, act: true }); else if (a.k === "promo") { if (a.promo === "Dispatcher") s.used = s.used.filter(x => x !== "done"); step(s, { op: "promo", by, id: a.promo }, _rnd, a.first); } else first(s, { op: a.k, by, at: a.at, act: true });
}
function declare(s: State, a: Action) { s.began = true; s.action = a; s.passed = []; s.stirred = false; s.step = "react"; const shot = isShot(a); ev(s, "act", a.by, { k: a.k, ...(shot ? { to: targetOf(s, a), gun: shooterOf(a) } : a.k === "inv" ? { q: a.seat, at: a.at } : {}), ...(a.promo ? { promo: a.promo } : {}) }); }

export function apply(s: State, me: number, m: Move, rnd: Rnd): State {
  const p = s.players[me]; if (!p) fail("你不在这局里"); if (!m || typeof m !== "object") fail("请求格式错误"); if (s.step === "over") { if (m.type !== "SAY") fail("这局已经结束"); }
  switch (m.type) {
    case "READY": if (s.step !== "arrange" || s.ready.includes(me)) fail("已经准备好了"); s.ready.push(me); if (s.ready.length === s.n) begin(s, s.actor); break;
    case "ARRANGE": { if (s.step !== "arrange" || s.ready.includes(me)) fail("开局以后不能再换位置"); if (!Array.isArray(m.order) || [...m.order].sort().join() !== "0,1,2") fail("位置不对"); p.cards = m.order.map(i => p.cards[i]); break; }
    case "COVER": if (s.step !== "arrange" || s.ready.includes(me) || !p.cover) fail("现在不能放卧底牌"); if (![0, 1, 2].includes(m.at)) fail("位置不对"); p.cover!.at = m.at; break;
    case "SAY": { const q = s.players[m.seat]; if (!q || p.out && !s.result && false) fail("没有这个人"); if (!["honest", "crooked", "agent", "kingpin", "good", "bad"].includes(m.k) || !Number.isInteger(m.at) || m.at < -1 || m.at > 2) fail("说法不对"); ev(s, "say", me, { q: m.seat, at: m.at, k: m.k }); return s; }
    case "ANSWER": {
      const k = s.ask; if (!k || k.seat !== me || k.id !== m.id) fail("这一步已经过去了"); if (m.answer === null ? !k!.skip : !fits(k!, m.answer)) fail("请按提示选");
      s.ask = null; const o = s.queue.shift()!; step(s, o, rnd, m.answer); break;
    }
    case "USE": {
      if (!p.hand.includes(m.card)) fail("你手里没有这张装备"); const c = usable(s, me, m.card); if (!c.ok) fail(c.why!); if (c.spec && !fits(c.spec, m.first)) fail("请先选好对象");
      const h = p.hand; h.splice(h.indexOf(m.card), 1); if (!EQUIPS[m.card].stays) s.discard.push(m.card); ev(s, "use", me, { card: m.card, ...(m.first?.seats ? { to: m.first.seats[0], tos: m.first.seats } : {}), ...(m.first?.slots ? { slots: m.first.slots } : {}) });
      if (s.step === "react") { s.passed = []; s.stirred = true; } step(s, { op: "gear", by: me, card: m.card }, rnd, m.first); break;
    }
    case "PASS": if (s.step !== "react" || s.ask || !responders(s).includes(me) || s.passed.includes(me)) fail("现在不用表态"); s.passed.push(me); break;
    default: {
      if (s.ask) fail("等这一步做完");
      if (m.type === "CHANGE") { if (s.step !== "react" || s.action?.by !== me || !s.stirred || s.action.forced || s.action.void) fail("现在不能换行动"); ev(s, "rethink", me); s.action = null; s.step = "act"; break; }
      if (m.type === "AIM") { if (s.step !== "aim" || s.actor !== me) fail("现在不用瞄准"); const old = aimOf(p); if (!others(s, me).includes(m.seat)) fail("请瞄准场上的其他人"); if (p.arms !== null && s.bitten === m.seat && others(s, me).length > 1) fail("咬过以后要换一个目标"); if (old !== m.seat) point(s, me, m.seat); first(s, ...glance(s, me, m.seat, old !== m.seat)); leave(s); break; }
      if (m.type === "SKILL") {
        const k = skill(s, me); if (!k || k.id !== m.id) fail("现在不能用这个本事"); if (!k!.c.ok) fail(k!.c.why!); if (k!.c.spec && !fits(k!.c.spec, m.first)) fail("请先选好对象"); s.used.push(m.id); ev(s, "skill", me, { id: m.id });
        if (m.id === "Hustler") mixHidden(s, me, rnd); if (m.id === "Mole") hide(s, me, m.first!.slots![0][1]); if (m.id === "Sniper") { const old = aimOf(p); point(s, me, m.first!.seats![0]); void old; } if (m.id === "Transporter") moveCover(s, m.first!.slots![0], me); break;
      }
      if (s.step !== "act" || s.doer !== me) fail("还没轮到你");
      if (m.type === "REST") { if (canAct(s, me) || p.promos.some(id => me === s.actor && promoChoice(s, me, id).ok)) fail("你还有能做的行动"); ev(s, "rest", me); s.began = true; s.used.push("done"); break; }
      if (m.type !== "ACT") fail("没有这个操作"); const x = m as Extract<Move, { type: "ACT" }>;
      if (x.a === "promo") {
        if (me !== s.actor || !p.promos.includes(x.promo)) fail("你没有这张晋升牌"); const c = promoChoice(s, me, x.promo); if (!c.ok) fail(c.why!); if (c.spec && !fits(c.spec, x.first)) fail("请先选好对象");
        if (x.promo === "Sharpshooter") { const old = p.gun!.aim, to = x.first!.seats![0]; if (old !== to) point(s, me, to); declare(s, { k: "shoot", by: me, promo: x.promo }); }
        else if (x.promo === "Sheriff") declare(s, { k: "shoot", by: me, promo: x.promo, sheriff: true });
        else if (x.promo === "Deputy") { toss(s, me, p.hand[0]); declare(s, { k: "shoot", by: me, promo: x.promo, gun: x.first!.seats![0] }); }
        else declare(s, { k: "promo", by: me, promo: x.promo, ...(x.first ? { first: x.first } : {}) }); break;
      }
      const c = acts(s, me)[x.a]; if (!c) fail("没有这个行动"); if (!c.ok) fail(c.why!);
      if (x.a === "inv") { if (!fits(c.spec!, { slots: [[x.seat, x.at]] })) fail("这张底细现在不能查"); declare(s, { k: "inv", by: me, seat: x.seat, at: x.at }); }
      else if (x.a === "arm" || x.a === "equip") { if (c.spec && x.at !== undefined && !fits(c.spec, { slots: [[me, x.at]] })) fail("请选自己一张盖着的底细"); declare(s, { k: x.a, by: me, ...(x.at !== undefined ? { at: x.at } : {}) }); }
      else declare(s, { k: x.a, by: me });
    }
  }
  run(s, rnd); return s;
}

// ── 每个人看到的 ──
export interface CardView { up: boolean; k: Kind | null; as?: Kind; wound?: true; taint?: true; mine?: true; /** 盖着但我看过 */ seen?: true }
export interface PlayerView { cards: CardView[]; hand: EquipId[] | null; held: number; table: EquipId[]; aim: number | null; gun: boolean; cold?: boolean; zombie: boolean; out: boolean; cover: { id: CoverId; at: number } | null; promos: PromoId[]; medals: number; side: Side | null }
export interface View {
  n: number; opts: Options; me: number; players: PlayerView[]; deck: number; discard: EquipId[]; guns: number; dir: 1 | -1; turn: number; actor: number; doer: number; step: Step; ready: number[]; next: number[]; bitten: number | null;
  action: (Omit<Action, "first" | "at"> & { targets?: number[]; at?: number }) | null; stirred: boolean; ask: Ask | null; asking: { seat: number; why: string } | null; mayPass: boolean; result: State["result"]; events: Ev[]; seq: number;
  acts: Record<string, Choice> | null; promos: Partial<Record<PromoId, Choice>>; skill: ReturnType<typeof skill>; usable: Partial<Record<EquipId, Choice>>; rest: boolean;
}
/** 会露底的提问，只告诉别人他在想 */
const QUIET = ["pierce"];
export function viewFor(s: State, me: number): View {
  const end = !!s.result, mine = s.players[me];
  return {
    n: s.n, opts: s.opts, me, deck: s.deck.length, discard: s.discard, guns: gunsLeft(s), dir: s.dir, turn: s.turn, actor: s.actor, doer: s.doer, step: s.step, ready: s.ready, next: s.next, bitten: s.bitten, stirred: s.stirred, result: s.result, seq: s.seq,
    players: s.players.map((p, i) => ({
      cards: p.cards.map(c => { const own = i === me, seen = !own && !c.up && !!mine?.knows.includes(c.id), k = c.up || own || seen || end ? c.k : null; return { up: c.up, k, ...(k && counts(p, c) !== k ? { as: counts(p, c) } : {}), ...(c.wound ? { wound: c.wound } : {}), ...(c.taint ? { taint: c.taint } : {}), ...(own ? { mine: true as const } : {}), ...(seen ? { seen: true as const } : {}) }; }),
      hand: i === me || end ? p.hand : null, held: p.hand.length, table: p.table, aim: aimOf(p), gun: !!p.gun, ...(p.gun && p.gun.hot === s.turn ? { cold: true } : {}), zombie: p.arms !== null, out: p.out, cover: p.cover, promos: p.promos, medals: p.medals, side: i === me || end ? sideOf(s, i) : null,
    })),
    action: s.action ? (({ first: _f, ...a }) => ({ ...a, ...(isShot(s.action) ? { targets: targetsOf(s, s.action!) } : {}) }))(s.action) : null,
    ask: s.ask?.seat === me ? s.ask : null, asking: s.ask ? { seat: s.ask.seat, why: QUIET.includes(s.ask.why) ? "think" : s.ask.why } : null, mayPass: s.step === "react" && !s.ask && !!mine && responders(s).includes(me) && !s.passed.includes(me),
    events: s.events.slice(-70).map(e => { if (!e.only) return e; const { only, x, ...rest } = e; return only.includes(me) ? { ...rest, ...x } : rest; }),
    acts: mine && s.step === "act" && s.doer === me && !s.ask ? acts(s, me) : null, promos: mine && s.step === "act" && s.actor === me && s.doer === me && !s.ask ? Object.fromEntries(mine.promos.map(id => [id, promoChoice(s, me, id)])) : {},
    skill: mine ? skill(s, me) : null, usable: mine ? Object.fromEntries(uniq(mine.hand).map(id => [id, usable(s, me, id)])) : {}, rest: !!mine && s.step === "act" && s.doer === me && !s.ask && !canAct(s, me),
  };
}
