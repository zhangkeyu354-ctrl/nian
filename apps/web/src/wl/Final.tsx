import { useEffect, useRef, useState, type CSSProperties } from "react";
import { sp, type Sp } from "../../../../packages/woodland/src/data.ts";
import type { WlAction, WlSnapshot } from "../../../../packages/woodland/src/protocol.ts";
import { Cave, pic, short } from "./art.tsx";
import { Forest } from "./Forest.tsx";
import { startAir } from "./air.ts";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";

/** 结算：先看森林和总分，下面逐种数分。 */
export function Final({ snap, me, host, party, go, busy }: { snap: WlSnapshot; me: number; host: boolean; party: boolean; go: (a: WlAction) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, r = v.result!, order = r.scores.map((_, i) => i).sort((a, b) => r.scores[b] - r.scores[a]), [who, setWho] = useState(me >= 0 ? me : order[0]), [n, setN] = useState(calm() ? 999 : 0), name = (i: number) => i === me ? "你" : short(snap.players[i].name), won = r.winners.includes(me), lines = [...r.lines[who]].sort((a, b) => b.points - a.points), top = Math.max(1, ...r.scores), air = useRef<HTMLCanvasElement>(null);
  useEffect(() => air.current ? startAir(air.current, () => 1) : undefined, []);
  useEffect(() => { let k = 0; const t = setInterval(() => { k++; setN(k * 4); if (k % 2) cue("count"); if (k * 4 >= top) { clearInterval(t); cue(me < 0 || won ? "win" : "lose"); } }, 45); return () => clearInterval(t); }, []);
  return <section className="wl-final" data-winter="3"><div className="wl-sky" aria-hidden="true"><i/><i/><i/></div><canvas className="wl-air" ref={air} aria-hidden="true"/><div className="wl-final-body">
    <h2>{r.winners.length > 1 ? `${r.winners.map(name).join("、")}并列第一` : r.winners[0] === me ? "你的森林最热闹" : `${name(r.winners[0])}的森林最热闹`}</h2>
    <ol className="wl-rank">{order.map(i => <li key={i}><button type="button" aria-pressed={who === i} data-win={r.winners.includes(i) || undefined} onClick={() => { cue("tap"); setWho(i); }}><span>{r.scores.filter(s => s > r.scores[i]).length + 1}</span><b>{name(i)}</b><i style={{ width: `${Math.min(n, r.scores[i]) / top * 100}%` }}/><strong>{Math.min(n, r.scores[i])}</strong></button></li>)}</ol>
    <h3>{name(who)}的森林</h3><div className="wl-final-forest"><Forest key={who} trees={v.players[who].trees} owner={who} empty="一棵树也没种"/></div>
    <ul className="wl-lines">{lines.map((l, i) => <li key={who + l.sp} style={{ "--i": Math.min(i, 14) } as CSSProperties} data-zero={!l.points || undefined}>{l.sp === "cave" ? <Cave den={v.players[who].den}/> : <img src={pic(l.sp)} alt=""/>}<span>{l.sp === "cave" ? "山洞里的牌" : sp(l.sp as Sp).name}<small>×{l.count}</small></span><strong>{l.points}</strong></li>)}</ul><p className="wl-note">蝴蝶成套算分，合计写在其中一种上。</p></div>
    <footer className="wl-act">{party ? <p>回到房间可以再开一局</p> : host ? <button type="button" className="wl-btn main" data-testid="wl-again" disabled={busy} onClick={() => void go({ type: "RESTART" })}>再来一局</button> : <p>等房主再开一局</p>}</footer>
  </section>;
}
