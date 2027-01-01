import { CARDS } from "../../../../packages/muffin-time/src/cards.ts";
import type { Play, View } from "../../../../packages/muffin-time/src/engine.ts";

const table = new Set(["spin","open","restart","nip","pool","chair","nocounter","goal","point"]);
const others = new Set(["rejects","spy","nowin","noact"]);
const later = new Set(["lemon","most","least","gunman"]);
const noTarget = new Set(["heap","banana","turnabout","fan"]);
type Pos = Pick<View, "n" | "host" | "plays">;
type Public = Pick<Play,"id"|"by"|"kind"|"c"|"d"|"to"|"to2"|"over"|"hits"|"v"|"m">;
export const cardTitle = (p: Public) => p.kind === "call" ? "「松饼时间」宣告" : "「" + CARDS[p.c].name + "」";
// Read only identities of public plays, declared seats and resolved public effects.
// A "do" hit's w can be the executor, not the affected seat (e.g. rotate all hands).
export function targetLine(p: Public, v: Pos, who: (i: number) => string): string {
  if (p.kind === "call") return "宣告胜利，没有指定玩家";
  const d = CARDS[p.d], seats = (xs: number[]) => {
    const ids = [...new Set(xs.filter(i => Number.isInteger(i) && i >= 0 && i < v.n))];
    if (ids.length === v.n) return "所有玩家";
    if (v.n > 2 && ids.length === v.n - 1 && !ids.includes(p.by)) return "其他所有玩家";
    return ids.map(who).join("、");
  };
  const current = p.hits.filter(h => h.k !== "do").map(h => h.w);
  const changed = (expected: number[]) => current.length && (expected.some(i => !current.includes(i)) || current.some(i => !expected.includes(i))) ? " · 当前效果对象：" + seats(current) : "";
  if (d.need === "two") return `指定：${who(p.to)}从${who(p.to2)}手里抽牌` + changed([p.to2]);
  if (d.need === "opt2" && p.v === 1) return "对象：" + who(p.by) + "自己";
  if (d.need === "map") { const ids = p.m.flatMap((n, i) => n > 0 && i !== p.by ? [i] : []); return ids.length ? "抽牌对象：" + seats(ids) : "未指定抽牌对象"; }
  if (d.need === "traps3") return "对象：选中的陷阱位，不公开盖牌内容";
  if (p.to >= 0 && (p.kind === "trap" || ["foe","any","mine1","mine2","trap1","opt2"].includes(d.need ?? "") || d.id === "RAINBOW-020" || d.need === "count" && d.id !== "KS-025")) return "指定：" + who(p.to) + changed([p.to]);
  if (p.over !== null) return "回应前一张牌";
  const ops = p.hits.filter(h => h.k === "do").map(h => h.f);
  if (ops.some(f => table.has(f))) return "作用范围：所有玩家";
  if (ops.some(f => others.has(f))) return "作用范围：其他所有玩家";
  if (ops.includes("host")) return "对象：" + who(v.host) + "（房主）";
  if (ops.some(f => later.has(f))) return "按牌面条件决定，未指定玩家";
  if (ops.some(f => noTarget.has(f))) return "作用于牌桌，没有指定玩家";
  const concrete = p.hits.filter(h => h.k !== "do").map(h => h.w);
  const names = seats(concrete);
  if (names) return "效果对象：" + names;
  if (p.hits.length && p.hits.every(h => h.w === p.by)) return "未点名其他玩家，按牌面结算";
  const affected = seats(p.hits.map(h => h.w));
  return affected ? "效果对象：" + affected : "没有指定玩家";
}
export function responseContext(p: Public, v: Pos, who: (i: number) => string) {
  const prior = p.over === null ? undefined : v.plays.find(q => q.id === p.over);
  let first = prior;
  const seen = new Set<number>();
  while (first && first.over !== null && !seen.has(first.id)) {
    seen.add(first.id); const parent = v.plays.find(q => q.id === first!.over); if (!parent) break;
    first = parent;
  }
  return { speaker: who(p.by), title: cardTitle(p), targets: targetLine(p,v,who),
    prior: prior ? `正在回应${who(prior.by)}的${cardTitle(prior)} · ${targetLine(prior,v,who)}` + (first && first.id !== prior.id ? `；最初：${who(first.by)}的${cardTitle(first)} · ${targetLine(first,v,who)}` : "") : null,
    copied: p.c >= 0 && p.d !== p.c ? `实际执行「${CARDS[p.d].name}」：${CARDS[p.d].text}` : null };
}
