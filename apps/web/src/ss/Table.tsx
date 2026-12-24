/** 牌桌：海关大厅里旅客排队，下面是警长台和操作格。整局一屏看全。 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { SSAction, SSSnapshot } from "../../../../packages/shared/src/ss-protocol.ts";
import { WALK, walkStep } from "../../../../packages/soda-smugglers/src/show.ts";
import { useTurnAlert } from "../feel/index.ts";
import { Counter, Critter, Hands, useCast, type Mood } from "./Critter.tsx";
import { Final } from "./Final.tsx";
import { Pack } from "./Pack.tsx";
import { Spot } from "./Spot.tsx";
import { A, Caps, Case, EventStrip, Hall, Sheet } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { applyBeat, flyCaps, useDrag, useStaged, type View } from "./stage.ts";
import { eventCopy, limitOf, outcomeOf, roundDelta } from "./ui-model.ts";
import type { useSSRoom } from "./ss-net.ts";

export type Net = ReturnType<typeof useSSRoom>;
const ACTING = ["BRIBE", "INSPECT", "ARREST"];
const STEPS = [["BRIBE", "bribe", "收贿赂"], ["INSPECT", "inspect", "开一箱"], ["ARREST", "arrest", "抓人"]] as const;

function useSize() {
  const [el, ref] = useState<HTMLDivElement | null>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, [el]);
  return [ref, size] as const;
}
/** 几个人排几列，人能画到最大 */
export function lineUp(n: number, w: number, h: number) {
  let best = { cols: n, u: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const u = Math.min(w / cols / 100, h / Math.ceil(n / cols) / 144, 2.9);
    if (u > best.u + .01) best = { cols, u };
  }
  return best;
}

export function Table({ net, s, latest, party, onMenu }: { net: Net; s: SSSnapshot; latest: View; party: boolean; onMenu: () => void }) {
  const { v: base, beat, skip, live } = useStaged(latest);
  // 过关这一段是一个一个走的：每走一个，就把他的结果记上
  const [walked, setWalked] = useState(0);
  const v = useMemo(() => (beat?.kind === "walk" && walked ? applyBeat(base, { kind: "walk", actions: beat.actions.slice(0, walked) }) : base), [base, beat, walked]);
  useCast(s.players.length);
  const seat = s.players.findIndex((p) => p.id === s.mySeat), guard = seat === v.guard, me = v.players[seat];
  const [target, setTarget] = useState<number | null>(null), [box, setBox] = useState<number | null>(null), [extra, setExtra] = useState(false);
  const [eventOpen, setEventOpen] = useState(false), [intro, setIntro] = useState(latest.phase === "PACK" && !latest.players[seat]?.submitted);
  const blocked = net.pending || !net.online || !live;
  const [dock, setDock] = useState<HTMLElement | null>(null), [lineRef, size] = useSize();
  const travelers = v.players.flatMap((_, i) => (i === v.guard ? [] : [i]));
  const { cols, u } = lineUp(travelers.length, size.w, size.h);
  const acting = guard && ACTING.includes(v.phase) && v.pendingDog === null, packing = v.phase === "PACK" && !guard && !me?.submitted;
  useTurnAlert(live && !intro && (packing || acting));

  // 换轮、换阶段
  useEffect(() => { setTarget(null); setBox(null); setExtra(false); }, [v.round, v.phase]);
  const lastRound = useRef(v.round);
  useEffect(() => { if (lastRound.current !== v.round) { lastRound.current = v.round; setIntro(true); } }, [v.round]);
  useEffect(() => {
    if (!intro) return;
    cue("round");
    const t = setTimeout(() => setIntro(false), v.event ? 4200 : 2300);
    return () => clearTimeout(t);
  }, [intro, v.event]);
  const step = `${v.round}:${v.phase}`, lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    if (acting) { cue("turn"); buzz([18, 45, 18]); }
  }, [step, acting]);
  useEffect(() => { if (net.error) { cue("reject"); buzz(40); } }, [net.error]);

  // 过关：依次开箱、领瓶盖
  useEffect(() => {
    setWalked(0);
    if (beat?.kind !== "walk") return;
    const people = beat.actions.filter((a) => a.type === "RELEASE"), gap = walkStep(people.length);
    const at = (i: number) => document.querySelector(`[data-seat="${i}"] .ss-tv-caps`);
    const timers = people.map((a, k) => setTimeout(() => {
      const i = beat.actions.indexOf(a), paid = beat.actions[i - 1];
      setWalked(i + 1);
      cue("open"); cue("pop", a.bottles!.reduce((x, y) => x + y, 0));
      if (paid?.type === "ACCEPT" && paid.target === a.target) flyCaps(at(a.target!), document.querySelector(".ss-booth-caps"), paid.amount ?? 0);
      if (a.amount) { flyCaps(document.querySelector(`[data-seat="${a.target}"] .ss-tv-cases`), at(a.target!), a.amount, 260); setTimeout(() => cue("coin", a.amount), 700); }
    }, WALK.start + k * gap));
    return () => timers.forEach(clearTimeout);
  }, [beat]);

  const open = (i: number) => i !== v.guard && !v.players[i].settled;
  const spare = !v.eventUsed && ((v.phase === "BRIBE" && v.event === "night") || (v.phase === "INSPECT" && (v.event === "inspection" || v.event === "dog")) || (v.phase === "ARREST" && v.event === "impartial"));
  const budget = v.phase === "BRIBE" ? v.budget.bribe : v.phase === "INSPECT" ? v.budget.inspect : v.phase === "ARREST" ? v.budget.arrest : 0;
  const useEvent = spare && (extra || budget < 1), dog = useEvent && v.event === "dog";
  const canPick = (i: number) => acting && open(i) && (v.phase !== "INSPECT" || (useEvent && v.event === "inspection" ? v.players[i].revealed.length < v.players[i].luggage.length : !v.players[i].revealed.length));
  const chosen = target !== null && canPick(target) ? target : null;
  const actionFor = (t: number, j: number | null, ev: boolean): SSAction | null => {
    const more = ev ? { useEvent: true } : {};
    if (v.phase === "BRIBE") return { type: "ACCEPT", target: t, ...more };
    if (v.phase === "ARREST") return { type: "ARREST", target: t, ...more };
    if (v.phase !== "INSPECT") return null;
    if (ev && v.event === "dog") return { type: "INSPECT", target: t, useEvent: true };
    return j === null || v.players[t].revealed.includes(j) ? null : { type: "INSPECT", target: t, index: j, ...more };
  };
  const send = (a: SSAction) => { buzz(14); void net.act(a); };
  const pick = (i: number, j: number | null = null) => {
    if (!canPick(i) || blocked) return;
    cue("pick"); buzz(8);
    setTarget(i); setBox(j);
  };
  const drag = useDrag((what, where) => {
    const t = Number(where.dataset.drop), j = where.dataset.box === undefined ? null : Number(where.dataset.box), ev = what === "event";
    if (blocked || !canPick(t)) { cue("reject"); return; }
    const a = actionFor(t, j, ev);
    cue("drop");
    if (a) send(a); else { setExtra(ev); setTarget(t); setBox(null); }
  }, (what) => { cue("tap"); setExtra(what === "event"); });
  const action = chosen === null ? null : actionFor(chosen, box, useEvent), who = chosen === null ? "" : v.players[chosen].name;
  const word = v.phase === "BRIBE" ? `收下 ${v.players[chosen ?? 0].bribe?.bottles ?? 0} 瓶盖，放走${who}` : v.phase === "ARREST" ? `逮捕${who}` : dog ? `让犬长去查${who}` : `打开${who}的第 ${(box ?? 0) + 1} 箱`;
  const id = v.phase === "BRIBE" ? "accept" : v.phase === "ARREST" ? "arrest" : dog ? "dog" : "inspect";
  const greedy = acting && v.phase === "BRIBE" && v.event === "greedy" && !v.eventUsed && !v.history.some((a) => a.round === v.round && a.type === "ACCEPT");
  const greedySum = travelers.reduce((sum, i) => sum + Math.min(v.players[i].caps, v.players[i].bribe?.bottles ?? 0), 0);

  if (v.phase === "FINISHED") return <Final v={v} seat={seat} party={party} host={s.mySeat === s.hostId} busy={blocked} onRematch={() => send({ type: "REMATCH" })} />;

  const waiting = travelers.filter((i) => !v.players[i].submitted), names = (list: number[]) => list.length > 2 ? `${list.slice(0, 2).map((i) => v.players[i].name).join("、")}等 ${list.length} 人` : list.map((i) => v.players[i].name).join("、");
  const boss = v.players[v.guard].name;
  const say = v.phase === "PACK" ? (guard ? "旅客在偷偷装箱，等会儿看谁心虚" : me?.submitted ? `箱子锁好了，等${names(waiting)}` : "")
    : v.phase === "ROUND_END" ? `第 ${v.round} 轮收工`
    : !live && beat ? (beat.kind === "walk" ? "没被抓的都过关了，开箱！" : "\u00a0")
    : !guard ? (v.phase === "BRIBE" ? `${boss}在看贿赂，快说服 TA` : v.phase === "INSPECT" ? `${boss}要打开一只箱子` : `${boss}在想抓谁`)
    : v.phase === "BRIBE" ? (chosen === null ? "收谁的贿赂？点一位旅客" : "收了就放行，不能再查 TA")
    : v.phase === "INSPECT" ? (dog ? "点一位旅客，犬长会翻出汽水最多的箱子" : chosen !== null && box === null ? `再点${who}的一只箱子` : "想看哪只箱子？直接点")
    : chosen === null ? "觉得谁在走私？点 TA" : `合计 ${limitOf(v.event) + 1} 瓶起算走私，抓错要赔 2 瓶盖`;

  const heads = <ul className="ss-heads" aria-label="其他旅客">{travelers.filter((i) => i !== seat).map((i) => <li key={i} data-seat={i} data-testid={`ss-seat-${i}`} className={v.players[i].submitted ? "is-done" : ""}>
    <Critter seat={i} /><b>{v.players[i].name}</b><span>{v.players[i].submitted ? "锁好了" : "装箱中"}</span></li>)}</ul>;

  return <>
    <Hall mood={beat?.kind === "arrest" ? "is-alarm" : v.phase === "ROUND_END" ? "is-dawn" : ""} />
    <Top net={net} s={s} v={v} onMenu={onMenu} />
    <div className={`ss-body phase-${v.phase.toLowerCase()} ${packing ? "is-packing" : ""}`}>
      <div className="ss-room" data-testid="ss-stage">
        {v.event && <EventStrip event={v.event} onOpen={() => { cue("tap"); setEventOpen(true); }} />}
        {packing ? <Pack key={v.round} v={v} seat={seat} me={me!} blocked={blocked} pending={net.pending} heads={heads} dock={dock} onSubmit={(luggage, bribe) => { cue("lock"); send({ type: "SUBMIT", luggage, bribe }); }} />
          : <>
            <p className={`ss-say ${say.trim() ? "" : "is-blank"}`} key={say} aria-live="polite">{say}</p>
            <div className="ss-line" ref={lineRef} data-testid="ss-bribe-cards" style={{ "--u": `${u}px`, "--cols": cols } as CSSProperties}><div className={u < 1.5 ? "is-small" : ""}>
              {u > 0 && travelers.map((i) => <Traveler key={i} v={v} i={i} mine={i === seat} small={u < 1.5} on={chosen === i} dim={acting && !canPick(i)} box={chosen === i ? box : null} canBox={acting && v.phase === "INSPECT" && !dog && canPick(i)} canPick={canPick(i) && !blocked} onPick={pick} />)}
            </div></div>
          </>}
        {beat && beat.kind !== "walk" && <Spot key={beat.actions[0].type + v.history.length} beat={beat} v={v} />}
        {beat && <button type="button" className="ss-skip" data-testid="ss-skip" onClick={skip}>跳过</button>}
      </div>
      <aside className="ss-desk">
        <div className={`ss-booth ${guard ? "is-me" : ""}`} data-testid={`ss-seat-${v.guard}`} data-seat={v.guard}>
          <Critter seat={v.guard} guard mood={v.phase === "ROUND_END" && roundDelta(v, v.guard) > 0 ? "smug" : "calm"} />
          <div className="ss-booth-who"><small>缉私警长{guard && " · 你"}</small><b className="ss-name">{boss}</b></div>
          <span className="ss-booth-caps ss-tv-caps"><Caps n={v.players[v.guard].caps} />{v.phase === "ROUND_END" && <em className={roundDelta(v, v.guard) < 0 ? "is-minus" : ""}>{signed(roundDelta(v, v.guard))}</em>}</span>
          <div className="ss-tools" data-testid="ss-budget" aria-label="警长这一轮还能用几次">
            {STEPS.map(([p, k, name]) => { const now = v.phase === p, left = v.budget[k], can = acting && now && left > 0 && !blocked;
              return <button type="button" key={p} data-testid={now ? "ss-mode-normal" : undefined} disabled={!can} className={`ss-tool ${now ? "is-now" : ""} ${left < 1 ? "is-out" : ""} ${can && !useEvent ? "is-on" : ""}`} aria-label={`${name}，还有 ${left} 次`} {...drag("normal", can)}>
                <img src={`${A}action-${k}.webp`} alt="" draggable={false} /><b>{left}</b><span>{name}</span></button>; })}
            {spare && <button type="button" data-testid="ss-mode-event" disabled={!acting || blocked} className={`ss-tool is-now is-event ${acting && useEvent ? "is-on" : ""}`} aria-label={`${eventCopy[v.event!].title}，多一次机会`} {...drag("event", acting && !blocked)}>
              <span className="ss-tool-event"><img src={`${A}event-${v.event}.webp`} alt="" draggable={false} /></span><b>1</b><span>{eventCopy[v.event!].title}</span></button>}
          </div>
        </div>
        <div ref={setDock} className={`ss-dock ${acting && live ? "is-active" : ""} ${beat ? "is-wait" : ""}`}>
          {packing ? null : acting ? <>
            <button type="button" className="ss-primary" data-testid={action ? `ss-${useEvent && !dog ? "event-" : ""}${id}-${chosen}${id === "inspect" ? `-${box}` : ""}` : "ss-pick"} disabled={blocked || !action} onClick={() => action && send(action)}>
              {net.pending ? "正在确认…" : action ? word : v.phase === "BRIBE" ? "先点一位旅客" : v.phase === "ARREST" ? "先点要抓的人" : dog ? "先点一位旅客" : "先点一只箱子"}</button>
            {greedy && <button type="button" className="ss-second is-gold" data-testid="ss-greedy" disabled={blocked} onClick={() => send({ type: "GREEDY" })}>全收全放 +{greedySum}</button>}
            <button type="button" className="ss-second" data-testid="ss-advance" disabled={blocked} onClick={() => { cue("tap"); send({ type: "ADVANCE" }); }}>{v.phase === "BRIBE" ? "不收了，去开箱" : v.phase === "INSPECT" ? "不查了，去抓人" : "不抓了，全部放行"}</button>
          </> : v.phase === "ROUND_END" ? <>
            {!guard && me && <p className="ss-mine-now">这一轮你 <b className={roundDelta(v, seat) < 0 ? "is-minus" : ""}>{signed(roundDelta(v, seat))}</b> 瓶盖</p>}
            <button type="button" className="ss-primary" data-testid="ss-next-round" disabled={blocked} onClick={() => { cue("tap"); send({ type: "NEXT_ROUND" }); }}>下一轮，换{v.players[(v.guard + 1) % v.players.length].name}当警长</button>
          </> : guard ? <p className="ss-mine-now">{v.phase === "PACK" ? `${travelers.length - waiting.length}/${travelers.length} 位旅客锁好箱子了` : " "}</p>
            : me && <Peek v={v} seat={seat} />}
        </div>
      </aside>
    </div>
    {intro && <div className="ss-intro" role="dialog" aria-label="本轮职务" data-testid="ss-identity" onClick={() => setIntro(false)}>
      <div><small>第 {v.round} 轮，共 {v.totalRounds} 轮</small>
        <Counter seat={v.guard} guard mood="smug" desk />
        <h2>{guard ? "这一轮你当警长" : `${boss}当警长`}</h2>
        <p>{guard ? "收贿赂、开箱、抓走私犯" : `带的汽水越多赚得越多，合计 ${limitOf(v.event) + 1} 瓶起算走私`}</p>
        {v.event && <section><img src={`${A}event-${v.event}.webp`} alt="" /><p><b>{eventCopy[v.event].title}</b>{eventCopy[v.event].summary}</p></section>}
        <button type="button" className="ss-second" data-testid="ss-identity-close" onClick={() => setIntro(false)}>开始</button>
      </div>
    </div>}
    {eventOpen && v.event && <Sheet title={eventCopy[v.event].title} onClose={() => setEventOpen(false)} className="ss-event-sheet"><img src={`${A}event-${v.event}.webp`} alt="" /><p>{eventCopy[v.event].text}</p></Sheet>}
  </>;
}
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

function Traveler({ v, i, mine, small, on, dim, box, canBox, canPick, onPick }: { v: View; i: number; mine: boolean; small: boolean; on: boolean; dim: boolean; box: number | null; canBox: boolean; canPick: boolean; onPick: (i: number, j?: number | null) => void }) {
  const p = v.players[i], end = outcomeOf(v, i), packing = v.phase === "PACK";
  const mood: Mood = end ? (end.tone === "caught" ? "caught" : "smug") : on ? "sweat" : "calm", delta = v.phase === "ROUND_END" ? roundDelta(v, i) : null;
  return <div className={`ss-tv ${on ? "is-on" : ""} ${mine ? "is-mine" : ""} ${dim ? "is-dim" : ""} ${p.settled ? "is-gone" : ""} ${canPick ? "can-pick" : ""} ${packing && !p.submitted ? "is-packing" : ""}`} data-seat={i} data-drop={canPick ? i : undefined} data-testid={`ss-seat-${i}`}>
    <button type="button" className="ss-tv-who" data-testid={`ss-public-bribe-${i}`} disabled={!canPick} aria-pressed={on} aria-label={`${p.name}，${p.caps} 瓶盖${p.bribe && !packing ? `，贿赂 ${p.bribe.bottles} 瓶盖` : ""}`} onClick={() => onPick(i)}><Critter seat={i} mood={mood} /></button>
    <span className="ss-tv-caps"><Caps n={p.caps} />{delta !== null && <em className={delta < 0 ? "is-minus" : ""}>{signed(delta)}</em>}</span>
    {p.bribe && !packing && !p.settled && <span className="ss-bubble" aria-hidden="true"><small>给你</small><img src={`${A}cap-1.webp`} alt="" /><b>{p.bribe.bottles}</b></span>}
    <span className={`ss-tv-cases n${p.luggage.length}`}>{p.luggage.map((c, j) => { const seen = p.settled || p.revealed.includes(j);
      return <button type="button" key={j} data-testid={`ss-box-${i}-${j}`} data-drop={canBox && !seen ? i : undefined} data-box={canBox && !seen ? j : undefined} disabled={!canPick || seen} className={`ss-box ${on && box === j ? "is-on" : ""} ${canBox && !seen ? "can-box" : ""}`} aria-label={`${p.name}的第 ${j + 1} 箱${seen ? `，${c?.bottles ?? 0} 瓶` : "，没打开"}`} onClick={() => onPick(i, canBox ? j : null)}>
        <Case open={seen} bottles={c?.bottles} />{seen && <i className="ss-count">{c?.bottles ?? 0} 瓶</i>}</button>; })}</span>
    {!p.settled && !p.revealed.length && <Hands seat={i} />}
    <i className="ss-belt" />
    <b className="ss-name">{mine && <em>你</em>}<span>{p.name}</span></b>
    {packing ? <span className={`ss-lock ${p.submitted ? "is-done" : ""}`}>{p.submitted ? "锁好了" : "装箱中"}</span> : end && <span className={`ss-end is-${end.tone}`}>{small && end.tone === "gold" ? "溜走了" : end.word}</span>}
  </div>;
}

/** 旅客自己的箱子：平时合着，按住才打开，免得同桌的人看见 */
function Peek({ v, seat }: { v: View; seat: number }) {
  const [look, setLook] = useState(false), p = v.players[seat], sum = p.luggage.reduce((n, c) => n + (c?.bottles ?? 0), 0);
  if (p.settled) return <p className="ss-mine-now">{outcomeOf(v, seat)?.tone === "caught" ? "箱子被没收了，看看别人吧" : "你过关了，看看别人吧"}</p>;
  const stop = () => setLook(false);
  return <button type="button" className={`ss-peek ${look ? "is-open" : ""}`} data-testid="ss-peek" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); cue("tap"); setLook(true); }} onPointerUp={stop} onPointerCancel={stop} onBlur={stop} onContextMenu={(e) => e.preventDefault()}
    onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setLook(true); } }} onKeyUp={stop}>
    <span className="ss-peek-cases">{p.luggage.map((c, j) => <Case key={j} open={look} bottles={c?.bottles} />)}</span>
    <span>{look ? <><b>共 {sum} 瓶{sum > limitOf(v.event) ? "，走私" : "，合法"}</b><small>松手合上</small></> : <><b>按住看我的箱子</b><small>松手就合上</small></>}</span>
  </button>;
}

function Top({ net, s, v, onMenu }: { net: Net; s: SSSnapshot; v: View; onMenu: () => void }) {
  const [now, setNow] = useState(() => Date.now()), last = useRef(0);
  useEffect(() => { if (!v.deadline) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [v.deadline]);
  const left = v.deadline ? Math.min(s.seconds || 60, Math.max(0, Math.ceil((v.deadline - now - net.offset.current) / 1000))) : null;
  useEffect(() => { if (left !== null && left > 0 && left <= 10 && last.current !== left) cue("tick"); last.current = left ?? 0; }, [left]);
  return <header className="ss-top">
    <a className="ss-brand" href="/" aria-label="返回桌游大厅"><img src={`${A}logo.webp`} alt="Soda Smugglers" /></a>
    <b className="ss-round">第 {v.round}/{v.totalRounds} 轮</b>
    {left !== null && <span className={`ss-clock ${left <= 10 ? "is-urgent" : ""}`} aria-label={`剩余 ${left} 秒`} style={{ "--p": left / (s.seconds || 60) } as CSSProperties}><b>{left}</b></span>}
    <button type="button" className="ss-menu-btn" data-testid="ss-menu" aria-label="菜单" onClick={onMenu}><i /><i /><i /></button>
  </header>;
}
