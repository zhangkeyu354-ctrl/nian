import { useEffect, useRef, useState } from "react";
import { isArthur, LEVELS, ranking, ROWS, total } from "../../../../packages/miams/src/engine.ts";
import type { MiAction, MiSnapshot } from "../../../../packages/miams/src/protocol.ts";
import { furOf, Ham, Icon } from "./art.tsx";
import { calm } from "./num.tsx";
import { Paper } from "./Paper.tsx";
import { CONFETTI, Particles } from "./particles.ts";
import { CardLine } from "./parts.tsx";
import { cue } from "./sfx.ts";

/** 结算：先数爱心，再数星，最后按名次站好。点一下直接看结果。 */
export function Final({ snap, me, host, party, go, busy }: { snap: MiSnapshot; me: number; host: boolean; party: boolean; go: (a: MiAction) => Promise<boolean>; busy: boolean }) {
  const s = snap.view!, order = ranking(s), ref = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), [step, setStep] = useState(calm() ? 3 : 0), [who, setWho] = useState(me >= 0 ? me : order[0]), done = step >= 3, tops = useRef(new Map<number, number>());
  useEffect(() => { if (done) return; const t = setTimeout(() => { cue(step === 0 ? "heart" : step === 1 ? "star" : "cheer"); setStep(step + 1); }, [500, 1100, 1200][step]); return () => clearTimeout(t); }, [step]);
  useEffect(() => { ref.current?.querySelectorAll<HTMLElement>("[data-rank]").forEach(n => { const i = Number(n.dataset.rank), y = n.offsetTop, old = tops.current.get(i); tops.current.set(i, y); if (done && old !== undefined && old !== y && !calm()) n.animate([{ transform: `translateY(${old - y}px)` }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(.3,1.3,.4,1)" }); }); }, [done]);
  useEffect(() => {
    if (!done || calm() || !canvas.current) return; const bits = new Particles(canvas.current), r = canvas.current.getBoundingClientRect(); for (const [d, x] of [[0, .15], [160, .85], [620, .5], [1200, .25], [1500, .75]]) bits.burst("paper", r.left + r.width * x, r.top + r.height * .42, { count: 36, colors: CONFETTI, speed: 460, angle: -1.57 + (.5 - x) * .9, spread: 1, size: 9, life: 1900, drag: 1.2, delay: d }); return () => bits.stop();
  }, [done]);
  const name = (i: number) => i === me ? "你" : snap.players[i].name, rank = (i: number) => 1 + order.filter(j => total(s.players[j]) > total(s.players[i])).length, shown = done ? order : s.players.map((_, i) => i), top = Math.max(1, ...s.players.map(total)), p = s.players[who], tie = !!s.solo && total(s.players[0]) === total(s.players[1]);
  const title = s.solo ? s.winners[0] === 0 ? me === 0 ? "你吃赢了亚瑟" : `${name(0)}吃赢了亚瑟` : "亚瑟赢了" : s.winners.length > 1 ? `${s.winners.map(name).join("、")}并列第一` : `${name(s.winners[0])}吃得最开心`;
  return <section className="mi-final" ref={ref} data-done={done || undefined} onClick={done ? undefined : () => setStep(3)}><canvas className="mi-bits" ref={canvas} aria-hidden="true"/>
    <div className="mi-podium"><div className="mi-crowd">{(done ? [...order].reverse() : s.players.map((_, i) => i)).map(i => <span key={i} data-win={done && s.winners.includes(i) || undefined}><Ham fur={furOf(i, isArthur(s, i))} pose={!done ? step ? "chew" : "look" : s.winners.includes(i) ? "cheer" : rank(i) === s.n && s.n > 2 || s.solo ? "sad" : "idle"} full={step ? Math.min(1, s.players[i].hearts / 45) : 0}/></span>)}</div></div>
    <header><h2>{done ? title : "收摊，数一数"}</h2><p>{!done ? "点一下直接看结果" : s.solo ? `${LEVELS[s.solo.level].name}难度${tie ? "，同分算亚瑟赢" : ""}` : `打了 ${s.round} 轮`}</p></header>
    <ol>{shown.map(i => { const q = s.players[i], sum = step === 0 ? 0 : step === 1 ? q.hearts : total(q); return <li key={i} data-rank={i}><button type="button" aria-pressed={done && who === i} disabled={!done} onClick={() => { cue("tap"); setWho(i); }}><i>{done ? rank(i) : ""}</i><Ham fur={furOf(i, isArthur(s, i))}/><span><b>{name(i)}</b><small><Icon k="heart" size={14}/>{q.hearts}<Icon k="star" size={14}/>{q.stars}</small></span><strong>{sum}<small>分</small></strong><u aria-hidden="true"><em style={{ transform: `scaleX(${(step ? q.hearts : 0) / top})` }}/><em data-star style={{ transform: `translateX(${q.hearts / top * 100}%) scaleX(${(step > 1 ? q.stars : 0) / top})` }}/></u></button></li>; })}</ol>
    {done && <div className="mi-review" key={who}><h3>{name(who)}的记分纸</h3><p className="mi-tip">{`串了 ${p.stat.skewers} 串，最大一串 ${p.stat.best} 颗心，划了 ${p.stat.crosses} 个叉，买了 ${p.stat.bought} 张牌`}{p.marks.some(r => !r.includes(0)) && `，${p.marks.flatMap((r, i) => r.includes(0) ? [] : [ROWS[i].name]).join("、")}标满了`}</p><Paper p={p} who={-1 - who} label={`${snap.players[who].name}的记分纸`}/>{p.cards.map(c => <CardLine key={c.id} id={c.id}/>)}</div>}
    <footer>{host && !party && <button type="button" className="mi-btn main" data-testid="mi-again" disabled={busy || !done} onClick={() => void go({ type: "RESTART" })}>回到准备，再来一局</button>}{!host && !party && <p>等房主开下一局</p>}{party && <p>回到房间开下一局</p>}</footer></section>;
}
