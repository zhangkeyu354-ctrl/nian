import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPE } from "react";
import { aims, canMod, home, mate, mayCast, mine, purse, routes, sideOf, steps, trip, type Args, type Go, type Mod, type Move, type View } from "../../../../packages/wandering-towers/src/engine.ts";
import { alone, isDice, spell, typeOf, type SpellId } from "../../../../packages/wandering-towers/src/data.ts";
import { on, seen, top, towTrip, type Board } from "../../../../packages/wandering-towers/src/board.ts";
import { spotKey, Stage, TINT, type Spot, type Tier } from "./scene.ts";
import { Show, type Hud } from "./show.ts";
import { A, Card, cardName, Cost, Die, SpellCard } from "./cards.tsx";
import { cue } from "./sfx.ts";

export interface TableProps { view: View; me: number; names: string[]; tints: number[]; /** 送出一步，成了返回 true */ act: (m: Move) => Promise<boolean>; rate?: number; tier?: Tier; onIdle?: () => void; expose?: (s: Stage, show: Show) => void; menu?: () => void }
type Sel = { k: "card"; card: number; mod?: Mod } | { k: "spell"; id: SpellId; plume?: boolean } | { k: "push" } | { k: "book" } | null;
type Extra = { go?: Go; also?: Go; rider?: number };
const goSpot = (g: Go): Spot => g.kind === "w" ? { k: "w", w: g.w } : { k: "t", s: g.s, c: g.c };
const toGo = (a: Spot): Go | null => a.k === "w" ? { kind: "w", w: a.w } : a.k === "t" ? { kind: "t", s: a.s, c: a.c } : null;
const WALK: Partial<Record<SpellId, number>> = { stepWizard: 1, backWizard: -1, sprintWizard: 6, stepTower: 2, backTower: -2, sprintTower: 6 };
/** 放法术还差选什么：巫师、塔、格子、另一格、方向、步数、对谁 */
function need(id: SpellId, list: Args[], a: Args): { k: "done" } | { k: "spots"; list: [Spot, Args][] } | { k: "btn"; list: [string, Args][]; of: "dir" | "n" | "seat" } | { k: "none" } {
  if (!list.length) return { k: "none" }; const f = list[0];
  if (id === "swapTops") { if (a.s === undefined) return { k: "spots", list: [...new Set(list.flatMap(x => [x.s!, x.z!]))].map(s => [{ k: "s", s }, { s }]) }; if (a.z === undefined) return { k: "spots", list: [...new Set(list.flatMap(x => x.s === a.s ? [x.z!] : x.z === a.s ? [x.s!] : []))].map(z => [{ k: "s", s: z }, { ...a, z }]) }; return { k: "done" }; }
  const left = list.filter(x => (a.w === undefined || x.w === a.w) && (a.s === undefined || x.s === a.s && x.c === a.c));
  if (f.w !== undefined && a.w === undefined) return { k: "spots", list: [...new Set(list.map(x => x.w!))].map(w => [{ k: "w", w }, { w }]) };
  if (f.s !== undefined && a.s === undefined) return { k: "spots", list: list.map(x => [x.c === undefined ? { k: "s", s: x.s! } : { k: "t", s: x.s!, c: x.c }, { ...a, s: x.s!, ...(x.c === undefined ? {} : { c: x.c }) }]) };
  for (const of of ["dir", "n", "seat"] as const) if (f[of] !== undefined && a[of] === undefined) return { k: "btn", of, list: left.map(x => ["", { ...a, [of]: x[of] }]) };
  return { k: "done" };
}

export function Table({ view: v, me, names, tints, act, rate = 1, tier = 2, onIdle, expose, menu }: TableProps) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), st = useRef<Stage | null>(null), show = useRef<Show | null>(null), [ready, setReady] = useState(false), [hud, setHud] = useState<Hud | null>(null), [sel, setSel] = useState<Sel>(null), [ex, setEx] = useState<Extra>({}), [args, setArgs] = useState<Args>({}), [busy, setBusy] = useState(false), [near, setNear] = useState(false), ctx = useRef({ names, tints }); ctx.current = { names, tints };
  const tintOf = (seat: number) => tints[alone(v.mode) ? 0 : seat] ?? seat;

  // ———— 立体桌面 ————
  useEffect(() => {
    let dead = false; const s = new Stage(cv.current!); s.tier = tier; s.renderer.shadowMap.enabled = tier > 0; s.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    void s.load().then(() => {
      if (dead) return; st.current = s; const size = () => { const r = box.current!.getBoundingClientRect(), big = r.width > r.height, pad = big ? { top: 16, bottom: 212 } : { top: 66, bottom: 234 }, q = (r.width - (big ? 250 : 0)) / (r.height - pad.top - pad.bottom); if (!s.spots.length) s.place(v.board.n, big ? q * 1.0 : q); s.size(r.width, r.height, pad); };
      size(); const sh = show.current = new Show(s, v, me, () => ctx.current.names, x => ctx.current.tints[x] ?? x, setHud, rate); s.run(); expose?.(s, sh); setReady(true); addEventListener("resize", size); off.push(() => removeEventListener("resize", size));
    }); const off: (() => void)[] = []; return () => { dead = true; for (const f of off) f(); s.stop(); st.current = show.current = null; };
  }, []);
  useEffect(() => { if (ready && show.current) { show.current.push(v); void show.current.done().then(() => onIdle?.()); } }, [v, ready]);
  const quiet = ready && !!hud && !hud.busy && hud.seq === v.seq, mineNow = quiet && v.turn === me && (v.step === "turn" || v.step === "dice" || v.step === "nudge"), asked = quiet && v.step === "ask" && !!v.ask?.who.includes(me) && !v.ask.said.includes(me);
  useEffect(() => { setSel(null); setEx({}); setArgs({}); }, [v.seq]);

  // ———— 现在能点什么 ————
  const b = v.board, dice = v.step === "dice" && v.cur ? v.cur.card : null, card = dice ?? (sel?.k === "card" ? sel.card : null), mod = sel?.k === "card" ? sel.mod ?? null : null, need_ = sel?.k === "spell" ? need(sel.id, aims(v, me, sel.id), args) : null;
  const needRoll = card !== null && dice === null && isDice(card);
  const walks = useMemo(() => mineNow && card !== null && !needRoll ? routes(v, me, card, mod) : [], [v, card, mod, mineNow, needRoll]);
  const spots: [Spot, () => void][] = useMemo(() => {
    if (!mineNow && !asked) return [];
    if (need_?.k === "spots") return need_.list.map(([s, a]) => [s, () => setArgs(a)]);
    if (need_) { const a = args; return a.w !== undefined ? [[{ k: "w", w: a.w }, () => {}]] : a.s !== undefined ? [[a.c === undefined ? { k: "s", s: a.s } : { k: "t", s: a.s, c: a.c }, () => {}]] : []; }
    if (v.step === "nudge") return b.towers.flatMap((l, s) => l.flatMap((_, c) => towTrip(b, s, c, 1) ? [[{ k: "t", s, c }, () => setEx({ go: { kind: "t", s, c } })] as [Spot, () => void]] : []));
    if (mod === "carry" && ex.go?.kind === "w") { const g = ex.go, p = seen(b, g.w); if (p) return on(b, p.s).filter(w => w !== g.w && mine(v, me, w)).map(w => [{ k: "w", w }, () => setEx({ go: g, rider: w })]); }
    if (mod === "both" && ex.go) { const g = ex.go; return [...walks.filter(x => x.kind !== g.kind).map(x => [goSpot(x), () => setEx({ go: g, also: x })] as [Spot, () => void])]; }
    return walks.map(g => [goSpot(g), () => setEx({ go: g })]);
  }, [v, sel, ex, args, mineNow, asked, walks]);
  const picked: Spot | null = ex.also ? goSpot(ex.also) : ex.rider !== undefined ? { k: "w", w: ex.rider } : ex.go && mod !== "carry" && mod !== "both" ? goSpot(ex.go) : need_?.k === "done" || need_?.k === "btn" ? args.w !== undefined ? { k: "w", w: args.w } : args.s !== undefined ? args.c === undefined ? { k: "s", s: args.s } : { k: "t", s: args.s, c: args.c } : null : null;
  const plan = useMemo(() => {
    const go = ex.go ?? (need_ && sel?.k === "spell" ? args.w !== undefined ? { kind: "w" as const, w: args.w } : args.s !== undefined && args.c !== undefined ? { kind: "t" as const, s: args.s, c: args.c } : null : null); if (!go) return null;
    const n = v.step === "nudge" ? 1 : sel?.k === "spell" ? sel.id === "control" ? args.n ?? 0 : WALK[sel.id] ?? 0 : card === null ? 0 : steps(v, card, mod)[go.kind]; if (!n) return null; const r = trip(b, go, n, mod); return r ? { go, r, n } : null;
  }, [ex, args, sel, v]);
  useEffect(() => {
    const s = st.current; if (!s || !quiet) return; s.mark(spots.map(x => x[0]), picked); s.preview(plan ? plan.r.path : null, TINT[tintOf(me)], !!plan?.r.enter);
    if (near) return; if (plan) { const a = s.spotAt(goSpot(plan.go)), z = s.deck(plan.r.to); s.focus(a.lerp(z, .5), plan.r.path.length > 4 ? 1.25 : 1.5); } else if (spots.length && sel) { const ps = spots.map(x => s.spotAt(x[0])), x = ps.map(p => p.x), z = ps.map(p => p.z), w = Math.max(...x) - Math.min(...x), h = Math.max(...z) - Math.min(...z), k = Math.min(1.45, .8 / Math.max(.3, (w + 2.4) / (2 * s.extent.x), (h + 3) / (2 * s.extent.z))); if (k > 1.12) { const c = ps[0].clone(); c.set((Math.max(...x) + Math.min(...x)) / 2, .6, (Math.max(...z) + Math.min(...z)) / 2); s.focus(c, k); } else s.focus(); } else s.focus();
  }, [spots, picked && spotKey(picked), plan, quiet]);

  // ———— 手指：点、拖、两指拉近 ————
  const ptr = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), gap = useRef(0), at = (e: RPE) => { const r = cv.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: RPE) => { ptr.current.set(e.pointerId, at(e)); moved.current = ptr.current.size > 1 ? 99 : 0; gap.current = 0; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: RPE) => { const m = ptr.current, p = m.get(e.pointerId), s = st.current; if (!p || !s) return; const q = at(e); moved.current += Math.abs(q.x - p.x) + Math.abs(q.y - p.y); m.set(e.pointerId, q); if (m.size === 2) { const [a, z] = [...m.values()], d = Math.hypot(a.x - z.x, a.y - z.y); if (gap.current) { s.zoom(d / gap.current, (a.x + z.x) / 2, (a.y + z.y) / 2); setNear(s.zoomed); } gap.current = d; } else if (moved.current > 8) s.pan(q.x - p.x, q.y - p.y); };
  const upp = (e: RPE) => { const p = ptr.current.get(e.pointerId), s = st.current; ptr.current.delete(e.pointerId); if (!p || !s || moved.current > 12) return; if (hud?.busy) { show.current?.skip(); return; } const h = s.hit(p.x, p.y); if (!h) return; const f = spots.find(x => spotKey(x[0]) === spotKey(h)); if (f) { cue("tap"); f[1](); } };
  const send = async (m: Move) => { setBusy(true); cue("tap"); await act(m); setBusy(false); };
  const choose = (x: Sel) => { cue("tap"); setSel(x); setEx({}); setArgs({}); };

  // ———— 提示和按钮 ————
  const side = sideOf(v, me), money = purse(v, me), who = (i: number) => i === me ? "你" : names[i]; let line = "", sub = ""; const btn: { t: string; go: () => void; main?: boolean; id?: string }[] = [];
  const effect = (p: NonNullable<typeof plan>, bd: Board = b) => { if (p.go.kind === "w") return p.r.enter ? "走进乌鸦堡" : on(bd, p.r.to).length ? "和别人站在一起" : top(bd, p.r.to) ? "站上塔顶" : "落到地面"; const c = on(bd, p.r.to).length, pot = v.pots[side]; return c ? `盖住 ${c} 个巫师${pot.empty ? "，装满 1 瓶药水" : "，药水已经全满了"}` : "没盖住人"; };
  if (v.step === "over") line = "这局结束了"; else if (!quiet) line = ""; else if (asked) line = "要不要插手"; else if (!mineNow) line = `等${who(v.turn)}出牌`;
  else if (v.step === "nudge") { line = ex.go ? "把它往前推 1 步" : "整手换掉了，还能推一座塔 1 步"; if (plan) { sub = effect(plan); btn.push({ t: "推 1 步", main: true, go: () => void send({ type: "NUDGE", go: { s: (ex.go as { s: number }).s, c: (ex.go as { c: number }).c } }) }); } btn.push({ t: "不推", go: () => void send({ type: "NUDGE", go: null }) }); }
  else if (sel?.k === "spell") {
    const s = spell(sel.id), q = need_!; line = s.name; sub = s.text;
    if (q.k === "none") sub = "现在放不出效果"; else if (q.k === "btn") for (const [, a] of q.list) btn.push({ t: q.of === "dir" ? a.dir === 1 ? "往前挪" : "往后挪" : q.of === "n" ? `走 ${a.n} 步` : names[a.seat!], go: () => setArgs(a) });
    else if (q.k === "done") { if (plan) sub = effect(plan); const a = sel.id === "swapTops" ? { s: Math.min(args.s!, args.z!), z: Math.max(args.s!, args.z!) } : args; btn.push({ t: `施法，用 ${s.cost} 瓶`, main: true, id: "cast", go: () => void send({ type: "CAST", spell: sel.id, args: a }) }); } btn.push({ t: "算了", go: () => choose(null) });
  } else if (card !== null) {
    const T = typeOf(card), n = steps(v, card, mod); line = dice !== null ? `掷出 ${v.cur!.roll} 点` : cardName(card);
    if (needRoll) { sub = "先掷骰子，再选谁走"; btn.push({ t: "掷骰子", main: true, id: "roll", go: () => void send({ type: "PLAY", card }) }); }
    else if (plan && (mod !== "carry" || ex.rider !== undefined) && (mod !== "both" || ex.also)) { sub = effect(plan); const m = { go: ex.go!, ...(ex.also ? { also: ex.also } : {}), ...(ex.rider !== undefined ? { rider: ex.rider } : {}), ...(mod ? { mod } : {}) }; btn.push({ t: plan.r.enter ? "进城" : `走 ${plan.r.path.length} 步`, main: true, id: "go", go: () => void send(dice !== null ? { type: "GO", ...m } : { type: "PLAY", card, ...m }) }); }
    else sub = !walks.length ? "现在谁都走不了" : mod === "carry" && ex.go ? "再点要一起走的巫师" : mod === "both" && ex.go ? "再点另一样" : n.t && n.w ? `点塔走 ${n.t} 步，或点自己的巫师走 ${n.w} 步` : n.t ? `点一座塔，让它走 ${n.t} 步` : `点自己的巫师，走 ${n.w} 步`;
    if (dice !== null && v.cur!.left > 0) btn.push({ t: `再掷一次，还有 ${v.cur!.left} 次`, go: () => void send({ type: "REROLL" }) }); if (!walks.length && !needRoll) btn.push({ t: "弃掉这张", go: () => void send(dice !== null ? { type: "FOLD" } : { type: "FOLD", card }) }); else if (dice === null && v.opts.fold && v.played && !alone(v.mode) && !ex.go) btn.push({ t: "弃掉不走", go: () => void send({ type: "FOLD", card }) }); void T;
  } else { const can = mayCast(v, me) && v.spells.some(id => !spell(id).mod && money >= spell(id).cost && aims(v, me, id).length); line = v.acts ? v.played ? "再出 1 张牌" : alone(v.mode) ? "出 1 张牌" : "出 2 张牌" : "牌出完了"; sub = v.acts ? can ? "点手牌，或者先施个法术" : "点一张手牌" : can ? "还能施一个法术" : ""; if (!v.acts || !v.hand.length) btn.push({ t: "结束回合", main: true, id: "end", go: () => void send({ type: "END" }) }); }
  const mods: Mod[] = mineNow && sel?.k === "card" && !ex.go ? (["carry", "trade", "double", "both", "precise"] as Mod[]).filter(m => canMod(v, me, m) && routes(v, me, sel.card, m).length) : [];
  const rivals = names.map((_, i) => i).filter(i => i !== me), few = v.spells.length <= 2, book = mineNow || !v.spells.length ? v.spells : v.spells, h = hud, flash = h?.flash, shownCard = h?.card;
  const pots = (i: number) => { const p = h?.pots[i] ?? v.pots[i], c = tintOf(i), list = [...Array(p.hagFull).fill("ph"), ...Array(p.full).fill("p" + c), ...Array(p.empty).fill("pe"), ...Array(p.hagEmpty).fill("phe"), ...Array(p.spent).fill("used")] as string[]; return <span className="wft-pots" data-wft-pots={i}>{list.map((x, k) => <i key={k} data-full={x[0] === "p" && !x.includes("e") || undefined} data-used={x === "used" || undefined} style={{ "--c": TINT[c] } as CSSProperties}><img src={`${A}pe.webp`} alt="" draggable={false}/>{x !== "pe" && x !== "used" && <img className="liq" src={`${A}${x}.webp`} alt="" draggable={false}/>}</i>)}</span>; };
  const inn = (i: number) => { const all = b.own.filter(o => o === i).length, n = h?.home[i] ?? home(b, i); return <span className="wft-in" aria-label={`进城 ${n} / ${all}`}>{Array.from({ length: all }, (_, k) => <svg key={k} viewBox="0 0 14 16" data-on={k < n || undefined} style={{ "--c": TINT[tintOf(i)] } as CSSProperties}><path d="M1 13.6Q7 11 13 13.6 12.4 15.6 7 15.6T1 13.6ZM3.2 11.6Q5 7 5.6 1.2L8.6 .4 7.9 3Q9 8 10.8 11.6 7 10.4 3.2 11.6Z"/></svg>)}</span>; };
  return <div className="wft-table" ref={box} data-night={hud ? undefined : ""} data-ready={ready || undefined} data-step={v.step} data-mine={mineNow || undefined} data-busy={hud?.busy || undefined}>
    <canvas ref={cv} className="wft-cv" onPointerDown={down} onPointerMove={move} onPointerUp={upp} onPointerCancel={e => ptr.current.delete(e.pointerId)} onWheel={e => { const s = st.current; if (s) { const r = cv.current!.getBoundingClientRect(); s.zoom(e.deltaY < 0 ? 1.15 : .87, e.clientX - r.left, e.clientY - r.top); setNear(s.zoomed); } }}/>
    <div className="wft-vig" aria-hidden="true"/>
    <div className="wft-top" style={{ "--n": rivals.length } as CSSProperties}>{rivals.map(i => <div className="wft-pl" key={i} data-now={h?.turn === i || undefined} style={{ "--c": TINT[tintOf(i)] } as CSSProperties}><img className="w" src={`${A}i-w${tintOf(i)}.webp`} alt=""/><b>{names[i]}{mate(v, me) === i && <small>搭档</small>}</b>{inn(i)}{pots(i)}</div>)}</div>
    {shownCard && <div className="wft-shown" key={shownCard.id} data-mine={shownCard.seat === me || undefined} style={{ "--c": TINT[tintOf(shownCard.seat)] } as CSSProperties}>{shownCard.card !== undefined ? <Card card={shownCard.card}/> : <SpellCard id={shownCard.spell!} tint={tintOf(shownCard.seat)}/>}<span>{who(shownCard.seat)}</span></div>}
    {flash && <div className="wft-flash" key={flash.id} data-tone={flash.tone}><span>{flash.text}</span></div>}
    <div className="wft-side"><button type="button" className="wft-eye" aria-pressed={near} onClick={() => { const s = st.current; if (!s) return; cue("tap"); if (near) { s.far(); setNear(false); } else { const w = b.wiz.findIndex((p, i) => b.own[i] === side && p !== "in" && !!seen(b, i)); s.near(w >= 0 ? s.stand(w)! : s.deck(b.keep), 1.7); setNear(true); } }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.5 10.5h6"/>{!near && <path d="M10.5 7.5v6"/>}</svg>{near ? "全景" : "凑近"}</button>{menu && <button type="button" className="wft-eye" onClick={menu}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>菜单</button>}</div>
    <div className="wft-low">
      {line && <div className="wft-say" role="status"><div><b>{line}</b>{sub && <small>{sub}</small>}</div>{(btn.length > 0 || mods.length > 0) && <p>{mods.map(m => <button type="button" key={m} className="wft-btn mod" disabled={busy} aria-pressed={mod === m} onClick={() => { cue("tap"); setEx({}); setSel({ k: "card", card: card!, ...(mod === m ? {} : { mod: m }) }); }}>{spell(m).name}<Cost n={spell(m).cost} tint={tintOf(me)}/></button>)}{btn.map(x => <button type="button" key={x.t} className={"wft-btn" + (x.main ? " main" : "")} data-testid={x.id ? "wft-" + x.id : undefined} disabled={busy} onClick={x.go}>{x.t}</button>)}</p>}</div>}
      <div className="wft-tray"><div className="wft-hand" role="group" aria-label="手牌">{v.hand.map(c => <button type="button" key={c} data-testid="wft-card" aria-label={cardName(c)} aria-pressed={sel?.k === "card" && sel.card === c} disabled={!mineNow || v.step !== "turn" || !v.acts || busy} onClick={() => choose(sel?.k === "card" && sel.card === c ? null : { k: "card", card: c })}><Card card={c}/></button>)}{dice !== null && <span className="wft-die-on"><Die n={v.cur!.roll ?? undefined}/></span>}</div>
        {book.length > 0 && <div className="wft-book" data-few={few || undefined}>{few ? book.map(id => { const ok = mineNow && mayCast(v, me) && money >= spell(id).cost && aims(v, me, id).length > 0; return <button type="button" key={id} data-testid={"wft-spell-" + id} aria-pressed={sel?.k === "spell" && sel.id === id} data-ok={ok || undefined} disabled={!ok || busy} onClick={() => choose(sel?.k === "spell" && sel.id === id ? null : { k: "spell", id })}><SpellCard id={id} tint={tintOf(me)}/></button>; }) : <button type="button" className="wft-tome" onClick={() => choose({ k: "book" })}>法术书<small>{book.length} 个</small></button>}</div>}</div>
      <div className="wft-me" data-now={h?.turn === me || undefined} style={{ "--c": TINT[tintOf(me)] } as CSSProperties}><img className="w" src={`${A}i-w${tintOf(me)}.webp`} alt=""/><b>{names[me]}</b>{inn(side)}{pots(side)}</div>
    </div>
    {sel?.k === "book" && <div className="wft-mask" onClick={e => { if (e.target === e.currentTarget) choose(null); }}><div className="wft-sheet" role="dialog" aria-label="法术书"><header><h2>法术书</h2><button type="button" className="wft-btn" onClick={() => choose(null)}>关闭</button></header><div className="wft-grid">{v.spells.map(id => { const ok = mineNow && mayCast(v, me) && money >= spell(id).cost && !spell(id).mod && aims(v, me, id).length > 0; return <button type="button" key={id} data-ok={ok || undefined} disabled={!ok} onClick={() => choose({ k: "spell", id })}><SpellCard id={id} tint={tintOf(me)} big/></button>; })}</div></div></div>}
  </div>;
}
