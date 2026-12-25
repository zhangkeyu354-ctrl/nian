import { SaveNote } from "../SavedGames.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as PE } from "react";
import { aimOf, birdPath, CLOCK, dialAt, doomed, has, rankOf, suitOf, whyNotAt, whyNotCard, whyNotUp, type Card as CardId, type Ev, type View } from "../../../../packages/take-time/src/engine.ts";
import { chapterOf, nextClock, PHRASES, type TtAction, type TtSnapshot } from "../../../../packages/take-time/src/protocol.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Card, Num, Pic, seatHue } from "./bits.tsx";
import { Dial } from "./Dial.tsx";
import { Levels } from "./Levels.tsx";
import { calm, Confirm, Sheet, useSeconds } from "./parts.tsx";
import { useReveal } from "./reveal.ts";
import { cue } from "./sfx.ts";
import { chapterName, checkText, clockRules, ruleText, short, suitName } from "./words.ts";
import { Sky } from "./Sky.tsx";
import { warmUp, Works } from "./Works.tsx";

type Go = (a: TtAction) => Promise<boolean>;
const mod = (n: number) => ((n % 6) + 6) % 6;
/** 盘子多大：两边要放得下一摞牌，上下也是 */
function useBoard() {
  const ref = useRef<HTMLDivElement>(null), [d, set] = useState(0), [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => { const el = ref.current!; let mid = 0, size = 0; const fit = () => { const w = el.clientWidth, h = el.clientHeight, r = el.getBoundingClientRect(), y = r.top + r.height / 2;
    // 下面的操作台变高变矮时，钟滑过去，不要跳
const next = w && h ? Math.floor(Math.max(76, Math.min((w - 12) / 1.5, (h - 26) / 1.68, 520))) : 0;
    if (mid && (Math.abs(y - mid) > 3 || next !== size) && next && !calm()) el.firstElementChild?.animate([{ transform: `translateY(${mid - y}px) scale(${size / next})` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.3,.8,.3,1)" }); mid = y; if (next) { set(size = next); setBox({ w, h }); } };
 fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect(); }, []);
  return { ref, d, box };
}
/** 一摞牌里第 i 张放哪：上下两摞横着摊，两侧竖着叠 */
function spotOf(at: number, i: number, n: number, D: number) {
  const cw = D * .24, ch = cw * 1.4;
  if (at % 3 === 0) { const step = Math.min(cw * .7, n > 1 ? (D * 1.2 - cw) / (n - 1) : 0); return { x: (i - (n - 1) / 2) * step, y: (at ? 1 : -1) * (D / 2 + ch / 2 + 6) }; }
  const side = at < 3 ? 1 : -1, low = at === 2 || at === 4, step = Math.min(ch * .32, n > 1 ? (D * .53 - ch) / (n - 1) : 0); return { x: side * (D / 2 + cw / 2 + 5), y: (low ? 1 : -1) * D * .275 + (i - (n - 1) / 2) * step };
}
/** 揭晓时把正在数的这一摞摊开来算 */
function Tally({ n, list, sum, diff }: { n: number; list: View["placed"]; sum: number; diff: boolean }) {
  return <div className="tt-hold" aria-hidden="true">{n > 0 && <>{list.map((p, i) => <span key={p.n} style={{ "--i": i } as CSSProperties}>{i > 0 && <i>{diff ? "差" : "+"}</i>}<Card suit={p.suit} v={p.v} up/></span>)}<b>= <Num to={sum} ms={380}/></b></>}</div>;
}
const sortHand = (h: CardId[], keep: boolean) => keep ? h : [...h].sort((a, b) => suitOf(a) === suitOf(b) ? rankOf(a) - rankOf(b) : suitOf(a) === "S" ? -1 : 1);

function Clock({ wait, late }: { wait: NonNullable<TtSnapshot["wait"]>; late: string }) {
  const n = useSeconds(wait.seconds, late); return <span className="tt-time" data-low={n <= 15 || undefined} aria-label={`还剩 ${n} 秒`}><i style={{ transform: `scaleX(${Math.min(1, n / wait.total)})` }}/><b>{n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : n}</b></span>;
}
/** 刚放下的牌从谁那里飞过来 */
function useFlights(v: View, me: number, D: number, root: React.RefObject<HTMLElement | null>, ghost: React.RefObject<DOMRect | null>) {
  const seen = useRef(v.seq), match = useRef("");
  useLayoutEffect(() => {
    const key = v.clock + v.events[0]?.n, fresh = v.events.filter(e => e.n > seen.current); if (v.seq < seen.current) seen.current = v.seq; if (match.current !== key) { match.current = key; } seen.current = v.seq; const el = root.current; if (!el || !D || !fresh.length) return;
    for (const e of fresh) {
      if (e.t === "play") {
        const n = el.querySelector<HTMLElement>(`[data-n="${e.play}"]`), from = e.drop === me && ghost.current || e.seat === me && ghost.current || el.querySelector(`[data-seat="${e.seat}"]`)?.getBoundingClientRect(); ghost.current = null; if (!n) continue; if (calm()) { cue("drop"); continue; }
        const to = n.getBoundingClientRect(), dx = from ? from.left + from.width / 2 - to.left - to.width / 2 : 0, dy = from ? from.top + from.height / 2 - to.top - to.height / 2 : -60, near = Math.hypot(dx, dy) < 24, ms = near ? 240 : 430;
        n.animate(near ? [{ transform: "translateY(-10px) scale(1.12)" }, { transform: "scale(.97)", offset: .7 }, { transform: "none" }] : [{ transform: `translate(${dx}px,${dy}px) scale(.6) rotate(-12deg)`, opacity: .4 }, { transform: `translate(${dx * .25}px,${dy * .25 - 22}px) scale(1.14) rotate(4deg)`, opacity: 1, offset: .6 }, { transform: "translateY(2px) scale(.98)", offset: .9 }, { transform: "none" }], { duration: ms, easing: "cubic-bezier(.3,.6,.3,1)" }); cue("deal"); cue("drop", ms * .8);
        el.querySelector(".tt-dial")?.animate([{ transform: "none" }, { transform: "translateY(2px)" }, { transform: "none" }], { duration: 160, delay: ms * .85 });
      }
      if (e.t === "spin") cue("spin", 420); if (e.t === "bird") cue("bird", 460); if (e.t === "deal") cue("look"); if (e.t === "look" && e.seat === me) cue("look");
      if (e.t === "draw" || e.t === "reserve") cue("deal", 500); if (e.t === "give") cue("deal");
    }
  }, [v.seq, D]);
}
const lastBird = (l: Ev[]) => { const e = l.findLast(x => x.t === "bird"); return e && e.t === "bird" ? e.d : 0; };

export function Table({ snap, me, go, busy, host, party }: { snap: TtSnapshot; me: number; go: Go; busy: boolean; host: boolean; party: boolean }) {
  const v = snap.view!, c = CLOCK[v.clock], root = useRef<HTMLElement>(null), { ref: stage, d: D, box } = useBoard(), ghost = useRef<DOMRect | null>(null), { rv, end, played } = useReveal(snap);
  const [card, setCard] = useState<CardId | null>(null), [at, setAt] = useState<number | null>(null), [ask, setAsk] = useState<{ title: string; text: string; yes: string; ok: () => void } | null>(null), [sheet, setSheet] = useState<"rules" | "talk" | "levels" | null>(null), [cards, setCards] = useState(false), [drag, setDrag] = useState<{ card: CardId; x: number; y: number } | null>(null), [text, setText] = useState(""), grab = useRef<{ card: CardId; x: number; y: number; on: boolean } | null>(null), board = useRef<HTMLDivElement>(null), dropped = useRef(0);
  const seated = me >= 0, over = v.step === "over", talk = v.step === "talk", mayTalk = talk && seated && !v.looked[me], mine = v.wait.includes(me), drop = !!v.held && v.held.to === me, playing = v.step === "place" && mine && !v.held, giving = has(v, "pass"), name = (i: number) => i === me ? "你" : short(snap.players[i]?.name ?? "");
  const birdDir = lastBird(v.events), hand = useMemo(() => v.hand ? sortHand(v.hand, c.pick === "left") : null, [v.hand, c]);
  const upAt = useMemo(() => new Set(v.events.flatMap(e => e.t === "play" && e.v !== undefined ? [e.play] : [])), [v.seq]), piles = [0, 1, 2, 3, 4, 5].map(i => v.placed.filter(p => p.at === i)), r = v.result, first = r ? r.from ?? r.start : v.pointer, shown = (i: number) => over && rv.k > mod(i - first), no = (i: number) => dialAt(i, v.rot) + 1;
  // 牌收走以后，打开的钟可以长到桌面放得下的大小
  const grow = D ? Math.max(1, Math.min(1.45, (box.w / 2 - 8) / (D / 2.16 * 1.35), (box.h / 2 - 20) / (D / 2.16 * 1.27))) : 1; useEffect(() => { const t = setTimeout(() => warmUp(c.ch), 1200); return () => clearTimeout(t); }, [c.ch]);
  useFlights(v, me, D, root, ghost);
  // 换了一步就收起选到一半的牌；轮到自己响一声
  useEffect(() => { setCard(null); setAt(null); setDrag(null); grab.current = null; if (v.step === "place" && mine) cue("mine", 500); }, [v.placed.length, v.step, v.held?.to, snap.match]);
  useEffect(() => { setCards(false); setSheet(null); setAsk(null); }, [snap.match]);
  useEffect(() => { if (sheet === "talk" && !mayTalk && !over) setSheet(null); }, [mayTalk, over]);
  const chatSeen = useRef(snap.chat.at(-1)?.id ?? 0); useEffect(() => { const l = snap.chat.at(-1); if (l && l.id > chatSeen.current) { chatSeen.current = l.id; if (l.seat !== me) cue("say"); } }, [snap.chat]);

  const act = async (a: TtAction) => { const rect = board.current?.querySelector(".tt-ghost")?.getBoundingClientRect(); ghost.current = rect ?? null; const ok = await go(a); if (!ok) ghost.current = null; return ok; };
  const choose = (x: CardId) => { if (!playing) { rejectFeedback(talk ? "大家都看过牌才开始放" : v.held ? "等那张牌放好" : "还没轮到你"); return; } const why = whyNotCard(v, v.hand!, x); if (why) { cue("bad"); rejectFeedback(why); return; } cue("pick"); setCard(card === x ? null : x); if (card === x) setAt(null); };
  const aim = (i: number) => {
    if (talk) { cue("tap"); setAt(at === i ? null : i); return; }
    if (over) return; if (card && playing && !giving || drop) { const why = whyNotAt(v, i); if (why) { cue("bad"); rejectFeedback(why); return; } cue("tap"); setAt(i); } else { cue("tap"); setAt(at === i ? null : i); }
  };
  const put = (up: boolean) => {
    if (busy) return; const send = () => { setAsk(null); void act(drop ? { type: "DROP", at: at! } : giving ? { type: "GIVE", card: card!, up } : { type: "PLAY", card: card!, at: at!, up }); };
    const why = at !== null && !giving ? doomed(v, card, at) : drop && at !== null ? doomed(v, v.held!.card ?? null, at, v.held!.suit) : []; if (why.length) { cue("no"); setAsk({ title: "这样放，这关就过不了了", text: why.join("。") + "。", yes: "还是要放", ok: send }); return; } send();
  };
  // 拖牌：手指离开牌 8 像素才算拖，不挡点按
  const near = (x: number, y: number) => { const b = board.current?.getBoundingClientRect(); if (!b) return null; const dx = x - b.left, dy = y - b.top, l = Math.hypot(dx, dy); return l < D * .16 || l > D * 1.08 ? null : mod(Math.round(Math.atan2(dx, -dy) / (Math.PI / 3))); };
  const down = (e: PE<HTMLElement>, x: CardId) => { if (!playing || giving || whyNotCard(v, v.hand!, x)) return; grab.current = { card: x, x: e.clientX, y: e.clientY, on: false }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 指针已经松开 */ } };
  const move = (e: PE<HTMLElement>) => { const g = grab.current; if (!g) return; if (!g.on) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return; g.on = true; cue("pick"); setCard(g.card); } setDrag({ card: g.card, x: e.clientX, y: e.clientY }); const i = near(e.clientX, e.clientY), ok = i !== null && !whyNotAt(v, i) ? i : null; if (ok !== at) { if (ok !== null) cue("tick"); setAt(ok); } };
  const up = (e: PE<HTMLElement>) => { const g = grab.current; grab.current = null; setDrag(null); if (!g?.on) return; dropped.current = e.timeStamp; const i = near(e.clientX, e.clientY); if (i === null) { setCard(null); setAt(null); return; } const why = whyNotAt(v, i); if (why) { cue("bad"); rejectFeedback(why); setAt(null); return; } cue("tap"); setAt(i); };

  const bad = r && !r.pass ? r.checks.filter(x => !x.ok).flatMap(x => x.at).filter(shown) : [], good = r ? [0, 1, 2, 3, 4, 5].filter(i => shown(i) && !bad.includes(i)) : [], stopAt = r && !r.pass ? r.checks.filter(x => !x.ok).flatMap(x => x.at).sort((a, b) => mod(a - r.start) - mod(b - r.start))[0] ?? -1 : -1, openNow = rv.works === "open" && !cards;
  const usable = v.eyes - v.used, noUp = whyNotUp({ ...v, held: null, placed: v.placed.map(p => ({ up: upAt.has(p.n) })) }), pointer = over ? rv.moved ? r!.start : first : v.pointer;
  const cw = D * .24, abs = (p: { x: number; y: number }): CSSProperties => ({ left: p.x - cw / 2, top: p.y - cw * .7, "--w": cw + "px" }) as CSSProperties;
  const ghostCard = at !== null && (card && playing && !giving || drop) ? { p: spotOf(at, piles[at].length, piles[at].length + 1, D), suit: drop ? v.held!.suit : suitOf(card!), v: drop ? v.held!.v : rankOf(card!) } : null;

  return <section className="tt-table" data-step={v.step} data-open={openNow || undefined} ref={root}>
    <Sky hours={v.placed.length} beat={over ? rv.sweep : 0} mood={!over ? "night" : rv.done ? r!.pass ? "dawn" : "stuck" : rv.works === "open" ? "wind" : "night"} still={rv.still}/>
    <div className="tt-play">
      <ul className="tt-others">{snap.players.map((p, i) => i === me ? null : <li key={p.id} data-seat={i} data-on={!over && v.wait.includes(i) || undefined} data-off={!p.online || undefined} style={seatHue(i)}><i className="tt-dot">{short(p.name).slice(0, 1)}</i><span><b>{short(p.name)}</b><small>{!p.online ? p.auto ? "代打" : "掉线" : talk ? v.looked[i] ? "看过牌" : "没看牌" : over ? "" : v.held?.to === i ? "在放牌" : v.turn === i ? "在想" : v.turn === null ? "可先放" : ""}</small></span>
        <span className="tt-backs" role="img" aria-label={`${v.backs[i].filter(x => x === "S").length} 张日牌，${v.backs[i].filter(x => x === "M").length} 张月牌`}>{v.backs[i].map((s, k) => <Pic key={k} n={s === "S" ? "card-sun-back" : "card-moon-back"}/>)}{v.spare[i].length > 0 && <em>＋{v.spare[i].length}</em>}</span></li>)}</ul>
      <button type="button" className="tt-chips" onClick={() => { cue("deal"); setSheet("rules"); }} aria-label="看这一关的规则">{clockRules(v.clock, v.tokens).map((x, i) => <span key={i} data-token={x.token || undefined}>{x.short}</span>)}<i>详细</i></button>
      <div className="tt-stage" ref={stage}><div className="tt-board" ref={board} style={{ "--D": D + "px", "--u": D / 2.16 + "px" } as CSSProperties}>
        {D > 0 && <>
          {!(rv.works && !cards) && <Dial clock={v.clock} rot={v.rot} pointer={pointer} sweep={rv.sweep} bird={v.bird} birdDir={birdDir} night={has(v, "bird") ? v.night : null} block={over ? null : v.block} bad={bad} good={good} dim={false}/>}
          {rv.works && !cards && <Works key={rv.works + rv.still} grow={grow} art={c.ch} mode={rv.works} still={rv.still} start={r!.start} stop={stopAt} rot={v.rot} onDone={played}/>}
          <div className="tt-piles" data-away={openNow || undefined}>{piles.map((list, i) => { const n = list.length + (ghostCard && at === i ? 1 : 0), goal = v.plan[dialAt(i, v.rot)], s = shown(i), spot = spotOf(i, 0, 1, D), off = !over && !!whyNotAt(v, i), sum = r?.values[i];
            return <div key={i} className="tt-pile" data-at={i} style={{ "--ax": Math.sin(i * Math.PI / 3), "--ay": -Math.cos(i * Math.PI / 3) } as CSSProperties}>
              {!n && !over && <span className="tt-slot" data-off={off || undefined} data-hot={!off && (playing && !!card && !giving || drop) || undefined} style={abs(spot)}/>}
              {list.map((p, k) => <span key={p.n} data-n={p.n} className="tt-laid" style={{ ...abs(spotOf(i, k, n, D)), zIndex: k + 1 }}><Card suit={p.suit} v={over && !s && !upAt.has(p.n) && p.by !== me ? null : p.v} up={upAt.has(p.n) || s} mine={p.by === me} by={p.by} label={`${name(p.by)}放的${suitName(p.suit)}牌${p.v !== null && (upAt.has(p.n) || s || p.by === me) ? p.v : ""}`}/></span>)}
              {ghostCard && at === i && <span className="tt-laid tt-ghost" style={{ ...abs(ghostCard.p), zIndex: 20 }}><Card suit={ghostCard.suit} v={ghostCard.v} up={ghostCard.v !== null}/></span>}
              {over && s && sum !== undefined ? <span className="tt-tag sum" data-bad={bad.includes(i) || undefined}><Num to={sum}/></span> : goal !== null && !over ? <span className="tt-tag" style={talk ? { left: spot.x, top: spot.y } : undefined}>{goal}</span> : null}</div>; })}</div>
          {!over && [0, 1, 2, 3, 4, 5].map(i => <button type="button" key={i} className="tt-wedge" data-at={i} data-on={at === i || undefined} aria-label={`${no(i)} 号时段`} style={{ clipPath: `polygon(50% 50%, ${[-30, -15, 0, 15, 30].map(a => { const t = (i * 60 + a) * Math.PI / 180; return `${50 + 58 * Math.sin(t)}% ${50 - 58 * Math.cos(t)}%`; }).join(", ")})` }} onClick={() => aim(i)}/>)}
          {at !== null && !over && <i className="tt-ring" style={{ transform: `rotate(${at * 60}deg)` }}/>}
          {openNow && <div className="tt-ribbon" data-still={rv.still || undefined} style={{ "--half": box.h / 2 + "px" } as CSSProperties}><b>解开了</b><small>{chapterName(c.ch)}　{chapterOf(v.clock).name}　{v.clock.replace("M", "幻")}</small></div>}
        </>}</div>{over && !rv.done && <button type="button" className="tt-btn quiet tt-skip" onClick={end}>跳过</button>}</div>
    </div>
    {over ? After() : <div className="tt-dock">
      {Status()}
      {talk ? Talk() : Focus()}
      {seated && <div className="tt-hand-row" data-n={hand?.length ?? v.backs[me].length}><ul className="tt-hand-list" data-seat={me} data-live={playing || undefined}>{hand ? hand.map(x => { const why = playing ? whyNotCard(v, v.hand!, x) : null; return <li key={x} data-on={card === x || undefined} data-off={!!why || undefined} data-drag={drag?.card === x || undefined}><button type="button" data-card={x} aria-pressed={card === x} aria-label={`${suitName(suitOf(x))}牌 ${rankOf(x)}`} onPointerDown={e => down(e, x)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { grab.current = null; setDrag(null); setAt(null); }} onClick={e => { /* 拖完松手，浏览器还会补一下点击，别当成取消 */ if (e.timeStamp - dropped.current > 300) choose(x); }}><Card suit={suitOf(x)} v={rankOf(x)} up/></button></li>; }) : v.backs[me].map((s, i) => <li key={i} style={{ "--i": i } as CSSProperties}><Card suit={s} v={null} up={false}/></li>)}
        {v.mySpare.map((s, i) => <li key={"s" + i} className="later"><Card suit={s} v={null} up={false}/></li>)}{v.held?.by === me && v.held.v !== null && <li className="later"><Card suit={v.held.suit} v={v.held.v} up/></li>}</ul></div>}
      {Buttons()}</div>}
    {drag && <span className="tt-drag" style={{ left: drag.x, top: drag.y, "--w": Math.max(56, cw) + "px" } as CSSProperties}><Card suit={suitOf(drag.card)} v={rankOf(drag.card)} up/></span>}
    {ask && <Confirm title={ask.title} text={ask.text} yes={ask.yes} no={() => setAsk(null)} ok={ask.ok}/>}
    {sheet === "rules" && <Sheet title={`${v.clock.replace("M", "幻")}　${chapterOf(v.clock).name}`} close={() => setSheet(null)}><ul className="tt-rulelist">{clockRules(v.clock, v.tokens).map((x, i) => <li key={i}><b>{x.short}</b><span>{x.text}</span></li>)}{c.rules.map((rs, d) => rs.length > 0 && <li key={"d" + d}><b>{d + 1} 号时段</b><span>{rs.map(x => ruleText(x, c)).join("；")}。</span></li>)}</ul></Sheet>}
    {sheet === "levels" && <Sheet title="选一面钟" close={() => setSheet(null)}><SaveNote code={snap.saveCode}/><Levels book={snap.book} free={snap.settings.free} now={v.clock} off={busy} pick={id => { setSheet(null); void go({ type: "SETTINGS", settings: { clock: id } }); }}/></Sheet>}
    {sheet === "talk" && <Sheet title="商量一下" close={() => setSheet(null)}><ul className="tt-chat">{snap.chat.map(l => <li key={l.id} data-me={l.seat === me || undefined} style={seatHue(l.seat)}><b>{name(l.seat)}</b><span>{l.text}</span></li>)}{!snap.chat.length && <li className="none">还没有人说话。看过牌的人就不能再说了，要商量趁现在。</li>}</ul>
      <div className="tt-phrases">{PHRASES.map(p => <button type="button" key={p} disabled={busy} onClick={() => { cue("say"); void go({ type: "SAY", text: p }); }}>{p}</button>)}</div>
      <form className="tt-say" onSubmit={e => { e.preventDefault(); const t = text.trim(); if (t) void go({ type: "SAY", text: t }).then(ok => { if (ok) { cue("say"); setText(""); } }); }}><input value={text} maxLength={60} placeholder="说点什么" aria-label="说点什么" onChange={e => setText(e.target.value)}/><button className="tt-btn main" disabled={busy || !text.trim()}>发送</button></form></Sheet>}
  </section>;

  function Status() {
    const w = snap.wait, who = w && w.seat >= 0 ? name(w.seat) : "", need = v.looked.filter(x => !x).length;
    const t = !w ? "" : w.kind === "offline" ? `${who}掉线了，等一会儿由电脑代打` : talk ? mayTalk ? "先商量，看了牌就不能再说话" : !seated ? "他们在商量" : `你看过牌了，等 ${need} 个人看牌` : w.kind === "first" ? card ? "放到哪个时段？" : "谁都可以先放第一张" : w.kind === "drop" ? drop ? `${name(v.held!.by)}交给你一张${suitName(v.held!.suit)}牌，放到哪？` : `等${who}放牌` : mine ? giving ? "挑一张牌，交给左手边的人" : card ? at === null ? "放到哪个时段？" : `放到 ${no(at)} 号` : "轮到你了，挑一张牌" : `${who}在想`;
    return <div className="tt-status" data-mine={mine && !talk || undefined}><p role="status">{t}</p>{w && <Clock wait={w} late={w.kind + w.seat + v.placed.length + v.step + snap.match + (v.held ? "h" : "")}/>}</div>;
  }
  /** 放牌时点一个时段：看看那里有什么 */
  function Focus() {
    if (at === null) return <p className="tt-info">{v.eyes ? `全队还能明放 ${usable} 张` : "这一关全部暗放"}{v.bonus ? `（没过关，多给了 ${v.bonus} 次）` : ""}　已放 {v.placed.length} 张</p>;
    const d = dialAt(at, v.rot), rs = c.rules[d], goal = v.plan[d], list = piles[at], left = v.bird !== null && (() => { const s = c.bird ? rs.reduce((a, x) => a + (x.k === "bird" ? x.d : 0), 0) + (v.bird === at ? 1 : 0) : v.bird === at ? 2 : 0; return s ? birdPath(v.bird, s, v.pointer) : null; })();
    return <p className="tt-info">{rs.length ? rs.map(x => ruleText(x, c)).join("；") : `${d + 1} 号时段没有特别的要求`}{goal !== null && `。目标 ${goal}`}{list.length > 0 && `。已有 ${list.map(p => `${name(p.by)}的${suitName(p.suit)}${p.v !== null && (p.up || p.by === me) ? p.v : "牌"}`).join("、")}`}{left && left.cross ? "。沙影雀会越过指针" : ""}</p>;
  }
  function Talk() {
    const d = at === null ? null : dialAt(at, v.rot), goal = d === null ? null : v.plan[d], said = snap.chat.slice(-2), set = (n: number | null) => { cue("tick"); void go({ type: "PLAN", at: d!, v: n }); };
    return <><div className="tt-plan">{d === null ? <p className="tt-info">{mayTalk ? "点一个时段，商量那里大概放到多少" : "大家定的目标写在表盘边上"}</p> : <><p className="tt-info"><b>{d + 1} 号</b>　{c.rules[d].length ? c.rules[d].map(x => ruleText(x, c)).join("；") : "没有特别的要求"}</p>{mayTalk && <div className="tt-step"><button type="button" aria-label="目标减一" disabled={busy || !goal} onClick={() => set(Math.max(0, (goal ?? 1) - 1))}>−</button><b>{goal ?? "—"}</b><button type="button" aria-label="目标加一" disabled={busy || goal === 40} onClick={() => set(Math.min(40, goal === null ? (aimOf(v.clock, v.pointer)?.[d] ?? 10) : goal + 1))}>＋</button>{!c.printed && v.pointer !== at && <button type="button" className="wide" disabled={busy} onClick={() => { cue("spin"); void go({ type: "POINT", at: at! }); }}>指针指这里</button>}{has(v, "axis") && v.block !== at && v.block !== mod(at! + 3) && <button type="button" className="wide" disabled={busy} onClick={() => { cue("spin"); void go({ type: "AXIS", at: at! }); }}>封这一对</button>}</div>}</>}</div>
      <button type="button" className="tt-talk" disabled={!mayTalk && !snap.chat.length} onClick={() => { cue("deal"); setSheet("talk"); }}>{said.length ? said.map(l => <span key={l.id} style={seatHue(l.seat)}><b>{name(l.seat)}</b>{l.text}</span>) : <span className="none">{mayTalk ? "说说怎么放，点这里说话" : "还没有人说话"}</span>}</button></>;
  }
  function Buttons() {
    if (!seated) return null;
    if (talk) return mayTalk ? <div className="tt-two"><button type="button" className="tt-btn" data-testid="tt-aims" disabled={busy} onClick={() => { cue("tick"); void go({ type: "AIMS" }); }}>填参考目标</button><button type="button" className="tt-btn main" data-testid="tt-look" disabled={busy} onClick={() => setAsk({ title: "现在看牌？", text: `看了自己的牌，就不能再说话，也不能改目标，直到这一关结束。${v.plan.some(x => x !== null) ? "" : "现在还没有定目标。"}`, yes: "看牌", ok: () => { setAsk(null); void go({ type: "LOOK" }); } })}>看牌</button></div> : <div className="tt-two"><p className="tt-wait">等大家看完牌就开始放</p></div>;
    if (drop) return <div className="tt-two"><button type="button" className="tt-btn main" data-testid="tt-down" disabled={busy || at === null} onClick={() => put(false)}>{at === null ? "先点一个时段" : `放到 ${no(at)} 号时段`}</button></div>;
    if (!playing) return <div className="tt-two"><p className="tt-wait">{v.hand?.length ? "放牌的时候不能说话，也不能暗示" : "你的牌都放完了"}</p></div>;
    const ready = !!card && (giving || at !== null), to = giving ? `交给${name((me + 1) % v.n)}` : at !== null ? `放到 ${no(at)} 号` : "";
    return <div className="tt-two"><button type="button" className="tt-btn" data-testid="tt-up" disabled={busy || !ready || !!noUp} onClick={() => put(true)}>{noUp ? <small>{noUp}</small> : <>明着{ready ? to : "放"}<small>还能明放 {usable} 张</small></>}</button><button type="button" className="tt-btn main" data-testid="tt-down" disabled={busy || !ready} onClick={() => put(false)}>{!card ? "先挑一张牌" : ready ? <>暗着{to}<small>点数只有你知道</small></> : "再点一个时段"}</button></div>;
  }
  /** 揭晓以后：为什么过、为什么没过，接下来做什么 */
  function After() {
    const res = r!, list = [...res.checks].sort((a, b) => Number(a.ok) - Number(b.ok)), next = nextClock(v.clock), lead = host || !snap.players.find(p => p.host)?.online, seq = [0, 1, 2, 3, 4, 5].map(i => mod(res.start + i));
    const say = rv.done ? res.pass ? v.bonus ? "解开了，没白等" : "解开了" : res.early ? "没放完就断了" : "还没解开" : rv.works === "open" ? "对上了" : rv.works === "jam" ? "卡住了" : !rv.k ? "都放好了，翻开看看" : res.from !== undefined && rv.moved && rv.sweep === 6 ? "换个起点，数得通了" : `数到 ${dialAt(mod(first + rv.k - 1), res.rot) + 1} 号时段`;
    return <div className="tt-dock tt-after" data-pass={rv.done && res.pass || undefined} data-fail={rv.done && !res.pass || undefined} data-testid={rv.done ? "tt-after" : undefined}><h2 role="status" key={rv.done ? "end" : "go"}>{say}{rv.done && !res.pass && <small>{v.bonus < 3 ? "再试一次，能多明放 1 张" : "多给的明放到顶了"}</small>}</h2>
      <ol className="tt-chain" aria-label="从指针数过去">{(rv.moved ? seq : seq.map((_, i) => mod(first + i))).map((i, k) => { const on = shown(i); return <li key={k} data-bad={bad.includes(i) || undefined}><small>{dialAt(i, res.rot) + 1} 号</small><b>{on ? <Num to={res.values[i]} ms={300}/> : "·"}</b>{k < 5 && <i aria-hidden="true"/>}</li>; })}</ol>
      {(rv.done || rv.works === "open") && <ul className="tt-checks">{list.map((x, i) => <li key={i} data-ok={x.ok || undefined} style={{ "--i": i } as CSSProperties}>{checkText(x, v.clock, res)}</li>)}</ul>}
      {!rv.done ? rv.works !== "open" && <Tally key={rv.k} n={rv.k} list={rv.k ? piles[mod(first + rv.k - 1)] : []} sum={rv.k ? res.values[mod(first + rv.k - 1)] : 0} diff={!!c.diff}/> : <>
      {snap.closed ? <p className="tt-tip" role="status">这一桌结束了，回到派对里就能继续。</p> : lead ? <div className="tt-next">{!res.pass ? <button type="button" className="tt-btn main" data-testid="tt-retry" disabled={busy} onClick={() => void go({ type: "RETRY" })}>再试一次</button> : next ? <button type="button" className="tt-btn main" data-testid="tt-next" disabled={busy} onClick={() => void go({ type: "NEXT" })}>打下一关 {next.replace("M", "幻")}</button> : <button type="button" className="tt-btn main" onClick={() => setSheet("levels")}>选下一面钟</button>}
        <div className="tt-row">{res.pass && <button type="button" className="tt-btn" onClick={() => { cue("flip"); setCards(!cards); }}>{cards ? "看钟" : "看牌"}</button>}<button type="button" className="tt-btn" disabled={busy} onClick={() => setSheet("levels")}>选关</button>{res.pass ? <button type="button" className="tt-btn" disabled={busy} onClick={() => void go({ type: "RETRY" })}>再打一次</button> : next && <button type="button" className="tt-btn" disabled={busy} onClick={() => void go({ type: "NEXT" })}>先去下一关</button>}
          {party ? <button type="button" className="tt-btn" data-testid="tt-finish" disabled={busy} onClick={() => setAsk({ title: "结束这一桌？", text: "大家会拿到这一桌的派对分，然后回到派对。过关进度会留着，下次接着打。", yes: "结束", ok: () => { setAsk(null); void go({ type: "FINISH" }); } })}>结束这一桌</button> : <button type="button" className="tt-btn" data-testid="tt-lobby" disabled={busy} onClick={() => void go({ type: "LOBBY" })}>回准备页</button>}</div></div>
        : <><p className="tt-tip" role="status">等房主决定再试一次还是下一关</p>{res.pass && <button type="button" className="tt-btn" onClick={() => { cue("flip"); setCards(!cards); }}>{cards ? "看钟" : "看牌"}</button>}</>}</>}</div>;
  }
}
