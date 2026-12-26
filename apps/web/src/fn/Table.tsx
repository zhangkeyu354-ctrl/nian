import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Ptr } from "react";
import { keeps, kindOf, SPECIES } from "../../../../packages/cubirds/src/data.ts";
import { ROBIN, tally, trapped, victims, type Side, type View } from "../../../../packages/cubirds/src/engine.ts";
import { PHRASES, type FnAction, type FnSnapshot } from "../../../../packages/cubirds/src/protocol.ts";
import { bird, Card, goals, Head, House, hue, Nest, short } from "./bits.tsx";
import { Finale } from "./Finale.tsx";
import { useFlip } from "./flip.ts";
import { fit, piles, spread } from "./layout.ts";
import { Sheet, useSeconds } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { lookOf, script, type Frame, type Look } from "./stage.ts";
import { story } from "./words.ts";

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null), [s, set] = useState({ W: 0, H: 0 });
  useLayoutEffect(() => { const e = ref.current; if (!e) return; const go = () => { const W = e.clientWidth, H = e.clientHeight; set(o => o.W === W && o.H === H ? o : { W, H }); }; go(); const r = new ResizeObserver(go); r.observe(e); return () => r.disconnect(); }, []);
  return [ref, s] as const;
}
/** 把服务器给的一件件事排队演出来。演完以前 playing 是真的 */
function useStage(v: View, me: number, name: (i: number) => string, mark: () => void) {
  const [now, setNow] = useState<{ look: Look; frame: Frame | null; key: number }>({ look: lookOf(v), frame: null, key: 0 }), [playing, setPlaying] = useState(false), tail = useRef({ look: lookOf(v), seq: v.seq }), queue = useRef<Frame[]>([]), timer = useRef(0), latest = useRef(v), n = useRef(0), first = useRef(true);
  latest.current = v;
  const show = (look: Look, frame: Frame | null) => { mark(); setNow({ look, frame, key: ++n.current }); if (frame?.cue) cue(frame.cue); if (frame?.bird !== undefined && (frame.cue === "flock" || frame.cue === "steal")) cue(`call${frame.bird}` as "call0", 160); };
  const settle = () => { clearTimeout(timer.current); timer.current = 0; queue.current = []; tail.current = { look: lookOf(latest.current), seq: latest.current.seq }; show(tail.current.look, null); setPlaying(false); };
  const step = () => { const f = queue.current.shift(); if (!f) return settle(); show(f.look, f); timer.current = window.setTimeout(step, f.ms); };
  useEffect(() => {
    if (first.current) { first.current = false; if (v.turn === 0 && v.round === 1 && v.seq === 1) { tail.current = { look: { ...lookOf(v), hand: v.hand && [], open: v.open && [], counts: v.counts.map(() => 0) }, seq: 0 }; } else return; }
    if (v.seq === tail.current.seq) { if (!timer.current) { tail.current.look = lookOf(v); setNow(o => ({ look: lookOf(v), frame: null, key: o.key })); } return; }
    const f = document.hidden ? [] : script(tail.current, v, me, name); if (!f.length || queue.current.reduce((a, x) => a + x.ms, 0) > 7000) { settle(); return; }
    tail.current = { look: f[f.length - 1].look, seq: v.seq }; queue.current.push(...f); if (!timer.current) { setPlaying(true); step(); }
  }, [v]);
  useEffect(() => { const back = () => { if (!document.hidden && timer.current) settle(); }; document.addEventListener("visibilitychange", back); return () => { document.removeEventListener("visibilitychange", back); clearTimeout(timer.current); }; }, []);
  return { ...now, playing };
}

type Spot = { row: number; side: Side };
export function Table({ snap, me, go, busy, host, party }: { snap: FnSnapshot; me: number; go: (a: FnAction) => Promise<boolean>; busy: boolean; host: boolean; party: boolean }) {
  const v = snap.view!, root = useRef<HTMLElement>(null), name = useCallback((i: number) => i === me ? "你" : short(snap.players[i]?.name ?? ""), [me, snap.players]), flip = useRef<() => void>(() => {});
  const { look, frame, key, playing } = useStage(v, me, name, () => flip.current()); flip.current = useFlip(root, frame, key);
  const [sel, setSel] = useState<number | null>(null), [spot, setSpot] = useState<Spot | null>(null), [sent, setSent] = useState(false), [talk, setTalk] = useState(false), [log, setLog] = useState(false), [nest, setNest] = useState<number | null>(null), [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [fence, F] = useSize<HTMLDivElement>(), [handRef, H] = useSize<HTMLDivElement>(), start = useRef<{ x: number; y: number; kind: number; id: number; on: boolean } | null>(null), swallow = useRef(false);
  const mine = v.active === me && me >= 0 && !playing && !sent, lay = mine && v.step === "lay", hand = look.hand ?? [], own = tally(hand), secs = useSeconds(snap.wait?.seconds, `${v.seq}:${v.step}:${snap.wait?.offline ?? ""}`), ghosts = sel === null ? [] : hand.filter(c => kindOf(c) === sel);
  const reset = () => { setSel(null); setSpot(null); };
  useEffect(() => { reset(); setSent(false); }, [v.seq, v.step]);
  useEffect(() => { if (mine && v.step === "lay") cue("turn"); }, [mine && v.step === "lay" ? v.turn : -1]);
  const act = async (a: FnAction) => { setSent(true); const ok = await go(a); if (!ok) setSent(false); };
  const commit = (s: Spot | null = spot, kind = sel) => { if (s && kind !== null && lay && !busy) void act({ type: "LAY", kind, ...s }); };
  const pick = (k: number) => { if (!lay) return; cue("tap"); setSpot(null); setSel(sel === k ? null : k); };
  const aim = (s: Spot, mouse: boolean) => { if (sel === null) return; if (mouse || spot?.row === s.row && spot.side === s.side) { commit(s); return; } cue("tap"); setSpot(s); };

  /* 拖着放：从手牌那一堆拖到某一排的左半边或右半边，松手就放下 */
  const under = (x: number, y: number): Spot | null => { for (const e of fence.current?.querySelectorAll<HTMLElement>(".fn-row") ?? []) { const r = e.getBoundingClientRect(); if (y >= r.top - 4 && y <= r.bottom + 4 && x >= r.left - 20 && x <= r.right + 20) return { row: +e.dataset.row!, side: x < r.left + r.width / 2 ? "l" : "r" }; } return null; };
  const down = (e: Ptr, kind: number) => { if (!lay || e.button) return; start.current = { x: e.clientX, y: e.clientY, kind, id: e.pointerId, on: false }; };
  const move = (e: Ptr) => { const s = start.current; if (!s || s.id !== e.pointerId) return; if (!s.on) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 9) return; s.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setSel(s.kind); cue("tap"); } setDrag({ x: e.clientX, y: e.clientY }); const at = under(e.clientX, e.clientY - 26); setSpot(o => o?.row === at?.row && o?.side === at?.side ? o : at); };
  const up = (e: Ptr) => { const s = start.current; start.current = null; if (!s?.on) return; swallow.current = true; setTimeout(() => { swallow.current = false; }, 60); setDrag(null); const at = under(e.clientX, e.clientY - 26); if (e.type !== "pointercancel" && at) commit(at, s.kind); else setSpot(null); };

  if (v.step === "over" && !playing) return <Finale v={v} players={snap.players} me={me}>{party ? <p>{host ? "回到房间可以再来一局" : "等房主回到房间"}</p> : host || !snap.players.some(p => p.host && p.online) ? <><button type="button" className="fn-btn main" data-testid="fn-again" disabled={busy} onClick={() => { cue("tap"); void go({ type: "START" }); }}>再来一局</button><button type="button" className="fn-btn" disabled={busy} onClick={() => void go({ type: "LOBBY" })}>改玩法、换人</button></> : <p role="status">等房主开下一局</p>}</Finale>;

  const rowH = F.H / 4, h = Math.max(40, Math.min(rowH - (rowH > 110 ? 12 : 5), F.W * .36)), w = h * 63 / 88, edge = Math.max(24, Math.min(46, F.W * .075)), took = spot && sel !== null ? trapped(look.rows[spot.row], sel, spot.side) : [];
  const ps = piles(hand), sp = spread(ps, H.W - 8, H.H), foes = snap.players.map((_, i) => i).filter(i => i !== me), wait = v.step === "round" ? null : v.active, who = wait === null ? "" : name(wait), ready = own.flatMap((n, k) => keeps(k, n) ? [k] : []), prey = mine && v.step === "steal" ? victims(v) : [];
  const status = playing ? frame?.note ? `${name(frame.note.seat)}${frame.note.text}` : frame?.show ? `${name(frame.show.seat)}的${bird(frame.show.kind)}成群了` : `${name(v.log.at(-1) && "seat" in v.log.at(-1)!.b ? (v.log.at(-1)!.b as { seat: number }).seat : v.active)}的回合` : snap.wait?.offline != null ? `${name(snap.wait.offline)}掉线了，等一会儿由电脑代打` : v.active === me ? { lay: "轮到你，放一种鸟", draw: "一只也没夹到", flock: ready.length ? "可以成群了" : "这回合没有能成的群", steal: "抢一只收藏", robin: "", round: "", over: "" }[v.step] : v.step === "round" ? "重新发牌" : `${who}在${v.step === "flock" ? "想要不要成群" : v.step === "steal" ? "挑收藏" : v.step === "robin" ? "翻牌" : "想放哪里"}`;
  const pct = snap.wait && !playing ? secs / snap.wait.total : 0;

  const foe = (i: number) => { const p = snap.players[i], g = goals(look.kept[i]), says = snap.chat.at(-1); return <li key={i} style={hue(i)} data-on={v.active === i || undefined} data-off={!p.online || undefined}>
    <button type="button" className="fn-foe" aria-label={`${short(p.name)}，手牌 ${look.counts[i]} 张，收藏 ${g.kinds} 种`} onClick={() => { cue("sheet"); setNest(i); }}><span className="fn-home" data-spot={"seat-" + i}><House i={i}/><b>{look.counts[i]}</b></span><span className="fn-name">{short(p.name)}{p.auto ? <small>代打</small> : null}</span></button>
    <Nest kept={look.kept[i]} seat={i}/>{look.open && i === ROBIN && <span className="fn-open" aria-label="罗宾的手牌">{piles(look.open).map(x => <span key={x.kind} data-near={keeps(x.kind, x.cards.length + 1) || undefined}><Head k={x.kind}/>{x.cards.length}</span>)}</span>}
    {frame?.note?.seat === i && <em className="fn-note" key={key}>{frame.note.text}</em>}{says && says.seat === i && <em className="fn-say" key={"s" + says.id}>{PHRASES[says.n]}</em>}</li>; };

  return <section className="fn-table" ref={root} data-testid="fn-table" data-n={snap.players.length} data-turn={v.active === me || undefined} data-sel={sel !== null || undefined} data-step={playing ? "play" : v.step} data-mode={v.opts.mode}>
    <ul className="fn-foes" data-count={foes.length}>{foes.map(foe)}</ul>
    <div className="fn-strip"><span className="fn-pile" data-spot="deck" aria-label={`牌堆 ${look.deck} 张`}><i/><b>{look.deck}</b></span><p role="status" data-mine={mine || undefined} data-testid="fn-status"><span key={status}>{status}</span>{pct > 0 && <i className="fn-time" data-hot={secs <= 10 || undefined} style={{ "--p": pct } as CSSProperties}/>}{pct > 0 && secs <= 10 && <b>{secs}</b>}</p><span className="fn-pile" data-toss data-spot="discard" aria-label={`弃牌 ${look.discard} 张`}><i/><b>{look.discard}</b></span></div>
    <div className="fn-fence" ref={fence}>{look.rows.map((cards, r) => {
      const on = spot?.row === r && sel !== null, list = on ? spot.side === "l" ? [...ghosts, ...cards] : [...cards, ...ghosts] : cards, f = fit(list, F.W - edge * 2, w), x0 = (F.W - f.width) / 2, grab = new Set([...(frame?.grab ?? []), ...(on ? took : [])]);
      const runs = list.reduce<number[]>((a, c, i) => { a.push(i && kindOf(c) === kindOf(list[i - 1]) ? a[i - 1] + 1 : 1); return a; }, []);
      return <div className="fn-row" key={r} data-row={r} data-on={on || undefined} data-hop={frame?.cue === "land" && frame.look.rows[r] !== v.rows[r] && (v.log.at(-1)?.b as { row?: number }).row === r || undefined} style={{ height: rowH, "--w": w + "px", "--h": h + "px" } as CSSProperties}><i className="fn-rail" aria-hidden="true"/>
        {F.W > 0 && list.map((c, i) => { const ghost = on && ghosts.includes(c); return <Card key={(ghost ? "g" : "") + c} c={c} data-c={c} {...(ghost ? { "data-ghost": true as const } : {})} {...(grab.has(c) ? { "data-grab": true as const } : {})} style={{ left: x0 + f.at[i], zIndex: i + 1, "--i": i } as CSSProperties}/>; })}
        {F.W > 0 && list.map((c, i) => runs[i] >= 3 && runs[i + 1] !== runs[i] + 1 && <b className="fn-run" key={"n" + c} style={{ left: x0 + Math.min(f.at[i] + w, i + 1 < list.length ? Math.max(f.at[i + 1], f.at[i] + 24) : 1e4), zIndex: list.length + 2 }}>{runs[i]}</b>)}
        {(["l", "r"] as const).map(side => { const n = sel === null ? 0 : trapped(cards, sel, side).length; return <button type="button" key={side} className="fn-end" data-side={side} data-testid={`fn-end-${r}-${side}`} data-n={n || undefined} data-pick={on && spot.side === side || undefined} style={{ "--at": Math.max(4, x0 - (F.W > 800 ? 62 : 44)) + "px" } as CSSProperties} disabled={sel === null || !lay || busy} aria-label={`第 ${r + 1} 排${side === "l" ? "左" : "右"}边，${n ? `带走 ${n} 只` : "夹不到"}`}
          onPointerEnter={e => { if (e.pointerType === "mouse" && !drag && sel !== null) setSpot({ row: r, side }); }} onPointerLeave={e => { if (e.pointerType === "mouse" && !drag) setSpot(null); }} onPointerUp={e => { (e.currentTarget as HTMLElement).dataset.how = e.pointerType; }} onClick={e => { const how = e.currentTarget.dataset.how; delete e.currentTarget.dataset.how; aim({ row: r, side }, how === "mouse"); }}><span>{n ? `+${n}` : "放"}</span></button>; })}
      </div>; })}</div>
    {me >= 0 && <div className="fn-mine" style={hue(me)} data-on={v.active === me || undefined}><button type="button" className="fn-foe" onClick={() => { cue("sheet"); setNest(me); }} aria-label="看我的收藏"><span className="fn-home" data-spot={"seat-" + me}><House i={me}/><b>{look.counts[me]}</b></span></button><Nest kept={look.kept[me]} seat={me}/><span className="fn-goal"><b>{goals(look.kept[me]).kinds}<small>/7 种</small></b><b>{goals(look.kept[me]).threes}<small>/2 组三只</small></b></span>{frame?.note?.seat === me && <em className="fn-note" key={key}>{frame.note.text}</em>}{snap.chat.at(-1)?.seat === me && <em className="fn-say" key={"s" + snap.chat.at(-1)!.id}>{PHRASES[snap.chat.at(-1)!.n]}</em>}</div>}
    {me >= 0 && <div className="fn-hand" ref={handRef} data-spot="hand" data-can={lay || undefined} data-tight={sp.w < 58 || undefined} style={{ "--w": sp.w + "px", gap: `6px ${sp.gap}px` } as CSSProperties}>{H.W > 0 && ps.map(p => { const s = SPECIES[p.kind], n = p.cards.length, k = keeps(p.kind, n), stepX = n > 10 ? sp.step * 9 / (n - 1) : sp.step; return <button type="button" key={p.kind} className="fn-stack" data-testid={"fn-stack-" + p.kind} data-kind={p.kind} aria-pressed={sel === p.kind} data-out={sel === p.kind && spot ? true : undefined} data-flock={k || undefined} aria-label={`${s.name} ${n} 张`} style={{ width: sp.w + stepX * (n - 1) }} onPointerDown={e => down(e, p.kind)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!swallow.current) pick(p.kind); }}>
      <span className="fn-fan">{p.cards.map((c, i) => <Card key={c} c={c} data-c={c} {...(i === n - 1 ? { "data-top": true as const } : {})} style={{ left: stepX * i, zIndex: i } as CSSProperties}/>)}</span><span className="fn-meter"><b>{n}</b><small>{k === 2 ? "大群" : k === 1 ? "小群" : sp.w < 58 ? `差${s.small - n}` : `差 ${s.small - n} 只`}</small></span></button>; }).flatMap((b, i) => i && i % sp.cut === 0 ? [<i key={"br" + i} className="fn-br"/>, b] : [b])}</div>}
    <div className="fn-dock" data-testid="fn-dock">{me < 0 ? <p>你在旁观</p> : lay ? sel === null ? <p>点手里的一种鸟，也可以直接拖上去</p> : !spot ? <p>{bird(sel)} {own[sel]} 只，点一排的左边或右边</p> : <button type="button" className="fn-btn main" data-testid="fn-lay" disabled={busy} onClick={() => commit()}>{took.length ? `放这里，带走 ${took.length} 只` : "放这里，一只也夹不到"}</button>
      : mine && v.step === "draw" ? <><button type="button" className="fn-btn main" data-testid="fn-draw" disabled={busy} onClick={() => void act({ type: "DRAW" })}>摸 2 张</button><button type="button" className="fn-btn" data-testid="fn-pass" disabled={busy} onClick={() => { cue("tap"); void act({ type: "PASS" }); }}>{hand.length ? "不摸" : "不摸，让大家重新发牌"}</button></>
      : mine && v.step === "flock" ? <>{ready.map(k => <button type="button" className="fn-btn main" key={k} data-testid={"fn-flock-" + k} disabled={busy} onClick={() => void act({ type: "FLOCK", kind: k })}><Head k={k}/><span>{own[k]} 只{bird(k)}成群<small>留 {keeps(k, own[k])} 只</small></span></button>)}<button type="button" className={"fn-btn" + (ready.length ? "" : " main")} data-testid="fn-pass" disabled={busy} onClick={() => { cue("tap"); void act({ type: "PASS" }); }}>{ready.length ? "先不成群" : "结束回合"}</button></>
      : <p>{v.active === me ? "" : hand.length ? "先想想下一步放哪种鸟" : ""}</p>}
      <span className="fn-side"><button type="button" className="fn-btn quiet" onClick={() => { cue("sheet"); setTalk(true); }}>说话</button><button type="button" className="fn-btn quiet" onClick={() => { cue("sheet"); setLog(true); }}>记录</button></span></div>
    {frame?.show && <div className="fn-show" key={"show" + key} style={{ ...hue(frame.show.seat), "--n": frame.show.keep.length + frame.show.toss.length } as CSSProperties} data-k={frame.show.kind}><h3>{name(frame.show.seat)}的{bird(frame.show.kind)}成群了<small>{frame.show.keep.length === 2 ? "大群，留下 2 只" : "小群，留下 1 只"}</small></h3><div>{[...frame.show.keep, ...frame.show.toss].map((c, i) => <Card key={c} c={c} data-c={c} className={i < frame.show!.keep.length ? "keep" : ""} style={{ "--i": i } as CSSProperties}/>)}</div></div>}
    {frame?.banner && <div className="fn-banner" key={"b" + key}><span>{frame.banner}</span></div>}
    {lay && !drag && <div className="fn-yours" key={"t" + v.turn} aria-hidden="true"><span>轮到你了</span></div>}
    {drag && sel !== null && <span className="fn-drag" style={{ left: drag.x - (root.current?.getBoundingClientRect().left ?? 0), top: drag.y - (root.current?.getBoundingClientRect().top ?? 0), "--w": Math.min(sp.w, 70) + "px" } as CSSProperties} data-over={spot ? true : undefined}>{ghosts.slice(0, 4).map((c, i) => <Card key={c} c={c} style={{ left: i * 12 }}/>)}</span>}
    <div className="fn-air" aria-hidden="true"/>
    {prey.length > 0 && <Sheet title="抢走一只收藏"><p className="fn-tip">手牌最多的人才能抢。点一只，它就归你。</p>{prey.map(i => <div className="fn-prey" key={i} style={hue(i)}><h3><House i={i}/>{name(i)}<small>{v.counts[i]} 张手牌</small></h3><div>{[...new Map(v.kept[i].map(c => [kindOf(c), c])).values()].map(c => <button type="button" key={c} data-testid="fn-steal" disabled={busy} onClick={() => void act({ type: "STEAL", seat: i, card: c })}><Card c={c}/><small>{bird(kindOf(c))}</small></button>)}</div></div>)}</Sheet>}
    {nest !== null && <Sheet title={`${name(nest)}的收藏`} close={() => setNest(null)}><p className="fn-tip">{goals(look.kept[nest]).kinds} 种，共 {look.kept[nest].length} 只。收齐 7 种，或者两种各 3 只就赢。</p>{look.kept[nest].length ? <div className="fn-album">{[...look.kept[nest]].sort((a, b) => a - b).map(c => <Card key={c} c={c}/>)}</div> : <p>还没有收藏</p>}</Sheet>}
    {talk && <Sheet title="说一句" close={() => setTalk(false)}><div className="fn-talk">{PHRASES.map((t, n) => <button type="button" className="fn-btn" key={t} disabled={busy} onClick={() => { cue("say"); setTalk(false); void go({ type: "SAY", n }); }}>{t}</button>)}</div></Sheet>}
    {log && <Sheet title="刚才发生的事" close={() => setLog(false)}><ol className="fn-log">{[...v.log].reverse().map(x => <li key={x.seq}>{story(x.b, name)}</li>)}</ol></Sheet>}
  </section>;
}
