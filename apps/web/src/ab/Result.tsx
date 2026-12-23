/** 一轮结束：谁赢了这一轮、每人的石头亮出来、爬塔；有人到塔顶就接总结算。 */
import { useEffect, useState } from "react";
import { GOAL, type WhatMove, type WhatOptions, type WhatView } from "../../../../packages/abraca/src/what.ts";
import type { RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import { Heart, StoneFace, Wizard } from "./art.tsx";
import { Climb, Podium, useLeft, type Go } from "./kit.tsx";
import { cue } from "./sfx.ts";

type Snap = RoomSnapshot<WhatView, WhatOptions>;
export function Result({ snap, me, host, party, go, busy }: { snap: Snap; me: number; host: boolean; party: boolean; go: Go<WhatMove, WhatOptions>; busy: boolean }) {
  const v = snap.view!, r = v.result!, over = v.phase === "over", [final, setFinal] = useState(false), left = useLeft(snap), name = (i: number) => i === me ? "你" : snap.players[i]!.name;
  useEffect(() => { cue("round"); if (!over) return; const t = setTimeout(() => setFinal(true), 6200); return () => clearTimeout(t); }, []);
  if (final) return <Final snap={snap} me={me} host={host} party={party} go={go} busy={busy}/>;
  const last = v.log.findLast(e => e.t === "cast"), fallen = last?.t === "cast" ? last.out : [], title = r.reason === "empty" ? `${name(r.winner!)}念光了所有石头！` : r.reason === "kill" ? `${name(r.winner!)}放倒了${fallen.map(name).join("、")}！` : r.reason === "backfire" ? `${name(fallen[0]!)}把自己炸倒了！` : `${name(r.winner!)}撑到了最后！`;
  const total = r.gains.map((g, i) => g + r.bonus[i]!), order = v.seats.map((_, i) => i).sort((a, b) => total[b]! - total[a]! || v.seats[b]!.score - v.seats[a]!.score);
  const ready = v.ready.includes(me), wait = v.seats.flatMap((_, i) => v.ready.includes(i) ? [] : [i]);
  return <section className="ab-result"><h2>第 {v.round} 轮<span>{title}</span></h2>
    <Climb goal={GOAL} from={r.from} to={v.seats.map(p => p.score)} names={snap.players.map(p => p.name)} me={me} win={r.champions}/>
    <ul>{order.map((i, k) => { const p = v.seats[i]!; return <li key={i} data-me={i === me || undefined} style={{ "--k": k } as React.CSSProperties}><Wizard i={i} mood={p.hp <= 0 ? "out" : undefined}/><span className="ab-rwho"><b>{snap.players[i]!.name}</b><small>{r.hp[i] ? <>剩 {r.hp[i]}<Heart on/></> : r.reason === "empty" && p.hp ? "生命算 0" : "倒下了"}</small></span>
      <span className="ab-rstones">{p.stones.length ? p.stones.map(x => <StoneFace key={x.id} n={x.n}/>) : <em>念光了</em>}{p.known?.length ? <i>{p.known.map((x, j) => <StoneFace key={j} n={x}/>)}</i> : null}</span>
      <span className="ab-gain"><b>{total[i] ? "+" + total[i] : "0"}</b>{r.bonus[i] ? <small>秘密石 {r.bonus[i]}</small> : null}</span></li>; })}</ul>
    <footer>{over ? <button type="button" className="ab-btn main" onClick={() => { cue("tap"); setFinal(true); }}>看总结算</button> : me < 0 ? <p role="status">等大家继续</p> : <button type="button" className="ab-btn main" data-testid="ab-ready" disabled={busy || ready} onClick={() => { cue("tap"); void go({ type: "READY" }); }}>{ready ? `等${wait.slice(0, 2).map(name).join("、")}${wait.length > 2 ? "等人" : ""}` : "开始下一轮"}</button>}{!over && left !== null && <small>{left} 秒后自动开始</small>}</footer>
  </section>;
}

function Final({ snap, me, host, party, go, busy }: { snap: Snap; me: number; host: boolean; party: boolean; go: Go<WhatMove, WhatOptions>; busy: boolean }) {
  const v = snap.view!, champs = v.result!.champions, tied = v.seats.filter(p => p.score >= GOAL).length > champs.length;
  return <Podium names={snap.players.map(p => p.name)} me={me} host={host} party={party} busy={busy} again={() => void go({ type: "RESTART" })} champs={champs} did="登上了塔顶！" unit="层"
    note={`打了 ${v.round} 轮${tied ? "，同时到顶，比最后一轮谁爬得多" : ""}`} words={["念中", "出包"]} rows={v.seats.map(p => ({ score: p.score, tally: p.tally }))}/>;
}
