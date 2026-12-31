import type { Ev, Seat, State } from "./engine.ts";
/** 每个人看到的局面：同伴的骰子只剩颗数，没翻的警报看不到是哪枚 */
export type View = State;
export interface Frame { e: Ev; /** 和上一格比变了哪几项 */ d: Partial<State> }
const seen = (s: State, seat: number, i: number) => i === seat || s.step === "over";
export function viewFor(s: State, seat: number): View {
  return { ...s, hands: s.hands.map((l, i) => seen(s, seat, i) ? l : l.map(d => ({ id: d.id, v: 0 }))) as State["hands"], alarms: s.alarms.map(a => a.s === "down" ? { n: 0, s: a.s } : a), ask: s.ask && { ...s.ask, pick: s.ask.pick.map((x, i) => i === seat ? x : x === null ? null : -1) as [number | null, number | null] }, black: s.black };
}
export const eventFor = (e: Ev, seat: number): Ev => ["offer", "swap", "picked", "antic", "flip"].includes(e.t) && e.seat !== seat ? { ...e, l: e.t === "swap" ? e.l : undefined } : e;
const pack = (v: View) => Object.fromEntries(Object.entries(v).filter(([k]) => k !== "seq").map(([k, x]) => [k, JSON.stringify(x) ?? "null"]));
export function framesFor(list: { e: Ev; s: State }[], from: State | null, seat: Seat | -1): Frame[] {
  let old: Record<string, string> = from ? pack(viewFor(from, seat)) : {};
  return list.map(({ e, s }) => { const v = viewFor(s, seat), now = pack(v), d: Record<string, unknown> = {}; for (const k of Object.keys(now)) if (now[k] !== old[k]) d[k] = (v as unknown as Record<string, unknown>)[k] ?? null; old = now; return { e: eventFor(e, seat), d: d as Partial<State> }; });
}
