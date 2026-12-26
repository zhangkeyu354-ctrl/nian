import { kindOf } from "../../../../packages/cubirds/src/data.ts";
import type { Beat } from "../../../../packages/cubirds/src/engine.ts";
import { bird } from "./bits.tsx";

const list = (cards: number[]) => [...cards.reduce((m, c) => m.set(kindOf(c), (m.get(kindOf(c)) ?? 0) + 1), new Map<number, number>())].map(([k, n]) => `${bird(k)} ${n} 只`).join("、");
/** 等别人时手边的一句话：刚才最要紧的一件事 */
export function brief(b: Beat, name: (i: number) => string): string { return b.t === "lay" ? `${name(b.seat)}放了 ${b.cards.length} 只${bird(b.kind)}，${b.took.length ? `带走 ${b.took.length} 只` : "没夹到"}` : story(b, name); }
export function story(b: Beat, name: (i: number) => string): string {
  switch (b.t) {
    case "deal": return b.round === 1 ? `开局，${name(b.first)}先来` : `第 ${b.round} 轮发牌，${name(b.first)}先来`;
    case "lay": return `${name(b.seat)}在第 ${b.row + 1} 排${b.side === "l" ? "左" : "右"}边放了 ${b.cards.length} 只${bird(b.kind)}，${b.took.length ? `带走${list(b.took)}` : "没夹到"}`;
    case "draw": return `${name(b.seat)}摸了 ${b.n} 张`;
    case "flock": return `${name(b.seat)}用 ${b.keep.length + b.toss.length} 只${bird(b.kind)}成群，留下 ${b.keep.length} 只`;
    case "empty": return `${name(b.seat)}的手牌出完了`;
    case "steal": return `${name(b.seat)}从${name(b.from)}那里抢走一只${bird(kindOf(b.card))}`;
    case "fill": return `第 ${b.row + 1} 排补了${list(b.cards)}`;
    case "win": return `${b.seats.map(name).join("、")}赢了`;
  }
}
