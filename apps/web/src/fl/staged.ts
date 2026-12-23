/** 把服务器来的每一步排队，在桌上一张一张演完，再换成最新局面。规则都在引擎里，这里只管先后。 */
import { useEffect, useRef, useState } from "react";
import { beatMs, isNumber, roundPoints, slowFlip, type Beat, type Card, type FLView } from "../../../../packages/flip7/src/index.ts";
import type { FLSnapshot } from "../../../../packages/shared/src/fl-protocol.ts";

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 台上亮着的那张牌；same key = 同一张牌还没离开 */
export interface StageCard { key: number; card: Card; seat: number; fling?: boolean }
export interface Scene {
  v: FLView;
  /** 正在演哪一步；null = 演完了，可以操作 */
  beat: Beat | null;
  /** pre：牌还在台上；post：结果已落到桌面 */
  phase: "pre" | "post";
  card: StageCard | null;
  /** 连抽三张时先放一边的行动牌 */
  aside: Card[];
}

/** 从亮牌到结果落桌要多久 */
export function preMs(b: Beat): number {
  if (b.t === "action") return 520;
  if (b.t !== "draw") return 0;
  switch (b.out) {
    case "keep": return b.deal ? 0 : beatMs(b) - 380;
    case "bust": return 1260;
    case "saved": return 1160;
    case "flip7": return 1350;
    default: return beatMs(b) - 60;
  }
}
/** 牌从牌堆飞到台上、翻过来用多久 */
export const flipMs = (b: Beat | null) => (b?.t === "draw" && slowFlip(b) ? 900 : 430);

const pts = (p: FLView["players"][number]) => ({ ...p, points: roundPoints(p) });
function settle(v: FLView, b: Beat): FLView {
  const base: FLView = { ...v, deckCount: b.deck, waiting: [], pending: null, flip3: null, phase: "PLAY", result: null };
  if (b.t === "round")
    return { ...base, round: b.round, dealer: b.dealer, last: null, players: v.players.map((p) => pts({ ...p, line: [], mods: [], actions: [], second: false, status: "active", bustCard: undefined })) };
  if (b.p) {
    const { seat, ...now } = b.p;
    base.players = v.players.map((p, i) => (i === seat ? pts({ ...p, ...now, bustCard: now.bustCard }) : p));
  }
  if (b.t === "draw") base.last = { seat: b.seat, card: b.card, n: b.n };
  return base;
}
const still = (v: FLView): Scene => ({ v, beat: null, phase: "post", card: v.pending ? { key: v.trail.at(-1)?.n ?? 0, card: v.pending.card, seat: v.pending.seat } : null, aside: [] });
const lastOf = (v: FLView) => v.trail.at(-1)?.n ?? 0;

/** 刚进页面时，如果这一轮的发牌还没演完，就从头补演；否则直接看最新 */
function resume(v: FLView, s: FLSnapshot): Beat[] {
  if (!s.deadline || v.phase !== "PLAY") return [];
  const remain = s.deadline - s.serverNow - (v.pending ? 30_000 : 45_000);
  if (remain < 600) return [];
  let sum = 0, i = v.trail.length;
  while (i > 0 && sum < remain) sum += beatMs(v.trail[--i]);
  const at = v.trail.findIndex((b, k) => k >= i - 2 && b.t === "round");
  return at < 0 ? [] : v.trail.slice(at);
}

export function useStaged(s: FLSnapshot | null): Scene | null {
  const v = s?.view ?? null;
  const [scene, setScene] = useState<Scene | null>(null);
  const cur = useRef<Scene | null>(null), queue = useRef<Beat[]>([]), latest = useRef<FLView | null>(null), seen = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const put = (x: Scene | null) => { cur.current = x; setScene(x); };
  const jump = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null; queue.current = [];
    if (latest.current) put(still(latest.current));
  };
  const step = () => {
    timer.current = null;
    const b = queue.current.shift(), c = cur.current;
    if (!b || !c) { if (latest.current) put(still(latest.current)); return; }
    let card = c.card, aside = c.aside;
    if (b.t === "draw" && !(b.deal && b.out === "keep")) card = { key: b.n, card: b.card, seat: b.seat };
    else if (b.t === "action") { if (card?.card !== b.card) card = { key: b.n, card: b.card, seat: b.seat }; aside = aside.filter((x, i) => i !== aside.indexOf(b.card)); }
    else card = null;
    if (b.t === "round" || b.t === "stay") aside = [];
    const pre = preMs(b), all = beatMs(b);
    const land = () => {
      const x = cur.current!;
      let left: StageCard | null = null;
      if (b.t === "draw" && b.out === "hold") left = card;
      if (b.t === "draw" && (b.out === "saved" || b.out === "drop") && card) left = { ...card, fling: true };
      if (b.t === "draw" && b.out === "defer") aside = [...aside, b.card];
      if (b.t === "draw" && (b.out === "bust" || b.out === "flip7")) aside = [];
      put({ v: settle(x.v, b), beat: b, phase: "post", card: left, aside });
      timer.current = setTimeout(step, all - pre);
    };
    if (!pre) return land();
    put({ v: { ...c.v, waiting: [], pending: null, flip3: null, deckCount: b.deck }, beat: b, phase: "pre", card, aside });
    timer.current = setTimeout(land, pre);
  };
  useEffect(() => {
    if (!v || !s) { latest.current = null; jump(); put(null); seen.current = 0; return; }
    const first = !latest.current;
    latest.current = v;
    const end = lastOf(v);
    let fresh = first ? resume(v, s) : v.trail.filter((b) => b.n > seen.current);
    const gap = !first && (end < seen.current || (fresh.length > 0 && fresh[0].n > seen.current + 1));
    seen.current = end;
    if (reducedMotion() || document.hidden || gap || (first && !fresh.length)) return jump();
    if (!fresh.length) { if (!timer.current) put(still(v)); return; }
    queue.current.push(...fresh);
    // 落后太多（切出去又回来、网络卡住）就不补演了
    if (!first && queue.current.reduce((a, b) => a + beatMs(b), 0) > 26_000) return jump();
    if (first) put({ v: { ...settle(v, fresh[0]), players: v.players.map((p) => pts({ ...p, line: [], mods: [], second: false, status: "active", bustCard: undefined })) }, beat: null, phase: "post", card: null, aside: [] });
    if (!timer.current) step();
  }, [v]);
  useEffect(() => {
    const on = () => { if (document.hidden && timer.current) jump(); };
    document.addEventListener("visibilitychange", on);
    return () => { document.removeEventListener("visibilitychange", on); if (timer.current) clearTimeout(timer.current); timer.current = null; };
  }, []);
  return scene;
}
/** 这一步翻出的数字和谁面前哪张撞了 */
export const twinOf = (b: Beat | null) => (b?.t === "draw" && (b.out === "bust" || b.out === "saved") && isNumber(b.card) ? `${b.seat}:${b.card}` : null);
