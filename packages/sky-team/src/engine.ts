/** 天合小队规则引擎：一份局面、一步棋、一串发生的事。随机数由外面给，局面里不存种子。 */
import { ALARMS, ALT, BRAKES, COFFEE, FLAPS, FUEL, FUEL_IDLE, GEAR, ICE, LAST, perksFor, REROLLS, SECONDS, TRAFFIC, WIND, belly, glide, has, headwind, scenario, supply, type Perk, type Seat } from "./data.ts";
export * from "./data.ts";
export type Rng = (n: number) => number;
/** v 是 0 就是看不见 */
export interface Die { id: number; v: number }
export type Kind = "die" | "token" | "black";
export interface Put { v: number; seat: Seat; kind: Kind }
export type Step = "talk" | "antic" | "turn" | "token" | "black" | "reroll" | "swap" | "over";
export type Loss = "spin" | "crash" | "turn" | "overshoot" | "short" | "fuel" | "empty" | "speed" | "landing" | "quit";
export interface Check { k: "clear" | "switches" | "level" | "speed" | "intern" | "ice"; ok: boolean }
export interface Result { win: boolean; why?: Loss; /** 缺的必放位置 */ miss?: string[]; checks?: Check[]; /** 限时的时间到了才输的 */ late?: boolean; round: number }
export interface Ev { n: number; t: string; seat?: Seat; at?: string; v?: number; a?: number; b?: number; c?: number; k?: string; l?: number[]; to?: Seat }
export interface Cfg { id: string; perks: Perk[]; /** 限时关每轮几秒，不限时是 0 */ seconds: number; /** 全程不讨论 */ mute: boolean }
export interface State {
  cfg: Cfg; step: Step; seq: number; /** 高度轨第几格，6 是着陆 */ alt: number; /** 航线第几格，从 0 数 */ pos: number; start: number;
  /** 负数偏机长，正数偏副机长 */ axis: number; wind: number; gear: boolean[]; flaps: boolean[]; brake: number; fuel: number; coffee: number; rerolls: number; planes: number[];
  /** 实习生标记，用掉的是 0 */ interns: number[]; /** down 没翻，on 响着，out 解除了 */ alarms: { n: number; s: "down" | "on" | "out" }[];
  hands: [Die[], Die[]]; aside: [number, number]; spots: Record<string, Put>; turn: Seat; ready: [boolean, boolean]; quiet: boolean;
  /** 手里等着放的实习生标记，和它是不是黑骰换来的 */ token: { v: number; seat: Seat; black: boolean } | null; black: number | null; /** 黑骰放完轮到谁 */ next: Seat | null;
  /** 重掷和交换进行到哪了，做完回到哪一步 */ ask: { back: "turn" | "black"; done: [boolean, boolean]; pick: [number | null, number | null]; by: Seat } | null;
  used: { flip: [boolean, boolean]; swap: boolean; sync: boolean; fuel: boolean }; /** 这一轮引擎算出来的速度 */ speed: { sum: number; wind: number; go: number; ok?: boolean } | null; result: Result | null;
}
export type Move =
  | { type: "READY" } | { type: "ANTIC"; die: number | null } | { type: "PLACE"; die: number; at: string; /** 用咖啡调到几点 */ v?: number } | { type: "PASS"; die: number }
  | { type: "REROLL" } | { type: "PICK"; dice: number[] } | { type: "FLIP"; die: number } | { type: "SWAP"; die: number } | { type: "SWAP_BACK" } | { type: "TIMEOUT" } | { type: "GIVEUP" };
/** 黑骰和实习生标记不在手牌里，用这两个编号 */
export const BLACK = 90, TOKEN = 91;
const fail = (m: string): never => { throw Error(m); };
export const sc = (s: State) => scenario(s.cfg.id);
export const end = (s: State) => sc(s).track.length - 1;
export const other = (p: Seat) => (1 - p) as Seat;
export const firstOf = (alt: number) => (alt % 2) as Seat;
export const landing = (s: State) => s.alt === LAST;
export const blue = (s: State) => 4 + s.gear.filter(Boolean).length, orange = (s: State) => 8 + s.flaps.filter(Boolean).length;
/** 速度最多到几还刹得住，0 是刹不住 */
export const stops = (s: State) => has(sc(s), "ice") ? s.brake ? ICE[s.brake - 1] : 0 : s.brake * 2;
export const windNow = (s: State) => has(sc(s), "wind") ? WIND[s.wind] * (headwind(sc(s)) ? -1 : 1) : 0;
export const fog = (s: State) => ALT[sc(s).alt].fog.includes(s.alt), bump = (s: State) => ALT[sc(s).alt].bump.includes(s.alt);
/** 每人这一轮放几颗 */
export const quota = (s: State) => glide(sc(s)) ? 3 : 4;
const rolls = (r: Rng) => r(6) + 1;

/** 位置编号：axis0/1 engine0/1 radio0/1/2 gear0-2 flap0-3 brake0-2 iceA0-3 iceB0-3 focus0-2 fuel train0/1 alarm1-6 */
export interface Spot { id: string; seat: Seat | null; vals: number[] | null }
const cache = new Map<string, Spot[]>();
export function spotsOf(id: string): Spot[] {
  const old = cache.get(id); if (old) return old; const S = scenario(id), l: Spot[] = [], add = (id: string, seat: Seat | null, vals: number[] | null = null) => l.push({ id, seat, vals });
  add("axis0", 0); add("axis1", 1); if (!glide(S)) { add("engine0", 0); add("engine1", 1); } add("radio0", 0); add("radio1", 1); add("radio2", 1);
  if (!belly(S) || S.box !== "turbulence") GEAR.forEach((v, i) => add("gear" + i, 0, v)); FLAPS.forEach((v, i) => add("flap" + i, 1, v));
  if (has(S, "ice")) ICE.forEach((v, i) => { add("iceA" + i, 0, [v]); add("iceB" + i, null, [v]); }); else BRAKES.forEach((v, i) => add("brake" + i, 0, [v]));
  for (let i = 0; i < 3; i++) add("focus" + i, null); if (has(S, "kerosene")) add("fuel", null); if (has(S, "intern")) { add("train0", 0); add("train1", 1); }
  if (has(S, "alarms")) for (const n of alarmSet(id)) add("alarm" + n, ALARMS[n].seat, [n]); cache.set(id, l); return l;
}
/** 湍流版华沙只用三枚警报：专注、和两枚要蓝骰解除的 */
export const alarmSet = (id: string) => { const S = scenario(id); return !has(S, "alarms") ? [] : belly(S) ? [1, 4, 6] : [1, 2, 3, 4, 5, 6]; };
export const must = (s: State, p: Seat) => ["axis" + p, ...(glide(sc(s)) ? [] : ["engine" + p])];
/** 离某一侧最近、还没用的实习生标记是第几个 */
export const nextIntern = (s: State, side: Seat) => side === 0 ? s.interns.findIndex(v => v > 0) : s.interns.findLastIndex(v => v > 0);
export const alarmOn = (s: State, group: string) => s.alarms.some(a => a.s === "on" && ALARMS[a.n].stops === group);
const groupOf = (at: string) => at.startsWith("radio") ? at === "radio0" ? "radio0" : "radio1" : at.startsWith("ice") ? "brake" : at.replace(/\d+$/, "");
export const silenced = (s: State, at: string) => alarmOn(s, groupOf(at));

/** 这颗骰子（点数 v）能不能放在这里；能放返回 null，不能就返回原因 */
export function why(s: State, p: Seat, at: string, v: number, kind: Kind): string | null {
  const spot = spotsOf(s.cfg.id).find(x => x.id === at); if (!spot) return "这条航线没有这个位置"; if (s.spots[at]) return "这里已经有骰子了";
  const i = Number(at.slice(-1)), side = at.startsWith("train") ? i as Seat : p;
  if (at.startsWith("alarm")) { const a = s.alarms.find(x => x.n === i); if (a?.s !== "on") return "这个警报没有响"; }
  if (kind !== "black" && spot.seat !== null && spot.seat !== p) return spot.seat ? "这是副机长的位置" : "这是机长的位置";
  if (at.startsWith("focus") && kind === "token") return "实习生标记不能放在专注上";
  if (at.startsWith("train")) { if (kind === "token") return "标记不能再拿去训练"; const k = nextIntern(s, side); if (k < 0) return "实习生已经训练完了"; if (s.interns[k] === v) return `要用不是 ${v} 点的骰子`; }
  if (spot.vals && !spot.vals.includes(v)) return `这里要 ${spot.vals.join(" 或 ")} 点`;
  if (at.startsWith("flap") && s.flaps.slice(0, i).some(x => !x)) return "襟翼要从上往下依次放";
  if (at.startsWith("brake") && s.brake < i) return "刹车要从左往右依次放";
  if (at.startsWith("ice") && s.brake !== i) return s.brake > i ? "这一格已经过了" : "冰面刹车要从左往右依次放";
  return null;
}
export const dieAt = (s: State, p: Seat, id: number): { v: number; kind: Kind } | null => id === BLACK ? s.step === "black" && p === 1 && s.black !== null ? { v: s.black, kind: "black" } : null : id === TOKEN ? s.step === "token" && s.token?.seat === p ? { v: s.token.v, kind: "token" } : null : (d => d ? { v: d.v, kind: "die" as const } : null)(s.hands[p].find(x => x.id === id));
/** 咖啡能把它调到哪些点数。黑骰只能在 2 到 5 之间，实习生标记不能调 */
export function reach(s: State, d: { v: number; kind: Kind }): number[] { if (d.kind === "token" || !d.v) return [d.v]; const lo = d.kind === "black" ? 2 : 1, hi = d.kind === "black" ? 5 : 6, out: number[] = []; for (let v = Math.max(lo, d.v - s.coffee); v <= Math.min(hi, d.v + s.coffee); v++) out.push(v); return out; }
/** 现在这颗骰子能放的所有位置，和放过去要用几点 */
export function options(s: State, p: Seat, id: number): { at: string; v: number }[] {
  const d = dieAt(s, p, id); if (!d) return []; const l = reach(s, d); return spotsOf(s.cfg.id).flatMap(x => l.filter(v => !why(s, p, x.id, v, d.kind)).map(v => ({ at: x.id, v })));
}
/** 手上的骰子一颗都放不下去才准跳过 */
export const stuck = (s: State, p: Seat) => s.step === "turn" ? s.turn === p && s.hands[p].every(d => !options(s, p, d.id).length) : s.step === "token" ? s.token?.seat === p && !options(s, p, TOKEN).length : s.step === "black" && p === 1 && !options(s, p, BLACK).length;
/** 在等谁 */
export function waiting(s: State): Seat[] {
  switch (s.step) { case "talk": return ([0, 1] as Seat[]).filter(p => !s.ready[p]); case "reroll": case "swap": return ([0, 1] as Seat[]).filter(p => !s.ask!.done[p]); case "token": return [s.token!.seat]; case "black": return [1]; case "over": return []; default: return [s.turn]; }
}

export function setup(cfg: { id: string; perks?: Perk[]; seconds?: number; mute?: boolean }, rng: Rng): State {
  const S = scenario(cfg.id), ok = perksFor(S), perks = [...new Set((cfg.perks ?? []).filter(p => ok.includes(p)))]; if (perks.length !== S.pick) fail(S.pick ? `要选 ${S.pick} 张能力` : "这条航线不用能力"); const start = S.feet === 5000 ? 1 : 0;
  const interns = has(S, "intern") ? [1, 2, 3, 4, 5, 6] : []; shuffle(interns, rng); const alarms = alarmSet(cfg.id); shuffle(alarms, rng);
  const s: State = {
    cfg: { id: cfg.id, perks, seconds: has(S, "realtime") ? cfg.seconds || SECONDS : 0, mute: !!cfg.mute }, step: "talk", seq: 0, alt: start, start, pos: 0, axis: 0, wind: 0, gear: [false, false, false], flaps: [false, false, false, false], brake: 0, fuel: FUEL, coffee: 0, rerolls: 0,
    planes: S.track.map(c => c[0] ?? 0), interns, alarms: alarms.map(n => ({ n, s: "down" })), hands: [[], []], aside: [0, 0], spots: {}, turn: firstOf(start), ready: [false, false], quiet: false, token: null, black: null, next: null, ask: null, used: { flip: [false, false], swap: false, sync: false, fuel: false }, speed: null, result: null,
  };
  begin(s, rng, () => { /* 开局的事不用演 */ }); return s;
}
const shuffle = <T>(l: T[], rng: Rng) => { for (let i = l.length - 1; i > 0; i--) { const j = rng(i + 1); [l[i], l[j]] = [l[j], l[i]]; } };
type Tell = (t: string, e?: Omit<Ev, "n" | "t">) => void;
/** 一轮开始：拿重掷标记、来新飞机、响警报，再商量或者直接掷骰 */
function begin(s: State, rng: Rng, tell: Tell) {
  const S = sc(s), c = S.track[s.pos]; s.spots = {}; s.hands = [[], []]; s.aside = [0, 0]; s.token = null; s.black = null; s.next = null; s.ask = null; s.speed = null; s.used = { ...s.used, swap: false, sync: false, fuel: false }; s.ready = [false, false]; s.turn = firstOf(s.alt);
  tell("round", { v: s.alt }); if (ALT[S.alt].roll.includes(s.alt) && s.rerolls < REROLLS) { s.rerolls++; tell("gift", { k: "reroll" }); }
  for (let i = 0; i < (c[1] ?? 0); i++) { const v = TRAFFIC[rng(6)], at = Math.min(end(s), s.pos + v - 1), ok = s.planes.reduce((a, b) => a + b, 0) < supply(S); if (ok) s.planes[at]++; tell("traffic", { v, a: at, b: ok ? 1 : 0 }); }
  for (let i = 0; i < (c[3] ?? 0); i++) { const a = s.alarms.find(x => x.s === "down"); if (!a) break; a.s = "on"; tell("alarm", { v: a.n }); }
  s.quiet = s.quiet || s.cfg.mute; if (s.quiet) { tell("quiet"); roll(s, rng, tell); } else s.step = "talk";
}
function roll(s: State, rng: Rng, tell: Tell) {
  const low = fog(s) ? 2 : 4; for (const p of [0, 1] as Seat[]) { s.hands[p] = Array.from({ length: low }, (_, i) => ({ id: p * 4 + i, v: rolls(rng) })); s.aside[p] = 4 - low; } tell("roll");
  s.step = s.cfg.perks.includes("antic") ? "antic" : "turn";
}
const lose = (s: State, tell: Tell, why: Loss, more: Partial<Result> = {}) => { s.result = { win: false, why, round: s.alt - s.start + 1, ...more }; s.step = "over"; tell("lose", { k: why }); };
/** 往前飞 n 格，一格一格查：先查能不能这样转弯，再查有没有飞机 */
function advance(s: State, n: number, tell: Tell) {
  for (let i = 0; i < n && s.step !== "over"; i++) {
    const tilt = sc(s).track[s.pos][2]; if (s.pos >= end(s)) { tell("fly", { a: s.pos, b: s.pos + 1 }); return lose(s, tell, "overshoot"); }
    if (tilt && !tilt.includes(s.axis)) return lose(s, tell, "turn"); if (s.planes[s.pos] > 0) return lose(s, tell, "crash"); s.pos++; tell("fly", { a: s.pos - 1, b: s.pos });
  }
}
function burn(s: State, n: number, tell: Tell) { s.fuel -= n; tell("fuel", { v: n, a: Math.max(0, s.fuel) }); if (s.fuel < 0) lose(s, tell, "fuel"); }
export function checks(s: State): Check[] {
  const S = sc(s), l: Check[] = [{ k: "clear", ok: s.planes.every(n => !n) }, { k: "switches", ok: s.flaps.every(Boolean) && (noGear(s) || s.gear.every(Boolean)) }, { k: "level", ok: s.axis === 0 }];
  if (!glide(S)) l.push({ k: "speed", ok: s.speed?.ok === true }); if (has(S, "ice")) l.push({ k: "ice", ok: s.brake === ICE.length }); if (has(S, "intern")) l.push({ k: "intern", ok: s.interns.every(v => !v) }); return l;
}
export const noGear = (s: State) => belly(sc(s)) && sc(s).box === "turbulence";
/** 骰子落位后的效果 */
function effect(s: State, p: Seat, at: string, v: number, tell: Tell) {
  const i = Number(at.slice(-1)), S = sc(s), perk = (k: Perk) => s.cfg.perks.includes(k);
  if (at.startsWith("alarm")) { s.alarms.find(a => a.n === i)!.s = "out"; delete s.spots[at]; tell("calm", { v: i, seat: p }); return; }
  if (silenced(s, at)) { tell("dead", { at }); return; }
  switch (at.replace(/[AB]?\d*$/, "")) {
    case "axis": {
      const a = s.spots.axis0, b = s.spots.axis1; if (!a || !b) return; const was = s.axis, to = was + b.v - a.v; s.axis = Math.max(-3, Math.min(3, to)); tell("axis", { a: was, b: s.axis, v: b.v - a.v }); if (Math.abs(to) >= 3) return lose(s, tell, "spin");
      if (perk("control") && a.v === b.v && s.coffee < COFFEE) { s.coffee++; tell("gift", { k: "coffee" }); } if (has(S, "wind")) { const w = windNow(s); s.wind = (s.wind + s.axis + 20) % 20; tell("wind", { v: s.axis, a: w, b: windNow(s) }); } return;
    }
    case "engine": {
      const a = s.spots.engine0, b = s.spots.engine1; if (!a || !b) return; const w = windNow(s), sum = a.v + b.v + w, go = landing(s) ? 0 : sum <= blue(s) ? 0 : sum <= orange(s) ? 1 : 2; s.speed = { sum, wind: w, go, ...(landing(s) ? { ok: s.brake > 0 && sum <= stops(s) } : {}) }; tell("speed", { v: sum, a: a.v + b.v, b: go, c: w });
      if (perk("master") && a.v === b.v && s.rerolls < REROLLS) { s.rerolls++; tell("gift", { k: "reroll" }); } if (has(S, "leak")) { burn(s, Math.abs(a.v - b.v) + 1, tell); if (s.result) return; }
      if (landing(s)) { if (!s.speed.ok) lose(s, tell, "speed", { checks: checks(s) }); else tell("brake"); return; } advance(s, go, tell); return;
    }
    case "radio": { const to = s.pos + v - 1; if (to <= end(s) && s.planes[to] > 0) { s.planes[to]--; tell("radio", { a: to, v, seat: p }); } else tell("static", { a: to, v, seat: p }); return; }
    case "gear": if (s.gear[i]) { tell("idle", { at }); return; } s.gear[i] = true; tell("switch", { at, a: blue(s) }); return;
    case "flap": if (s.flaps[i]) { tell("idle", { at }); return; } s.flaps[i] = true; tell("switch", { at, a: orange(s) }); return;
    case "brake": if (s.brake > i) { tell("idle", { at }); return; } s.brake = i + 1; tell("switch", { at, a: stops(s) }); return;
    case "ice": if (s.spots["iceA" + i] && s.spots["iceB" + i]) { s.brake = i + 1; tell("switch", { at, a: stops(s) }); } return;
    case "focus": if (s.coffee < COFFEE) { s.coffee++; tell("gift", { k: "coffee", seat: p }); } else tell("idle", { at }); return;
    case "fuel": s.used.fuel = true; burn(s, v, tell); return;
  }
}
/** 天气：自己放完一颗骰子以后，补掷和重掷 */
function weather(s: State, p: Seat, rng: Rng, tell: Tell) {
  let fresh: number[] = []; if (s.aside[p]) { const id = p * 4 + 4 - s.aside[p]; s.aside[p]--; s.hands[p].push({ id, v: rolls(rng) }); fresh = [id]; } const shake = bump(s) && s.hands[p].length > 0; if (shake) for (const d of s.hands[p]) { d.v = rolls(rng); fresh = s.hands[p].map(x => x.id); }
  if (fresh.length) tell(shake ? "bump" : "fog", { seat: p, l: fresh });
}
/** 一颗骰子彻底放完以后：触发同步，或者换人，或者收尾 */
function after(s: State, p: Seat, rng: Rng, tell: Tell) {
  if (s.step === "over") return; const on = (k: string) => Object.keys(s.spots).some(x => x.startsWith(k));
  if (s.cfg.perks.includes("sync") && !s.used.sync && on("gear") && on("flap")) { s.used.sync = true; s.black = TRAFFIC[rng(6)]; s.next = other(p); s.step = "black"; tell("black", { v: s.black }); return; }
  pass(s, other(p), rng, tell);
}
function pass(s: State, to: Seat, rng: Rng, tell: Tell) {
  const left = 4 - quota(s), can = (p: Seat) => s.hands[p].length + s.aside[p] > left; s.black = null; s.token = null; s.next = null; s.step = "turn"; if (can(to)) s.turn = to; else if (can(other(to))) s.turn = other(to); else finish(s, rng, tell);
}
/** 一轮结束 */
function finish(s: State, rng: Rng, tell: Tell) {
  const S = sc(s), miss = ([0, 1] as Seat[]).flatMap(p => must(s, p)).filter(at => !s.spots[at]); s.token = null; s.black = null; if (miss.length) return lose(s, tell, "empty", { miss });
  if (has(S, "kerosene") && !s.used.fuel) { burn(s, FUEL_IDLE, tell); if (s.result) return; }
  if (landing(s)) { const l = checks(s), win = l.every(c => c.ok); s.result = { win, round: s.alt - s.start + 1, checks: l, ...(win ? {} : { why: "landing" as const }) }; s.step = "over"; tell(win ? "win" : "lose", win ? {} : { k: "landing" }); return; }
  s.alt++; tell("drop", { v: s.alt }); if (glide(S)) { advance(s, 1, tell); if (s.result) return; } s.quiet = !!S.track[s.pos][4]; if (landing(s) && s.pos !== end(s)) return lose(s, tell, "short"); begin(s, rng, tell);
}

/** 走一步，返回每件事和它发生以后的局面，画面照着演 */
export function applyFilm(s: State, p: Seat, move: Move, rng: Rng): { e: Ev; s: State }[] { const list: { e: Ev; s: State }[] = []; run(s, p, move, rng, e => list.push({ e, s: structuredClone(s) })); return list; }
export function apply(s: State, p: Seat, move: Move, rng: Rng): Ev[] { const list: Ev[] = []; run(s, p, move, rng, e => list.push(e)); return list; }
function run(s: State, p: Seat, m: Move, rng: Rng, out: (e: Ev) => void) {
  const tell: Tell = (t, e = {}) => out({ n: ++s.seq, t, ...e }); if (s.step === "over") fail("这一局已经结束"); if (p !== 0 && p !== 1) fail("请先坐下");
  const at = (...l: Step[]) => { if (!l.includes(s.step)) fail("现在不能这么做"); }, mine = (id: number) => s.hands[p].find(d => d.id === id) ?? fail("这颗骰子不在你手里");
  switch (m.type) {
    case "READY": at("talk"); if (s.ready[p]) fail("你已经准备好了"); s.ready[p] = true; tell("ready", { seat: p }); if (s.ready.every(Boolean)) roll(s, rng, tell); return;
    case "ANTIC": { at("antic"); if (s.turn !== p) fail("由先手决定"); if (m.die !== null) { mine(m.die).v = rolls(rng); tell("antic", { seat: p, l: [m.die] }); } else tell("antic", { seat: p, l: [] }); s.step = "turn"; return; }
    case "PLACE": {
      at("turn", "token", "black"); if (!waiting(s).includes(p)) fail("还没轮到你"); const d = dieAt(s, p, m.die) ?? fail("这颗骰子不在你手里"), v = m.v ?? d.v; if (d.kind === "die" && s.step !== "turn" || !Number.isInteger(v)) fail("现在不能放这颗");
      const cost = Math.abs(v - d.v); if (cost && !reach(s, d).includes(v)) fail(d.kind === "token" ? "实习生标记不能用咖啡" : s.coffee < cost ? "咖啡不够" : "调不到这个点数"); const no = why(s, p, m.at, v, d.kind); if (no) fail(no); if (cost) { s.coffee -= cost; tell("coffee", { seat: p, a: d.v, b: v }); }
      if (d.kind === "die") s.hands[p] = s.hands[p].filter(x => x.id !== m.die); const token = s.token; if (d.kind === "token") s.token = null; if (d.kind === "black") s.black = null;
      const next = s.next; s.spots[m.at] = { v, seat: p, kind: d.kind }; tell("place", { seat: p, at: m.at, v, k: d.kind });
      if (m.at.startsWith("train")) { const k = nextIntern(s, Number(m.at.slice(-1)) as Seat); s.token = { v: s.interns[k], seat: p, black: d.kind === "black" }; s.interns[k] = 0; s.step = "token"; tell("train", { seat: p, v: s.token.v, a: k }); return; }
      effect(s, p, m.at, v, tell); if (s.result) return; const black = d.kind === "black" || !!token?.black; if (black) pass(s, next!, rng, tell); else { weather(s, p, rng, tell); after(s, p, rng, tell); } return;
    }
    case "PASS": {
      if (!stuck(s, p)) fail("还有地方能放"); if (s.step === "turn") { mine(m.die); s.hands[p] = s.hands[p].filter(x => x.id !== m.die); tell("pass", { seat: p }); weather(s, p, rng, tell); after(s, p, rng, tell); return; }
      const black = s.step === "black" || !!s.token?.black, next = s.next; tell("pass", { seat: p }); if (black) pass(s, next!, rng, tell); else { weather(s, p, rng, tell); after(s, p, rng, tell); } return;
    }
    case "REROLL": { at("turn", "black"); if (s.rerolls < 1) fail("没有重掷标记了"); s.rerolls--; const none = (q: Seat) => !s.hands[q].length && !(q === 1 && s.step === "black"); s.ask = { back: s.step as "turn" | "black", done: [none(0), none(1)], pick: [null, null], by: p }; s.step = "reroll"; tell("again", { seat: p }); if (s.ask.done.every(Boolean)) { s.step = s.ask.back; s.ask = null; } return; }
    case "PICK": {
      at("reroll"); const a = s.ask!; if (a.done[p]) fail("你已经选好了"); if (!Array.isArray(m.dice)) fail("请选骰子"); const ids = [...new Set(m.dice)];
      for (const id of ids) if (!(id === BLACK && p === 1 && a.back === "black")) mine(id); for (const id of ids) if (id === BLACK) s.black = TRAFFIC[rng(6)]; else mine(id).v = rolls(rng); a.done[p] = true; tell("picked", { seat: p, l: ids, v: ids.length }); if (a.done.every(Boolean)) { s.step = a.back; s.ask = null; } return;
    }
    case "FLIP": { at("turn"); if (!s.cfg.perks.includes("adapt")) fail("这局没有应变能力"); if (s.used.flip[p]) fail("应变整局只能用一次"); const d = mine(m.die); d.v = 7 - d.v; s.used.flip = s.used.flip.map((x, i) => x || i === p) as [boolean, boolean]; tell("flip", { seat: p, l: [m.die] }); return; }
    case "SWAP": {
      if (s.step === "swap") { const a = s.ask!; if (a.done[p]) fail("等同伴选一颗"); mine(m.die); const x = s.hands[other(p)].find(d => d.id === a.pick[other(p)])!, y = mine(m.die); [x.v, y.v] = [y.v, x.v]; s.used.swap = true; s.step = "turn"; s.ask = null; tell("swap", { seat: p, l: [x.id, y.id] }); return; }
      at("turn"); if (!s.cfg.perks.includes("team")) fail("这局没有协作能力"); if (s.used.swap) fail("协作每轮只能用一次"); mine(m.die); if (!s.hands[other(p)].length) fail("同伴没有骰子可换了"); s.ask = { back: "turn", done: [p === 0, p === 1], pick: p ? [null, m.die] : [m.die, null], by: p }; s.step = "swap"; tell("offer", { seat: p }); return;
    }
    case "SWAP_BACK": at("swap"); s.step = "turn"; s.ask = null; tell("offerback", { seat: p }); return;
    case "TIMEOUT": if (!s.cfg.seconds || s.step === "talk") fail("这一局不限时"); s.ask = null; s.step = "turn"; tell("timeout"); finish(s, rng, tell); if ((s as State).result?.why === "empty") s.result!.late = true; return;
    case "GIVEUP": lose(s, tell, "quit"); return;
    default: fail("没有这个操作");
  }
}
/** 放下去马上会输、或者放完就填不满必放位置：返回提醒的话。只看这一步能算准的 */
export function danger(s: State, p: Seat, m: Extract<Move, { type: "PLACE" }>): string | null {
  const t = structuredClone(s); t.hands = t.hands.map(l => l.map(d => ({ ...d, v: d.v || 1 }))) as State["hands"]; const d = dieAt(t, p, m.die); let stop = false;
  // 只演到这颗骰子的效果，后面的随机事情不算
  try { run(t, p, m, () => 0, e => { if (e.t === "lose" && !["landing", "short"].includes(e.k!)) stop = true; if (["round", "drop"].includes(e.t)) throw new Error("够了"); }); } catch (e) { if ((e as Error).message !== "够了") return null; }
  if (stop && t.result?.why && t.result.why !== "empty") return t.result.why; if (d?.kind !== "die" || m.at.startsWith("train")) return t.result?.why === "empty" ? "empty" : null;
  const need = must(s, p).filter(x => x !== m.at && !s.spots[x]).length, left = s.hands[p].length + s.aside[p] - 1 - (4 - quota(s)); return left < need ? "empty" : null;
}
