import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Ptr } from "react";
import { DECKS, MODES, type Mode } from "../../../../packages/halli-galli/src/data.ts";
import type { View } from "../../../../packages/halli-galli/src/engine.ts";
import { REVEAL_MS } from "../../../../packages/halli-galli/src/pace.ts";
import { PHRASES, type HgAction, type HgSnapshot } from "../../../../packages/halli-galli/src/protocol.ts";
import { Bell, type BellHandle } from "./Bell.tsx";
import { Back, Face } from "./Face.tsx";
import { Finale } from "./Finale.tsx";
import { calm, fly, type Point } from "./fly.ts";
import { hot, layout, type Box, type Layout } from "./layout.ts";
import type { HgNet } from "./net.ts";
import { Sheet } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { lookOf, script, type Frame, type Look } from "./stage.ts";
import { MODE_TEXT, reason, seconds, short } from "./words.ts";

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null), [s, set] = useState({ W: 0, H: 0 });
  useLayoutEffect(() => { const e = ref.current; if (!e) return; const go = () => { const W = e.clientWidth, H = e.clientHeight; set(o => o.W === W && o.H === H ? o : { W, H }); }; go(); const r = new ResizeObserver(go); r.observe(e); return () => r.disconnect(); }, []);
  return [ref, s] as const;
}
type Now = { look: Look; frame: Frame | null; key: number };
/** 把服务器发来的一件件事排队演出来。翻牌不排队，马上翻。shown 是屏幕上真正露着的局面，按铃时照它报。 */
function useStage(v: View, before: (f: Frame, l: Look) => void) {
  const [now, setNow] = useState<Now>({ look: lookOf(v), frame: null, key: 0 }), [playing, setPlaying] = useState(false), /** 演到哪件事为止已经全部放完 */ [settled, setSettled] = useState(v.seq);
  const tail = useRef({ look: now.look, before: null as Look | null, seq: v.seq }), screen = useRef(now.look), queue = useRef<Frame[]>([]), timer = useRef(0), latest = useRef(v), n = useRef(0), first = useRef(true), shown = useRef({ board: v.board, at: performance.now(), prev: { board: v.board, at: performance.now() } });
  latest.current = v;
  const show = (f: Frame | null, look: Look) => {
    if (f) try { before(f, screen.current); } catch { /* 量不到就不飞 */ }
    if (f?.beat?.k === "flip") { const { board, at } = shown.current; shown.current = { board: f.beat.board, at: performance.now() + (calm() ? 0 : REVEAL_MS), prev: { board, at } }; }
    screen.current = look; setNow({ look, frame: f, key: ++n.current });
  };
  const settle = (f: Frame | null = null) => { clearTimeout(timer.current); timer.current = 0; queue.current = []; const v = latest.current, look = lookOf(v); look.seats = look.seats.map((s, i) => { const o = screen.current.seats[i]; return o && o.top === s.top && o.deck === s.deck && o.out === s.out && o.open === s.open ? o : { ...s, under: o?.top === s.top ? o.under : null }; }); tail.current = { look, before: tail.current.before, seq: v.seq }; if (shown.current.board !== v.board) shown.current = { board: v.board, at: performance.now(), prev: { board: v.board, at: performance.now() } }; show(f, look); setPlaying(false); setSettled(v.seq); };
  // 先定好下一步再演，哪怕这一步出错也会往下走
  const step = () => { let f = queue.current.shift(); while (f) { if (f.ms > 0) { timer.current = window.setTimeout(step, f.ms); show(f, f.look); return; } show(f, f.look); f = queue.current.shift(); } settle(n.current && screen.current.seats.some(s => s.fresh) ? { look: screen.current, beat: null, part: "move", ms: 0 } : null); };
  useLayoutEffect(() => {
    if (first.current) { first.current = false; if (v.seq === 1 && v.board === 0) tail.current.seq = 0; else return; }
    if (v.seq === tail.current.seq) { if (!timer.current && (v.locked !== screen.current.locked || v.turn !== screen.current.turn || v.last !== screen.current.last)) settle(); return; }
    const beats = v.log.filter(e => e.seq > tail.current.seq), lost = v.seq < tail.current.seq || beats[0]?.seq !== tail.current.seq + 1, wait = queue.current.reduce((a, f) => a + f.ms, 0);
    if (lost || document.hidden || wait > 4500) { settle(); return; }
    const s = script(tail.current.look, tail.current.before, beats); if (!s.frames.length) { tail.current.seq = v.seq; if (!timer.current) settle(); return; }
    tail.current = { look: beats.at(-1)!.k === "deal" ? lookOf(v) : s.frames.at(-1)!.look, before: s.before, seq: v.seq }; queue.current.push(...s.frames); if (!timer.current) { setPlaying(queue.current.some(f => f.ms > 0)); step(); }
  }, [v]);
  useEffect(() => { const back = () => { if (!document.hidden && timer.current) settle(); }; document.addEventListener("visibilitychange", back); return () => { document.removeEventListener("visibilitychange", back); clearTimeout(timer.current); timer.current = 0; }; }, []);
  return { ...now, playing, shown, settled };
}
const place = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });

type SeatProps = { mode: Mode; look: Look["seats"][number]; name: string; me: boolean; on: boolean; off: boolean; auto: boolean; x: number; y: number; lit: boolean; dim: boolean; count?: number; tag?: string; say?: string; sayKey?: number; bump: boolean; /** 正在发牌，还没数清 */ quiet: boolean };
/** 一个座位。只有自己变了才重画 */
const Seat = memo(function Seat({ mode, look, name, me, on, off, auto, x, y, lit, dim, count, tag, say, sayKey, bump, quiet }: SeatProps) {
  const { deck, top, under, out, open } = look;
  return <li className="hg-seat" style={{ transform: `translate(${x}px,${y}px)` }} data-on={on || undefined} data-out={out || undefined} data-off={off || undefined} data-me={me || undefined} data-lit={lit || undefined} data-dim={dim || undefined}>
    <div className="hg-lab">{say ? <q key={sayKey}>{say}</q> : <><span>{name}</span>{out ? <small>出局</small> : off || auto ? <small>{auto ? "电脑代打" : "掉线了"}</small> : !deck && !quiet ? <small>没牌了，还能抢</small> : null}{deck > 0 && <b data-bump={bump || undefined} key={bump ? "b" + deck : "n"} aria-label={`剩 ${deck} 张`}><i/>{deck}</b>}</>}</div>
    <div className="hg-pile" data-thick={open > 6 ? 3 : open > 2 ? 2 : 1}>{under !== null && under !== top && <Face key={"c" + under} mode={mode} id={under}/>}{top !== null && <Face key={"c" + top} mode={mode} id={top} fresh={look.fresh} count={count} tag={tag}/>}</div>
  </li>;
});

export function Table({ snap, me, net, go, host, party, busy, swap, onEnd }: { snap: HgSnapshot; me: number; net: HgNet; go: (a: HgAction) => Promise<boolean>; host: boolean; party: boolean; busy: boolean; swap: boolean; /** 演完了，换上结算 */ onEnd: () => void }) {
  const v = snap.view!, mode = v.mode, n = v.seats.length, self = Math.max(0, me), slot = (i: number) => (i - self + n) % n;
  const [root, size] = useSize<HTMLElement>(), air = useRef<HTMLDivElement>(null), bell = useRef<BellHandle>(null), deckEl = useRef<HTMLButtonElement>(null), [talk, setTalk] = useState(false);
  const L = useMemo(() => size.W && size.H ? layout(size.W, size.H, n, swap) : null, [size.W, size.H, n, swap]), geo = useRef<Layout | null>(L); geo.current = L;
  const name = useCallback((i: number) => i === me ? "你" : short(snap.players[i]?.name ?? ""), [me, snap.players]);
  const pile = (i: number): Point => { const l = geo.current!, s = l.seats[slot(i)]; return { x: s.x + l.w / 2, y: s.y + l.lab + l.h / 2 }; }, home = (i: number): Point => { const l = geo.current!; return i === me ? { x: l.deck.x + l.deck.w / 2, y: l.deck.y + l.deck.h / 2 } : { x: l.seats[slot(i)].x + l.w - 16, y: l.seats[slot(i)].y + l.lab / 2 }; }, centre = (): Point => { const b = geo.current!.bell; return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
  const cardAt = (i: number) => root.current?.querySelector(`[data-seat="${i}"] .hg-pile > .hg-card:last-child`) ?? null;

  /** 每个画面出来之前：放声音、让牌飞起来 */
  const stage = useStage(v, (f, was) => {
    const e = f.beat, l = geo.current, a = air.current; if (!e) return; const back = l ? l.deck.w / l.w : .42;
    if (e.k === "flip") { cue("flip"); return; }
    if (e.k === "deal") { cue("deal"); if (l && a) for (let k = 0, at = 40; k < n * 4; k++, at += Math.max(45, 1300 / (n * 4) * (1.3 - k / (n * 4)))) fly(a, { from: centre(), to: home(k % n), w: l.w, from0: .3, to0: back * .9, delay: at, ms: 330, lift: 10 }); return; }
    if (e.k === "hit" || e.k === "miss") {
      if (f.part === "tell") {
        if (e.seat !== me) { cue("bell", 0, .7); bell.current?.hit(); }
        if (e.k === "miss") { cue("wrong", 90); if (e.seat === me) buzz([30, 45, 30]); }
        else { const total = e.verdict.why.code === "five" ? 5 : Math.min(5, e.verdict.seats.length); for (let k = 1; k <= total; k++) cue(`n${k === total ? 5 : k}` as "n1", 90 + k * 85); }
        return;
      }
      if (!l || !a) return;
      if (e.k === "hit") { cue("gather"); e.from.forEach((i, k) => fly(a, { from: pile(i), to: home(e.seat), w: l.w, face: cardAt(i), to0: back, delay: k * 45, ms: 400 })); if (e.bell) fly(a, { from: centre(), to: home(e.seat), w: l.w, from0: .4, to0: back, ms: 380 }); return; }
      if (e.to !== null) { cue("gather"); was.seats.forEach((s, i) => { if (s.top !== null) fly(a, { from: pile(i), to: home(e.to!), w: l.w, face: cardAt(i), to0: back, ms: 420 }); }); return; }
      if (e.bell) { cue("pay"); fly(a, { from: pile(e.seat), to: centre(), w: l.w, face: cardAt(e.seat), to0: .35, ms: 440 }); if (e.bell > was.seats[e.seat].open) fly(a, { from: home(e.seat), to: centre(), w: l.w, from0: back, to0: .35, delay: 60 }); return; }
      e.pay.forEach((to, k) => { cue("pay", k * 75); fly(a, { from: home(e.seat), to: home(to), w: l.w, from0: back, to0: back * .9, delay: k * 75, ms: 360 }); }); return;
    }
    if (e.k === "out") cue("out"); if (e.k === "last") cue("last");
    if (e.k === "recycle") { cue("gather"); if (l && a) was.seats.forEach((s, i) => { if (s.top !== null && !s.out) fly(a, { from: pile(i), to: home(i), w: l.w, face: cardAt(i), to0: back, ms: 520 }); }); }
  }), { look, frame, playing, shown, key, settled } = stage;

  /** 按下的是哪个局面。同一个局面只送一次。断线、服务器重启时刚送出的那一下可能丢了，接回来要能重新按 */
  const rung = useRef(-1), flipped = useRef(-1), state = useRef({ look, playing, talk }); state.current = { look, playing, talk };
  useLayoutEffect(() => { rung.current = flipped.current = -1; }, [net.online, snap.waiting]);
  const screenBoard = () => { const s = shown.current, t = performance.now(); return t >= s.at || s.prev.board === s.board ? { board: s.board, react: t - s.at } : { board: s.prev.board, react: t - s.prev.at }; };
  const ring = () => {
    const s = state.current, seat = me >= 0 ? s.look.seats[me] : null, { board, react } = screenBoard();
    if (!seat || seat.out || s.playing || s.look.locked || snap.waiting || rung.current === board || !net.online) { bell.current?.hit(true); cue("tok"); return; }
    rung.current = board; bell.current?.hit(); cue("bell"); buzz(18);
    void net.quick({ type: "RING", board, react: Math.max(1, react), id: Math.random().toString(36).slice(2) + Date.now().toString(36) }).then(ok => { if (!ok && rung.current === board && shown.current.board === board) rung.current = -1; });
  };
  const mine = me >= 0 && net.online && !snap.waiting && look.turn === me && !playing && !v.over, auto = snap.settings.flip === "auto";
  const flip = () => { const b = shown.current.board; if (!mine || auto || v.board !== b && !v.locked || flipped.current === v.board) return; flipped.current = v.board; try { deckEl.current?.animate([{ transform: "none" }, { transform: "translateY(3px) scale(.96)" }, { transform: "none" }], { duration: 140 }); } catch { /* 没有动画也能翻 */ } const at = v.board; void net.quick({ type: "FLIP", board: at }).then(ok => { if (!ok && flipped.current === at) flipped.current = -1; }); };
  const keys = useRef({ ring, flip }); keys.current = { ring, flip };
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".hg-mask") || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return; if (e.code === "Space") { e.preventDefault(); if (!e.repeat) keys.current.ring(); } else if (e.code === "KeyF" || e.code === "Enter" && !(e.target as HTMLElement).closest("button:not([data-play]),a")) { e.preventDefault(); if (!e.repeat) keys.current.flip(); } };
    addEventListener("keydown", down); return () => removeEventListener("keydown", down);
  }, []);
  // 微信里按住屏幕会弹菜单、双击会放大，牌桌上都不要
  useEffect(() => { const e = root.current; if (!e) return; const stop = (x: Event) => { if (!(x.target as HTMLElement).closest(".hg-mask")) x.preventDefault(); }; e.addEventListener("contextmenu", stop); e.addEventListener("dblclick", stop); e.addEventListener("touchmove", stop, { passive: false }); return () => { e.removeEventListener("contextmenu", stop); e.removeEventListener("dblclick", stop); e.removeEventListener("touchmove", stop); }; }, []);
  const [says, setSays] = useState<{ id: number; seat: number; n: number } | null>(null), heard = useRef(snap.chat.at(-1)?.id ?? 0);
  useEffect(() => { const c = snap.chat.at(-1); if (!c || c.id <= heard.current) return; heard.current = c.id; if (!document.hidden) { setSays(c); cue("say"); } }, [snap.chat]);
  useEffect(() => { if (!says) return; const t = setTimeout(() => setSays(null), 2600); return () => clearTimeout(t); }, [says]);

  // 要等最后一次铃演完。只看 playing 不够：新消息刚到、还没开始演的那一刻它也是 false，牌桌会被提前拆掉
  const ended = v.over && !playing && !frame?.beat && settled === v.seq; useLayoutEffect(() => { if (ended) onEnd(); }, [ended]);
  if (ended) return <Finale snap={snap} me={me} host={host} party={party} busy={busy} go={go}/>;

  const beat = frame?.beat, telling = playing && frame?.part === "tell" ? beat : null, verdict = telling?.k === "hit" ? telling.verdict : null, lit = verdict?.seats ?? [], five = verdict?.why.code === "five" ? verdict.why.fruit : null;
  let sum = 0; const counts = new Map<number, number>(); if (five) for (let k = 0; k < n; k++) { const i = (self + k) % n, id = look.seats[i].top, c = id === null ? null : DECKS[mode][id]; if (c?.kind === "count" && c.fruit === five) { counts.set(i, sum); sum += c.n; } }
  const won = beat && (beat.k === "hit" || beat.k === "miss") && frame!.part === "move" && playing ? beat.k === "hit" ? [beat.seat] : beat.to !== null ? [beat.to] : beat.pay : [];
  const race = beat?.k === "hit" && snap.race?.seq === beat.seq ? snap.race.ms : null, late = race?.slice(1).find(x => x.seat === me), pressed = look.bell.reduce((a, b) => a + b, 0), myDeck = me >= 0 ? look.seats[me].deck : 0;
  const note = !playing || !beat ? null : beat.k === "hit" ? { bad: false, head: `${name(beat.seat)}抢到了！`, text: [reason(mode, beat.verdict), race?.[0] && seconds(race[0].ms)].filter(Boolean).join(" · "), more: late ? `你慢了 ${seconds(Math.max(10, late.ms - race![0].ms))}` : beat.before ? "在新牌翻开之前按到的" : "" }
    : beat.k === "miss" ? { bad: true, head: `${name(beat.seat)}按错了`, text: reason(mode, beat.verdict), more: beat.to !== null ? `桌上的牌全归${name(beat.to)}` : beat.bell ? `${beat.bell} 张牌压到铃下面${v.seats[beat.seat].out ? "" : "，再错一次就出局"}` : beat.pay.length ? `赔 ${beat.pay.length} 张，每人一张` : "没牌可赔" }
    : beat.k === "out" ? { bad: false, head: v.log.filter(e => e.k === "out" && Math.abs(e.seq - beat.seq) < 5).map(e => name((e as { seat: number }).seat)).filter((x, i, a) => a.indexOf(x) === i).join("、") + "出局", text: beat.seat === me ? "你还能接着看" : "还能接着看", more: "" }
    : beat.k === "last" ? { bad: false, head: "最后一次铃", text: beat.by === "time" ? "时间到了，下一次按铃就结束" : mode === "junior" ? "下一次有人按对就结束" : "按对拿走全桌，按错全给对手", more: "" }
    : beat.k === "recycle" ? { bad: false, head: "牌都翻完了", text: "各自收回来洗一洗，接着翻", more: "" } : null;
  const status = snap.waiting ? "等大家回来" : playing ? "" : v.turn < 0 ? "都没牌翻了\n看看能不能按" : look.turn === me ? auto ? "下一张是你的" : "轮到你翻" : look.turn >= 0 ? `${name(look.turn)}\n${auto ? "马上翻牌" : "正在翻牌"}` : "", dead = me >= 0 && look.seats[me].out;
  const press = (fn: () => void) => (e: Ptr) => { if (e.button) return; e.preventDefault(); fn(); };
  return <section className="hg-table" ref={root} data-testid="hg-table" data-kind={L?.kind} data-n={n} data-mode={mode} data-board={v.board} data-turn={look.turn} data-locked={look.locked || playing || undefined} data-last={look.last || undefined} data-shake={telling?.k === "miss" || undefined} data-spot={telling?.k === "last" || undefined} data-telling={telling?.k} style={L ? { "--w": L.w + "px", "--h": L.h + "px", "--lab": L.lab + "px" } as CSSProperties : undefined}>
    <p className="hg-rule" role="status" aria-live="off">{look.last ? <b key="last">最后一次铃！</b> : <span>{MODES[mode].name} · {MODE_TEXT[mode].hint}</span>}<Left ms={snap.left} on={!playing && !snap.waiting} done={!!look.last}/></p>
    {L && <>
      <ul className="hg-seats">{Array.from({ length: n }, (_, k) => { const i = (self + k) % n, s = look.seats[i], p = snap.players[i], at = L.seats[k]; return <SeatBox key={i} i={i}><Seat mode={mode} look={s} name={me === i ? "你" : short(p.name)} me={i === me} on={look.turn === i && !playing} off={!p.online} auto={!!p.auto} x={at.x} y={at.y} lit={lit.includes(i)} dim={!!telling && (telling.k === "hit" ? !lit.includes(i) : false)} count={counts.get(i)} tag={verdict && !five && lit.includes(i) && lit.length > 1 ? String(lit.indexOf(i) + 1) : undefined} say={says?.seat === i ? PHRASES[says.n] : undefined} sayKey={says?.id} bump={won.includes(i)} quiet={v.board === 0}/></SeatBox>; })}</ul>
      <div className="hg-zone" style={place(L.say)} data-swap={swap || undefined}><p data-testid="hg-status">{dead ? "你出局了\n还能接着看" : me < 0 ? "你在旁观" : status}</p>{pressed > 0 && <small className="hg-under">铃下压着 {pressed} 张</small>}{me >= 0 && <button type="button" className="hg-talk" onClick={() => { cue("tap"); setTalk(true); }}>说话</button>}</div>
      <div className="hg-bellbox" style={place(L.bell)}><i className="hg-floor"/><Bell ref={bell} size={L.bell.w} air={air} at={centre()}/></div>
      <button type="button" className="hg-hot" data-play data-testid="hg-ring" aria-label="按铃" tabIndex={-1} style={place(hot(L))} onPointerDown={press(ring)}/>
      {me >= 0 && <button type="button" className="hg-deck" data-play data-testid="hg-flip" ref={deckEl} aria-label="翻我的牌" tabIndex={-1} style={{ ...place(L.deck), "--w": L.deck.w + "px" } as CSSProperties} data-go={mine && !auto || undefined} data-side={L.deck.x > size.W / 2 ? "r" : "l"} onPointerDown={press(flip)}>{myDeck > 0 && Array.from({ length: Math.min(4, Math.ceil(myDeck / 4)) }, (_, k) => <span key={k} style={{ transform: `translateY(${-3 * k}px)` }}><Back/></span>)}{myDeck > 0 ? <p>{mine && !auto ? "点这里翻牌" : `${myDeck} 张`}{L.kind === "desk" && !auto && <small>{mine ? "也可以按 F" : "空格按铃"}</small>}</p> : <p className="none">{dead || v.board === 0 ? "" : "没牌了，还能抢"}</p>}</button>}
      <div className="hg-air" ref={air} aria-hidden="true"/>
      {note && <div className="hg-note" key={beat!.seq} data-bad={note.bad || undefined} data-k={beat!.k} role="status" style={{ left: L.note.x, top: L.note.y, maxWidth: L.note.w }}><b>{note.head}</b>{note.text && <span>{note.text}</span>}{note.more && <small>{note.more}</small>}</div>}
      {snap.waiting && <div className="hg-note" data-hold style={{ left: L.note.x, top: L.note.y, maxWidth: L.note.w }}><b>等大家回来</b><span>人齐了马上接着玩</span></div>}
    </>}
    {talk && <Sheet title="说一句" close={() => setTalk(false)}><div className="hg-lines">{PHRASES.map((t, k) => <button type="button" className="hg-btn" key={t} onClick={() => { setTalk(false); void go({ type: "SAY", n: k }); }}>{t}</button>)}</div></Sheet>}
    <span hidden data-key={key}/>
  </section>;
}
const SeatBox = ({ i, children }: { i: number; children: React.ReactNode }) => <div data-seat={i} style={{ display: "contents" }}>{children}</div>;
/** 剩多少时间，只在整分钟变的时候换字，不分散眼睛 */
function Left({ ms, on, done }: { ms: number | null; on: boolean; done: boolean }) {
  const [now, set] = useState(ms ?? 0); useEffect(() => { set(ms ?? 0); if (!on || ms === null) return; const end = performance.now() + ms, t = setInterval(() => set(Math.max(0, end - performance.now())), 5000); return () => clearInterval(t); }, [ms, on]);
  if (ms === null || done) return null; return <small>{now < 60_000 ? "不到 1 分钟" : `剩 ${Math.ceil(now / 60_000)} 分钟`}</small>;
}
