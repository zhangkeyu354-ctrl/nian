import { useEffect, useState, type CSSProperties } from "react";
import { fits, mission, MISSIONS } from "../../../../packages/bomb-busters/src/engine.ts";
import type { BbAction, BbSnapshot } from "../../../../packages/bomb-busters/src/protocol.ts";
import { Hat, Pic, pic, seatStyle, short, Tile } from "./art.tsx";
import { cue } from "./sfx.ts";
import { why, type Name } from "./words.ts";

/** 结算：拆掉了还是炸了、差在哪，再把所有线翻开 */
export function Final({ snap, me, host, party, go, busy }: { snap: BbSnapshot; me: number; host: boolean; party: boolean; go: (a: BbAction) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, win = v.result!.win, name: Name = i => i === me ? "你" : short(snap.players[i]?.name ?? ""), left = v.stands.reduce((a, s) => a + s.wires.filter(w => !w.cut).length, 0), next = MISSIONS.find(m => m.id > v.id && fits(m, v.n)), [sent, setSent] = useState(true);
  // 结算刚跳出来时手指可能还在点剪线，先停一下再接受按键
  useEffect(() => { if (!win) cue("lose"); const t = setTimeout(() => setSent(false), 700); return () => clearTimeout(t); }, []);
  const press = async (type: "NEXT" | "START" | "RESTART") => { cue("press"); setSent(true); if (!await go({ type })) setSent(false); };
  return <section className="bb-final" data-win={win || undefined} data-testid="bb-final"><div className="bb-finale"><Pic src={pic(win ? "win" : "lose")}/></div><header><Pic src={pic(win ? "win" : "lose")}/><div><h2>{win ? "拆除成功" : "炸了"}</h2><p>{why(v, name)}</p><small>{win ? `第 ${snap.tries} 次就过了` : `还剩 ${left} 根没剪，第 ${snap.tries} 次`}</small></div></header>
    <div className="bb-open">{v.stands.map((s, i) => { const p = v.players[s.seat], first = p.stands[0] === i; return <article key={i} style={seatStyle(s.seat)}><h3>{first ? <><Hat i={s.seat}/>{name(s.seat)}</> : <span>第二架</span>}</h3><div className="bb-row" style={{ "--n": s.wires.length } as CSSProperties}>{s.wires.map((w, k) => <span key={w.id} className="bb-slot" data-left={!w.cut || undefined}><Tile w={{ ...w, tags: [] }} pos={k}/></span>)}</div></article>; })}</div>
    <footer>{snap.saveCode && <small className="bb-saved" data-testid="bb-saved">已自动存档，下次开房间能接着打</small>}{party ? <p>{win ? next ? `回房间点「再来一局」，接着打第 ${next.id} 关` : "全部打完了" : "回房间点「再来一局」，重来这一关"}</p> : host ? <>{win && next ? <button type="button" className="bb-btn main" data-testid="bb-next" disabled={busy || sent} onClick={() => void press("NEXT")}>下一关：{next.name}</button> : <button type="button" className="bb-btn main" data-testid="bb-again" disabled={busy || sent} onClick={() => void press("START")}>再试第 {mission(v.id).id} 关</button>}<button type="button" className="bb-btn" data-testid="bb-lobby" disabled={busy || sent} onClick={() => void press("RESTART")}>回去选关</button></> : <p>{win ? "等房主开下一关" : "等房主重来一次"}</p>}</footer></section>;
}
