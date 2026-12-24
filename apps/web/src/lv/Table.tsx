import { useReview } from "./Review.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ACTIONS, canReroll, cash, CASINOS, closed, counts, FIVE, GOLD, GRAY, MODS, NEUTRAL, NICE, pairs, places, POT, prizeText, ranked, SIGN, standing, tileAt, TILES, waiting, weigh, type Die, type State, type Tile } from "../../../../packages/las-vegas/src/engine.ts";
import type { LvAction, LvSnapshot } from "../../../../packages/las-vegas/src/protocol.ts";
import { Bill, Card, Chip, colorOf, Dice, initial, NoEntry, seatStyle } from "./art.tsx";
import { Num } from "./num.tsx";
import { Sheet, useSeconds } from "./parts.tsx";
import { makePlan, type Draft, type Plan } from "./plan.tsx";
import { cue } from "./sfx.ts";

type Go = (a: LvAction) => Promise<boolean>;
export const Tag = ({ o, name, small }: { o: number | null; name: (i: number) => string; small?: boolean }) => o === null ? null : <i className="lv-tag" data-small={small || undefined} style={{ background: colorOf(o), color: o === 3 || o === 7 || o === NEUTRAL ? "#2a2145" : "#fff6e2" }}>{o === NEUTRAL ? "中" : o === GRAY ? "灰" : initial(name(o))}</i>;

/** 门口空地上，各家的骰子一堆一堆排好，多的在前。 */
function Lot({ s, at, ghost, name, me }: { s: State; at: number; ghost: Die[]; name: (i: number) => string; me: number }) {
  const real = s.casinos[at].dice, dice = [...real, ...ghost], rep = s.phase === "rest" ? s.report.find(r => r.at === at) : undefined, r = ranked(s, at, dice), ties = rep?.ties ?? r.ties, rank = (o: number) => { const i = r.order.findIndex(x => x.o === o); return i < 0 ? 99 : i; }, list = counts(dice).sort((a, b) => b.w - a.w || rank(a.o) - rank(b.o)), pile = (o: number, l: Die[]) => <span className="lv-heap" style={{ "--k": l.length } as CSSProperties}>{l.map(d => <Dice key={d.id} d={d} f={d.f ?? at + 1}/>)}</span>;
  const box = useRef<HTMLDivElement>(null), key = list.map(x => x.o + ":" + dice.filter(d => d.o === x.o).length + ties.includes(x.o)).join();
  // 样式先按颗数估大小，折行折不好就一档一档缩到放得下。量每一堆排版后的位置，不量滚动尺寸：骰子的影子和正在播的动画会把滚动尺寸撑大，白白缩小
  useLayoutEffect(() => { const n = box.current; if (!n) return; const over = () => { const list = n.querySelectorAll<HTMLElement>(".lv-group"), own = list[0]?.offsetParent === n, x = own ? 0 : n.offsetLeft, y = own ? 0 : n.offsetTop; return [...list].some(g => g.offsetTop < y || g.offsetTop + g.offsetHeight > y + n.clientHeight - 2 || g.offsetLeft + g.offsetWidth > x + n.clientWidth + 1); };
    const fit = () => { let k = 1; n.style.setProperty("--fit", "1"); while (k > .38 && n.clientHeight && over()) n.style.setProperty("--fit", String(k -= .07)); }; fit(); const ro = new ResizeObserver(fit); ro.observe(n); return () => ro.disconnect(); }, [key]);
  if (at === 6) return <div className="lv-reels">{[1, 2, 3, 4, 5, 6].map(f => { const l = dice.filter(d => d.f === f), o = l[0]?.o; return <span key={f} data-face={f} data-full={l.length > 0 || undefined} data-ghost={ghost.some(d => d.f === f) || undefined} data-tie={o !== undefined && ties.includes(o) || undefined}>{l.length ? <>{pile(o, l)}<b>{weigh(l)}</b></> : <u>{f}</u>}</span>; })}</div>;
  return <div className="lv-lot" ref={box} data-n={list.length} style={{ "--g": list.length, "--t": list.reduce((a, x) => a + .55 + .58 * dice.filter(d => d.o === x.o).length + (dice.some(d => d.o === x.o && d.big) ? .24 : 0), 0) } as CSSProperties}>{list.map(({ o, w }) => <span className="lv-group" key={o} data-o={o} data-me={o === me || undefined} data-tie={ties.includes(o) || undefined} title={o < 0 ? undefined : name(o)}>{pile(o, dice.filter(d => d.o === o).map(d => ghost.includes(d) ? { ...d, f: at + 1 } : d))}<b data-new={ghost.some(d => d.o === o) || undefined}>{w}</b>{ties.includes(o) && <em>平</em>}</span>)}</div>;
}
/** 赌场旁边那块玩法牌：名字和现在的情况。 */
function TileBar({ s, t, name }: { s: State; t: Tile; name: (i: number) => string }) {
  const b = s.board, mini = (d: Die, f?: number) => <Dice key={d.id} d={d} f={f ?? d.f ?? 5}/>;
  const soft = (x: string) => <span data-soft>{x}</span>, now = (): ReactNode => { switch (t.id) {
    case "A1": return soft("2–4 万"); case "A2": return <>{POT[b.pot]} 万</>; case "B1": return soft("第一名用"); case "B2": return soft("最多 6 万");
    case "C1": return b.five === null ? `+${FIVE} 万` : <><Tag o={b.five} name={name} small/>到了</>; case "C2": return soft("最少罚 5 万"); case "D1": return soft("数家数");
    case "D2": return b.power === null ? soft("没人包场") : <><Tag o={b.power} name={name} small/>包场</>; case "E1": { const z = SIGN[b.sign.pos]; return z.cash || z.chips ? soft(`挪得 ${prizeText(z)}`) : soft("这次无奖"); }
    case "E2": return b.bar.length ? b.bar.map(d => mini(d)) : "空着"; case "F1": { const n = b.groups.filter(Boolean).length; return n ? `剩 ${n} 组` : "用完了"; } case "F2": return `剩 ${b.slots.reduce((x, y) => x + y, 0)} 格`;
    case "G1": return soft("两堆 10 万"); case "G2": return b.double.length ? counts(b.double).map(({ o, w }) => <span key={o} className="lv-duo">{b.double.filter(d => d.o === o).map(d => mini(d))}<u>{w}</u></span>) : soft("6 万和 3 万");
    case "H1": return <span className="lv-seats6">{b.nice.map((d, i) => d ? mini(d, i + 1) : <u key={i} title={prizeText(NICE[i])}>{i + 1}</u>)}</span>; case "H2": return b.gold ? <>{mini(b.gold, 6)}{GOLD} 万座</> : `金座 ${GOLD} 万`;
  } };
  return <span className="lv-tile" data-tile={t.id}><b>{TILES[t.id].name}</b><span>{now()}</span></span>;
}
function Casino({ s, at, plan, name, me, tap, playing }: { s: State; at: number; plan: Plan | null; name: (i: number) => string; me: number; tap: (at: number) => void; playing: boolean }) {
  const target = !!plan?.targets?.includes(at), aim = plan?.aim === at, ghost = aim && plan?.ghost ? plan.ghost : [], c = s.casinos[at], t = tileAt(s, at), shut = closed(s, at), rep = s.report.find(r => r.at === at && (r.wins.length || r.left.length)), lineup = standing(s, at, [...c.dice, ...ghost.map(d => at < 6 ? { ...d, f: at + 1 } : d)]).notes, left = rep && !c.notes.length ? rep.left : [];
  const count = lineup.length + (rep?.wins.length ?? 0) + left.length;
  return <button type="button" className="lv-casino" data-casino={at} data-target={target || undefined} data-aim={aim || undefined} data-dim={!!plan?.targets?.length && !target || undefined} data-shut={shut || undefined} data-tiled={!!t || undefined} onClick={() => tap(at)} aria-label={`${at < 6 ? at + 1 + " 点，" : ""}${CASINOS[at]}，钞票 ${lineup.map(n => n.v || "彩虹").join("、") || "没有"}${t ? "，" + TILES[t.id].name : ""}${target ? "，可以选" : "，点开看详情"}`}>
    <span className="lv-house" data-at={at}/><span className="lv-front"><i className="lv-no">{at < 6 ? at + 1 : "7"}</i><strong>{CASINOS[at]}</strong></span>
    <span className="lv-bills" style={{ "--n": count } as CSSProperties}>{rep?.wins.map((w, i) => <span className="lv-slotted" key={"w" + i} data-gone><Bill v={w.v}/><Tag o={w.o} name={name}/></span>)}{lineup.map((n, i) => <span className="lv-slotted" key={"n" + i}><Bill v={n.v} data-live={1}/><Tag o={n.o} name={name}/></span>)}{left.map((v, i) => <span className="lv-slotted" key={"l" + i} data-left><Bill v={v}/></span>)}</span>
    <Lot s={s} at={at} ghost={ghost.map((d, i) => ({ ...d, id: d.id < 0 ? d.id : -100 - i }))} name={name} me={me}/>
    {t && <TileBar s={s} t={t} name={name}/>}{shut && <span className="lv-barrier"><NoEntry/></span>}
  </button>;
}

/** 点开一家赌场看细节。 */
function Detail({ s, at, name, close }: { s: State; at: number; name: (i: number) => string; close: () => void }) {
  const r = standing(s, at), t = tileAt(s, at), who = (o: number | null) => o === null ? "没人" : o === NEUTRAL ? "中立骰" : o === GRAY ? "灰骰" : name(o), rep = s.report.find(x => x.at === at), all = counts(s.casinos[at].dice);
  return <Sheet title={at < 6 ? `${at + 1} 点 · ${CASINOS[at]}` : CASINOS[at]} close={close}>
    {rep?.wins.length ? <><h3>已经开奖</h3><ul className="lv-lines">{rep.wins.map((w, i) => <li key={i}><Bill v={w.v}/><Tag o={w.o} name={name}/><b>{who(w.o)}</b></li>)}</ul></> : r.notes.length ? <><h3>现在开奖的话</h3><ul className="lv-lines">{r.notes.map((n, i) => <li key={i}><Bill v={n.v}/><Tag o={n.o} name={name}/><b>{who(n.o)}</b></li>)}</ul></> : <p>这家没有钞票了</p>}
    <h3>场上的骰子</h3>{all.length ? <ul className="lv-lines">{all.map(({ o, w }) => <li key={o}><Tag o={o} name={name}/><b>{who(o)}</b><span>{w} 颗{r.ties.includes(o) ? "，打平，不算" : ""}</span></li>)}</ul> : <p>还没有人放</p>}
    {closed(s, at) && <p className="lv-warn">挂着禁止牌，不能放也不能拿骰子，开奖照常</p>}{at === 6 && <p>{MODS.slot.text}</p>}{t && <div className="lv-about"><h3>{TILES[t.id].name}</h3><p>{TILES[t.id].text}</p></div>}</Sheet>;
}
const Mini = ({ k }: { k: "die" | "bill" }) => k === "die" ? <svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><rect width="20" height="20" rx="4" fill="currentColor"/><circle cx="6" cy="6" r="2.200" fill="var(--in)"/><circle cx="14" cy="14" r="2.200" fill="var(--in)"/><circle cx="10" cy="10" r="2.200" fill="var(--in)"/></svg> : <svg viewBox="0 0 24 16" width="17" height="12" aria-hidden="true"><rect width="24" height="16" rx="1.500" fill="currentColor"/><circle cx="12" cy="8" r="4" fill="var(--in)"/></svg>;
function Seats({ snap, s, me, see }: { snap: LvSnapshot; s: State; me: number; see: (i: number) => void }) {
  const from = Math.max(0, me), todo = waiting(s);
  return <div className="lv-seats" data-n={s.n} style={{ "--all": s.n } as CSSProperties}>{s.players.map((_, k) => { const i = (from + k) % s.n, q = s.players[i], who = snap.players[i], money = q.hid === undefined; return <button type="button" className="lv-seat" key={i} data-seat={i} data-turn={todo.includes(i) && s.phase !== "rest" || undefined} data-off={!who.online && !who.bot || undefined} style={seatStyle(i)} onClick={() => { cue("tap"); see(i); }} aria-label={`${who.name}，手里 ${q.dice.length} 颗骰子`}>
    <b>{i === me ? "你" : who.name.replace(/^电脑·/, "")}</b><span><span title="手里的骰子"><Mini k="die"/>{q.dice.length}</span>{s.opts.edition === "royale" && <span data-goal="chips"><Chip size={13}/><Num v={q.chips} k={i + ":chips"}/></span>}<span data-goal="cash"><Mini k="bill"/><Num v={money ? cash(q) : q.hid!} k={i + ":cash"}/><span className="lv-unit">{money ? "万" : "张"}</span></span></span>{who.auto && <em>代打</em>}</button>; })}</div>;
}

/** 手里的骰子，掷完按点数分堆。 */
function Tray({ s, seat, on, pick, may }: { s: State; seat: number; on?: number; pick?: (f: number) => void; may?: Set<number> }) {
  const dice = s.players[seat]?.dice ?? [], thrown = s.phase === "place" && dice.some(d => d.f), sets = thrown ? [1, 2, 3, 4, 5, 6].map(f => [f, dice.filter(d => d.f === f)] as const).filter(x => x[1].length) : [[0, dice] as const], size = dice.reduce((a, d) => a + (d.big ? 1.2 : 1), 0);
  return <div className="lv-tray" data-thrown={thrown || undefined} data-picked={on !== undefined || undefined} style={{ "--n": Math.max(1, size), "--g": sets.length } as CSSProperties}><div>{sets.map(([f, l]) => thrown ? <button type="button" className="lv-set" key={f} data-testid={"lv-face-" + f} data-face={f} aria-pressed={on === f} disabled={!pick || may && !may.has(f)} onClick={() => pick?.(f)} aria-label={`${f} 点，${l.length} 颗`}><span>{l.map(d => <Dice key={d.id} d={d}/>)}</span><small>{may && !may.has(f) ? "放不了" : CASINOS[f - 1]}</small></button> : <span className="lv-set" key={f}><span>{l.map(d => <Dice key={d.id} d={d} f={d.id % 6 + 1}/>)}</span></span>)}{!dice.length && <p>骰子都放完了</p>}</div></div>;
}

export function Table({ snap, me, go, busy, note, playing }: { snap: LvSnapshot; me: number; go: Go; busy: boolean; note: string; playing: boolean }) {
  const s = snap.view!, p = me >= 0 ? s.players[me] : null, name = (i: number) => i === me ? "你" : snap.players[i]?.name.replace(/^电脑·/, "") ?? "", todo = waiting(s), mine = me >= 0 && todo.includes(me) && !playing;
  const step = `${snap.match}:${snap.version}:${s.round}:${s.actor}:${s.phase}:${s.ask?.k}:${s.ask?.k === "fifty" ? s.ask.pos : ""}:${s.second}:${s.players[Math.max(0, s.actor)]?.dice.map(d => d.f).join("")}`, [draft, setDraft] = useState<{ step: string; d: Draft }>({ step, d: {} }), u = draft.step === step ? draft.d : {}, set = (d: Draft) => setDraft({ step, d });
  const [info, setInfo] = useState<number | null>(null), [see, setSee] = useState<number | null>(null), [cards, setCards] = useState(false), secs = useSeconds(snap.wait?.seconds, `${snap.wait?.kind}:${snap.wait?.seat}:${s.round}:${snap.wait?.kind === "slow" ? snap.version : ""}`);
  const plan = useMemo(() => mine && s.phase !== "rest" ? makePlan({ s, me, u, set, name }) : null, [s, mine, draft, step]);
  const { act, dialog } = useReview(snap, me, busy, go);
  const tap = (at: number) => { if (plan?.targets?.includes(at) && plan.tap) { if (plan.aim !== at) plan.tap(at); else { cue("tap"); setInfo(at); } return; } cue("tap"); setInfo(at); };
  const ref = useRef<HTMLElement>(null); useEffect(() => { if (s.ask || s.phase === "rest") { setInfo(null); setSee(null); } }, [step]);

  const actor = s.ask && s.ask.seat >= 0 ? s.ask.seat : s.actor, handOf = s.actor >= 0 ? s.actor : 0;
  const dock = () => {
    if (s.phase === "rest" && !playing) {
      const l = s.players.map((q, i) => ({ i, won: q.won })).sort((a, b) => b.won - a.won), ready = me >= 0 && s.ready[me], late = todo.length, end = s.round >= s.rounds;
      return <div className="lv-dock" data-rest><h2>{end ? "最后一轮打完了" : `第 ${s.round} 轮的收获`}</h2><ul className="lv-won" data-n={s.n}>{l.map(({ i, won }) => <li key={i} style={seatStyle(i)} data-ready={s.ready[i] || undefined}><b>{name(i)}</b><span>{won} 万</span></li>)}</ul><div className="lv-btns">{me < 0 ? <p>等大家看完 {secs} 秒</p> : <button type="button" className="lv-btn main" data-testid="lv-ready" disabled={busy || ready} onClick={() => void act({ type: "READY" })}>{ready ? `等 ${late} 人` : end ? "看总结算" : "看完了，下一轮"}{snap.wait?.kind === "rest" && <small>{secs} 秒</small>}</button>}</div></div>;
    }
    if (plan) {
      const may = s.phase === "place" && !s.ask ? new Set([...places(s).map(x => x.face), ...pairs(s)]) : undefined, tray = !s.ask && !plan.body && p;
      return <div className="lv-dock" data-hot><h2>{plan.title}</h2><p>{plan.sub}</p>
        {tray ? <Tray s={s} seat={me} on={u.face} may={may} pick={s.phase === "place" ? f => { cue("pick"); set(u.face === f ? {} : { face: f }); } : undefined}/> : <div className="lv-tray plain"><div>{plan.body}</div></div>}
        <div className="lv-btns">{plan.sides?.map(x => <button type="button" className={x.main ? "lv-btn main" : "lv-btn"} key={x.id} data-testid={"lv-" + x.id} disabled={busy || x.off} onClick={() => { if (x.on) x.on(); else if (x.move) void act(x.move); }}>{x.text}</button>)}{plan.label !== undefined && <button type="button" className="lv-btn main" data-testid="lv-main" disabled={busy || !plan.move} onClick={() => { if (plan.move) void act(plan.move); }}>{plan.label}</button>}</div></div>;
    }
    const w = snap.wait, slow = snap.slow.find(i => i !== me), to = me < 0 || s.actor < 0 ? 0 : (me - s.actor + s.n) % s.n, doing = s.ask ? "正在做选择" : s.phase === "place" ? "在想放哪家" : "准备掷骰子";
    return <div className="lv-dock" data-wait><h2>{playing && note ? note : w?.kind === "offline" ? <>{name(w.seat)}断线了，<em>{secs}</em> 秒后电脑代打</> : `${name(actor)}${doing}`}</h2><p>{me < 0 ? "你在旁观" : p && !p.dice.length && s.actor !== me ? "你的骰子放完了，等开奖" : to === 1 ? "下一个就是你" : to ? `再过 ${to - 1} 个人轮到你` : playing ? "看看结果" : `等${name(actor)}选好就继续`}</p><Tray s={s} seat={handOf}/>
      <div className="lv-btns">{slow !== undefined && !playing ? <button type="button" className="lv-btn" onClick={() => act({ type: "TAKEOVER", seat: slow })}>{name(slow)}很久没动，请电脑代走</button> : <p>{w?.kind === "slow" && !playing && me >= 0 && w.seat !== me
        ? <>{secs} 秒后可请电脑代走</> : "点赌场可以看细节"}</p>}</div></div>;
  };
  return <section className="lv-play" ref={ref} data-mine={mine || undefined} data-phase={s.phase} data-seven={s.casinos.length > 6 || undefined}>
    {dialog}
    <Seats snap={snap} s={s} me={me} see={setSee}/>
    <div className="lv-strip">{s.casinos.map((_, at) => <Casino key={at} s={s} at={at} plan={plan} name={name} me={me} tap={tap} playing={playing}/>)}</div>
    <div className="lv-side">{p && (p.card !== null && p.card > 0 || p.bonus !== null || s.board.power === me) && <div className="lv-pocket">{p.card !== null && p.card > 0 && <button type="button" onClick={() => { cue("card"); setCards(true); }}><i>行动牌 </i><b>{ACTIONS[p.card].name}</b></button>}{p.bonus !== null && <button type="button" data-hit={p.hit || undefined} onClick={() => { cue("card"); setCards(true); }}><i>目标 </i><b>{p.bonus} 万</b><i> {p.hit ? "中了" : `第 ${p.mark} 格`}</i></button>}{s.board.power === me && <span>包场牌<i>在你手里</i></span>}</div>}<ul className="lv-recent" aria-label="刚才发生的事">{s.log.slice(-7).reverse().map((l, i) => <li key={s.log.length - i}><b>{name(l.p)}</b>{l.text}</li>)}</ul>{dock()}</div>
    {info !== null && <Detail s={s} at={info} name={name} close={() => setInfo(null)}/>}
    {see !== null && <Sheet title={see === me ? "你的口袋" : name(see)} close={() => setSee(null)}><p>手里 {s.players[see].dice.length} 颗骰子{s.opts.edition === "royale" && `，${s.players[see].chips} 个筹码，终局每个算 1 万`}</p>{s.players[see].hid === undefined ? <><h3>钞票一共 {cash(s.players[see])} 万</h3><div className="lv-notes">{[...s.players[see].notes].sort((a, b) => b - a).map((v, i) => <Bill key={i} v={v}/>)}{!s.players[see].notes.length && <p>还没赢到钱</p>}</div></> : <><h3>{s.players[see].hid} 张钞票</h3><p>别人的钱扣着，打完才亮出来。这一轮的收获大家都看得到：{s.players[see].won} 万</p></>}{s.players[see].bonus !== null && <p>{s.players[see].bonus! > 0 ? `目标钞票 ${s.players[see].bonus} 万` : "目标钞票还没亮出来"}，升到第 {s.players[see].mark} 格，终局每格多拿 5 万</p>}{s.players[see].card === -1 && <p>还有一张行动牌没用</p>}</Sheet>}
    {cards && p && <Sheet title="你的暗牌" close={() => setCards(false)}>{p.card !== null && p.card > 0 && <Card id={p.card} name={ACTIONS[p.card].name} text={ACTIONS[p.card].text}/>}{p.bonus !== null && <div className="lv-about"><h3>目标钞票 {p.bonus} 万</h3><p>{p.hit ? "这一轮已经赢到了" : "这一轮赢到这个面额就升一格"}。现在在第 {p.mark} 格，终局每格多拿 5 万。</p></div>}</Sheet>}
  </section>;
}
