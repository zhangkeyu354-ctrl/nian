// 联机要用的三样东西：把整局遮掉别人看不到的部分、只传改动、检查网页交上来的操作。
import { type Action, type State, inside } from "./engine.ts";
/** 给第 p 个人看的整局；-1 是旁观。随机种子、别人手里的道具和秘密任务、还没揭晓的选择都不给。 */
export function viewFor(s: State, p: number): State {
  const v = structuredClone(s); v.seed = 0; v.todo = []; v.ev = []; if (!s.over) v.players.forEach((P, i) => { if (i !== p) { P.goal = ""; P.cards = P.cards.map(() => "remote" as const); P.trap = false; } });
  // 账单只给本人
  if (v.flow) v.flow = v.flow.map((f, i) => (i === p ? f : { n: 0, log: {}, in: {}, out: {} }));
  // 内幕消息只给老板和停在公司的人
  if (v.mkt?.next) { v.mkt.next = v.mkt.next.map((_, c) => inside(s, p, c)); v.mkt.heard = v.mkt.heard?.map((l) => l.filter((i) => i === p)); }
  const d = v.pend as any; if (d) { if (d.k === "guess") d.by = -1; if (d.p < 0) { const open = d.k === "mini" && !["unique", "boxes", "sealed", "tomb"].includes(d.game); for (const key of ["got", "bets"]) if (d[key] && !(key === "got" && open)) for (const q in d[key]) if (+q !== p) d[key][q] = 0; } }
  return v;
}
/** 改动：1 开头是整个换掉，对象里只列变了的键，"-" 列删掉的键。没变就是 undefined。 */
export type Patch = [1, unknown] | { "="?: Record<string, Patch>; "-"?: string[] };
const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object";
export function diff(a: unknown, b: unknown): Patch | undefined {
  if (Object.is(a, b)) return undefined; if (!plain(a) || !plain(b) || Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== (b as unknown as unknown[]).length)) return [1, b];
  const set: Record<string, Patch> = {}, cut: string[] = []; let n = 0; for (const k in b) if (b[k] !== undefined) { if (!(k in a)) { set[k] = [1, b[k]]; n++; } else { const d = diff(a[k], b[k]); if (d) { set[k] = d; n++; } } } for (const k in a) if (!(k in b) || b[k] === undefined && a[k] !== undefined) cut.push(k);
  if (!n && !cut.length) return undefined; return { ...(n ? { "=": set } : {}), ...(cut.length ? { "-": cut } : {}) };
}
export function patch<T>(a: T, d: Patch | undefined): T {
  if (!d) return a; if (Array.isArray(d)) return d[1] as T; const o: any = Array.isArray(a) ? [...a] : { ...a }; for (const k of d["-"] ?? []) delete o[k]; for (const k in d["="]) o[k] = patch(o[k], d["="][k]); return o;
}
const WORD = /^[a-z0-9][a-z0-9_-]{0,23}$/i;
/** 网页交上来的操作只许有整数、开关和短代号，免得坏数据混进账里。 */
export function cleanAction(x: unknown): Action | null {
  if (!plain(x) || Array.isArray(x) || typeof x.a !== "string") return null; const out: Action = { a: x.a }, e = Object.entries(x); if (e.length > 8) return null;
  for (const [k, v] of e) {
    if (!/^[a-z]{1,8}$/i.test(k) || k in Object.prototype) return null; if (v === undefined) continue;
    if (k === "text") { if (typeof v !== "string") return null; out.text = v.slice(0, 20); continue; } if (k === "rate") { if (typeof v !== "number" || !(v >= 0 && v <= 1)) return null; out.rate = v; continue; }
    if (typeof v === "boolean" || (typeof v === "number" && Number.isSafeInteger(v) && Math.abs(v) < 1e7) || (typeof v === "string" && WORD.test(v) && !(v in Object.prototype))) out[k] = v; else return null;
  } return out;
}
/** 候场时按人数能有几队。 */
export const teamCount = (n: number) => Math.min(4, Math.max(2, Math.ceil(n / 2)));
/** 两人一队：选了队的先坐好，没选的（或选的队已经没有了、满了）补到人最少的队。返回每人在哪队。 */
export function teamSeats(picks: (number | undefined)[]): number[] {
  const h = teamCount(picks.length), l: number[][] = Array.from({ length: h }, () => []), rest: number[] = [];
  picks.forEach((t, i) => { if (t !== undefined && l[t] && l[t].length < 2) l[t].push(i); else rest.push(i); });
  for (const i of rest) l.reduce((a, b) => (b.length < a.length ? b : a)).push(i);
  return picks.map((_, i) => l.findIndex((x) => x.includes(i)));
}
