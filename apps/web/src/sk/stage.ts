import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { leadSuit, type Played, type SKView, type TrickResult } from "../../../../packages/skull-king/src/index.ts";
import { playsOf } from "../../../../packages/skull-king/src/show.ts";

/** 牌桌此刻该显示什么：v 是哪一步的局面，n 是已经演到第几张牌，held 表示这一墩出齐了、还没被收走 */
interface Shown { v: SKView; n: number; held: boolean }
export interface Director {
  /** 现在能不能演（减少动态、页面在后台时不演，直接显示结果） */
  ready: () => boolean;
  /** 出牌前量一下牌从哪儿来 */
  from: (p: Played) => DOMRect | null;
  deal: (v: SKView) => Promise<void>;
  reveal: (v: SKView) => Promise<void>;
  /** before 是这张牌落下之前桌上最大的座位 */
  play: (p: Played, from: DOMRect | null, trick: Played[]) => Promise<void>;
  trick: (r: TrickResult, v: SKView) => Promise<void>;
  rush: (on: boolean) => void;
  reset: () => void;
}
const total = (v: SKView) => v.tricks.reduce((a, t) => a + t.cards.length, v.trick.length);
const hiddenBids = (v: SKView) => v.phase === "BID";

/** 把局面倒回到「演到第 n 张」的样子：墩数、手牌数、总分都跟着退回去，不提前剧透 */
export function viewAt({ v, n, held }: Shown): SKView {
  if (n >= total(v) && !held) return v;
  const tricks: TrickResult[] = [];
  let i = 0, trick: Played[] = v.trick.slice(0, 0);
  for (const t of v.tricks) {
    if (n >= i + t.cards.length && !(held && n === i + t.cards.length)) { tricks.push(t); i += t.cards.length; continue; }
    trick = t.cards.slice(0, n - i); i = n; break;
  }
  if (i < n) trick = v.trick.slice(0, n - i);
  const left = playsOf(v).slice(n), over = v.phase === "ROUND_END" || v.phase === "FINISHED";
  const cur = v.tricks[tricks.length], order = cur ? cur.cards.map((c) => c.seat) : v.order;
  const count = (seat: number) => left.filter((p) => p.seat === seat).length;
  const won = (seat: number) => tricks.filter((t) => t.winner === seat).length;
  return {
    ...v, phase: "PLAY", turn: -1, legal: [], ability: null, order, trick, tricks, lead: leadSuit(trick), winners: [],
    players: v.players.map((p, s) => ({ ...p, won: won(s), handCount: p.handCount + count(s), score: over ? p.score - (p.rows.at(-1)?.total ?? 0) : p.score, rows: over ? p.rows.slice(0, -1) : p.rows })),
    ghost: v.ghost ? { won: won(v.players.length), handCount: v.ghost.handCount + count(v.players.length) } : null,
  };
}

/** 服务器一次可能推进好几步（幽灵出牌、最后一张直接结算）。这里拆开，一张一张按顺序演。 */
export function useStage(latest: SKView, director: Director) {
  const [shown, setShown] = useState<Shown>(() => ({ v: latest, n: total(latest), held: false }));
  const [playing, setPlaying] = useState(false);
  const cur = useRef(shown), queue = useRef<SKView[]>([]), running = useRef(false), alive = useRef(true), dir = useRef(director), newest = useRef(latest);
  dir.current = director; newest.current = latest;
  const commit = useCallback((s: Shown) => { cur.current = s; flushSync(() => setShown(s)); }, []);
  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    while (queue.current.length && alive.current) {
      const d = dir.current;
      if (!d.ready()) { d.reset(); const v = newest.current; queue.current = []; commit({ v, n: total(v), held: false }); break; }
      const next = queue.current.shift()!, old = cur.current.v;
      // 只是有人下了注、断了线这类变化，没有东西要演：直接换上，别让面板闪一下
      if (next.round === old.round && hiddenBids(old) === hiddenBids(next) && total(next) === cur.current.n && old.phase !== "FINISHED") { commit({ v: next, n: cur.current.n, held: false }); continue; }
      setPlaying(true); d.rush(queue.current.length > 1);
      try {
        if (next.round !== old.round || (old.phase === "FINISHED" && next.phase === "BID") || total(next) < cur.current.n) {
          commit({ v: next, n: total(next), held: false }); await d.deal(next); continue;
        }
        if (hiddenBids(old) && !hiddenBids(next)) { commit({ v: next, n: 0, held: false }); await d.reveal(next); }
        const all = playsOf(next), ends: number[] = []; next.tricks.reduce((a, t) => (ends.push(a + t.cards.length), a + t.cards.length), 0);
        while (cur.current.n < all.length && alive.current) {
          const n = cur.current.n, p = all[n], k = ends.indexOf(n + 1), from = d.from(p);
          const start = [0, ...ends].filter((e) => e <= n).at(-1)!;
          commit({ v: next, n: n + 1, held: k >= 0 });
          await d.play(p, from, all.slice(start, n));
          if (k < 0 || !alive.current) continue;
          await d.trick(next.tricks[k], next);
          if (!alive.current) return;
          commit({ v: next, n: n + 1, held: false });
        }
      } catch { d.reset(); }
      if (alive.current) commit({ v: next, n: total(next), held: false });
    }
    running.current = false;
    if (alive.current) setPlaying(false);
  }, [commit]);
  const started = useRef(false);
  useEffect(() => {
    alive.current = true;
    if (!started.current) {
      started.current = true;
      if (latest.phase === "BID" && latest.players.every((p) => !p.bidDone) && dir.current.ready()) {
        running.current = true; setPlaying(true);
        void dir.current.deal(latest).catch(() => dir.current.reset()).then(() => { running.current = false; if (alive.current) { setPlaying(false); void run(); } });
      }
      return;
    }
    queue.current.push(latest);
    queueMicrotask(() => void run());
  }, [latest, run]);
  useEffect(() => () => { alive.current = false; dir.current.reset(); }, []);
  return { view: viewAt(shown), held: shown.held, playing };
}
