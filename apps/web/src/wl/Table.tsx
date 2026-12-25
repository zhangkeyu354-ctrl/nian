import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Ptr } from "react";
import { CARDS, face, has, ICONS, sp, type Slot } from "../../../../packages/woodland/src/data.ts";
import { cost, counted, dwellers, fits, HAND, matches, score, slotsOf, treeSp, type MolePlay, type Move, type Tree } from "../../../../packages/woodland/src/engine.ts";
import type { WlAction, WlSnapshot } from "../../../../packages/woodland/src/protocol.ts";
import { actText, CardView, Facts, Leaf, pic, short, SPOT } from "./art.tsx";
import { startAir } from "./air.ts";
import { Forest, treeName, type Target } from "./Forest.tsx";
import { Sheet, useSeconds } from "./parts.tsx";
import { cue } from "./sfx.ts";
import type { Pop } from "./stage.ts";

interface Plan { card: number; half: number; sapling: boolean; target: Target | null; pay: number[] }
const grow = (trees: Tree[], m: { card: number; half: number; tree: number | null; sapling?: boolean }): Tree[] => {
  if (m.sapling || CARDS[m.card].kind === "tree") return [...trees, { card: m.card, sapling: !!m.sapling, slots: slotsOf() }]; const slot = face(m.card, m.half).slot!;
  return trees.map((t, i) => i === m.tree ? { ...t, slots: { ...t.slots, [slot]: [...t.slots[slot], { card: m.card, half: m.half, turn: 0 }] } } : t);
};
const spots = (trees: Tree[], card: number, half: number): Target[] => { const slot = face(card, half).slot; return slot ? trees.flatMap((t, tree) => fits(t, card, half) ? [{ tree, slot }] : []) : []; };

/** 手牌怎么排：先试一行，不够大就两行，再不够就左右滑。 */
function useHand(n: number) {
  const [el, box] = useState<HTMLDivElement | null>(null), [fit, setFit] = useState({ w: 74, cols: 5, scroll: false });
  useLayoutEffect(() => { if (!el) return; const measure = () => { const W = el.clientWidth - 12, H = el.clientHeight - 4; if (W < 50 || H < 40) return; let best = { w: 0, cols: n || 1, scroll: false }; for (const rows of [1, 2]) { const cols = Math.max(1, Math.ceil(n / rows)), w = Math.min(124, (W - (cols - 1) * 6) / cols, (H - (rows - 1) * 6) / rows / 1.4); if (w > best.w + 2) best = { w, cols, scroll: false }; } if (best.w < 62) best = { w: Math.min(92, (H - 4) / 1.4), cols: n, scroll: true }; setFit(best); }; measure(); const o = new ResizeObserver(measure); o.observe(el); return () => o.disconnect(); }, [n, el]);
  return { box, fit };
}

export function Table({ snap, me, go, busy, note, pop, playing, skip, watching, watch }: { snap: WlSnapshot; me: number; go: (a: WlAction) => Promise<boolean>; busy: boolean; note: string; pop: Pop | null; playing: boolean; skip: () => void; watching: number; watch: (i: number) => void }) {
  const v = snap.view!, mine = v.players[me], myTurn = v.actor === me && me >= 0 && !playing && v.step !== "over", ask = myTurn ? v.ask : null, name = (i: number) => i === me ? "你" : short(snap.players[i].name);
  const [look, setLook] = useState<{ card: number; from: "hand" | "clearing" } | null>(null), [plan, setPlan] = useState<Plan | null>(null), [batch, setBatch] = useState<MolePlay[]>([]), [first, setFirst] = useState<number | null>(null), [hide, setHide] = useState<number[]>([]), [tree, setTree] = useState<number | null>(null), [drag, setDrag] = useState<{ card: number; x: number; y: number; over: string | null } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), cold = useRef(v.winter), clear = () => { setLook(null); setPlan(null); }; cold.current = v.winter;
  useEffect(() => canvas.current ? startAir(canvas.current, () => cold.current) : undefined, []);
  // 换了一步，手上没做完的选择就作废
  const stepKey = [v.turn, v.step, v.ask?.k ?? "", v.actor].join(":"); useEffect(() => { clear(); setBatch([]); setHide([]); setFirst(null); setDrag(null); }, [stepKey]);
  useEffect(() => { if (myTurn && me >= 0) watch(me); }, [myTurn]);
  const mole = ask?.k === "mole", gnat = ask?.k === "gnat", free = ask?.k === "free", raccoon = ask?.k === "raccoon", gone = new Set(batch.flatMap(b => [b.card, ...b.pay])), hand = (mine?.hand ?? []).filter(c => !gone.has(c));
  const myTrees = useMemo(() => batch.reduce(grow, mine?.trees ?? []), [batch, mine]), allowed = (card: number, half: number) => { const f = face(card, half); return free ? has(f.sp, ask.icon) : gnat ? has(f.sp, "bat") : true; };
  const canPlay = myTurn && (v.step === "turn" || free || gnat || mole), others = v.players.filter((_, i) => i !== me).map(p => counted(p.trees)), need = plan ? free || gnat ? 0 : cost(plan.card, plan.half, plan.sapling) : 0, isTree = !!plan && (plan.sapling || CARDS[plan.card].kind === "tree");
  const ready = !!plan && plan.pay.length === need && (isTree || !!plan.target), bonus = plan && !plan.sapling && !free && !gnat ? sp(face(plan.card, plan.half).sp).bonus : undefined, hit = !!plan && matches(plan.card, plan.half, plan.pay), open = plan && !isTree ? spots(myTrees, plan.card, plan.half) : [];
  const base = useMemo(() => me < 0 ? 0 : score(myTrees, 0, others).total, [myTrees, v.seq]), gain = plan && (isTree || plan.target) ? score(grow(myTrees, { card: plan.card, half: plan.half, sapling: plan.sapling, tree: plan.target?.tree ?? null }), 0, others).total - base : null;
  const { box, fit } = useHand(hand.length), left = useSeconds(snap.wait?.seconds, [v.turn, v.step, v.ask?.k, snap.wait?.kind].join(":")), seen = watching >= 0 && watching < v.n ? watching : Math.max(0, me), shownTrees = seen === me ? myTrees : v.players[seen].trees;

  const choose = (card: number, half: number, sapling = false, target: Target | null = null) => { cue("pick"); const o = sapling || CARDS[card].kind === "tree" ? [] : spots(myTrees, card, half); setLook(null); setPlan({ card, half, sapling, target: target ?? (o.length === 1 ? o[0] : null), pay: [] }); if (me >= 0) watch(me); };
  const togglePay = (c: number) => { if (!plan) return; cue(plan.pay.includes(c) ? "drop" : "pick"); setPlan({ ...plan, pay: plan.pay.includes(c) ? plan.pay.filter(x => x !== c) : need === 0 ? [] : [...plan.pay.slice(plan.pay.length >= need ? 1 : 0), c] }); };
  const tapHand = (c: number) => { if (raccoon) { cue("pick"); setHide(l => l.includes(c) ? l.filter(x => x !== c) : [...l, c]); return; } if (plan) { if (plan.card === c) { cue("drop"); setPlan(null); } else if (need) togglePay(c); else { setPlan(null); setLook({ card: c, from: "hand" }); } return; } cue("tap"); setLook(l => l?.card === c ? null : { card: c, from: "hand" }); };
  const send = async (a: Move) => { if (await go(a)) clear(); };
  const confirm = () => {
    if (!plan || !ready) return; const m = { card: plan.card, half: plan.half, tree: isTree ? null : plan.target!.tree };
    if (free) return void send({ type: "FREE", card: m.card, half: m.half, tree: m.tree! });
    if (gnat || mole) { cue("land"); setBatch(b => [...b, { ...m, pay: plan.pay, ...(plan.sapling ? { sapling: true } : {}) }]); setPlan(null); return; }
    void send({ type: "PLAY", ...m, pay: plan.pay, ...(plan.sapling ? { sapling: true } : {}) });
  };
  const finish = () => { if (gnat) void send({ type: "GNAT", plays: batch.map(b => ({ card: b.card, half: b.half, tree: b.tree! })) }); else void send({ type: "MOLE", plays: batch, ...(first !== null ? { order: [first, ...batch.map((_, i) => i).filter(i => i !== first)] } : {}) }); };
  const drawCard = (card?: number) => { cue("tap"); void send({ type: "DRAW", ...(card === undefined ? {} : { card }) }); };

  /* 拖着手牌直接放到树上 */
  const grab = useRef<{ card: number; x: number; y: number; id: number; on: boolean } | null>(null), moved = useRef(false);
  const dropAt = (x: number, y: number, card: number) => {
    const root = canvas.current?.closest(".wl-app"); if (!root) return null; let best: { d: number; tree: number; slot: Slot; half: number } | null = null;
    for (const n of root.querySelectorAll<HTMLElement>(".wl-forest [data-tree]")) { const r = n.getBoundingClientRect(); if (x < r.left - 10 || x > r.right + 10 || y < r.top - 10 || y > r.bottom + 10) continue; CARDS[card].faces.forEach((f, half) => { if (!f.slot || !allowed(card, half) || !fits(myTrees[Number(n.dataset.tree)], card, half)) return; const q = n.querySelector(`[data-slot="${f.slot}"]`)!.getBoundingClientRect(), d = Math.hypot(x - q.left - q.width / 2, y - q.top - q.height / 2); if (!best || d < best.d) best = { d, tree: Number(n.dataset.tree), slot: f.slot, half }; }); }
    if (CARDS[card].kind === "tree" && !best) { const r = root.querySelector(".wl-forest")!.getBoundingClientRect(); if (y > r.top && y < r.bottom && allowed(card, 0) && !free && !gnat) return { tree: -1, slot: "top" as Slot, half: 0 }; } return best as { tree: number; slot: Slot; half: number } | null;
  };
  const down = (e: Ptr, card: number) => { moved.current = false; if (!canPlay || plan || raccoon || e.button) return; grab.current = { card, x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; };
  const move = (e: Ptr) => { const g = grab.current; if (!g || g.id !== e.pointerId) return; if (!g.on) { const dx = e.clientX - g.x, dy = e.clientY - g.y; if (Math.hypot(dx, dy) < 9) return; if (fit.scroll && Math.abs(dx) > Math.abs(dy)) { grab.current = null; return; } g.on = moved.current = true; watch(me); setLook(null); cue("pick"); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } const hitAt = dropAt(e.clientX, e.clientY, g.card); setDrag({ card: g.card, x: e.clientX, y: e.clientY, over: hitAt ? `${hitAt.tree}:${hitAt.slot}:${hitAt.half}` : null }); };
  const up = (e: Ptr) => { const g = grab.current; grab.current = null; setDrag(null); if (!g?.on) return; const hitAt = dropAt(e.clientX, e.clientY, g.card); if (hitAt) choose(g.card, hitAt.half, false, hitAt.tree < 0 ? null : { tree: hitAt.tree, slot: hitAt.slot }); else cue("drop"); };
  const over = drag?.over?.split(":"), dragOpen = drag ? CARDS[drag.card].faces.flatMap((_, h) => allowed(drag.card, h) ? spots(myTrees, drag.card, h) : []) : [], dragTarget = over && Number(over[0]) >= 0 ? { tree: Number(over[0]), slot: over[1] as Slot } : null;

  const waitName = snap.wait ? name(v.actor) : "", full = (mine?.held ?? 0) >= HAND;
  const line = me < 0 ? note || `轮到${name(v.actor)}` : playing ? note : !myTurn ? snap.wait?.kind === "offline" ? `${waitName}掉线了，${left} 秒后电脑代打` : v.ask ? `${waitName}正在想怎么放` : `轮到${waitName}，你可以先看牌` : plan ? !isTree && !open.length ? "没有空位了，换一半或先种棵树" : !isTree && !plan.target ? `点一个亮着的${SPOT[face(plan.card, plan.half).slot!]}` : plan.pay.length < need ? `再点 ${need - plan.pay.length} 张手牌付掉` : "看好了就放下"
    : free ? `免费放一张${ICONS[ask.icon]}牌，它自己的能力不生效` : gnat ? "把手里的蝙蝠放进森林，几只都行" : mole ? "想放几张都行，照常付牌" : raccoon ? "点几张手牌藏进山洞，每张 1 分，再摸同样多张" : v.step === "second" ? "再拿一张：点牌堆，或空地上的牌" : full ? "手牌满 10 张了，要打出一张" : "拿两张牌，或者打出一张";
  const lookFaces = look ? CARDS[look.card].faces : [];

  return <section className="wl-play" data-winter={v.winter} data-late={v.winter === 0 && v.deck < 78 || undefined} data-mine={myTurn || undefined}>
    <div className="wl-sky" aria-hidden="true"><i/><i/><i/></div><canvas className="wl-air" ref={canvas} aria-hidden="true"/>
    <div className="wl-seats" data-many={v.n > 4 || undefined}>{v.players.map((p, i) => <button type="button" key={i} className="wl-seat" data-seat={i} data-now={v.actor === i || undefined} aria-pressed={seen === i} onClick={() => { cue("tap"); watch(i); }}><b>{name(i)}</b><strong key={p.score}>{p.score}</strong><span>{(snap.players[i].auto || !snap.players[i].online) && <small>{snap.players[i].auto ? "代打" : "掉线"}</small>}<i>{p.trees.length} 树 </i><u>{p.held} 牌</u>{p.cave > 0 && <> <em data-cave={i}>洞 {p.cave}</em></>}</span></button>)}</div>
    <div className="wl-middle"><button type="button" className="wl-deck" data-can={myTurn && !v.ask && !plan && !full || undefined} disabled={!myTurn || !!v.ask || !!plan || full || busy} aria-label={`从牌堆摸一张，还剩 ${v.deck} 张`} onClick={() => drawCard()}><CardView id={-1} back/><b>{v.deck}</b></button>
      <div className="wl-clearing"><header><b>空地 {v.clearing.length}/10</b><span className="wl-snow" role="img" aria-label={`下过 ${v.winter} 场雪，第 3 场结束`}>{[0, 1, 2].map(i => <i key={i} data-on={v.winter > i || undefined}><svg viewBox="0 0 24 24"><path d="M12 2V22M3.300 7L20.700 17M20.700 7L3.300 17M9 3.500L12 6L15 3.500M9 20.500L12 18L15 20.500M3.500 11L6.600 9L6.200 5.300M20.500 13L17.400 15L17.800 18.700M20.500 11L17.400 9L17.800 5.300M3.500 13L6.600 15L6.200 18.700" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></i>)}</span></header>
        <div className="wl-row" style={{ "--n": Math.max(1, v.clearing.length) } as CSSProperties}>{v.clearing.map(c => <button type="button" key={c} data-clear={c} aria-pressed={look?.card === c} aria-label={"看空地上的" + CARDS[c].faces.map(f => sp(f.sp).name).join("和")} onClick={() => { cue("tap"); setPlan(null); setLook(l => l?.card === c ? null : { card: c, from: "clearing" }); }}><CardView id={c}/></button>)}{!v.clearing.length && <p>付掉的牌会放在这里，谁都能拿</p>}</div></div></div>
    <div className="wl-stage">{seen !== me && <p className="wl-watching">{name(seen)}的森林{v.players[seen].trees.length > 0 && `，${v.players[seen].trees.length} 棵树`}{v.players[seen].cave > 0 && `，山洞 ${v.players[seen].cave} 张`}{me >= 0 && <button type="button" onClick={() => watch(me)}>回到我的</button>}</p>}
      <Forest key={"forest" + seen} trees={shownTrees} owner={seen} open={seen === me ? drag ? dragOpen : open : undefined} target={drag ? dragTarget : plan?.target} ghost={drag && over ? { card: drag.card, half: Number(over[2]) } : plan} onSlot={t => { if (!plan) return; cue("pick"); setPlan({ ...plan, target: t }); }} onTree={i => { if (plan && !isTree) return; cue("tap"); setTree(i); }} empty={seen === me ? "你的森林还是空的，先种一棵树" : "这里还没有树"}/>
      {pop && <button type="button" className="wl-pop" key={"pop" + pop.id} data-kind={pop.kind} onClick={skip}>{pop.card !== undefined ? <><CardView id={pop.card} half={CARDS[pop.card].faces.length > 1 ? pop.half : undefined}/><span><b>{pop.title}</b>{pop.text}{sp(face(pop.card, pop.half!).sp).name}</span></> : <><strong>{pop.title}</strong><span>{pop.text}</span></>}</button>}
    </div>
    {me >= 0 && <div className="wl-dock" data-look={look ? look.from : undefined}>
      <p className="wl-line" role="status" data-mine={myTurn || undefined}>{line}{snap.wait && snap.wait.kind !== "offline" && !playing && <i data-hurry={left <= 10 || undefined}>{left}</i>}</p>
      {look ? <div className="wl-look"><span className="wl-look-card"><CardView id={look.card}/></span><div className="wl-options">{lookFaces.map((f, half) => { const s = sp(f.sp), n = f.slot ? spots(myTrees, look.card, half).length : 1, price = free || gnat ? 0 : s.cost, no = look.from === "clearing" ? "look" : !canPlay ? "wait" : !allowed(look.card, half) ? `要放${free ? ICONS[ask.icon] : "蝙蝠"}牌` : (free || gnat) && !f.slot ? "这里不能种树" : !n && !myTrees.length ? "先种一棵树" : !n ? `没有空的${SPOT[f.slot!]}` : hand.length - 1 < price ? `还差 ${price - hand.length + 1} 张来付` : "";
        const verb = no === "wait" ? "还没轮到你" : no || (f.slot ? `住进${SPOT[f.slot]}` : "种下") + (price ? `，付 ${price} 张` : "，不用付"); return <div key={half} className="wl-option"><Facts card={look.card} half={half}/>{look.from === "hand" && <button type="button" className="wl-btn main" data-testid={"wl-half-" + half} disabled={!!no} onClick={() => choose(look.card, half)}>{verb}</button>}</div>; })}</div></div>
        : <div className="wl-hand" ref={box} data-scroll={fit.scroll || undefined} style={{ "--w": fit.w + "px", gridTemplateColumns: `repeat(${fit.cols}, var(--w))` } as CSSProperties}>{hand.map(c => { const isPlan = plan?.card === c, paid = plan?.pay.includes(c) || hide.includes(c), good = !!plan && need > 0 && !!bonus && !isPlan && matches(plan.card, plan.half, [c]), off = !plan && (free || gnat) && !CARDS[c].faces.some((_, h) => allowed(c, h) && spots(myTrees, c, h).length); return <button type="button" key={c} data-hand={c} data-plan={isPlan || undefined} data-paid={paid || undefined} data-good={good || undefined} data-off={off || undefined} data-drag={drag?.card === c || undefined} aria-label={CARDS[c].faces.map(f => sp(f.sp).name).join("和") + (paid ? "，选中了" : "")} aria-pressed={isPlan || paid} onPointerDown={e => down(e, c)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { grab.current = null; setDrag(null); }} onClick={() => { if (moved.current) { moved.current = false; return; } tapHand(c); }}><CardView id={c} half={isPlan && !plan.sapling && CARDS[c].faces.length > 1 ? plan.half : undefined}/>{paid && <u>{raccoon ? "藏" : "付"}</u>}</button>; })}{!hand.length && <p>手里没有牌了</p>}</div>}
      <div className="wl-act">{look ? <><button type="button" className="wl-btn" onClick={() => { cue("drop"); setLook(null); }}>收起</button>{look.from === "clearing" ? <button type="button" className="wl-btn main" data-testid="wl-take" disabled={!myTurn || !!v.ask || full || busy} onClick={() => drawCard(look.card)}>{!myTurn ? "还没轮到你" : v.ask ? "先做完这一步" : full ? "手牌满了" : "拿这一张"}</button> : v.step === "turn" && !v.ask || mole ? <button type="button" className="wl-btn" data-testid="wl-sapling" disabled={!canPlay} onClick={() => choose(look.card, 0, true)}>当树苗种，不用付</button> : null}</>
        : plan ? <><button type="button" className="wl-btn" onClick={() => { cue("drop"); setPlan(null); }}>不放了</button><button type="button" className="wl-btn main" data-testid="wl-confirm" disabled={!ready || busy} onClick={confirm}>{ready ? <>{plan.sapling ? "种下树苗" : `放下${sp(face(plan.card, plan.half).sp).name}`}{gain !== null && gain !== 0 && <b className="wl-gain">{gain > 0 ? "+" : ""}{gain} 分</b>}</> : need && plan.pay.length < need ? `付牌 ${plan.pay.length}/${need}` : "选个位置"}</button></>
        : ask ? <>{(gnat || mole) && batch.length > 0 && <button type="button" className="wl-btn" onClick={() => { cue("drop"); setBatch(b => b.slice(0, -1)); setFirst(null); }}>撤回一张</button>}{raccoon ? <button type="button" className="wl-btn main" data-testid="wl-cave" disabled={busy} onClick={() => void send({ type: "CAVE", cards: hide })}>{hide.length ? `藏 ${hide.length} 张，再摸 ${hide.length} 张` : "一张也不藏"}</button> : (gnat || mole) && batch.length ? <button type="button" className="wl-btn main" data-testid="wl-batch" disabled={busy} onClick={finish}>{`就这 ${batch.length} 张`}</button> : <button type="button" className="wl-btn" data-testid="wl-skip" disabled={busy} onClick={() => void send({ type: "SKIP" })}>不放了，继续</button>}</>
        : null}</div>
      {plan && bonus && need > 0 && <p className="wl-tip" data-hit={hit || undefined}>{hit ? "颜色全对，" : <>付的全带<Leaf id={face(plan.card, plan.half).sym}/>，</>}奖励：{bonus.map(b => actText(b)).join("，")}</p>}
      {mole && batch.length > 1 && !plan && !look && <p className="wl-tip wl-order">先结算：{batch.map((b, i) => <button type="button" key={b.card} aria-pressed={(first ?? 0) === i} onClick={() => setFirst(i)}>{b.sapling ? "树苗" : sp(face(b.card, b.half).sp).name}</button>)}</p>}
    </div>}
    {me < 0 && <p className="wl-line">{line}</p>}
    {drag && <span className="wl-drag" data-ok={!!drag.over || undefined} style={{ left: drag.x, top: drag.y, "--w": "84px" } as CSSProperties}><CardView id={drag.card} half={over && CARDS[drag.card].faces.length > 1 ? Number(over[2]) : undefined}/></span>}
    {tree !== null && shownTrees[tree] && <TreeSheet trees={shownTrees} at={tree} others={v.players.filter((_, i) => i !== seen).map(p => counted(p.trees))} close={() => setTree(null)}/>}
  </section>;
}
const TOGETHER = new Set(["chestnut", "salamander", "fireflies", "camberwell", "tortoiseshell", "peacock", "emperor", "fritillary"]);
function TreeSheet({ trees, at, others, close }: { trees: Tree[]; at: number; others: { trees: number; linden: number }[]; close: () => void }) {
  const t = trees[at], s = score(trees, 0, others), all = dwellers([t]), id = treeSp(t), rows = [...(id ? [{ key: t.card, card: t.card, half: 0, where: "" }] : []), ...all.map(d => ({ key: d.card, card: d.card, half: d.half, where: SPOT[d.slot] }))];
  return <Sheet title={treeName(t)} close={close}>{!id && <p>树苗算一棵树，四面都能住，但不算哪一种树。</p>}<ul className="wl-inside">{rows.map(r => { const f = face(r.card, r.half), group = TOGETHER.has(f.sp); return <li key={r.key}><img src={pic(f.sp)} alt=""/><div><Facts card={r.card} half={r.half}/></div><strong>{group ? <small>整套算</small> : <>{s.each.get(r.card) ?? 0}<small>分</small></>}</strong></li>; })}</ul>{!all.length && <p>还没有住户。</p>}</Sheet>;
}
