/** 摆骰子：掷完先给推荐摆法，再由玩家点或拖着改。纯计算，不碰界面。 */
import { CAN_DISCARD, checkPlace, dog, openSlots, type PlayerState, type Step, type Target } from "../../../../packages/spots/src/index.ts";
import { greedy } from "../../../../packages/spots/src/bot.ts";

export type PlaceStep = Extract<Step, { kind: "PLACE" }>;
export const isSlot = (t: Target | undefined): t is { dog: number; slot: number } => !!t && t !== "yard" && t !== "discard";
const same = (a: Target, b: Target) => (isSlot(a) && isSlot(b) ? a.dog === b.dog && a.slot === b.slot : a === b);
const blanks = (p: PlayerState, d: number) => p.dogs[d].dice.filter((x) => x === null).length;

/** 这颗骰子自己找地方：先填快满的狗，没格子就埋 */
export function autoSpot(p: PlayerState, st: PlaceStep, ts: Target[], i: number): Target {
  const free = openSlots(p, st.dice[i]).filter((t) => !ts.some((x, k) => k !== i && same(x, t)));
  free.sort((a, b) => blanks(p, a.dog) - blanks(p, b.dog));
  return free[0] ?? "yard";
}
/** 点一颗没要的骰子：要它 */
export function keep(p: PlayerState, st: PlaceStep, ts: Target[], i: number): Target[] {
  if (st.trick === "fetch") {
    const v = st.dice[i], t = greedy(p, st.dice.map((x) => (x === v ? x : 0)));
    return t.map((x, k) => (st.dice[k] === v ? x : "discard"));
  }
  const out = [...ts];
  if (st.trick === "hunt") {
    const kept = out.map((t, k) => k).filter((k) => out[k] !== "discard");
    if (kept.length >= 2) out[kept.find((k) => out[k] === "yard") ?? kept[0]] = "discard";
  }
  out[i] = autoSpot(p, st, out, i);
  return out;
}
/** 把第 i 颗放到 t；格子里已经有正摆着的同点骰子就让它另找地方 */
export function move(p: PlayerState, st: PlaceStep, ts: Target[], i: number, t: Target): Target[] {
  let out = ts[i] === "discard" && t !== "discard" && (st.trick === "fetch" || st.trick === "hunt") ? keep(p, st, ts, i) : [...ts];
  const owner = isSlot(t) ? out.findIndex((x, k) => k !== i && same(x, t)) : -1;
  out[i] = t;
  if (owner >= 0) out[owner] = autoSpot(p, st, out, owner);
  return out;
}
/** 拖到或点到一只狗身上：选它身上第一个对得上的空格 */
export function slotOn(p: PlayerState, st: PlaceStep, ts: Target[], i: number, d: number): Target | null {
  const open = openSlots(p, st.dice[i]).filter((t) => t.dog === d);
  return open.find((t) => !ts.some((x, k) => k !== i && same(x, t))) ?? open[0] ?? null;
}
export const mayDiscard = (p: PlayerState, st: PlaceStep, i: number) =>
  CAN_DISCARD.includes(st.trick) && (st.trick !== "guard" || st.dice[i] > st.guard!) && (st.trick !== "scavenge" || st.dice[i] < p.yard.reduce((a, b) => a + b, 0));
export function problem(p: PlayerState, st: PlaceStep, ts: Target[]) {
  if (ts.length !== st.dice.length) return "";
  if (st.trick === "search") {
    const sum = st.dice.reduce((a, x, i) => a + (ts[i] === "discard" ? 0 : x), 0);
    if (ts.some((t) => t !== "discard") && sum !== 8) return `要正好凑 8 点，现在 ${sum} 点。点骰子选或不选`;
  }
  try { checkPlace(p, st, ts); return ""; } catch (e) { return e instanceof Error ? e.message : "放法不对"; }
}
/** 一句话说清这样放的结果 */
export function summary(p: PlayerState, st: PlaceStep, ts: Target[]) {
  const on = ts.filter(isSlot), bury = st.dice.filter((_, i) => ts[i] === "yard"), drop = ts.filter((t) => t === "discard").length;
  const names = [...new Set(on.map((t) => dog(p.dogs[t.dog].card).zh))];
  return [
    on.length ? `${on.length} 颗放到${names.length > 2 ? ` ${names.length} 只狗身上` : names.map((n) => `「${n}」`).join("")}` : "",
    bury.length ? `${bury.length} 颗埋进院子（+${bury.reduce((a, b) => a + b, 0)} 点）` : "",
    drop ? `${drop} 颗不要` : "",
  ].filter(Boolean).join("，");
}
