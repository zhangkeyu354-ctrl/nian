import { useEffect, useState } from "react";
import { WHO_GOAL, type WhoMove, type WhoOptions, type WhoView } from "../../../../packages/abraca/src/who.ts";
import type { RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import { Wizard } from "../ab/art.tsx";
import { Podium, useLeft, type Go } from "../ab/kit.tsx";
import { cue } from "../ab/sfx.ts";
import { Card, Gem } from "./art.tsx";

/** 一轮结束：为什么结束、每人拿了几颗宝石、离 7 颗还差几颗。最后一轮看完再上领奖台。 */
export function Result({ snap, me, host, party, go, busy }: { snap: RoomSnapshot<WhoView, WhoOptions>; me: number; host: boolean; party: boolean; go: Go<WhoMove, WhoOptions>; busy: boolean }) {
  const v = snap.view!, r = v.result!, over = v.phase === "over", [final, setFinal] = useState(false), [shown, setShown] = useState(false), left = useLeft(snap), name = (i: number) => i === me ? "你" : snap.players[i]!.name;
  useEffect(() => { cue("round"); const a = setTimeout(() => { setShown(true); if (r.gains.some(Boolean)) cue("gem"); }, 1300), b = over ? setTimeout(() => setFinal(true), 6200) : undefined; return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  if (final) return <Podium names={snap.players.map(p => p.name)} me={me} host={host} party={party} busy={busy} again={() => void go({ type: "RESTART" })} champs={r.champions} did="集齐了宝石！" unit="颗" note={`打了 ${v.round} 轮`} words={["猜中", "出包"]} rows={v.seats.map(p => ({ score: p.gems, tally: p.tally }))}/>;
  const got = r.gains.flatMap((g, i) => g ? [i] : []), names = (l: number[]) => l.map(name).join("、"), title = r.reason === "last" ? `只剩${name(got[0]!)}还站着！` : r.reason === "both" ? got.length ? `${names(got)}一起倒下` : "全都倒下了" : r.reason === "deck" ? "牌堆抽完了" : `${names(r.champions)}先拿到 ${WHO_GOAL} 颗宝石！`;
  const why = r.reason === "last" ? "站到最后，拿 3 颗宝石" : r.reason === "both" ? "最后决斗的两个人各拿 1 颗" : r.reason === "deck" ? "还站着的人各拿 1 颗宝石" : "够 7 颗就马上结束", order = v.seats.map((_, i) => i).sort((a, b) => v.seats[b]!.gems - v.seats[a]!.gems), ready = v.ready.includes(me), wait = v.seats.flatMap((_, i) => v.ready.includes(i) ? [] : [i]);
  return <section className="ab-result aw-result"><h2>第 {v.round} 轮<span>{title}</span></h2><p>{why}</p>
    <ul>{order.map((i, k) => { const p = v.seats[i]!, old = p.gems - r.gains[i]!, count = shown ? p.gems : old; return <li key={i} data-me={i === me || undefined} style={{ "--k": k } as React.CSSProperties}><Wizard i={i} mood={p.hp <= 0 ? "out" : undefined}/><span className="ab-rwho"><b>{snap.players[i]!.name}</b><span className="aw-gems" aria-label={`${p.gems} 颗宝石`}>{Array.from({ length: Math.max(WHO_GOAL, p.gems) }, (_, g) => <Gem key={g} on={g < count}/>)}</span></span>{r.cards[i] ? <Card n={r.cards[i]!}/> : null}<span className="ab-gain"><b>{r.gains[i] ? "+" + r.gains[i] : ""}</b></span></li>; })}</ul>
    <footer>{over ? <button type="button" className="ab-btn main" onClick={() => { cue("tap"); setFinal(true); }}>看总结算</button> : me < 0 ? <p role="status">等大家继续</p> : <button type="button" className="ab-btn main" data-testid="ab-ready" disabled={busy || ready} onClick={() => { cue("tap"); void go({ type: "READY" }); }}>{ready ? `等${wait.slice(0, 2).map(name).join("、")}${wait.length > 2 ? "等人" : ""}` : "开始下一轮"}</button>}{!over && left !== null && <small>{left} 秒后自动开始</small>}</footer>
  </section>;
}
