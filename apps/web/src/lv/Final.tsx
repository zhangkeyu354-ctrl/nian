import { useReview } from "./Review.tsx";
import { useEffect, useRef, useState } from "react";
import { has, ranking, total } from "../../../../packages/las-vegas/src/engine.ts";
import type { LvAction, LvSnapshot } from "../../../../packages/las-vegas/src/protocol.ts";
import { Bill, Chip, seatStyle } from "./art.tsx";
import { calm } from "./num.tsx";
import { BILLS, CONFETTI, Particles } from "./particles.ts";
import { cue } from "./sfx.ts";

/** 结算：大家的钞票从小到大一张张亮出来，筹码和目标奖最后加上，再排名次。点一下直接看结果。 */
export function Final({ snap, me, host, party, go, busy }: { snap: LvSnapshot; me: number; host: boolean; party: boolean; go: (a: LvAction) => Promise<boolean>; busy: boolean }) {
  const { act, dialog } = useReview(snap, me, busy, go);
  const s = snap.view!, order = ranking(s), bills = s.players.map(p => [...p.notes].sort((a, b) => a - b)), most = Math.max(1, ...bills.map(b => b.length)), royale = s.opts.edition === "royale", bonus = has(s, "bonus"), extra = royale || bonus, last = most + (extra ? 1 : 0) + 1;
  const [step, setStep] = useState(calm() ? last : 0), done = step >= last, ref = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), tops = useRef(new Map<number, number>()), name = (i: number) => i === me ? "你" : snap.players[i].name.replace(/^电脑·/, "");
  useEffect(() => { if (done) return; const t = setTimeout(() => { const n = step + 1; if (n >= last) cue("cheer"); else if (n > most) cue("chip"); else cue("bill", 0, step); setStep(n); }, step === 0 ? 700 : step >= last - 1 ? 800 : Math.max(260, 460 - step * 14)); return () => clearTimeout(t); }, [step]);
  const sum = (i: number) => { const base = bills[i].slice(0, step).reduce((a, b) => a + b, 0); return step > most ? total(s, s.players[i]) : base; }, live = s.players.map((_, i) => i).sort((a, b) => sum(b) - sum(a) || a - b), shown = done ? order : live;
  useEffect(() => { ref.current?.querySelectorAll<HTMLElement>("li[data-rank]").forEach(n => { const i = Number(n.dataset.rank), y = n.offsetTop, old = tops.current.get(i); tops.current.set(i, y); if (old !== undefined && old !== y && !calm()) n.animate([{ transform: `translateY(${old - y}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3,1.2,.4,1)" }); }); }, [step]);
  useEffect(() => {
    if (!done || calm() || !canvas.current) return; const bits = new Particles(canvas.current), r = canvas.current.getBoundingClientRect();
    for (const [t, x] of [[0, .15], [180, .85], [620, .5], [1200, .25], [1500, .75]]) { bits.burst("bill", r.left + r.width * x, r.top + r.height * .4, { count: 16, colors: BILLS, speed: 460, angle: -1.57 + (.5 - x) * .9, spread: 1, size: 13, life: 2200, drag: 1.2, delay: t }); bits.burst("paper", r.left + r.width * x, r.top + r.height * .4, { count: 18, colors: CONFETTI, speed: 430, angle: -1.57 + (.5 - x) * .9, spread: 1, size: 8, life: 1900, drag: 1.2, delay: t }); } return () => bits.stop();
  }, [done]);
  const top = Math.max(1, ...s.players.map(p => total(s, p))), rank = (i: number) => s.winners.includes(i) ? 1 : 1 + order.indexOf(i), close = s.winners.length === 1 && order.length > 1 && total(s, s.players[order[1]]) === total(s, s.players[order[0]]), title = s.winners.length > 1 ? `${s.winners.map(name).join("、")}并列第一` : `${name(s.winners[0])}满载而归`;
  return <section className="lv-final" ref={ref} data-done={done || undefined} onClick={done ? undefined : () => setStep(last)}><canvas className="lv-bits" ref={canvas} aria-hidden="true"/>
    <header><h2>{done ? title : "数一数赢了多少"}</h2><p>{done ? s.winners.length > 1 ? "总额和张数都一样" : `一共 ${total(s, s.players[s.winners[0]])} 万${close ? `，和${name(order[1])}一样多，钞票${royale ? "加筹码" : ""}多的赢` : ""}` : "点一下直接看结果"}</p></header>
    <ol>{shown.map(i => { const p = s.players[i]; return <li key={i} data-rank={i} data-win={done && s.winners.includes(i) || undefined} style={seatStyle(i)}><i>{done ? rank(i) : ""}</i><div><b>{name(i)}</b><span className="lv-notes" style={{ "--n": bills[i].length } as React.CSSProperties}>{bills[i].map((v, k) => <Bill key={k} v={v} small data-hidden={k >= step ? 1 : undefined}/>)}</span>{extra && <small data-hidden={step <= most || undefined}>{royale && <><Chip size={14}/>{p.chips} 个算 {p.chips} 万</>}{bonus && ` 目标第 ${p.mark} 格，加 ${p.mark * 5} 万`}</small>}</div><strong>{sum(i)}<small>万</small></strong><u aria-hidden="true"><em style={{ transform: `scaleX(${sum(i) / top})` }}/></u></li>; })}</ol>
    {done && <div className="lv-review"><h3>这一局</h3><ul>{order.map(i => { const p = s.players[i]; return <li key={i}><b>{name(i)}</b><span>拿了 {p.stat.first} 次第一，最大一张 {p.stat.best || cashTop(p.notes)} 万，打平 {p.stat.ties} 次</span></li>; })}</ul></div>}
    {dialog}
    <footer>{host && !party && <button type="button" className="lv-btn main" data-testid="lv-again" disabled={busy || !done} onClick={() => act({ type: "RESTART" })}>回到准备，再来一局</button>}{!host && !party && <p>等房主开下一局</p>}{party && <p>回到房间开下一局</p>}</footer></section>;
}
const cashTop = (l: number[]) => Math.max(0, ...l);
