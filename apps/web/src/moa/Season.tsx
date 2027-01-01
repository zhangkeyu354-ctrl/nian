import { useEffect, type CSSProperties } from "react";
import { artistOf, BONUS, CARDS } from "../../../../packages/modern-art/src/data.ts";
import { finals } from "../../../../packages/modern-art/src/engine.ts";
import type { MoaAction, MoaSnapshot } from "../../../../packages/modern-art/src/protocol.ts";
import { Art, nameOf, Num, painter, Roll, SEASON, short, tint, useLeft } from "./bits.tsx";
import { cue } from "./sfx.ts";

/** 季末：第三名、第二名、第一名依次挂出来，再数自己的画卖了多少钱 */
export function SeasonEnd({ snap, me, go, busy }: { snap: MoaSnapshot; me: number; go: (a: MoaAction) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, s = v.seasons.at(-1)!, name = (i: number) => i === me ? "你" : short(snap.players[i].name), done = v.ready.includes(me), left = useLeft(snap.wait?.left ?? 0, "season" + v.season), n = s.rank.length, rest = [0, 1, 2, 3, 4].filter(a => !s.rank.includes(a)), last = v.season === 3;
  useEffect(() => { const T = s.rank.map((_, r) => setTimeout(() => cue("rank", 0, [1.26, 1.12, 1][r]), 350 + (n - 1 - r) * 520)); T.push(setTimeout(() => cue("cash"), 700 + n * 520)); return () => T.forEach(clearTimeout); }, []);
  const shot = (a: number) => [...v.log].reverse().filter(e => e.season === v.season).flatMap(e => e.cards).find(c => artistOf(c) === a) ?? CARDS.find(c => c.a === a)!.id, late = 700 + n * 520, top = Math.max(...s.earn), wait = snap.players.flatMap((p, i) => v.waiting.includes(i) && !p.bot && !p.auto ? [i] : []);
  const mine = me >= 0 ? s.own[me] : [], by = [0, 1, 2, 3, 4].map(a => mine.filter(c => artistOf(c) === a).length);
  return <div className="moa-end" role="dialog" aria-label={SEASON[v.season] + "结算"}><h2>{SEASON[v.season]}结算</h2>
    <div className="pod">{s.rank.map((a, r) => <div key={a} data-r={r} style={{ ...tint(a), "--d": 350 + (n - 1 - r) * 520 + "ms" } as CSSProperties}><Art id={shot(a)} big/><Num>+{BONUS[r]}</Num><b>{painter(a)}</b><small>挂了 {s.counts[a]} 幅<br/>每幅值 {s.value[a]} 万</small></div>)}</div>
    <p className="rest">{rest.map(a => <span key={a} style={tint(a)}><i/>{painter(a)}　不值钱</span>)}</p>
    <div className="sum" style={{ "--d": late + "ms" } as CSSProperties}>{me >= 0 && <p className="me">{mine.length ? <>你的 {mine.length} 幅画卖得<span><Roll to={s.earn[me]} from={0} wait={late} ms={1000}/>万</span><small>{by.map((x, a) => x ? `${painter(a)} ${x} 幅 ${x * s.value[a]} 万` : "").filter(Boolean).join("，")}</small></> : <>你这一季没有买画<span><Num>0</Num>万</span></>}</p>}
      <ul>{s.earn.map((e, i) => i === me ? null : <li key={i} data-top={e === top && e > 0 || undefined}><b>{name(i)}</b><i style={{ "--k": e / Math.max(1, top) } as CSSProperties}/><span>{s.own[i].length} 幅</span><Num>+{e}</Num></li>)}</ul></div>
    <footer>{me < 0 || done ? <p role="status">{wait.length ? `等${wait.map(name).join("、")}看完` : "马上继续"}　{Math.ceil(left / 1000)} 秒</p> : <button type="button" className="moa-btn red" data-testid="moa-ready" disabled={busy} onClick={() => { cue("tap"); void go({ type: "READY" }); }}>{last ? "看最后的名次" : `进入${SEASON[v.season + 1]}`}</button>}</footer></div>;
}
/** 四季都打完：名次、每季赚了多少、几幅最有意思的画 */
export function Over({ snap, me, host, party, busy, go, menu }: { snap: MoaSnapshot; me: number; host: boolean; party: boolean; busy: boolean; go: (a: MoaAction) => Promise<boolean>; menu: () => void }) {
  const v = snap.view!, cash = v.cash.map(c => c ?? 0), { rank, winners } = finals({ cash }), name = (i: number) => i === me ? "你" : short(snap.players[i].name), top = cash[rank[0]], win = winners.includes(me);
  useEffect(() => { const t = setTimeout(() => cue("win"), 500); return () => clearTimeout(t); }, []);
  const deals = v.log.filter(e => e.winner !== null).map(e => ({ e, get: e.cards.reduce((a, c) => a + (v.seasons[e.season]?.value[artistOf(c)] ?? 0), 0) })), best = [...deals].sort((a, b) => b.get - b.e.price - a.get + a.e.price)[0], worst = [...deals].sort((a, b) => a.get - a.e.price - b.get + b.e.price)[0], dear = [...deals].sort((a, b) => b.e.price - a.e.price)[0];
  const facts = [best && { t: "最赚的一笔", d: best, s: `${best.e.price} 万买，卖了 ${best.get} 万` }, dear && { t: "最贵的成交", d: dear, s: `拍到 ${dear.e.price} 万` }, worst && worst.get < worst.e.price && { t: "最亏的一笔", d: worst, s: `${worst.e.price} 万买，只值 ${worst.get} 万` }].filter(x => !!x), love = [...deals].filter(x => x.e.winner === rank[0]).sort((a, b) => b.get - a.get)[0] ?? best, lead = host || !snap.players.some(p => p.host && p.online);
  return <section className="moa-over" data-testid="moa-over"><header className="moa-top"><span className="l"><b>四季落幕</b></span><button type="button" className="moa-btn" onClick={menu}>菜单</button></header>
    <div className="in"><div className="hero">{love && <div className="moa-fr"><Art id={love.e.cards[0]} big/><i className="dot" style={{ "--d": "900ms" } as CSSProperties}/></div>}<div className="tx"><p>{winners.length > 1 ? "并列第一" : "最会做买卖的"}</p><h2>{winners.map(name).join("、")}</h2><p className="big"><Roll to={top} from={0} wait={500} ms={1300}/>万</p>{win && <p>{winners.length > 1 ? "和你一起赢的还有别人" : "你赢了"}</p>}</div></div>
      <ol className="rk">{rank.map((i, k) => <li key={i} data-me={i === me || undefined} data-win={winners.includes(i) || undefined} style={{ "--d": 900 + (rank.length - k) * 160 + "ms" } as CSSProperties}><Num>{winners.includes(i) ? 1 : k + 1}</Num><b>{name(i)}</b><span className="bars" aria-hidden="true">{v.seasons.map((s, j) => <i key={j} style={{ "--k": s.earn[i] / Math.max(1, ...v.seasons.flatMap(x => x.earn)) } as CSSProperties}/>)}</span><small>{v.seasons.map(s => s.earn[i]).join(" + ")}</small><Num>{cash[i]}</Num><span>万</span></li>)}</ol><p className="cap">中间四个数是每季末卖画的收入。</p>
      <div className="facts">{facts.map(f => <div key={f.t}><Art id={f.d.e.cards[0]}/><p><b>{f.t}</b>{name(f.d.e.winner!)}的{f.d.e.cards.length > 1 ? `两幅${painter(artistOf(f.d.e.cards[0]))}` : nameOf(f.d.e.cards[0])}<small>{SEASON[f.d.e.season]}，{f.s}</small></p></div>)}</div></div>
    {!party && <footer>{lead ? <div className="moa-two"><button type="button" className="moa-btn" disabled={busy} onClick={() => void go({ type: "LOBBY" })}>回房间改选项</button><button type="button" className="moa-btn red" data-testid="moa-again" disabled={busy} onClick={() => void go({ type: "START" })}>再来一局</button></div> : <p role="status">等房主决定要不要再来一局</p>}</footer>}</section>;
}
