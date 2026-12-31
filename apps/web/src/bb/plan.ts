import { CONS, GEARS, GRID68, loners, pairsFor, postable, RED, ROLES, sums, valName, YEL, type Answer, type ConsId, type GearId, type Move, type Solo, type Special, type State, type View, type WireView, type With } from "../../../../packages/bomb-busters/src/engine.ts";
import { wireVal } from "./art.tsx";
import { asking, say, spotOf, tagSay, type Name } from "./words.ts";

/** 正在做哪件事。没选就是普通剪线。 */
export type Mode = { k: "cut"; with?: With; xy?: "gear" | "role" } | { k: "solo"; solo: Solo; fast?: boolean } | { k: "red" } | { k: "special"; s: Special } | { k: "gear"; id: GearId } | { k: "walkie" | "radar" | "coffee" | "accuse" | "pass" | "cons" | "name" | "foul" };
export interface Picked { own: number[]; their: number[]; seats: number[]; val: number | null; pick: string | null }
export const NONE: Picked = { own: [], their: [], seats: [], val: null, pick: null };
export interface Plan {
  title: string; /** 大按钮上的字 */ go: string; /** 选齐了才有 */ move: Move | null; danger?: boolean; /** 能退出来 */ back?: boolean;
  own?: Set<number>; ownMax?: number; pairs?: [number, number][]; their?: Set<number>; theirMax?: number; /** 只能在同一架上挑 */ same?: boolean; /** 点一根就是整架 */ whole?: boolean; /** 点哪根都算点这个人 */ asSeat?: boolean; free?: boolean;
  vals?: number[]; seats?: number[]; seatMax?: number; stands?: number[]; picks?: [string, string][]; 
}
const mine = (v: View) => v.players[v.me]?.stands.flatMap(i => v.stands[i].wires) ?? [];
const all = (v: View) => v.stands.flatMap(s => s.wires);
const targets = (v: View, tool: boolean) => new Set(v.stands.flatMap(s => s.seat === v.me ? [] : s.wires.filter(w => !w.cut && !w.no && !(tool && (w.x || w.flip))).map(w => w.id)));
const mates = (v: View) => v.players.flatMap((p, i) => i !== v.me && p.alive ? [i] : []);
const eng = (v: View) => v as unknown as State;
/** 剪这个数字要不要先选两张牌、选把氧气交给谁 */
const needs = (v: View, val: number) => ({ cards: v.id === 47 ? sums(v.nums, val) : [], to: v.id === 49 ? mates(v) : [] });

export function makePlan(v: View, mode: Mode | null, p: Picked, name: Name): Plan | null {
  const a = v.ask, me = v.me; if (me < 0) return null;
  if (a) {
    const w = asking(v, a, name), send = (answer: Answer): Move => ({ type: "ANSWER", id: a.id, answer }), slot = p.own[0], base = { title: w.title };
    if (a.k === "cell") return { ...base, go: p.pick ? w.go : "先选一格", picks: a.picks!.map(k => { const [r, c] = k.split(":").map(Number), g = v.id === 68 ? GRID68[r] : null; return [k, g ? `和 ${say(g[1 - c] as number)} 一对，${g[2] > 0 ? "进一格" : g[2] < 0 ? "退一格" : "不动"}` : k]; }), move: p.pick ? send({ pick: p.pick }) : null };
    if (a.k === "link") return { ...base, go: p.pick ? w.go : "先选一组", picks: a.picks!.map(k => [k, k]), move: p.pick ? send({ pick: p.pick }) : null };
    if (a.k === "side" || a.k === "face") return { ...base, go: p.pick ? `${w.go}${p.pick === "left" ? "左边" : "右边"}` : "先选一边", picks: [["left", "左边"], ["right", "右边"]], move: p.pick ? send({ pick: p.pick }) : null };
    if (a.k === "rotate") return { ...base, go: p.pick ? `就这样：${p.pick === "left" ? "往左转" : p.pick === "right" ? "往右转" : "不转"}` : "先选一个", picks: [["left", "往左转"], ["stay", "不转"], ["right", "往右转"]], move: p.pick ? send({ pick: p.pick }) : null };
    if (a.k === "cons") return { ...base, go: p.pick ? `挑「${CONS[p.pick as ConsId].name}」` : "先挑一张", picks: a.picks!.map(c => [c, CONS[c as ConsId].name]), move: p.pick ? send({ pick: p.pick }) : null };
    if (a.k === "stand" || a.k === "heart") return { ...base, go: p.seats.length ? `${w.go}${v.players[me].stands.indexOf(p.seats[0]) ? "下面" : "上面"}这架` : "点一架自己的线", stands: a.seats!, move: p.seats.length ? send({ seat: p.seats[0] }) : null };
    if (a.k === "who") return { ...base, go: p.seats.length ? `${w.go}：${name(p.seats[0])}` : "点一个人", seats: a.seats!, move: p.seats.length ? send({ seat: p.seats[0] }) : null };
    if (a.k === "card") return { ...base, go: p.val === null ? "先挑一张牌" : !p.seats.length ? "再点一位队友" : `把 ${p.val} 送给${name(p.seats[0])}`, vals: a.vals!, seats: a.seats!, move: p.val !== null && p.seats.length ? send({ val: p.val, seat: p.seats[0] }) : null };
    if (a.slots && a.vals) { const bad = slot !== undefined && wireVal(all(v).find(q => q.id === slot)!) === p.val; return { ...base, go: slot === undefined ? "先点一根线" : p.val === null ? "再选一个它不是的数字" : bad ? "要选它不是的数字" : `告诉大家：这根不是 ${p.val}`, own: new Set(a.slots), ownMax: 1, vals: a.vals, move: slot !== undefined && p.val !== null && !bad ? send({ slot, val: p.val }) : null }; }
    if (a.vals) return { ...base, go: p.val === null ? "先选一个" : `${w.go} ${say(p.val)}`, vals: a.vals, move: p.val === null ? null : send({ val: p.val }) };
    return { ...base, go: slot === undefined ? "点自己一根线" : w.go, own: new Set(a.slots), ownMax: 1, move: slot === undefined ? null : send({ slot }) };
  }
  const can = v.can; if (!can || v.asking) return null;
  if (mode && mode.k !== "cut") {
    switch (mode.k) {
      case "solo": { const { solo: s } = mode, own = new Set(s.slots), slots = mode.fast && s.slots.length > 2 ? s.slots.slice(0, 2) : s.slots, extra = pay(v, s.val, p); return { title: s.guess ? `你猜看不见的那根也是 ${say(s.val)}。猜错当场爆炸` : mode.fast ? `用快速通行证，剪掉手里两根 ${s.val}` : `剩下的 ${slots.length} 根${s.val === YEL ? "黄线" : " " + s.val} 都在你手里，可以一次剪完`, own, ownMax: 0, back: true, danger: s.guess, ...extra.plan, go: extra.miss ?? `剪掉 ${slots.length} 根 ${say(s.val)}`, move: extra.miss ? null : { type: "SOLO", slots, val: s.val, ...(mode.fast ? { fast: true } : {}), ...extra.move } }; }
      case "red": { const guess = mine(v).some(w => !w.cut && w.flip); return { title: guess ? "看不见的那根也当成红线，一起亮出来。猜错当场爆炸" : "手里只剩红线了，亮出来就安全了", go: "亮出红线", back: true, danger: guess, move: { type: "RED" } }; }
      case "special": { const { s } = mode, want = s.k === "red3" || s.k === "red1" ? RED : s.k === "yellow1" || s.k === "yellow3" ? YEL : s.val!, soft = s.k === "yellow1" || s.k === "yellow3", l = [...p.own, ...p.their], one = s.count === 1; return { title: one ? `指队友一根线，说它是${valName(want)}。${soft ? "错了引爆盘走一格，是红线就爆炸" : "说错当场爆炸"}` : `指出全部 ${s.count} 根${want > 12 ? valName(want) : ` ${want}`}，自己手里的也要点上。${soft ? "错了引爆盘走一格" : "错一根就爆炸"}`, own: one ? undefined : new Set(mine(v).filter(w => !w.cut).map(w => w.id)), ownMax: s.count, their: new Set(all(v).filter(w => !w.cut && !mine(v).includes(w)).map(w => w.id)), theirMax: s.count, free: true, back: !s.must, danger: !soft, go: l.length < s.count ? `点出 ${s.count} 根（${l.length}／${s.count}）` : one ? `${spotOf(v, l[0], name)}是${valName(want)}` : `就是这 ${s.count} 根`, move: l.length === s.count ? { type: "SPECIAL", slots: l, ...(s.k === "red1" ? { red: true } : {}) } : null }; }
      case "walkie": return swapPlan(v, p, name, (slot, seat) => ({ type: "SKILL", slot, seat }));
      case "radar": return { title: "报一个数字，每个线架都会回答有没有", go: p.val === null ? "先选一个数字" : `找一找 ${p.val}`, vals: seq12, back: true, move: p.val === null ? null : { type: "SKILL", val: p.val } };
      case "coffee": return { title: "跳过这回合。下一个让谁来", go: p.seats.length ? `下一个：${name(p.seats[0])}` : "点一位队友", seats: mates(v), back: true, move: p.seats.length ? { type: "COFFEE", seat: p.seats[0] } : null };
      case "accuse": return { title: "谁是短板？他的约束是什么？说错引爆盘走一格", go: !p.seats.length ? "先点一位队友" : p.pick === null ? "再选一条约束" : `短板是${name(p.seats[0])}`, seats: v.players.flatMap((_, i) => i === me ? [] : [i]), picks: (["A", "B", "C", "D", "E"] as ConsId[]).filter(c => c !== v.players[me].cons).map(c => [c, CONS[c].name]), back: true, move: p.seats.length && p.pick !== null ? { type: "ACCUSE", seat: p.seats[0], cons: p.pick as ConsId } : null };
      case "pass": return { title: can.pass === "free" ? "这回合没有能剪的，跳过不罚" : can.pass === "boom" ? "手里只剩不能剪的线，跳过就爆炸" : `跳过，引爆盘走${can.pass === "dial2" ? "两" : "一"}格`, go: "跳过这回合", back: true, danger: can.pass !== "free", move: { type: "PASS" } };
      case "cons": return { title: v.id === 61 ? "把你的约束换成另外一张，引爆盘走一格" : "换一张新的约束，所有人都要遵守", go: "换约束", back: true, danger: v.id === 61, move: { type: "CONS" } };
      case "foul": return { title: "有人把数字说出口了？引爆盘走一格", go: "有人说了数字", back: true, danger: true, move: { type: "FOUL" } };
      case "name": return { title: `没人抢的话，由你点一个人来剪 ${v.top}`, go: p.seats.length ? `让${name(p.seats[0])}来剪` : "点一个人", seats: [me, ...mates(v)].filter(i => v.players[i].alive), back: true, move: p.seats.length ? { type: "NAME", seat: p.seats[0] } : null };
      case "gear": return gearPlan(v, mode.id, p, name);
    }
  }
  if (!can.turn) return null;
  // ── 剪线 ──
  const m = mode?.k === "cut" ? mode : { k: "cut" as const, with: undefined, xy: undefined }, k = m.with === "double" ? 2 : m.with === "triple" || m.with === "3" ? 3 : 1, whole = m.with === "5", tool = !!m.with || !!m.xy, own = mine(v).filter(w => !w.cut && !w.why && wireVal(w) !== RED && !(m.with && wireVal(w) === YEL) && !(tool && w.flip) && !(v.danger && wireVal(w) === v.danger)), picked = p.own.map(id => mine(v).find(w => w.id === id)!).filter(Boolean), blind = picked[0]?.flip, vals = picked.map(w => w.flip ? p.val ?? 0 : wireVal(w)), their = new Set(k === 1 ? targets(v, tool) : v.stands.flatMap(s => { const l = s.wires.filter(w => targets(v, tool).has(w.id)); return l.length > 1 ? l.map(w => w.id) : []; })), room = p.their.length ? v.stands.find(s => s.wires.some(w => w.id === p.their[0]))!.wires.filter(w => their.has(w.id)).length : 99, need = whole ? 1 : Math.min(k, room), enough = whole ? p.their.length > 0 : k === 1 ? p.their.length === 1 : p.their.length === need, xyOk = !m.xy || picked.length === 2 && vals[0] !== vals[1];
  // 自己没有一根现在能剪的，或者队友那边一根都不能指（比如约束「不碰最左边」）：别再叫人点线，直接指给他能按的
  if (!tool && (!own.length || can.stuck)) return { title: can.red ? "手里只剩红线了，点「亮出红线」" : can.pass ? "你的线现在都剪不了，点「跳过」或者用装备" : "你的线现在都剪不了，看看装备", go: "没有能剪的线", own: new Set(), move: null };
  const tname = m.with ? m.with === "double" || m.with === "triple" ? ROLES[m.with].name : GEARS[m.with].name : m.xy ? GEARS["10"].name : "", extra = vals[0] && !m.xy ? pay(v, vals[0], p) : { miss: null, plan: {}, move: {} };
  const title = blind ? "这根你自己看不见。先说它是几，再点队友一根。猜错当场爆炸" : !picked.length ? tool ? `${tname}：先点${m.xy ? "自己两根不一样的线" : "自己一根线"}` : v.need !== null ? `你来剪 ${v.need}：先点自己的 ${v.need}` : "轮到你：先点自己一根线，再点队友一根" : m.xy && picked.length < 2 ? "再点自己一根不一样的线" : !enough ? whole ? "点一个队友的线架" : k > 1 ? `在队友同一架上点 ${need} 根（${p.their.length}／${need}）` : `点队友一根线，猜它${m.xy ? `是 ${vals[0]} 或 ${vals[1]}` : `也是${vals[0] > 12 ? "黄线" : ` ${vals[0]}`}`}` : extra.miss ?? (k > 1 || whole ? `里面有一根是 ${vals[0]} 就算剪中` : "选好了，下剪吧");
  const go = !picked.length ? "先点自己一根线" : blind && p.val === null ? "先说它是几" : m.xy && !xyOk ? "要两根不一样的" : !enough ? "再点队友的线" : extra.miss ?? (whole ? `探测${name(v.stands.find(s => s.wires.some(w => w.id === p.their[0]))!.seat)}整架有没有 ${vals[0]}` : k > 1 ? `探测这 ${p.their.length} 根有没有 ${vals[0]}` : `剪${spotOf(v, p.their[0], name)}，说它是 ${m.xy ? `${vals[0]} 或 ${vals[1]}` : say(vals[0])}`);
  const legalOwn = picked.every(w => own.some(q => q.id === w.id)), legalTargets = p.their.every(id => their.has(id));
  const ready = legalOwn && legalTargets && picked.length === (m.xy ? 2 : 1) && vals.every(Boolean) && xyOk && enough && !extra.miss;
  const last = m.xy && picked.length ? picked[picked.length - 1] : null; // 二选一要两根不一样的，一样的就不让点
  return { title, go, own: new Set(own.filter(w => !last || p.own.includes(w.id) || wireVal(w) !== wireVal(last)).map(w => w.id)), ownMax: m.xy ? 2 : 1, their, theirMax: k, same: k > 1, whole, back: tool, danger: !!blind, ...(blind ? { vals: [...seq12, ...(v.yellows ? [YEL] : [])] } : {}), ...extra.plan, move: ready ? { type: "CUT", own: p.own[0], val: vals[0], ...(m.xy ? { own2: p.own[1], val2: vals[1], xy: m.xy } : {}), at: p.their, ...(m.with ? { with: m.with } : {}), ...extra.move } : null };
}
const seq12 = Array.from({ length: 12 }, (_, i) => i + 1);
function pay(v: View, val: number, p: Picked): { miss: string | null; plan: Partial<Plan>; move: { cards?: number[]; to?: number } } {
  const n = needs(v, val);
  if (n.cards.length) { const key = p.pick && n.cards.some(c => c.join() === p.pick) ? p.pick : n.cards.length === 1 ? n.cards[0].join() : null; return { miss: key ? null : `选两张牌算出 ${val}`, plan: n.cards.length > 1 ? { picks: n.cards.map(c => [c.join(), `${c[0]} ${c[0] + c[1] === val ? "＋" : "－"} ${c[1]}`]) } : {}, move: key ? { cards: key.split(",").map(Number) } : {} }; }
  if (n.to.length) { const to = n.to.length === 1 ? n.to[0] : p.seats[0]; return { miss: to === undefined ? `${val} 瓶氧气交给谁` : null, plan: n.to.length > 1 ? { seats: n.to } : {}, move: to === undefined ? {} : { to } }; }
  return { miss: null, plan: {}, move: {} };
}
function swapPlan(v: View, p: Picked, name: Name, move: (slot: number, seat: number) => Move): Plan {
  const own = new Set(mine(v).filter(w => !w.cut && !w.x && !w.flip).map(w => w.id)); return { title: !p.own.length ? "先点自己要换出去的线" : "再点一位队友。他会选一根还给你，大家只看得到位置", go: !p.own.length ? "先点自己一根线" : !p.seats.length ? "再点一位队友" : `和${name(p.seats[0])}换`, own, ownMax: 1, seats: mates(v).filter(i => v.players[i].stands.some(k => v.stands[k].wires.some(w => !w.cut && !w.x && !w.flip))), back: true, move: p.own.length && p.seats.length ? move(p.own[0], p.seats[0]) : null };
}
function gearPlan(v: View, id: GearId, p: Picked, name: Name): Plan {
  const g = GEARS[id], me = v.me, own = (l: number[], go: string, done: (l: number[]) => Move): Plan => ({ title: g.text, go: p.own.length ? go : "点自己一根线", own: new Set(l), ownMax: 1, back: true, move: p.own.length ? done(p.own) : null });
  switch (id) {
    case "1": case "12": { const pairs = pairsFor(eng(v), me, id === "12"); return { title: `点自己相邻的两根${id === "12" ? "一样" : "不一样"}的线`, go: p.own.length === 2 ? `挂上「${id === "12" ? "＝" : "≠"}」` : "点挨着的两根", own: new Set(pairs.flat()), ownMax: 2, pairs, back: true, move: p.own.length === 2 ? { type: "GEAR", id, slots: p.own } : null }; }
    case "2": return swapPlan(v, p, name, (slot, seat) => ({ type: "GEAR", id, slots: [slot], seat }));
    case "4": return own(postable(eng(v), me), "提示放在这根", slots => ({ type: "GEAR", id, slots })); case "2-2": return own(loners(eng(v), me), "这个数只有这一根", slots => ({ type: "GEAR", id, slots }));
    case "7": return { title: "让一到两位的随身装备能再用一次", go: p.seats.length ? `给${p.seats.map(name).join("和")}充电` : "点一到两个人", seats: v.players.flatMap((q, i) => q.used ? [i] : []), seatMax: 2, back: true, move: p.seats.length ? { type: "GEAR", id, seats: p.seats } : null };
    case "8": return { title: "报一个数字，每个线架都会回答有没有", go: p.val === null ? "先选一个数字" : `找一找 ${p.val}`, vals: seq12, back: true, move: p.val === null ? null : { type: "GEAR", id, val: p.val } };
    case "11": return { title: "跳过这回合。下一个让谁来", go: p.seats.length ? `下一个：${name(p.seats[0])}` : "点一位队友", seats: mates(v), back: true, move: p.seats.length ? { type: "GEAR", id, seat: p.seats[0] } : null };
    case "11-11": { const two = v.players[me].stands.length > 1, their = new Set(v.stands.flatMap(s => s.seat === me ? [] : s.wires.filter(w => !w.cut && !w.x && !w.flip).map(w => w.id))); return { title: "点队友一根线，勾到自己这里，不给别人看", go: !p.their.length ? "点队友一根线" : two && !p.seats.length ? "再点自己一架线" : `勾走${spotOf(v, p.their[0], name)}`, their, theirMax: 1, ...(two ? { stands: v.players[me].stands } : {}), back: true, move: p.their.length && (!two || p.seats.length) ? { type: "GEAR", id, slots: p.their, ...(two ? { stand: p.seats[0] } : {}) } : null }; }
    default: return { title: g.text, go: `用${g.name}`, back: true, move: { type: "GEAR", id } };
  }
}
/** 点一根线以后，选中的变成哪些 */
export function toggle(plan: Plan, p: Picked, id: number, mineSide: boolean, v: View): Picked {
  const key = mineSide ? "own" : "their", ok = mineSide ? plan.own : plan.their, max = (mineSide ? plan.ownMax : plan.theirMax) ?? 0, cur = p[key]; if (!ok?.has(id) || !max) return p;
  if (plan.pairs) { if (cur.length === 2 && cur.includes(id)) return { ...p, own: [] }; const l = plan.pairs.filter(q => q.includes(id)), with0 = cur.length === 1 ? l.find(q => q.includes(cur[0]) && cur[0] !== id) : undefined; return { ...p, own: with0 ?? (l.length === 1 ? l[0] : [id]) }; }
  if (cur.includes(id)) return { ...p, [key]: plan.whole ? [] : cur.filter(x => x !== id) };
  if (plan.whole && !mineSide) return { ...p, their: v.stands.find(s => s.wires.some(w => w.id === id))!.wires.filter(w => ok.has(w.id)).map(w => w.id) };
  if (plan.free) return p.own.length + p.their.length >= max ? p : { ...p, [key]: [...cur, id] };
  if (max === 1) return { ...p, [key]: [id], ...(mineSide ? { pick: null } : {}) };
  if (mineSide) return { ...p, own: [...cur, id].slice(-max) };
  const s = v.stands.find(x => x.wires.some(w => w.id === id))!, here = cur.filter(x => s.wires.some(w => w.id === x)); return { ...p, their: [...here, id].slice(-max) };
}
/** 一眼就能看出点错了的：和这根前面的提示对不上，或者和左右已经亮出来的数排不上。只看桌上明摆着的，不帮人推理。 */
export function doubt(v: View, m: Move, name: Name): string | null {
  if (m.type !== "CUT" || m.at.length !== 1) return null; const id = m.at[0], s = v.stands.find(x => x.wires.some(w => w.id === id)); if (!s) return null;
  const at = s.wires.findIndex(w => w.id === id), w = s.wires[at], vals = [m.val, m.val2].filter((x): x is number => x !== undefined), it = `${spotOf(v, id, name)}`, said = vals.map(say).join(" 或 ");
  const clash = w.tags.find(t => vals.every(x => t.k === "n" ? t.v !== x : t.k === "not" ? t.v === x : t.k === "par" ? x > 12 || x % 2 !== t.v : false)); if (clash) return `${it}${tagSay(clash)}，还要说它是 ${said} 吗？`;
  if (w.x || w.flip) return null; const shown = (q: WireView) => q.x || q.flip ? 0 : q.c === "b" ? q.v! : q.c === undefined ? q.tags.find(t => t.k === "n" && t.v <= 12)?.v ?? 0 : 0;
  const low = Math.max(0, ...s.wires.slice(0, at).map(shown)), high = Math.min(99, ...s.wires.slice(at + 1).map(shown).filter(Boolean)); if (vals.every(x => x <= 12 && x < low)) return `它左边已经有 ${low} 了，还要说它是 ${said} 吗？`; if (vals.every(x => x <= 12 && x > high)) return `它右边有个 ${high}，还要说它是 ${said} 吗？`; return null;
}
