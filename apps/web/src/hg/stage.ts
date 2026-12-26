import type { View } from "../../../../packages/halli-galli/src/engine.ts";
import { DEAL_MS, HIT_MS, LAST_MS, MISS_MS, OUT_MS, RECYCLE_MS } from "../../../../packages/halli-galli/src/pace.ts";

export type Beat = View["log"][number];
type SeatLook = { deck: number; open: number; top: number | null; /** 压在下面、露出边的那张 */ under: number | null; out: boolean; /** 最上面这张是刚翻的，要演翻牌 */ fresh: boolean };
/** 屏幕上现在摆着的样子 */
export type Look = { seats: SeatLook[]; bell: number[]; turn: number; locked: boolean; last: View["last"] };
/** 一个画面：摆成什么样、讲哪件事的哪一段、停多久 */
export type Frame = { look: Look; beat: Beat | null; part: "tell" | "move"; ms: number };

export const lookOf = (v: View): Look => ({ seats: v.seats.map(s => ({ deck: s.deck, open: s.open, top: s.top, under: null, out: s.out, fresh: false })), bell: v.bell, turn: v.turn, locked: v.locked, last: v.last });
/** 演得比服务器等的时间稍短，免得下一张牌来了还没演完 */
const QUICK = .93;
/** 按对时先讲清楚，再收牌 */
export const TELL = { hit: .56, miss: .42 } as const;
const next = (l: Look, from: number) => { const n = l.seats.length; for (let k = 0; k < n; k++) { const i = (from + k) % n; if (!l.seats[i].out && l.seats[i].deck > 0) return i; } return -1; };
const patch = (l: Look, seats: (s: SeatLook, i: number) => SeatLook, more: Partial<Look> = {}): Look => ({ ...l, seats: l.seats.map((s, i) => { const t = seats(s, i); return Object.keys(t).every(k => t[k as keyof SeatLook] === s[k as keyof SeatLook]) ? s : t; }), ...more });
const clear = { open: 0, top: null, under: null, fresh: false };

/** 把一件事变成几个画面。before 是最后一次翻牌之前的样子：有人在那之前按到铃时，要回到那一刻讲 */
export function play(l: Look, e: Beat, before: Look | null): Frame[] {
  const frame = (look: Look, part: Frame["part"], ms: number): Frame => ({ look, beat: e, part, ms: Math.round(ms * QUICK) });
  switch (e.k) {
    case "deal": return [frame(patch(l, s => ({ ...s, deck: 0 }), { turn: -1, locked: true }), "move", DEAL_MS)];
    case "flip": { const look = patch(l, (s, i) => i === e.seat ? { ...s, deck: s.deck - 1, open: s.open + 1, under: s.top, top: e.card, fresh: true } : s.fresh ? { ...s, fresh: false } : s, { locked: false }); return [frame({ ...look, turn: next(look, e.seat + 1) }, "move", 0)]; }
    case "hit": {
      const told = patch(e.before && before ? { ...before, seats: before.seats.map((s, i) => ({ ...s, deck: l.seats[i].deck })) } : l, s => ({ ...s, fresh: false }), { locked: true, turn: -1 }), cards = e.from.reduce((n, i) => n + l.seats[i].open, 0) + e.bell;
      const after = patch(l, (s, i) => ({ ...s, ...(e.from.includes(i) ? clear : { fresh: false }), deck: s.deck + (i === e.seat ? cards : 0) }), { locked: true, turn: e.seat, bell: e.bell ? l.bell.map(() => 0) : l.bell });
      return [frame(told, "tell", HIT_MS * TELL.hit), frame(after, "move", HIT_MS * (1 - TELL.hit))];
    }
    case "miss": {
      const told = patch(l, s => ({ ...s, fresh: false }), { locked: true, turn: -1 }), all = l.seats.reduce((n, s) => n + s.open, 0);
      const after = patch(told, (s, i) => e.to !== null ? { ...s, ...clear, deck: s.deck + (i === e.to ? all : 0) } : e.bell && i === e.seat ? { ...s, ...clear, deck: s.deck - (e.bell - s.open) } : { ...s, deck: s.deck + (e.pay.includes(i) ? 1 : 0) - (i === e.seat ? e.pay.length : 0) }, { bell: l.bell.map((n, i) => n + (i === e.seat ? e.bell : 0)) });
      return [frame(told, "tell", MISS_MS * TELL.miss), frame(after, "move", MISS_MS * (1 - TELL.miss))];
    }
    case "out": return [frame(patch(l, (s, i) => i === e.seat ? { ...s, out: true, fresh: false } : s, { locked: true, turn: -1 }), "tell", OUT_MS)];
    case "last": return [frame(patch(l, s => ({ ...s, fresh: false }), { locked: true, turn: -1, last: e.by }), "tell", LAST_MS)];
    case "recycle": return [frame(patch(l, s => ({ ...s, ...clear, deck: s.out ? s.deck : s.deck + s.open, ...(s.out ? { open: s.open, top: s.top } : {}) }), { locked: true, turn: -1 }), "move", RECYCLE_MS)];
    case "over": return [];
  }
}
/** 这几件事连起来演多久。同时出局几个人只停一次 */
export function script(start: Look, before: Look | null, beats: Beat[]): { frames: Frame[]; before: Look | null } {
  const frames: Frame[] = []; let look = start;
  beats.forEach((e, i) => { const f = play(look, e, before); if (e.k === "out" && beats[i + 1]?.k === "out") f.forEach(x => { x.ms = 0; }); if (e.k === "flip") before = look; else if (e.k !== "deal") before = null; frames.push(...f); if (f.length) look = f[f.length - 1].look; if (e.k === "deal") look = start; });
  return { frames, before };
}
