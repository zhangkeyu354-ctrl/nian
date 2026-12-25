import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ANIMAL_NAME, ANIMALS, cardId, cardName, face, HAT_NAME, HATS, SAY_MAX, taken, VERSUS_POINTS, type View } from "../../../../packages/petiquette/src/engine.ts";
import { reasons } from "../../../../packages/petiquette/src/pattern.ts";
import type { PqAction, PqSnapshot } from "../../../../packages/petiquette/src/protocol.ts";
import { Card, Face, short, src } from "./Card.tsx";
import { calm, Sheet, useBox, useClock } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { groupsOf, useStage } from "./show.ts";

type Pick = { a: number | null; h: number | null; num: number | null };
const NONE: Pick = { a: null, h: null, num: null };
type Go = (a: PqAction) => Promise<boolean>;

/** 从一处飞到另一处的一张牌背 */
function fly(root: HTMLElement | null, from: Element | null | undefined, to: Element | null | undefined) {
  const layer = root?.querySelector(".pq-layer"); if (!layer || !from || !to || calm()) return; const o = layer.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), n = document.createElement("span"); if (!a.width || !b.width) return;
  n.className = "pq-fly"; Object.assign(n.style, { left: a.left - o.left + "px", top: a.top - o.top + "px", width: a.width + "px", height: a.height + "px" }); layer.append(n); const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2, k = b.width / a.width;
  n.animate([{ transform: "rotateY(90deg)" }, { transform: "rotateY(0) scale(1.03)", offset: .28 }, { transform: `translate(${dx * .5}px,${dy * .5 - 26}px) scale(${(1 + k) / 2}) rotate(-7deg)`, offset: .66 }, { transform: `translate(${dx}px,${dy}px) scale(${k})`, opacity: .9 }], { duration: 620, easing: "cubic-bezier(.35,.1,.25,1)" }).onfinish = () => n.remove();
}
const list = (xs: string[]) => xs.length > 3 ? `${xs.slice(0, 2).join("、")}等 ${xs.length} 个人` : xs.join("、");

export function Table({ snap, me, go, busy, open }: { snap: PqSnapshot; me: number; go: Go; busy: boolean; open: (x: "rules") => void }) {
  const v = snap.view!, st = useStage(snap, v), root = useRef<HTMLElement>(null), [pick, setPick] = useState<Pick>(NONE), [hang, setHang] = useState<number | null>(null), coop = v.mode === "coop", show = v.phase === "show", lead = v.lead, last = v.log.at(-1);
  const left = useClock(snap.clock, `${snap.match}:${v.round}:${v.phase}:${v.lead}`), name = (i: number) => i === me ? "你" : short(snap.players[i]?.name ?? "");
  const card = pick.a !== null && pick.h !== null && pick.num !== null ? cardId(pick.a, pick.h, pick.num) : null, clash = card !== null && taken(v.line, card);
  const mine = me >= 0 && v.phase !== "show" ? v.picks[me] : null, done = me >= 0 && v.done[me] && mine !== null, canPick = me >= 0 && !st.dealing && (v.phase === "think" && !done || v.phase === "lead" && me === lead || v.phase === "team" && me !== lead), pen = v.phase === "team" && me === v.pen, idea = me >= 0 ? v.ideas[me] : null;
  // 上一轮挂着的那一排先飞走，再发新的
  const past = v.log[v.round - 2], old = st.dealing && past ? past.line.map((c, i) => c ?? (coop ? past.picks[past.lead!] : past.picks[me] ?? null) ?? c) : null;
  // 换一轮就把选到一半的清掉
  useEffect(() => { setPick(NONE); setHang(null); }, [snap.match, v.round]);
  useEffect(() => { if (show && st.done && hang === null && last) setHang(coop ? lead : me >= 0 && last.picks[me] !== null ? me : groupsOf(v)[0]?.[0] ?? last.picks.findIndex(c => c !== null)); }, [show, st.done]);
  useEffect(() => { if (canPick && !(v.phase === "team" && !pen)) cue("mine"); else if (v.phase === "lead" && !st.dealing) cue("hush"); }, [canPick, pen, v.phase, v.round]);
  useEffect(() => { if (left !== null && left <= 5 && left > 0 && canPick && !(v.phase === "team" && !pen)) cue("dial"); }, [left]);
  const submit = async (c: number, type: "PICK" | "IDEA" = "PICK") => { const from = root.current?.querySelector(".pq-preview .pq-card"), to = root.current?.querySelector(`[data-seat="${me}"] .pq-disc`); if (await go({ type, card: c })) { cue("hang"); if (!document.hidden) navigator.vibrate?.(12); if (type === "PICK" && v.phase !== "team") fly(root.current?.closest<HTMLElement>(".pq-app") ?? null, from, to); } };
  // 时间快到了，选全了的先替他交上
  useEffect(() => { if (left === 1 && card !== null && !clash && !busy && canPick && (v.phase !== "team" || pen)) void submit(card); }, [left]);
  // 发牌时、主答的人在选时，也能先把自己的想好
  const plan = me >= 0 && !done && !show && !(v.phase === "team" && me === lead), hold = canPick ? "" : st.dealing ? "正在挂画" : v.phase === "lead" ? `等${name(lead!)}选好` : "";
  const slot = st.dealing ? null : show ? hang !== null && hang >= 0 && st.done ? (coop && hang !== lead ? last!.team : last!.picks[hang]) : null : mine ?? (card !== null && !clash ? card : null), trying = !show && mine === null && slot !== null;
  const wait = v.phase === "think" ? v.done.flatMap((d, i) => d ? [] : [i]) : show ? v.ready.flatMap((d, i) => d ? [] : [i]) : [], others = wait.filter(i => i !== me).map(name);
  const say = st.dealing ? coop ? `第 ${v.round} 轮，${name(lead!)}主答` : `第 ${v.round} 轮，对上得 ${VERSUS_POINTS[v.round - 1]} 分` : v.phase === "think" ? done ? `挂好了，等${list(others)}` : "问号这里挂哪张最合适？" : v.phase === "lead" ? me === lead ? "你先选，选好以后别给提示" : `${name(lead!)}在选，大家先看看` : v.phase === "team" ? me === lead ? "大家在猜，别说话也别使眼色" : pen ? `猜猜${name(lead!)}选了哪张，由你来交` : `猜猜${name(lead!)}选了哪张，由${name(v.pen!)}来交` : !st.done ? st.step < 1 ? "一起亮牌" : coop ? st.step < 2 ? "一样吗？" : last!.hit ? "一模一样！" : last!.team === null ? "时间到了，没交上来" : "差了一点" : st.step < 2 ? "看看谁和谁想到一起了" : last!.hit ? "对上了！" : "这一轮谁也没对上" : "点一张牌，把它挂上去看看";
  return <section className="pq-table" ref={root} data-phase={v.phase} data-dealing={st.dealing || undefined} style={{ "--n": v.n } as CSSProperties}>
    <div className="pq-wall">
      {left !== null && <b className="pq-left" data-hurry={left <= 10 || undefined} aria-label={`还剩 ${left} 秒`}>{left}</b>}
      <Rounds v={v}/>
      <div className="pq-gallery" key={`${snap.match}:${v.round}`} data-deal={st.dealing || undefined}><span className="pq-wire" aria-hidden="true"/>{old && <span className="pq-long pq-old" aria-hidden="true">{old.map((c, i) => <span key={i} style={{ "--i": i } as CSSProperties}><Card card={c} small/></span>)}</span>}<ol className="pq-long" aria-label="墙上的一排肖像">{v.line.map((c, i) => <li key={i} style={{ "--i": i } as CSSProperties} data-slot={c === null || undefined}>{c === null ? <><Card card={null} small/>{slot !== null && <span className="pq-hung" data-try={trying || undefined} key={slot}><Card card={slot} small/></span>}</> : <Card card={c} small/>}</li>)}</ol></div>
      {show ? <Reasoning v={v} card={st.done ? slot : null} who={hang === null || slot === null ? "" : name(hang)} say={say}/> : <p className="pq-say" role="status" key={say}>{say}</p>}
      {!show && <Seats snap={snap} v={v} me={me} adopt={c => { const f = face(c); cue("pick"); setPick({ a: f.a, h: f.h, num: f.num }); }} pass={pen && !busy ? i => void go({ type: "PEN", seat: i }) : undefined}/>}
    </div>
    <div className="pq-dock">
      {left !== null && snap.clock && <div className="pq-time" data-hurry={left <= 10 || undefined} aria-hidden="true"><i style={{ transform: `scaleX(${left / snap.clock.total})` }}/></div>}
      {show ? <Reveal snap={snap} v={v} me={me} st={st} hang={st.done ? hang : null} setHang={i => { cue("hang"); setHang(i); }} go={go} busy={busy} waiting={others}/>
        : plan ? <Picker hold={hold} v={v} pick={pick} set={setPick} card={card} clash={clash} busy={busy} submit={submit} pen={pen} idea={idea} ask={() => open("rules")}/>
        : <Rest v={v} me={me} card={mine} busy={busy || st.dealing} name={name} undo={() => { const f = mine === null ? null : face(mine); if (f) setPick({ a: f.a, h: f.h, num: f.num }); cue("undo"); void go({ type: "UNDO" }); }} />}
    </div>
  </section>;
}

function Rounds({ v }: { v: View }) {
  return <ol className="pq-rounds" aria-label={`第 ${v.round} 轮，共 ${v.rounds} 轮`}>{Array.from({ length: v.rounds }, (_, i) => { const r = v.log[i], now = i + 1 === v.round; return <li key={i} data-now={now || undefined} data-past={i + 1 < v.round || undefined} data-hit={r && i + 1 < v.round ? r.hit ? "1" : "0" : undefined}>{now ? <>第 <b>{i + 1}</b> 轮{v.mode === "versus" && <>，<b>{VERSUS_POINTS[i]}</b> 分</>}</> : v.mode === "versus" ? <><b>{VERSUS_POINTS[i]}</b>分</> : <b>{r && i + 1 < v.round ? r.hit ? "✓" : "✕" : i + 1}</b>}</li>; })}</ol>;
}
function Seats({ snap, v, me, adopt, pass }: { snap: PqSnapshot; v: View; me: number; adopt: (c: number) => void; pass?: (i: number) => void }) {
  const [to, setTo] = useState<number | null>(null);
  return <><ul className="pq-seats">{snap.players.map((p, i) => {
    const lead = i === v.lead, idea = v.phase === "team" ? v.ideas[i] : null, ok = v.phase === "think" ? v.done[i] : v.phase === "team" && lead, tag = p.away ? "不在" : v.mode === "coop" ? lead ? "主答" : v.phase === "team" ? i === v.pen ? "交牌" : idea === null ? "在想" : "建议" : "" : ok ? "挂好了" : "在选", tap = v.phase === "team" && me !== v.lead && i !== me && idea !== null, hand = !!pass && i !== me && !lead && !p.bot && !p.away;
    const body = <><span className="pq-disc" data-ok={ok || undefined}>{idea !== null ? <Card card={idea} small/> : ok ? <Card card={null} shown={false} small/> : <b>{Array.from(short(p.name))[0]}</b>}</span><span className="pq-who">{i === me ? "你" : short(p.name)}</span><small data-live={!ok && !p.away && tag ? "" : undefined}>{v.mode === "versus" && !p.away && <span className="pq-pts"><img src="/assets/pq/rosette.webp" alt=""/>{v.score[i]}</span>}{tag}</small></>;
    return <li key={p.id} data-seat={i} data-me={i === me || undefined} data-lead={lead || undefined} data-away={p.away || undefined}>{tap || hand ? <button type="button" aria-label={tap ? `照${short(p.name)}的建议选${cardName(idea!)}` : `把交牌的事交给${short(p.name)}`} onClick={() => tap ? adopt(idea!) : setTo(i)}>{body}</button> : <span>{body}</span>}</li>;
  })}</ul>{to !== null && pass && <Sheet title={`交给${short(snap.players[to].name)}来定？`} close={() => setTo(null)}><p>由他来交这一轮的牌，你还能继续提建议。</p><div className="pq-two"><button type="button" className="pq-btn" onClick={() => setTo(null)}>还是我来</button><button type="button" className="pq-btn main" onClick={() => { pass(to); setTo(null); }}>交给他</button></div></Sheet>}</>;
}
/** 亮牌以后，挂上去的那张和墙上五张凑成什么规律 */
function Reasoning({ v, card, who, say }: { v: View; card: number | null; who: string; say: string }) {
  const line = v.log.at(-1)!.line, found = useMemo(() => card === null ? [] : reasons(line, card, 4), [line, card]);
  if (card === null) return <p className="pq-say" role="status" key={say}>{say}</p>;
  return <div className="pq-why" key={card}><p><b>{who}</b>挂的{cardName(card)}</p>{found.length ? <ul>{found.map((t, i) => <li key={t} style={{ "--i": i } as CSSProperties}>{t}</li>)}</ul> : <p className="pq-dim">看不出明显的规律，全凭感觉</p>}</div>;
}

function Picker({ hold, v, pick, set, card, clash, busy, submit, pen, idea, ask }: { hold: string; v: View; pick: Pick; set: (f: (p: Pick) => Pick) => void; card: number | null; clash: boolean; busy: boolean; submit: (c: number, t?: "PICK" | "IDEA") => void; pen: boolean; idea: number | null; ask: () => void }) {
  const team = v.phase === "team", half = pick.a !== null, f = (n: number) => half && taken(v.line, cardId(pick.a!, pick.h!, n)), text = hold ? hold : !half ? "先选一张肖像" : pick.num === null ? "再选一个数字" : clash ? "墙上已经有这张了，换一换" : team ? pen ? "就交这张" : idea === card ? "建议已挂出" : "挂出我的建议" : "就挂这张";
  const off = !!hold || busy || card === null || clash || team && !pen && idea === card, send = () => submit(card!, team && !pen ? "IDEA" : "PICK");
  // 电脑上：方向键挑肖像，1 到 5 选数字，回车交
  const act = useRef((_: KeyboardEvent) => {}); act.current = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.("input, select, textarea") || document.querySelector(".pq-mask")) return; const n = Number(e.key), step = { ArrowLeft: [0, 2], ArrowRight: [0, 1], ArrowUp: [2, 0], ArrowDown: [1, 0] }[e.key];
    if (n >= 1 && n <= 5) { cue("dial"); set(p => ({ ...p, num: n })); } else if (step) { cue("pick"); set(p => p.a === null ? { ...p, a: 0, h: 0 } : { ...p, a: (p.a + step[0]) % 3, h: (p.h! + step[1]) % 3 }); } else if (e.key === "Enter" && !off && !(e.target as HTMLElement).closest?.(".pq-do, .pq-top, .pq-seats")) send(); else return; e.preventDefault();
  };
  useEffect(() => { const f = (e: KeyboardEvent) => act.current(e); addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  return <div className="pq-picker" data-hold={hold || undefined}>
    <div className="pq-preview"><span className="pq-frame"><span className="pq-card" data-shown="" data-pop={`${pick.a}${pick.h}`}><span className="pq-turn"><span className="pq-side front"><Face {...pick}/></span></span></span></span></div>
    <div className="pq-nine" role="group" aria-label="选肖像">{ANIMALS.flatMap((a, i) => HATS.map((h, j) => <button type="button" key={a + h} data-testid={`pq-${a}-${h}`} aria-label={HAT_NAME[h] + ANIMAL_NAME[a]} aria-pressed={pick.a === i && pick.h === j} onClick={() => { cue("pick"); set(p => ({ ...p, a: i, h: j })); }}><img src={src(i, j, true)} alt="" draggable={false}/></button>))}</div>
    <div className="pq-dial" role="group" aria-label="选数字">{[1, 2, 3, 4, 5].map(n => <button type="button" key={n} data-testid={"pq-num-" + n} aria-pressed={pick.num === n} data-used={f(n) || undefined} aria-label={f(n) ? `${n}，墙上已有` : String(n)} onClick={() => { cue("dial"); set(p => ({ ...p, num: n })); }}>{n}{f(n) && <small>墙上有</small>}</button>)}</div>
    <div className="pq-do"><button type="button" className="pq-btn quiet" onClick={ask}>怎么玩</button>{pen && <button type="button" className="pq-btn" disabled={busy || card === null || clash || idea === card} onClick={() => submit(card!, "IDEA")}>先挂给大家看</button>}<button type="button" className="pq-btn main" data-testid={hold ? "pq-wait" : "pq-submit"} disabled={off} onClick={send}>{text}</button></div>
  </div>;
}
/** 交完了、在等别人，或者在旁观 */
function Rest({ v, me, card, busy, undo, name }: { v: View; me: number; card: number | null; busy: boolean; undo: () => void; name: (i: number) => string }) {
  const lead = v.phase === "team" && me === v.lead, votes = v.phase === "team" ? v.ideas.flatMap((c, i) => c === null ? [] : [[i, c] as const]) : [];
  return <div className="pq-rest"><span className="pq-frame"><Card card={card} shown={card !== null} label={card === null ? "还没有牌" : undefined}/></span>
    <div><h2>{card !== null ? lead ? "只有你知道答案" : "你挂的是" : v.phase === "lead" ? `${name(v.lead!)}在选` : me < 0 ? "你在旁观" : "等一等"}</h2>
      <p>{lead ? votes.length ? `大家提了 ${votes.length} 条建议` : "忍住，别笑" : card !== null ? `${cardName(card)}，大家都挂好就一起亮` : v.phase === "lead" ? "先想好自己会挂哪张，待会儿一起商量" : "轮到你的时候会提醒"}</p>
      {v.phase === "think" && card !== null && <button type="button" className="pq-btn" data-testid="pq-undo" disabled={busy} onClick={undo}>拿下来改一改</button>}</div></div>;
}

const FEEL = ["就是看着顺眼", "跟着直觉走"];
function Reveal({ snap, v, me, st, hang, setHang, go, busy, waiting }: { snap: PqSnapshot; v: View; me: number; st: ReturnType<typeof useStage>; hang: number | null; setHang: (i: number) => void; go: Go; busy: boolean; waiting: string[] }) {
  const r = v.log.at(-1)!, coop = v.mode === "coop", groups = useMemo(() => groupsOf(v), [r]), [ref, box] = useBox(), [write, setWrite] = useState(false), [text, setText] = useState(""), final = st.groups + 2;
  const items = coop ? [{ seat: v.lead!, card: r.picks[v.lead!], who: `${v.lead === me ? "你" : short(snap.players[v.lead!].name)}选的` }, { seat: v.pen ?? 0, card: r.team, who: "大家猜的" }] : v.picks.map((c, i) => ({ seat: i, card: c, who: i === me ? "你" : short(snap.players[i].name) }));
  const order = !coop && st.step >= 2 ? [...groups.flat(), ...items.map((_, i) => i).filter(i => !r.gains[i])] : items.map((_, i) => i), n = items.length, tight = coop && box.h < 230, gap = tight ? 64 : Math.min(16, Math.max(9, box.w * .036)), foot = box.h > 330 ? 54 : 40;
  // 一排放几张：试一遍，挑牌最大的
  const best = useMemo(() => { let b = { cols: 1, w: 0 }; for (let cols = coop ? 2 : 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), w = Math.min((box.w - gap * (cols + 1)) / cols, ((box.h - Math.min(gap, 16) * rows) / rows - foot) / 1.553, coop ? 230 : 176); if (w > b.w + .5) b = { cols, w }; } return b; }, [box.w, box.h, n, coop]);
  const h = best.w * 1.553 + foot, rows = Math.ceil(n / best.cols), at = (k: number) => { const row = Math.floor(k / best.cols), inRow = Math.min(best.cols, n - row * best.cols), x0 = (box.w - inRow * best.w - (inRow - 1) * gap) / 2; return [x0 + (k % best.cols) * (best.w + gap), (box.h - rows * h - (rows - 1) * gap) / 2 + row * (h + gap)]; };
  const said = me >= 0 ? v.says[me] : null, my = me < 0 ? null : coop ? me === v.lead ? r.picks[me] : r.team : r.picks[me], chips = my === null ? [] : [...reasons(r.line, my, 3), ...FEEL].slice(0, 4), speak = (t: string) => { cue("say"); void go({ type: "SAY", text: t }); setWrite(false); setText(""); };
  return <div className="pq-reveal" data-done={st.done || undefined}>
    <div className="pq-answers" ref={ref}>{best.w > 0 && items.map((it, i) => { const k = order.indexOf(i), [x, y] = at(k), g = groups.findIndex(q => q.includes(i)), won = coop ? r.hit : g >= 0, lit = won && st.step >= 2 + (coop ? 0 : g), out = st.step >= 2 + (groups.length || 1) - (coop ? 1 : 0) && !won, talk = coop ? i === 0 ? v.says[v.lead!] : v.says.find((t, s) => s !== v.lead && t) ?? null : v.says[i];
      return <button type="button" key={it.seat + it.who} className="pq-answer" data-seat-answer={it.seat} disabled={!st.done || it.card === null} data-lit={lit || undefined} data-group={lit ? g : undefined} data-out={out || undefined} data-hung={hang !== null && (coop ? hang === it.seat : hang === i) || undefined} style={{ width: best.w, height: h, transform: `translate(${x}px,${y}px)`, "--k": k, "--w": best.w + "px" } as CSSProperties} onClick={() => setHang(it.seat)}>
        <span className="pq-lift">{it.card === null ? <span className="pq-card pq-blank" data-shown=""><span className="pq-side front">空着</span></span> : <Card card={it.card} shown={st.step >= 1}/>}{lit && st.step >= final && !coop && (best.w >= 105 ? <span className="pq-gain"><img src="/assets/pq/rosette.webp" alt=""/><b>+{r.gains[i]}</b></span> : <span className="pq-gain" data-small="">{Array.from({ length: r.gains[i] }, (_, x) => <img key={x} src="/assets/pq/rosette.webp" alt=""/>)}</span>)}</span>
        <span className="pq-plate" data-tall={foot > 40 || undefined} data-talk={talk ? "" : undefined} data-tight={tight || undefined}><b><span>{it.who}</span>{!coop && st.step >= final && <i className="pq-pts">{best.w >= 70 && <img src="/assets/pq/rosette.webp" alt="总分"/>}{v.score[i]}</i>}</b>{talk && <q>{talk}</q>}</span></button>; })}
      {coop && st.step >= 2 && <p className="pq-stamp" data-hit={r.hit || undefined} key={v.round} data-tight={tight || undefined} style={{ top: at(0)[1] + best.w * .7 }}>{r.hit ? "一模一样" : "没对上"}</p>}</div>
    <div className="pq-after">{st.done && me >= 0 && <><div className="pq-chips">{said ? <span>你说：{said}</span> : my !== null && <><span>你的理由</span>{chips.map(t => <button type="button" key={t} disabled={busy} onClick={() => speak(t)}>{t}</button>)}</>}{my !== null && <button type="button" disabled={busy} onClick={() => setWrite(true)}>{said ? "改一句" : "自己写"}</button>}</div>
      <button type="button" className="pq-btn main" data-testid="pq-next" disabled={busy || v.ready[me]} onClick={() => { cue("next"); void go({ type: "NEXT" }); }}>{v.ready[me] ? `等${list(waiting)}看完` : v.round >= v.rounds ? "看完了，去看结果" : `看完了，下一轮${v.mode === "versus" ? `得 ${VERSUS_POINTS[v.round]} 分` : ""}`}</button></>}</div>
    {write && <Sheet title="说说你为什么这么挂" close={() => setWrite(false)}><form className="pq-write" onSubmit={e => { e.preventDefault(); if (text.trim()) speak(text.trim()); }}><input autoFocus value={text} maxLength={SAY_MAX} aria-label="理由" placeholder={`${SAY_MAX} 个字以内`} onChange={e => setText(e.target.value)}/><button className="pq-btn main" disabled={!text.trim() || busy}>贴到牌下面</button></form></Sheet>}
  </div>;
}
