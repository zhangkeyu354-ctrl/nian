/** 做把戏之前要先定的数字，直接摆在台子上选 */
import React from "react";
import { dog, openSlots, pawsOf, type PlayerState, type SPView, type TrickId } from "../../../../packages/spots/src/index.ts";
import { Die, DogCard } from "./parts.tsx";

type Spot = { dog: number; slot: number };
export interface Opts { guard: number; bolt: number; dig: { seat: number; idx: number; delta: 1 | -1 }[]; at: { seat: number; idx: number } | null; from: Spot | null; to: Spot | null; ret: number }
export const initial = (p: PlayerState): Opts => ({ guard: 0, bolt: Math.max(3, Math.min(12, 3 + pawsOf(p))), dig: [], at: null, from: null, to: null, ret: 0 });
/** 还差什么才能做；空的就是可以了 */
export function needs(id: TrickId, v: SPView, me: number, o: Opts): string {
  if (id === "guard" && !o.guard) return "先选一个数字";
  if (id === "retrieve") return !v.top ? "牌堆空了，做不了" : o.ret ? "" : "先选一个点数";
  if (id === "trot" && o.from && !o.to) return "再点一个空格";
  return "";
}
export function Options({ id, v, me, names, o, set }: { id: TrickId; v: SPView; me: number; names: string[]; o: Opts; set: (o: Opts) => void }) {
  const p = v.players[me], paws = pawsOf(p);
  if (id === "guard")
    return (
      <div className="sp-opt">
        <p>比它大的弃掉，其余都要放或埋</p>
        <div className="sp-opt-dice">{[1, 2, 3, 4, 5, 6].map((n) => <button key={n} className={o.guard === n ? "on" : ""} onClick={() => set({ ...o, guard: n })} data-testid={`sp-guard-${n}`}><Die v={n} /></button>)}</div>
      </div>
    );
  if (id === "bolt")
    return (
      <div className="sp-opt">
        <p>拿几颗？剩下不超过爪印数（{paws}）才能停</p>
        <div className="sp-opt-nums">{[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => <button key={n} className={o.bolt === n ? "on" : ""} onClick={() => set({ ...o, bolt: n })}>{n}</button>)}</div>
      </div>
    );
  if (id === "retrieve")
    return (
      <div className="sp-opt row">
        {v.top ? (
          <>
            <div className="sp-next"><DogCard d={{ card: v.top, dice: dog(v.top).slots.map(() => null), scored: false }} /></div>
            <div><p>牌堆顶是「{dog(v.top).zh}」，选它身上一个点数</p>
              <div className="sp-opt-dice">{[...new Set(dog(v.top).slots)].map((n) => <button key={n} className={o.ret === n ? "on" : ""} onClick={() => set({ ...o, ret: n })} data-testid={`sp-ret-${n}`}><Die v={n} /><small>{openSlots(p, n).length ? "能放" : "要埋"}</small></button>)}</div>
            </div>
          </>
        ) : <p>牌堆空了，不能叼回来</p>}
      </div>
    );
  const left = paws - o.dig.length;
  const val = (seat: number, idx: number) => v.players[seat].yard[idx] + o.dig.filter((m) => m.seat === seat && m.idx === idx).reduce((a, m) => a + m.delta, 0);
  const at = o.at, x = at ? val(at.seat, at.idx) : 0;
  const step = (delta: 1 | -1) => at && set({ ...o, dig: [...o.dig, { ...at, delta }] });
  const any = v.players.some((q) => q.yard.length);
  return (
    <div className="sp-opt dig">
      <p>{!paws ? "你没有爪印，不能改，直接掷 2 颗" : !any ? "大家院子都空着，直接掷 2 颗" : at ? `还能改 ${left} 次` : `能改 ${left} 次：先点一颗骰子`}</p>
      {any && paws > 0 && (
        <>
          <div className="sp-dig">
            {v.players.map((q, seat) => q.yard.length > 0 && (
              <div key={seat}><span>{seat === me ? "你" : names[seat]}</span>{q.yard.map((_, idx) => { const y = val(seat, idx); return <button key={idx} className={at?.seat === seat && at.idx === idx ? "on" : ""} onClick={() => set({ ...o, at: { seat, idx } })} data-testid={`sp-dig-${seat}-${idx}`}>{y > 0 ? <Die v={y} /> : <em>弃</em>}</button>; })}</div>
            ))}
          </div>
          <div className="sp-dig-acts">
            <button disabled={!at || !left || x <= 0} onClick={() => step(-1)} data-testid="sp-dig-minus">减 1</button>
            <button disabled={!at || !left || x <= 0 || x >= 6} onClick={() => step(1)} data-testid="sp-dig-plus">加 1</button>
            <button disabled={!o.dig.length} onClick={() => set({ ...o, dig: [], at: null })}>重来</button>
          </div>
        </>
      )}
    </div>
  );
}
