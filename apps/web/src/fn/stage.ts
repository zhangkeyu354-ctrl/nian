import { kindOf } from "../../../../packages/cubirds/src/data.ts";
import { tally, won, type Beat, type View } from "../../../../packages/cubirds/src/engine.ts";
import { BEAT } from "../../../../packages/cubirds/src/pace.ts";
import type { Cue } from "./sfx.ts";

/** 桌上此刻的样子。演出就是从一个样子换到下一个样子，牌自己从旧位置飞到新位置。 */
export interface Look { rows: number[][]; hand: number[] | null; open: number[] | null; counts: number[]; kept: number[][]; deck: number; discard: number }
export interface Frame {
  look: Look; ms: number; cue?: Cue; bird?: number; /** 这是谁在做 */ who?: number;
  /** 新露面的牌从哪里来，看不见了的牌到哪里去：deck、discard、seat-1、kept-0 */
  from?: string; to?: string; toFor?: Record<number, string>;
  /** 被夹住、正要带走的牌 */ grab?: number[];
  /** 正在亮出来的一群 */ show?: Extract<Beat, { t: "flock" }>;
  note?: { seat: number; text: string }; banner?: string;
  /** 只飞牌背，不知道是什么 */ blind?: { from: string; to: string; n: number }[];
}
export const lookOf = (v: View): Look => ({ rows: v.rows, hand: v.hand, open: v.open, counts: v.counts, kept: v.kept, deck: v.deck, discard: v.discard });

/** 再收一小群就赢：差一种，或者第二组三只差一只 */
export const close = (kept: readonly number[]) => { const n = tally(kept); return n.filter(x => x > 0).length >= 6 || n.some(x => x >= 3) && n.some(x => x === 2); };
/** 把一件事拆成几个画面。me 是自己的座位，旁观是 -1；next 是事情过后服务器给的样子 */
export function framesOf(b: Beat, a: Look, me: number, next: View, name: (i: number) => string): Frame[] {
  const out: Frame[] = [], put = (f: Omit<Frame, "look">, look: Partial<Look>) => { a = { ...a, ...look }; out.push({ ...("seat" in b ? { who: b.seat } : {}), ...f, look: a }); };
  const row = (r: number, cards: number[]) => a.rows.map((x, i) => i === r ? cards : x), count = (i: number, d: number) => a.counts.map((c, j) => j === i ? Math.max(0, c + d) : c);
  /** 某人手牌少了、多了几张 */
  const hand = (i: number, minus: number[], plus: number[]): Partial<Look> => { const swap = (h: number[]) => [...h.filter(c => !minus.includes(c)), ...plus]; return { counts: count(i, plus.length - minus.length), ...(i === me && a.hand ? { hand: swap(a.hand) } : {}), ...(i !== me && a.open && i === 1 ? { open: swap(a.open) } : {}) }; };
  switch (b.t) {
    case "lay": {
      const home = b.seat === me ? "hand" : "seat-" + b.seat, laid = b.side === "l" ? [...b.cards, ...a.rows[b.row]] : [...a.rows[b.row], ...b.cards];
      put({ ms: BEAT.land + (b.top ? 260 : 0), cue: "land", bird: b.kind, from: b.top ? "deck" : home, ...(b.took.length ? {} : { note: { seat: b.seat, text: "没夹到" } }) }, { rows: row(b.row, laid), ...(b.top ? { deck: Math.max(0, a.deck - 1) } : hand(b.seat, b.cards, [])) });
      if (b.took.length) {
        put({ ms: BEAT.look, cue: "tap", grab: b.took }, {});
        put({ ms: BEAT.scoop, cue: "scoop", to: home, note: { seat: b.seat, text: `带走 ${b.took.length} 只` } }, { rows: row(b.row, laid.filter(c => !b.took.includes(c))), ...hand(b.seat, [], b.took) });
      }
      for (const c of b.fill) put({ ms: BEAT.fill, cue: "deal", from: "deck" }, { rows: row(b.row, [...a.rows[b.row], c]), deck: Math.max(0, a.deck - 1) });
      if (out.length) out[out.length - 1].ms += BEAT.rest; break;
    }
    case "fill": for (const c of b.cards) put({ ms: BEAT.fill, cue: "deal", from: "deck" }, { rows: row(b.row, [...a.rows[b.row], c]), deck: Math.max(0, a.deck - 1) }); break;
    case "draw": put({ ms: BEAT.draw, cue: "deal", from: "deck", note: { seat: b.seat, text: "摸了 2 张" }, ...(b.hidden && b.seat === me ? {} : { blind: [{ from: "deck", to: "seat-" + b.seat, n: b.n }] }) }, { ...hand(b.seat, [], b.hidden ?? []), counts: count(b.seat, b.n), deck: next.deck }); break;
    case "flock": {
      put({ ms: BEAT.flock - 520, cue: "flock", bird: b.kind, show: b }, hand(b.seat, [...b.keep, ...b.toss], []));
      const now = [...a.kept[b.seat], ...b.keep]; put({ ms: 520, cue: "keep", ...(!close(a.kept[b.seat]) && close(now) && !won(now) ? { note: { seat: b.seat, text: "再成一群就赢" } } : {}), toFor: { ...Object.fromEntries(b.keep.map(c => [c, `kept-${b.seat}-${b.kind}`])), ...Object.fromEntries(b.toss.map(c => [c, "discard"])) } }, { kept: a.kept.map((k, i) => i === b.seat ? [...k, ...b.keep] : k), discard: a.discard + b.toss.length }); break;
    }
    case "empty": put({ ms: BEAT.empty, cue: "empty", to: "discard", banner: `${name(b.seat)}的手牌出完了，大家重新发牌`, blind: b.lost.flatMap((n, i) => i !== me && n ? [{ from: "seat-" + i, to: "discard", n: Math.min(n, 5) }] : []) }, { hand: a.hand && [], open: a.open && [], counts: a.counts.map(() => 0), discard: a.discard + b.lost.reduce((x, y) => x + y, 0) }); break;
    case "deal": put({ ms: BEAT.deal, cue: "shuffle", from: "deck", ...(b.round > 1 ? {} : { banner: `${name(b.first)}先来` }), blind: next.counts.flatMap((_, i) => i === me ? [] : [{ from: "deck", to: "seat-" + i, n: 4 }]) }, lookOf(next)); break;
    case "steal": put({ ms: BEAT.steal, cue: "steal", bird: kindOf(b.card), banner: `${name(b.seat)}从${name(b.from)}那里抢走一只收藏`, blind: [] }, { kept: a.kept.map((k, i) => i === b.from ? k.filter(c => c !== b.card) : i === b.seat ? [...k, b.card] : k) }); break;
    case "win": put({ ms: 600, cue: "win" }, {}); break;
  }
  return out;
}
/** 从 shown 看到的样子演到 next。落下太多件事（刚回来、切到后台）就直接跳过去。 */
export function script(shown: { look: Look; seq: number }, next: View, me: number, name: (i: number) => string): Frame[] {
  const fresh = next.log.filter(x => x.seq > shown.seq); if (!fresh.length || fresh.length !== next.seq - shown.seq || fresh.length > 5) return [];
  let a = shown.look; const out: Frame[] = []; for (const { b } of fresh) { const f = framesOf(b, a, me, next, name); if (f.length) a = f[f.length - 1].look; out.push(...f); } return out;
}
