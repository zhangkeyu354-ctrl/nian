/** 复仇版的演出排队：把服务器来的每一步一张张演完，再换成最新局面。规则都在引擎里，这里只管先后。 */
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "../fl/staged.ts";
import { beatMs, isSpecial, numValue, roundPoints, slowFlip, type Beat, type BeatSeat, type Card, type FVView } from "../../../../packages/flip7-vengeance/src/index.ts";
import type { FVSnapshot } from "../../../../packages/shared/src/fv-protocol.ts";

export { reducedMotion };
/** 台上亮着的那张牌；key 相同 = 同一张牌还没离开 */
export interface StageCard { key: number; card: Card; seat: number; fling?: boolean }
export interface Scene {
  v: FVView;
  /** 正在演哪一步；null = 演完了，可以操作 */
  beat: Beat | null;
  /** pre：牌还在台上；post：结果已落到桌面 */
  phase: "pre" | "post";
  card: StageCard | null;
  /** 翻四张时先放一边、等着处理的牌 */
  aside: Card[];
}
type PickBeat = Extract<Beat, { t: "steal" | "swap" | "toss" }>;
export const isPickBeat = (b: Beat | null): b is PickBeat => b?.t === "steal" || b?.t === "swap" || b?.t === "toss";

/** 从亮牌到结果落桌要多久 */
export function preMs(b: Beat): number {
  switch (b.t) {
    case "give": return 560;
    case "steal": case "toss": return 700;
    case "swap": return 800;
    case "void": return 420;
    case "draw":
      switch (b.out) {
        case "keep": return isSpecial(b.card) ? beatMs(b) - 1000 : b.deal ? 0 : beatMs(b) - 380;
        case "bust": return 1260;
        case "wipe": return beatMs(b) - 1500;
        case "flip7": return 1350;
        default: return beatMs(b) - 60;
      }
    default: return 0;
  }
}
/** 牌从牌堆飞到台上、翻过来用多久 */
export const flipMs = (b: Beat | null) => (b?.t === "draw" && slowFlip(b) ? 900 : 430);

const put = (v: FVView, list: BeatSeat[]) => v.players.map((p, i) => {
  const now = list.find((x) => x.seat === i);
  if (!now) return p;
  const { seat: _, ...rest } = now, q = { ...p, ...rest, bustCard: now.bustCard };
  return { ...q, points: roundPoints(q, v.brutal) };
});
const wiped = (v: FVView): FVView["players"] => v.players.map((p) => ({ ...p, line: [], mods: [], status: "active", bustCard: undefined, points: 0 }));
const busy = (v: FVView): FVView => ({ ...v, waiting: [], pending: null, four: null, later: [] });
function settle(v: FVView, b: Beat): FVView {
  const base: FVView = { ...busy(v), deckCount: b.deck, phase: "PLAY", result: null };
  if (b.t === "round") return { ...base, round: b.round, dealer: b.dealer, players: wiped(v) };
  return { ...base, players: put(v, b.p) };
}
const lastOf = (v: FVView) => v.trail.at(-1)?.n ?? 0;
const still = (v: FVView): Scene => ({
  v, beat: null, phase: "post", aside: v.four ? v.four.queue : v.later,
  card: v.pending && v.pending.type !== "REVENGE" ? { key: lastOf(v), card: v.pending.card, seat: v.pending.seat } : null,
});

/** 刚进页面时，如果这一轮的发牌还没演完，就从头补演；否则直接看最新 */
function resume(v: FVView, s: FVSnapshot): Beat[] {
  if (!s.deadline || v.phase !== "PLAY") return [];
  const remain = s.deadline - s.serverNow - (v.pending ? 40_000 : 45_000);
  if (remain < 600) return [];
  let sum = 0, i = v.trail.length;
  while (i > 0 && sum < remain) sum += beatMs(v.trail[--i]);
  const at = v.trail.findIndex((b, k) => k >= i - 2 && b.t === "round");
  return at < 0 ? [] : v.trail.slice(at);
}
const without = (list: Card[], card: Card) => { const i = list.indexOf(card); return i < 0 ? list : list.filter((_, k) => k !== i); };

export function useStaged(s: FVSnapshot | null): Scene | null {
  const v = s?.view ?? null;
  const [scene, setScene] = useState<Scene | null>(null);
  const cur = useRef<Scene | null>(null), queue = useRef<Beat[]>([]), latest = useRef<FVView | null>(null), seen = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (x: Scene | null) => { cur.current = x; setScene(x); };
  const jump = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null; queue.current = [];
    if (latest.current) show(still(latest.current));
  };
  const step = () => {
    timer.current = null;
    const b = queue.current.shift(), c = cur.current;
    if (!b || !c) { if (latest.current) show(still(latest.current)); return; }
    let card = c.card?.fling ? null : c.card, aside = c.aside;
    const pre = preMs(b), all = beatMs(b);
    // 台上摆哪张：翻牌摆翻出来的，其余摆正在用的那张行动牌
    const used: Card | null = isPickBeat(b) ? b.t : b.t === "give" || b.t === "void" ? b.card : null;
    if (b.t === "draw") card = pre ? { key: b.n, card: b.card, seat: b.seat } : null;
    else if (used) { if (card?.card !== used) { card = { key: b.n, card: used, seat: "seat" in b ? b.seat : 0 }; aside = without(aside, used); } }
    else card = null;
    if (b.t === "round" || b.t === "end") aside = [];
    const land = () => {
      const x = cur.current!;
      let left: StageCard | null = null;
      if (b.t === "draw" && b.out === "hold") left = card;
      if (b.t === "void" && card) left = { ...card, fling: true };
      if (b.t === "draw" && b.out === "defer") aside = [...aside, b.card];
      if ("out" in b && b.out !== "keep" && b.out !== "hold" && b.out !== "defer" && b.t === "draw") aside = [];
      show({ v: settle(x.v, b), beat: b, phase: "post", card: left, aside });
      timer.current = setTimeout(step, all - pre);
    };
    if (!pre) return land();
    show({ v: { ...busy(c.v), deckCount: b.deck }, beat: b, phase: "pre", card, aside });
    timer.current = setTimeout(land, pre);
  };
  useEffect(() => {
    if (!v || !s) { latest.current = null; jump(); show(null); seen.current = 0; return; }
    const first = !latest.current;
    latest.current = v;
    const end = lastOf(v), fresh = first ? resume(v, s) : v.trail.filter((b) => b.n > seen.current);
    const gap = !first && (end < seen.current || (fresh.length > 0 && fresh[0].n > seen.current + 1));
    seen.current = end;
    if (reducedMotion() || document.hidden || gap || (first && !fresh.length)) return jump();
    if (!fresh.length) { if (!timer.current) show(still(v)); return; }
    queue.current.push(...fresh);
    // 落后太多（切出去又回来、网络卡住）就不补演了
    if (!first && queue.current.reduce((a, b) => a + beatMs(b), 0) > 26_000) return jump();
    if (first) show({ v: { ...busy(v), phase: "PLAY", result: null, players: wiped(v) }, beat: null, phase: "post", card: null, aside: [] });
    if (!timer.current) step();
  }, [v]);
  useEffect(() => {
    const on = () => { if (document.hidden && timer.current) jump(); };
    document.addEventListener("visibilitychange", on);
    return () => { document.removeEventListener("visibilitychange", on); if (timer.current) clearTimeout(timer.current); timer.current = null; };
  }, []);
  return scene;
}

const tid = (seat: number, card: Card) => `${seat}:${card}`;
/** 这一步翻出的数字和谁面前哪张撞了 */
export function twinOf(b: Beat | null) {
  if (b?.t !== "draw" || b.out !== "bust") return null;
  const same = b.p[0].line.find((c) => numValue(c) === numValue(b.card));
  return same ? tid(b.seat, same) : null;
}
/** 正要被偷、被换、被弃的牌 */
export function marksOf(b: Beat | null): string[] {
  if (b?.t === "steal" || b?.t === "toss") return [tid(b.from, b.card)];
  return b?.t === "swap" ? [tid(b.a.seat, b.a.card), tid(b.b.seat, b.b.card)] : [];
}
/** 这一步里换了地方的牌：落到哪里 → 从哪里来 */
export function movesOf(b: Beat): [string, string][] {
  const to = (seat: number, card: Card, out: string) => (out === "bust" ? `${seat}:bust` : tid(seat, card));
  if (b.t === "steal") return [[to(b.seat, b.card, b.out), tid(b.from, b.card)]];
  if (b.t === "swap") return [[to(b.b.seat, b.a.card, b.outA), tid(b.a.seat, b.a.card)], [to(b.a.seat, b.b.card, b.outB), tid(b.b.seat, b.b.card)]];
  return [];
}
/** 这一步里离开桌面的牌 */
export function goneOf(b: Beat): string[] {
  if (b.t === "toss") return [tid(b.from, b.card)];
  if (!("lost" in b) || !b.lost) return [];
  const seat = b.t === "swap" ? (b.outA === "wipe" ? b.b.seat : b.a.seat) : b.seat;
  return b.lost.map((c) => tid(seat, c));
}
