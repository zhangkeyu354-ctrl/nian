import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ARTISTS, artistOf, BONUS, FIFTH, titleOf, TYPE_NAME, typeOf } from "../../../../packages/modern-art/src/data.ts";
import { matches, rankOf, sellable, type View } from "../../../../packages/modern-art/src/engine.ts";
import type { MoaAction, MoaSnapshot } from "../../../../packages/modern-art/src/protocol.ts";
import { PHRASES } from "../../../../packages/modern-art/src/protocol.ts";
import { haptic } from "../feel/index.ts";
import { Act, type Pick } from "./Act.tsx";
import { Art, Icon, nameOf, Num, painter, Roll, SEASON, Sheet, short, src, Tag, tint, Zoom } from "./bits.tsx";
import { openMs } from "../../../../packages/modern-art/src/pace.ts";
import { Mail, OpenShow } from "./Sealed.tsx";
import { Over, SeasonEnd } from "./Season.tsx";
import { cue } from "./sfx.ts";
import { carry, hang, paddle, pay, post, pulse, spot, take } from "./stage.ts";

type Name = (i: number) => string;
export const revealMs = (v: View) => v.step === "sold" ? openMs(v.lot!.bids) : 0;

function Frame({ id, seat, lot, preview, mark, buyer, late, tag, open }: { id: number; seat: number; lot: number; preview?: boolean; mark?: ReactNode; buyer?: number | null; late: number; tag?: number | null; open: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (!preview && ref.current) hang(ref.current, id, seat); }, [id, preview]);
  useEffect(() => buyer != null && ref.current ? carry(ref.current, buyer, late) : undefined, [buyer, lot]);
  return <div className="moa-fr" ref={ref} data-preview={preview || undefined}><button type="button" aria-label={`看大图，${nameOf(id)}`} onClick={open}><Art id={id} big/></button>{tag != null && <span className="price" key={tag}><Num>{tag}</Num>万</span>}{mark}</div>;
}
function Market({ v, next, open }: { v: View; next: number | null; open: (a: number) => void }) {
  const rank = rankOf(v.counts), now = next ?? (v.lot && v.step !== "play" ? artistOf(v.lot.cards[0]) : -1), old = useRef(v.counts), grew = v.counts.map((c, i) => c > old.current[i]); useEffect(() => { old.current = v.counts; });
  return <div className="moa-mk" role="group" aria-label="五位画家的行情">{ARTISTS.map((x, a) => { const r = rank.indexOf(a), n = v.counts[a]; return <button type="button" key={x.id} data-spot={"artist-" + a} style={tint(a)} data-now={a === now || undefined} data-full={n >= FIFTH || undefined} onClick={() => open(a)} aria-label={`${x.name}，以前累计 ${v.marks[a]} 万，这季 ${n} 幅${r >= 0 ? `，现在收场再加 ${BONUS[r]} 万` : ""}`}>
    <i className="bar"/><span className="nm">{x.name}</span><span className="v"><Roll to={v.marks[a]}/>{r >= 0 ? <em key={r}>+{BONUS[r]}</em> : null}</span><span className="sq">{[0, 1, 2, 3, 4].map(j => <i key={j} data-on={j < n || undefined} data-new={grew[a] && j === n - 1 || undefined} data-next={next === a && j === n || undefined}/>)}</span></button>; })}</div>;
}
/** 每个人现在在干什么 */
function status(v: View, i: number, me: number, shown: boolean): { t: string; n?: number; dim?: boolean; hot?: boolean; mail?: boolean } | null {
  const l = v.lot, seller = l?.sellers.at(-1) === i;
  switch (v.step) {
    case "play": return v.ask === i ? { t: i === me ? "轮到你" : "在挑画", hot: true } : null;
    case "price": return seller ? { t: "在定价", hot: true } : null;
    case "ghost": return v.ask === i ? { t: "在想", hot: true } : null;
    case "bid":
      if (l!.type === "sealed") return l!.done.includes(i) ? { t: "封好", mail: true } : { t: "在写", hot: i === me };
      if (l!.by === i && l!.type !== "fixed") return { t: "万", n: l!.bid, hot: true }; if (l!.out.includes(i)) return { t: l!.type === "fixed" ? "不要" : "不跟", dim: true };
      if (l!.said[i] !== null) return { t: "万", n: l!.said[i]!, dim: true }; if (l!.ask === i) return { t: i === me ? "轮到你" : "在想", hot: true }; return l!.ask !== null && !(l!.type === "fixed" && seller) ? { t: "等着" } : null;
    case "sold": {
      const r = l!.result!; if (l!.bids && !shown) return { t: "封好", mail: true }; if (r.winner === i) return { t: r.price ? "付" : "白拿", n: r.price || undefined, hot: true };
      const got = r.pays.find(p => p.to === i); return got ? { t: "收", n: got.n, hot: true } : l!.bids ? { t: "万", n: l!.bids[i] ?? 0, dim: true } : null;
    }
    default: return null;
  }
}
function Seats({ snap, me, open, ready }: { snap: MoaSnapshot; me: number; open: (i: number) => void; ready: boolean }) {
  const v = snap.view!, n = snap.players.length, from = me < 0 ? 0 : me + 1, l = v.lot, seller = v.step !== "play" && v.step !== "stop" && !l?.ghost ? l?.sellers.at(-1) : undefined, chat = snap.chat;
  return <div className="moa-who" data-n={n} role="group" aria-label="玩家">{Array.from({ length: n }, (_, k) => (from + k) % n).map((i, k) => {
    const p = snap.players[i], s = status(v, i, me, ready), line = [...chat].reverse().find(x => x.seat === i);
    return <button type="button" key={p.id} data-spot={"seat-" + i} data-hot={s?.hot || undefined} data-dim={s?.dim || undefined} data-me={i === me || undefined} data-off={!p.online || undefined} style={{ "--i": k } as never} onClick={() => open(i)} aria-label={`${short(p.name)}，手牌 ${v.held[i]} 张，这季买了 ${v.own[i].length} 幅`}>
      <b>{i === me ? "你" : short(p.name)}{seller === i && <u>卖家</u>}</b><span className="s" key={v.step + (s?.t ?? "") + (s?.n ?? "")}>{s?.mail ? <><Mail/>封好</> : s ? s.n !== undefined ? <>{s.t !== "万" && s.t}<Num>{s.n}</Num>{s.t === "万" && "万"}</> : s.t : p.auto ? "电脑代打" : !p.online ? "掉线" : v.cash[i] !== null && i !== me ? <><Num>{v.cash[i]}</Num>万</> : `手牌 ${v.held[i]}`}</span>
      <span className="pips">{v.own[i].map(c => <i key={c} style={tint(artistOf(c))}/>)}</span>{line && <q key={line.id}>{PHRASES[line.n]}</q>}</button>; })}</div>;
}
function Hand({ v, me, pick, choose, zoom, busy }: { busy: boolean; v: View; me: number; pick: number | null; choose: (id: number, el: Element) => void; zoom: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null), cards = [...v.hand].sort((a, b) => a - b), pair = v.step === "pair" && v.waiting.includes(me), can = pair ? matches(v.hand, v.lot!.cards[0]) : v.step === "play" && v.ask === me ? sellable(v.hand, v.held.length) : null, turn = v.step === "play" && v.ask === me;
  useEffect(() => { if (pick !== null) box.current?.querySelector(`[data-card="${pick}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); }, [pick]);
  // 鼠标滚轮也能左右翻
  return <div className="moa-hand" data-turn={turn || pair || undefined} data-spot="hand"><div className="row" ref={box} style={{ "--n": cards.length } as never} onWheel={e => { if (box.current && !e.deltaX) box.current.scrollLeft += e.deltaY; }}>{cards.map((c, i) => <button type="button" key={c} data-card={c} data-testid="moa-card" data-on={pick === c || undefined} data-no={can && !can.includes(c) || undefined} style={{ ...tint(artistOf(c)), "--i": i } as never} aria-pressed={pick === c} aria-label={`${nameOf(c)}，${TYPE_NAME[typeOf(c)]}`} onClick={e => { if (!busy) { if (can?.includes(c)) choose(c, e.currentTarget); else zoom(c); } }}><Art id={c} alt={false}/><span className="ft"><Icon t={typeOf(c)}/>{TYPE_NAME[typeOf(c)]}</span></button>)}</div>{!cards.length && me >= 0 && <p>手牌打光了，还能出价</p>}</div>;
}
/** 没有东西在卖的时候，墙上挂着这一季卖掉的画 */
function Sold({ v, name, open }: { v: View; name: Name; open: (id: number) => void }) {
  const all = v.log.filter(e => e.season === v.season).flatMap(e => e.cards.map((c, i) => ({ c, e, i })));
  if (!all.length) return <div className="moa-title" key={v.season}><h2>{SEASON[v.season]}</h2><p>{v.season ? "行情接着往上加，手里的画接着卖" : "五位画家，谁先挂满五幅，这一季就收场"}</p></div>;
  return <div className="moa-gone" data-n={all.length > 10 ? 3 : all.length > 5 ? 2 : all.length === 4 ? 4 : all.length > 2 ? 1 : 0}><h2>这一季卖掉的</h2><ul>{all.map(({ c, e, i }) => <li key={c} style={tint(artistOf(c))}><button type="button" onClick={() => open(c)} aria-label={`看大图，${nameOf(c)}`}><Art id={c} alt={false}/>{!e.ghost && <i className="dot"/>}</button><span>{e.ghost ? "没人的" : <>{name(e.winner!)} {i ? "同上" : e.price ? <Num>{e.price}</Num> : "白拿"}</>}</span></li>)}</ul></div>;
}
function SoldShow({ v, name, me, delay }: { v: View; name: Name; me: number; delay: number }) {
  const l = v.lot!, r = l.result!, seller = l.sellers.at(-1)!;
  useEffect(() => {
    const at = (ms: number, f: () => void) => setTimeout(f, delay + ms), T = [at(300, () => { cue("gavel"); haptic(r.winner === me || l.sellers.includes(me) ? "success" : "tap"); }), at(760, () => cue("dot")), at(2600, () => cue("fly")), at(3050, () => pulse("seat-" + r.winner))];
    if (r.price) T.push(at(950, () => { cue("coins"); for (const p of r.pays) pay("seat-" + r.winner, p.to < 0 ? "bank" : "seat-" + p.to, p.n, 0); }), at(1900, () => { for (const p of r.pays) if (p.to >= 0) pulse("seat-" + p.to); }));
    return () => T.forEach(clearTimeout);
  }, [l.no]);
  const to = r.pays.map(p => p.to < 0 ? `银行 ${p.n} 万` : `${name(p.to)} ${p.n} 万`).join("，");
  return <><div className="moa-dim"/><div className="moa-cry" data-after={delay > 0 || undefined} style={{ "--d": delay + "ms" } as never} role="status"><div className="gv" aria-hidden="true"><img className="bl" src="/assets/moa/block.webp" alt=""/><img className="gl" src="/assets/moa/gavel.webp" alt=""/><i/></div><div className="tx">{r.price ? <><p className="big"><Num>{r.price}</Num><span>万</span></p><p className="by">{name(r.winner)}{r.winner === seller ? "自己买下" : "拍得"}</p><p className="to">付给{to}</p></> : <><p className="big free">白拿</p><p className="by">{r.lone ? "没有人能配第二幅" : "没有人出价"}</p><p className="to">画归{name(r.winner)}，不用付钱</p></>}</div></div></>;
}
function StopShow({ v, name }: { v: View; name: Name }) {
  const l = v.lot, a = l ? artistOf(l.cards.at(-1)!) : 0; useEffect(() => { cue("stop"); haptic("turn"); }, []);
  return <><div className="moa-dim soft"/><div className="moa-cry stop" style={v.why === "fifth" ? tint(a) : undefined} role="status"><div className="tx"><p className="big cn">{SEASON[v.season]}收场</p><p className="by">{v.why === "fifth" ? `${painter(a)}挂满了五幅` : v.why === "last" ? "这是所有人的最后一张画" : "大家的画都卖完了"}</p>{l && !l.result && <p className="to">{l.ghost ? "没人的牌只算张数" : `${l.cards.length > 1 ? "这两幅" : `${name(l.sellers[0])}的这一幅`}不卖，只算张数`}</p>}</div></div></>;
}
type Ask = { k: "zoom"; id: number } | { k: "artist" } | { k: "seat"; i: number } | null;
export function Table({ snap, me, host, party, busy, go, menu }: { snap: MoaSnapshot; me: number; host: boolean; party: boolean; busy: boolean; go: (a: MoaAction) => Promise<boolean>; menu: () => void }) {
  const v = snap.view!, l = v.lot, name: Name = i => i === me ? "你" : short(snap.players[i].name), [pick, setPick] = useState<number | null>(null), [ask, setAsk] = useState<Ask>(null), root = useRef<HTMLElement>(null), delay = revealMs(v), mine = v.waiting.includes(me);
  const old = useRef({ step: "", lots: 0, bid: 0, done: 0, out: 0, cards: 0, turn: false, said: 0 }), [shown, setShown] = useState(true);
  useEffect(() => { setPick(null); }, [v.step, v.lots, v.season]);
  // 大图会盖住整张桌子：桌面换了一步就自己收起来，免得错过出价
  useEffect(() => { setAsk(a => a?.k === "zoom" ? null : a); }, [v.step, v.lots, mine]);
  // 每次桌面变了，该响什么响什么
  useEffect(() => {
    const o = old.current, n = { step: v.step, lots: v.lots, bid: l?.bid ?? 0, done: l?.done.length ?? 0, out: l?.out.length ?? 0, cards: l?.cards.length ?? 0, turn: mine, said: snap.chat.at(-1)?.id ?? 0 }; old.current = n;
    if (v.step === "show" && (o.lots !== n.lots || o.cards !== n.cards)) { cue("fly"); cue("hang", 380); }
    if (v.step === "bid" && n.bid > o.bid && o.lots === n.lots) { cue("bid", 0, .9 + Math.min(1, n.bid / 90)); if (l!.by !== null) { pulse("seat-" + l!.by); paddle("seat-" + l!.by, name(l!.by), n.bid); } }
    if (v.step === "bid" && l!.type === "sealed" && n.done > o.done) { cue("seal"); for (const i of l!.done.slice(o.done)) post("seat-" + i, i === me); } if (v.step === "bid" && n.out > o.out) { cue("out"); pulse("seat-" + l!.out.at(-1), "bad"); }
    if (n.turn && (!o.turn || o.step !== n.step) && v.step !== "season") { cue("turn"); haptic("turn"); } if (n.said > o.said) cue("tap");
  }, [v.seq, snap.chat.length, mine]);
  useEffect(() => { if (!delay) { setShown(true); return; } setShown(false); const t = setTimeout(() => setShown(true), delay); return () => clearTimeout(t); }, [v.step === "sold" ? v.lots : -1]);
  // 先把这一件的大图和手牌的大图取下来，挂上墙时不会空着
  useEffect(() => { const t = setTimeout(() => { for (const c of v.hand) new Image().src = src(c, true); }, 800); return () => clearTimeout(t); }, [v.hand.length]);
  if (v.step === "over") return <Over snap={snap} me={me} host={host} party={party} busy={busy} go={go} menu={menu}/>;
  const pair = v.step === "pair", sold = v.step === "sold", stop = v.step === "stop", choose = (id: number, el: Element) => { if (pick === id) { setAsk({ k: "zoom", id }); return; } cue("pick"); take(id, el); setPick(id); };
  const wall = v.step !== "play" && l ? l.cards : pick !== null ? [pick] : [], frames = pair ? 2 : wall.length, zoom = (id: number) => { cue("sheet"); setAsk({ k: "zoom", id }); };
  const act: typeof go = async a => { if ((a.type === "PLAY" || a.type === "PAIR") && "card" in a) take(a.card, spot("preview") ?? root.current?.querySelector(`[data-card="${a.card}"]`) ?? null); return go(a); }, one = wall[0] ?? 0, t = pair && pick !== null ? typeOf(pick) : l && v.step !== "play" ? l.type : typeOf(one);
  const P: Pick = { id: pick, set: setPick };
  return <section className="moa-table" ref={root} data-step={v.step} data-mine={mine || undefined} data-two={frames > 1 || undefined} data-testid="moa-table">
    <header className="moa-top"><span className="l"><b>{SEASON[v.season]}</b><span className="se" aria-label={`一共四季，现在第 ${v.season + 1} 季`}>{SEASON.map((_, i) => <i key={i} data-on={i <= v.season || undefined}/>)}</span></span>{me >= 0 && <span className="cash" data-testid="moa-cash">你有<Roll to={v.cash[me] ?? 0} wait={sold ? delay + 1250 : 0}/>万</span>}<button type="button" className="moa-btn" data-testid="moa-menu" onClick={() => { cue("sheet"); menu(); }}>菜单</button></header>
    <Market v={v} next={v.step === "play" && pick !== null ? artistOf(pick) : pair && pick !== null ? artistOf(pick) : null} open={() => { cue("sheet"); setAsk({ k: "artist" }); }}/>
    <div className="moa-wall" data-dead={stop && l && !l.result || undefined}>{wall.length ? <div className="moa-hang" data-n={frames} style={{ "--jolt": delay + "ms" } as never}>
      {wall.map((c, i) => <Frame key={c} id={c} lot={v.lots} seat={l?.ghost ? -1 : l?.sellers[i] ?? me} preview={v.step === "play"} late={delay + 2600} buyer={sold ? l!.result!.winner : null} tag={l?.type === "fixed" && (v.step === "bid" || sold) && i === wall.length - 1 && l.bid ? l.bid : null} open={() => zoom(c)} mark={sold ? <i className="dot" style={{ "--d": delay + 720 + "ms" } as never}/> : stop && l && !l.result && !l.ghost ? <span className="stamp">不卖</span> : null}/>)}
      {pair && (pick !== null ? <div className="moa-fr" data-preview data-spot="preview"><button type="button" aria-label="看大图" onClick={() => zoom(pick)}><Art id={pick} big/></button></div> : <div className="moa-slot"><span>再来一幅<br/>{painter(artistOf(one))}</span></div>)}
    </div> : stop ? null : <Sold v={v} name={name} open={zoom}/>}</div>
    <div className="moa-lab">{wall.length ? <div className="card" key={v.lots + "-" + wall.length + v.step.slice(0, 1)}><span><b style={tint(artistOf(one))}>{painter(artistOf(one))}</b>{wall.length > 1 ? "　两幅一起卖" : `《${titleOf(one)}》`}</span>{l?.ghost ? <span className="moa-ty">不拍卖</span> : <Tag t={t}/>}</div> : null}</div>
    <Seats snap={snap} me={me} ready={shown} open={i => { cue("sheet"); setAsk({ k: "seat", i }); }}/>
    <Act snap={snap} me={me} pick={P} go={act} busy={busy}/>{/* 轮到自己时大图只盖操作条上面那一块（见样式），刚点完还在路上时手牌不接新的点击：以前慢一拍点到手牌，大图会盖住出价按钮 */}<Hand v={v} me={me} pick={pick} choose={choose} zoom={zoom} busy={busy}/>
    {sold && <SoldShow key={v.lots} v={v} name={name} me={me} delay={delay}/>}{sold && delay > 0 && !shown && <OpenShow key={"o" + v.lots} v={v} name={name}/>}{stop && <StopShow v={v} name={name}/>}{v.step === "season" && <SeasonEnd snap={snap} me={me} busy={busy} go={go}/>}
    {ask?.k === "zoom" && <Zoom id={ask.id} close={() => setAsk(null)} note={<p>{v.marks[artistOf(ask.id)] ? `${painter(artistOf(ask.id))}以前累计 ${v.marks[artistOf(ask.id)]} 万` : `${painter(artistOf(ask.id))}还没进过前三`}，这季有 {v.counts[artistOf(ask.id)]} 幅。</p>}/>}
    {ask?.k === "artist" && <Sheet title="行情" close={() => setAsk(null)}><p>每季收场时，张数最多的三位画家每幅加 30、20、10 万，一样多时排在上面的优先。这一季进了前三，才能卖到累计的全部价钱，没进就不值钱。</p><table><thead><tr><th>画家</th>{SEASON.map(x => <th key={x}>{x.slice(1)}</th>)}<th>这季张数</th><th>现在收场<br/>每幅值</th></tr></thead><tbody>{ARTISTS.map((x, a) => <tr key={x.id} style={tint(a)}><th><i/>{x.name}<small>共 {x.size} 幅</small></th>{SEASON.map((_, i) => <td key={i}>{v.seasons[i]?.bonus[a] ? "+" + v.seasons[i].bonus[a] : i < v.seasons.length ? "0" : ""}</td>)}<td>{v.counts[a]}</td><td><b>{v.value[a]}</b></td></tr>)}</tbody></table></Sheet>}
    {ask?.k === "seat" && <Sheet title={name(ask.i)} close={() => setAsk(null)}><p>手牌 {v.held[ask.i]} 张{v.cash[ask.i] !== null ? `，现金 ${v.cash[ask.i]} 万` : "，现金打完才公开"}。{snap.players[ask.i].auto ? "现在由电脑代打，本人回来就接着玩。" : ""}</p><h3>这一季买的画</h3>{v.own[ask.i].length ? <div className="moa-row">{v.own[ask.i].map(c => <button type="button" key={c} onClick={() => setAsk({ k: "zoom", id: c })}><Art id={c}/><span>{painter(artistOf(c))}<br/>现值 {v.value[artistOf(c)]} 万</span></button>)}</div> : <p>还没有。</p>}</Sheet>}
  </section>;
}
