import type { Card, Ev, State } from "./engine.ts";

/** 发给每个人看的局面：和 State 长得一样，看不见的牌只剩牌背（k 是 h），牌堆只剩张数和牌背 */
export type View = State;
export interface Frame { e: Ev; /** 和上一格比变了哪几项 */ d: Partial<State> }
const hide = (c: Card): Card => ({ id: 0, k: "h", o: c.o });
const blank = (n: number, o = "x"): Card[] => Array.from({ length: n }, () => ({ id: 0, k: "h" as const, o }));
/** seat 是 −1 就是旁观。单人局三席都归自己，手牌全看得见 */
export function viewFor(s: State, seat: number): View {
  const solo = !!s.cfg.solo && seat >= 0, over = s.step === "over", seen = new Set(s.shown);
  return {
    ...s, seats: s.seats.map((p, i) => ({ ...p, hand: solo || over || i === seat ? p.hand : p.hand.map(c => seen.has(c.id) ? c : { ...hide(c), id: c.id }), deck: p.deck.map(hide), tasks: p.tasks.map(t => solo || over || i === seat || t.done || s.taskOpen || t.k === "start" ? t : { id: t.id, k: "star", hidden: true }) })),
    decks: {}, random: s.tale ? blank(s.random.length) : [], gk: s.gk && blank(s.gk.length, "k"),
    tasks: s.cfg.solo ? s.tasks : s.tasks.map(t => ({ id: t.id, k: "star" as const, hidden: true as const })), todo: [],
  };
}
export const eventFor = (e: Ev, seat: number, solo = false): Ev => { if (!e.to) return e; const { to, ...rest } = e; if (solo || to.includes(seat)) return rest; return rest.card ? { ...rest, card: hide(rest.card) } : rest; };
/** 把一串场面压成「变了什么」 */
export function framesFor(list: { e: Ev; s: State }[], from: State | null, seat: number): Frame[] {
  let old: Record<string, string> = from ? pack(viewFor(from, seat)) : {};
  return list.map(({ e, s }) => { const v = viewFor(s, seat), now = pack(v), d: Record<string, unknown> = {}; for (const k of Object.keys(now)) if (now[k] !== old[k]) d[k] = (v as unknown as Record<string, unknown>)[k] ?? null; old = now; return { e: eventFor(e, seat, !!s.cfg.solo && seat >= 0), d: d as Partial<State> }; });
}
const SKIP = new Set(["seq", "todo", "uid", "stats"]);
const pack = (v: View) => Object.fromEntries(Object.entries(v).filter(([k]) => !SKIP.has(k)).map(([k, x]) => [k, JSON.stringify(x) ?? "null"]));
