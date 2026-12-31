import { useEffect, useState, type CSSProperties } from "react";
import { ranking, teamOf } from "../../../../packages/guandan/src/engine.ts";
import type { GdAction, GdSnapshot } from "../../../../packages/guandan/src/protocol.ts";
import { Face } from "./Card.tsx";
import { cue } from "./sfx.ts";
import { faceOf } from "./Table.tsx";
import { lvl, place, short } from "./words.ts";

const STEPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
/** 一副打完：名次、升几级、两面旗在 2 到 A 的台阶上走 */
export function Score({ snap, me, go, busy, host, party, seconds, cheer }: { snap: GdSnapshot; me: number; go: (a: GdAction) => Promise<boolean>; busy: boolean; host: boolean; party: boolean; seconds: number; w: number; h: number; cheer: () => void }) {
  const v = snap.view!, s = v.score!, n = v.n, turn = v.opts.mode === "turn", over = v.phase === "over", team = me >= 0 ? teamOf(v, me) : 0, won = me < 0 ? s.team === 0 : teamOf(v, me) === s.team, champ = v.winner === null ? null : v.winner === team, ready = v.ready.includes(me), name = (p: number) => p === me ? "我" : short(snap.players[p]?.name ?? ""), [moved, setMoved] = useState(false), table = turn && over ? ranking({ ...v, hands: [], pile: [], gone: [] } as never) : null, top = table && v.points[table[0]] === v.points[me];
  useEffect(() => { const good = over ? champ ?? top : won; cue(over ? good ? "win" : "lose" : won ? "out" : "pass"); if (over && good) cheer(); const t = setTimeout(() => { setMoved(true); if (!turn && s.up) cue("flag"); }, 650); return () => clearTimeout(t); }, []);
  const fled = [...s.order].slice(-n / 2).filter(p => s.hands[p].length), lead = over ? turn ? top ? "这一局你分最高" : `${name(table![0])}分最高` : champ ? "我们赢了" : "他们赢了" : s.up === (v.opts.big ?? 3) || s.up >= 3 ? won ? "双下对手！" : "被双下了" : won ? "这一副我们赢" : "这一副他们赢";
  const note = turn ? `头游这一组每人 ${Math.max(...s.pts)} 分，另一组每人 ${Math.min(...s.pts)} 分` : s.passed ? "打过了 A" : s.fell !== null ? `${s.fell === team ? "我们" : "他们"}打 A 三次没过，退回 2` : s.from[s.team] === 14 && !s.passed ? "拿了头游，可搭档是末游或者打的不是自己的 A，这回不算过" : s.up ? `${s.team === team ? "我们" : "他们"}升 ${s.to[s.team] - s.from[s.team]} 级，${over ? `打到了 ${lvl(s.to[s.team])}` : `下一副打 ${lvl(v.level)}`}` : "两边分一样，都不升级";
  return <div className="gd-score" data-keep data-won={(over ? champ ?? top : won) || undefined} data-over={over || undefined} role="dialog" aria-label="这一副的结果" data-testid="gd-result"><div className="gd-paper" data-short={!fled.length || over || undefined} data-flat={turn || undefined}>
    <h2>{Array.from(lead).map((c, i) => <i key={i} style={{ "--i": i } as CSSProperties}>{c}</i>)}</h2><p>{note}</p>
    {!turn && <div className="gd-climb" data-testid="gd-climb">{STEPS.map(k => <span key={k} data-ace={k === 14 || undefined}><b>{lvl(k)}</b></span>)}{[0, 1].map(t => { const now = moved ? s.to : s.from, at = now[t] - 2, right = now[t] === now[1 - t] ? t !== team : now[t] > now[1 - t]; return <i key={t} className="gd-flag" data-team={t === team ? "us" : "foe"} data-right={right || undefined} style={{ "--at": at } as CSSProperties}><svg viewBox="0 0 40 60" aria-hidden="true"><path d="M8 4v54" /><path d="M9 6h27l-7 10 7 10H9z"/></svg><small>{t === team ? "我们" : "他们"}</small></i>; })}</div>}
    <ol className="gd-order" data-n={n}>{(table ?? s.order).map((p, i) => { const q = teamOf(v, p); return <li key={p} data-team={q === team ? "us" : "foe"} data-first={i === 0 || undefined} style={{ "--i": i } as CSSProperties}><em>{table ? `第 ${i + 1}` : place(i, n)}</em><img src={faceOf(snap.players, p)} alt="" draggable={false}/><b>{name(p)}</b>{turn && <small>{over ? `${v.points[p]} 分` : `+${s.pts[p]}，共 ${v.points[p]}`}</small>}{!turn && v.ready.includes(p) && !over && !snap.players[p]?.bot && <small>好了</small>}</li>; })}</ol>
    {fled.length > 0 && !over && <div className="gd-rest">{fled.map(p => <div key={p}><small>{name(p)}还剩 {s.hands[p].length} 张</small><span>{s.hands[p].map(c => <Face key={c} kind={c % 54} lv={s.was}/>)}</span></div>)}</div>}
    <footer>{over ? party ? <p className="gd-hint">回到房间就能再开一局</p> : host ? <><button type="button" className="gd-alt" disabled={busy} onClick={() => void go({ type: "LOBBY" })}>回去改玩法</button><button type="button" className="gd-go" data-testid="gd-again" disabled={busy} onClick={() => void go({ type: "START" })}>再来一局</button></> : <p className="gd-hint">等房主决定要不要再来一局</p>
      : me < 0 ? null : <button type="button" className="gd-go" data-testid="gd-next" disabled={busy || ready} onClick={() => { cue("tap"); void go({ type: "NEXT" }); }}>{ready ? `等其他人（${seconds}）` : `打下一副（${seconds}）`}</button>}</footer></div></div>;
}
