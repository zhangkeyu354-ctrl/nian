import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Press, type ReactNode } from "react";
import { CHALLENGES, CONS, GEARS, mission, ROLES, YEL, type GearId, type View } from "../../../../packages/bomb-busters/src/engine.ts";
import { EMOTES, type BbAction, type BbSnapshot, type Emote } from "../../../../packages/bomb-busters/src/protocol.ts";
import { haptic, rejectFeedback } from "../feel/index.ts";
import { gearPic, Hat, Pic, pic, rolePic, seatStyle, Seg, short, Tile, wireVal } from "./art.tsx";
import { Device, Grid } from "./Device.tsx";
import { Sheet, useSeconds } from "./parts.tsx";
import { doubt, makePlan, NONE, toggle, type Mode, type Picked } from "./plan.ts";
import { cue } from "./sfx.ts";
import type { Focus, Pop } from "./stage.ts";
import { say, sideText, spotOf, tagSay, thinking, type Name } from "./words.ts";
import { publicSignals } from "./signals.ts";

interface Lens { stand: number; id: number; x: number; y: number }
/** 钳子先架在线上等着：我选好了，或者有人正在报数。真剪的时候由 stage 接过去合上。 */
function Hover({ root, ids, text, grip }: { root: RefObject<HTMLElement | null>; ids: number[]; text: string; grip: boolean }) {
  const [at, setAt] = useState<{ x: number; y: number; w: number; id: number }[]>([]), key = ids.join();
  useLayoutEffect(() => {
    const go = () => { const box = root.current?.getBoundingClientRect(); if (box) setAt(ids.slice(0, 3).flatMap(id => { const r = root.current!.querySelector(`[data-wire="${id}"]`)?.getBoundingClientRect(); return r?.width ? [{ id, x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height * .34, w: Math.max(34, Math.min(74, r.width * 2)) }] : []; })); };
    go(); addEventListener("resize", go); return () => removeEventListener("resize", go);
  }, [key]);
  return <>{at.map((p, i) => <span key={p.id} className="bb-hover" data-grip={grip || undefined} style={{ left: p.x, top: p.y, width: p.w, height: p.w * 2.3, animationDelay: i * 40 + "ms", "--lean": (p.x * 2 < (root.current?.clientWidth ?? 0) ? -1 : 1) * 50 + "deg" } as CSSProperties} aria-hidden="true"><span className="bb-pliers"><i className="l"><Pic src={pic("plier-l")}/></i><i className="r"><Pic src={pic("plier-r")}/></i></span></span>)}{at[0] && text && <span className="bb-guess" aria-hidden="true" style={{ left: at.reduce((a, p) => a + p.x, 0) / at.length, top: at[0].y - 30 }}>{text}？</span>}</>;
}
type State3 = "ok" | "on" | "dim" | "same" | undefined;
/** 一排线。手指按住能左右滑着挑，松手才算点；滑到外面再松手就不算。 */
function Row({ v, i, tall, state, focus, post, tap, look, lens }: { v: View; i: number; tall?: boolean; state: (id: number) => State3; focus: Focus | null; post: Set<number>; tap: (id: number) => void; look: (l: Lens | null) => void; lens: Lens | null }) {
  const s = v.stands[i], ref = useRef<HTMLDivElement>(null), held = useRef<number | null>(null), index = new Map(s.wires.map((w, k) => [w.id, k])), hot = v.danger || 0;
  const find = (e: Press) => { let best: { id: number; r: DOMRect } | null = null, far = 1e9; ref.current?.querySelectorAll<HTMLElement>("[data-wire]").forEach(n => { const r = n.getBoundingClientRect(), d = Math.abs(e.clientX - r.left - r.width / 2); if (d < far) { far = d; best = { id: Number(n.dataset.wire), r }; } }); return best as { id: number; r: DOMRect } | null; };
  const out = (e: Press) => { const r = ref.current!.getBoundingClientRect(); return e.clientY < r.top - 44 || e.clientY > r.bottom + 34; };
  const move = (e: Press) => { if (out(e)) { if (held.current! >= 0) cue("drop"); held.current = -1; look(null); return; } const f = find(e); if (f && f.id !== held.current) { if (held.current !== null) { cue("tap"); haptic("tap"); } held.current = f.id; } if (f) look({ stand: i, id: f.id, x: f.r.left + f.r.width / 2, y: f.r.top }); }, end = () => { held.current = null; look(null); };
  return <div className="bb-row" ref={ref} data-tall={tall || undefined} style={{ "--n": s.wires.length } as CSSProperties} role="group" aria-label="线架"
    onPointerDown={e => { if (e.button) return; try { ref.current?.setPointerCapture(e.pointerId); } catch { /* 老浏览器 */ } move(e); }} onPointerMove={e => { if (held.current !== null) move(e); }} onPointerUp={() => { const id = held.current; end(); if (id !== null && id >= 0) tap(id); }} onPointerCancel={end}>
    {/* The rack frame may be wider than its centered wires. Anchor clues to the actual strip. */}
    <span className="bb-wire-strip" data-linked={s.links.some(l => index.has(l.a) && index.has(l.b)) || undefined}>
      {s.wires.map((w, k) => { const f = focus?.ids.includes(w.id); return <span key={w.id} className="bb-slot" data-focus={f ? focus!.tone : undefined} data-postit={post.has(w.id) && w.tags.some(t => !w.cut || t.k === "cnt") || undefined} data-lens={lens?.id === w.id || undefined}><Tile w={w} tall={tall} pos={k} state={state(w.id)} danger={hot > 0 && w.v === hot && w.c === "b"} press={() => tap(w.id)}/></span>; })}
      {s.links.map(l => { const a = index.get(l.a), b = index.get(l.b); return a === undefined || b === undefined ? null : <span key={l.a + "-" + l.b} className="bb-tie" data-k={l.k} data-tie={l.a + "-" + l.b} style={{ left: `${100 * (a + b + 1) / (2 * s.wires.length)}%` }} aria-label={l.k === "eq" ? "这两根一样" : "这两根不一样"}>{l.k === "eq" ? "＝" : "≠"}</span>; })}
    </span>
  </div>;
}
const Side = ({ v, i }: { v: View; i: number }) => <>{v.stands[i].side.map((t, k) => <span key={k} className="bb-side" data-k={t.k}>{sideText(t)}</span>)}</>;
/** 名牌上的小东西：数字牌、氧气、约束、心 */
function Extras({ v, i, stand }: { v: View; i: number; stand?: number }) {
  const p = v.players[i], out = v.cons.off.includes(i) || v.cons.dead; return <>
    {p.cards.length > 0 && <span className="bb-hold" title="面前的数字牌">{p.cards.map((c, k) => <i key={k} data-off={!c.up && c.v !== null || undefined} data-back={c.v === null || undefined}>{c.v ?? "?"}</i>)}</span>}
    {(v.id === 49 || v.id === 63) && <span className="bb-tank"><Pic src={pic("oxygen")}/>{p.oxy}</span>}
    {p.cons && [31, 61].includes(v.id) && <span className="bb-tagcons" data-off={out || undefined}>{CONS[p.cons].name}</span>}
    {v.id === 71 && stand !== undefined && p.heart === stand && <span className="bb-love" data-heart={stand}><Pic src={pic("heart")} alt="心在这一架"/></span>}</>;
}
const lockText = (g: View["gear"][number], v: View) => { if (!g.id) return "?"; const n = g.lock ?? (g.id === "Y" ? YEL : Number(g.id.split("-")[0])), cut = v.stands.reduce((a, s) => a + s.wires.filter(w => w.cut && (n === YEL ? w.c === "y" : w.c === "b" && w.v === n)).length, 0); return { n, cut: Math.min(2, cut) }; };
function Gears({ v, me, open }: { v: View; me: number; open: (k: GearId | "role") => void }) {
  const p = v.players[me], role = p && v.id !== 27, spent = p?.used && v.id !== 58; if (!v.gear.length && !role) return null;
  return <div className="bb-gears" data-testid="bb-gears">{role && <button type="button" className="bb-gear" data-gear="role" data-role data-st={spent ? "used" : "open"} data-can={!p.skill && !spent || undefined} aria-label={`随身装备：${ROLES[p.role].name}${spent ? "，用过了" : ""}`} onClick={() => open("role")}><Pic src={rolePic(p.role)}/><small>随身</small></button>}
    {v.gear.map((g, i) => { const l = lockText(g, v), st = !g.id ? "down" : g.used ? "used" : g.open ? "open" : "lock"; return <button type="button" key={g.id ?? "d" + i} className="bb-gear" data-gear={g.id ?? undefined} data-st={st} data-can={!g.why || undefined} disabled={!g.id} aria-label={g.id ? `${GEARS[g.id].name}，${g.used ? "用过了" : g.open ? "能用" : "还锁着"}` : "盖着的装备"} onClick={() => { if (g.id) open(g.id); }}>{g.id ? <Pic src={gearPic(g.id)}/> : <b>?</b>}{typeof l !== "string" && (g.used ? <small>用过</small> : g.open ? <small>能用</small> : <small className="bb-lock"><b data-y={l.n === YEL || undefined}>{l.n === YEL ? "黄" : l.n}</b><i data-on={l.cut > 0 || undefined}/><i data-on={l.cut > 1 || undefined}/></small>)}</button>; })}</div>;
}
function useBubbles(snap: BbSnapshot) {
  const [on, setOn] = useState<Record<string, Emote>>({}), seen = useRef<Record<string, number>>({});
  useEffect(() => { for (const p of snap.players) { const e = p.emote; if (!e) continue; if (seen.current[p.id] === undefined && Date.now() - e.at > 6000 || seen.current[p.id] === e.at) { seen.current[p.id] = e.at; continue; } seen.current[p.id] = e.at; cue("say"); setOn(o => ({ ...o, [p.id]: e.k })); setTimeout(() => { if (seen.current[p.id] === e.at) setOn(o => { const { [p.id]: _, ...rest } = o; return rest; }); }, 3600); } }, [snap]);
  return on;
}
/** 任务单：点面板打开，规则、约束、表格都在里面 */
export function Brief({ v, name }: { v: View; name: Name }) {
  const m = mission(v.id), two = v.n === 2, cons = [...new Set([v.cons.cur, ...v.cons.pair, ...v.players.map(p => p.cons)])].filter(c => c !== null); return <div className="bb-order"><p className="bb-story">{m.story}</p><ul>{m.rules.map(r => <li key={r}>{r}</li>)}{two && m.two?.quietCaptain && <li>两个人玩：队长开局不放提示。</li>}</ul>
    {v.chal.length > 0 && <dl>{v.chal.map(c => <div key={c.id} data-done={c.done || undefined}><dt>{CHALLENGES[c.id].name}{c.done && "，完成了"}</dt><dd>{CHALLENGES[c.id].text}{c.nums && `这次是 ${c.nums.join("、")}。`}</dd></div>)}</dl>}
    {cons.length > 0 && <dl>{cons.map(c => <div key={c}><dt>{CONS[c].name}{[31, 61].includes(v.id) && <small>{v.players.flatMap((p, i) => p.cons === c ? [name(i)] : []).join("、")}</small>}</dt><dd>{CONS[c].text}</dd></div>)}</dl>}
    {[68, 69, 70].includes(v.id) && <Grid v={v}/>}</div>;
}

export function Table({ snap, me, go, busy, note, pop, focus, playing, skip }: { snap: BbSnapshot; me: number; go: (a: BbAction) => Promise<boolean>; busy: boolean; note: string; pop: Pop | null; focus: Focus | null; playing: boolean; skip: () => void }) {
  const v = snap.view!, name: Name = i => i === me ? "你" : short(snap.players[i]?.name ?? ""), my = v.players[me], can = v.can, ask = v.ask, root = useRef<HTMLElement>(null);
  const [mode, setMode] = useState<Mode | null>(null), [raw, setRaw] = useState<Picked>(NONE), [lens, setLens] = useState<Lens | null>(null), [card, setCard] = useState<GearId | "role" | "order" | "talk" | null>(null), said = useBubbles(snap), [sure, setSure] = useState<{ why: string; armed: boolean } | null>(null);
  const stepKey = [snap.match, v.id, ask?.id, v.step === "free" ? "free" : v.turn, v.doer * (v.step === "free" ? 0 : 1), v.need, v.step].join(); useEffect(() => { setMode(null); setRaw(NONE); setLens(null); }, [stepKey]);
  // 别人先剪掉了我选中的线，就从选中里拿掉
  const pick = useMemo(() => { const live = new Set(v.stands.flatMap(s => s.wires.filter(w => !w.cut || ask || mode?.k === "gear").map(w => w.id))), own = raw.own.filter(x => live.has(x)), their = raw.their.filter(x => live.has(x)); return own.length === raw.own.length && their.length === raw.their.length ? raw : { ...raw, own, their }; }, [raw, v]);
  // 普通／自由行动中，对局可能先于本机选牌变化；未提交的探测器选择不是存档，
  // 当工具失效、回合切走或出现服务端应答时恢复普通操作，不回滚已经提交的动作。
  const detector = mode?.k === "cut" ? mode.with : undefined;
  const detectorClosed = !!detector && (!can?.turn || !!v.asking || !!(detector === "double" || detector === "triple" ? my?.skill : v.gear.find(g => g.id === detector)?.why));
  useEffect(() => { if (detectorClosed) { setMode(null); setRaw(NONE); setSure(null); } }, [detectorClosed]);
  const plan = playing ? null : makePlan(v, mode, pick, name), off = busy || playing, clear = () => { setMode(null); setRaw(NONE); };
  useEffect(() => setSure(null), [pick, mode, stepKey]); useEffect(() => { if (!sure || sure.armed) return; const t = setTimeout(() => setSure(x => x && { ...x, armed: true }), 420); return () => clearTimeout(t); }, [sure]);
  const wait = snap.wait, sec = useSeconds(wait?.seconds, stepKey + wait?.kind + wait?.seat), clock = useSeconds(snap.clock ?? undefined, "m" + snap.match);
  const start = (m: Mode) => { cue("pick"); setCard(null); setMode(m); setRaw(r => m.k === "cut" && !m.with ? { ...NONE, own: r.own.filter(id => !v.stands.flatMap(s => s.wires).find(w => w.id === id)?.flip).slice(0, 1) } : NONE); };
  const send = async (a: BbAction) => { if (off) return; if (await go(a)) clear(); };
  /** 会当场爆炸的、和桌上提示对不上的，要再点一次「确定」；刚冒出来的那一下不收，免得连点点穿 */
  const press = () => { if (!plan?.move) return; const why = plan.danger ? "按下去就收不回来了，确定吗？" : doubt(v, plan.move, name); if (!sure && why) { cue("warn"); haptic("error"); setSure({ why, armed: false }); return; } if (sure && !sure.armed) return; cue("press"); haptic("tap"); void send(plan.move); };
  const tap = (id: number, mine: boolean) => {
    const w = v.stands.flatMap(s => s.wires).find(q => q.id === id)!; if (playing) { skip(); return; } if (me < 0) return;
    if (!plan) { if (!w.cut && v.step !== "over") { cue("tap"); rejectFeedback(v.doer === me || ask ? "先看下面要做什么" : `等${name(v.asking?.seat ?? v.doer)}`); } return; }
    if (plan.asSeat) return; if (plan.stands && mine) { const k = v.stands.findIndex(s => s.wires.some(q => q.id === id)); if (plan.stands.includes(k)) { cue("pick"); setRaw(r => ({ ...r, seats: [k] })); return; } }
    const next = toggle(plan, pick, id, mine, v); if (next === pick) { cue("bad"); const list = mine ? plan.own : plan.their; rejectFeedback(w.cut && !list?.size ? "这根剪过了" : list?.has(id) ? "已经选够了" : mine ? w.cut ? "这根剪过了" : w.why ?? (w.c === "r" ? "红线不能剪" : plan.own ? "这根现在不能选" : "这一步不用选自己的线") : w.cut ? "这根剪过了" : w.no ?? (plan.their ? w.x ? "带 X 的线不能用装备" : "这根现在不能选" : "这一步不用选队友的线")); return; }
    cue(next.own.length + next.their.length > pick.own.length + pick.their.length || next.own[0] !== pick.own[0] && next.own.length ? mine ? "lift" : "aim" : "drop"); haptic("tap"); setRaw(next);
  };
  // 新手也看得懂：先点了队友的线，再点自己的也行
  const picked = new Set([...pick.own, ...pick.their, ...(mode?.k === "solo" ? mode.fast ? mode.solo.slots.slice(0, 2) : mode.solo.slots : [])]), own0 = pick.own[0] !== undefined ? v.stands.flatMap(s => s.wires).find(w => w.id === pick.own[0]) : undefined;
  const state = (mine: boolean) => (id: number): State3 => { if (picked.has(id)) return "on"; if (!plan) return; const cut = v.stands.some(s => s.wires.some(w => w.id === id && w.cut)); const l = mine ? plan.own : plan.their; if (!l) return plan.stands && mine ? "ok" : mine && plan.their ? "dim" : undefined; if (!l.has(id)) return cut ? undefined : "dim"; if (own0 && !mode && !ask) { const w = v.stands.flatMap(s => s.wires).find(q => q.id === id)!; if (mine && w.c === own0.c && (w.c === "y" || w.v === own0.v)) return "same"; } return "ok"; };
  const aids = publicSignals(v), posted = new Set(aids.post.filter(p => !p.spoken).map(p => p.id));
  const row = (i: number, tall: boolean) => <Row v={v} i={i} tall={tall} state={state(tall)} focus={focus} post={posted} tap={id => tap(id, tall)} look={setLens} lens={lens}/>;
  const others = Array.from({ length: v.n }, (_, k) => me < 0 ? k : (me + 1 + k) % v.n).filter(i => i !== me).flatMap(i => v.players[i].stands.map((s, k) => ({ i, s, k, two: v.players[i].stands.length > 1 })));
  const seatPick = (i: number) => { if (!plan?.seats?.includes(i)) return; cue("pick"); setRaw(r => { const max = plan.seatMax ?? 1, has = r.seats.includes(i); return { ...r, seats: has ? r.seats.filter(x => x !== i) : [...r.seats, i].slice(-max) }; }); };
  const plate = (i: number, first: boolean, stand?: number) => { const p = snap.players[i], q = v.players[i], pickable = first && plan?.seats?.includes(i); return <div className="bb-who" style={seatStyle(i)} data-doer={first && !v.ask && v.step !== "free" && (v.asking ? v.asking.seat : v.doer) === i || undefined} data-out={!q.alive || undefined} data-pick={pickable || undefined} data-on={pickable && pick.seats.includes(i) || undefined} onClick={pickable ? () => seatPick(i) : undefined}>
    {first ? <><span className="bb-hatbox" data-hat={i}><Hat i={i}/></span><b>{name(i)}</b>{i === v.captain && <em>队长</em>}{i !== me && v.id !== 27 && <span className="bb-role" data-used={q.used && v.id !== 58 || undefined} title={ROLES[q.role].name}><Pic src={rolePic(q.role)} alt={ROLES[q.role].name + (q.used && v.id !== 58 ? "，用过了" : "")}/></span>}{!p?.online ? <em data-k="off">离线</em> : p.auto && !p.bot && <em data-k="off">代打</em>}{!q.alive && <em>剪完了</em>}<Extras v={v} i={i} stand={stand}/></> : <><b className="sub">第二架</b>{v.id === 71 && q.heart === stand && <span className="bb-love" data-heart={stand}><Pic src={pic("heart")} alt="心在这一架"/></span>}</>}
    {stand !== undefined && <Side v={v} i={stand}/>}{first && said[p?.id] && <span className="bb-emote" role="status">{said[p.id]}</span>}</div>; };
  const chips: ReactNode[] = [], chip = (k: string, text: string, run: () => void, img?: string, tone?: string) => chips.push(<button type="button" key={k} className="bb-chip" data-tone={tone} data-testid={"bb-chip-" + k} disabled={off} onClick={run}>{img && <Pic src={img}/>}{text}</button>);
  if (can && !ask && !v.asking && !playing && !mode) {
    for (const s of [...can.solos].sort((a, b) => Number(!!a.guess) - Number(!!b.guess))) if (!s.why) chip("solo" + s.val, `${s.guess ? "赌：剪完" : "一次剪完"} ${s.slots.length} 根${s.val === YEL ? "黄线" : " " + s.val}`, () => start({ k: "solo", solo: s }), undefined, s.guess ? "red" : "good"); for (const s of can.fast) if (!s.why && !can.solos.some(q => q.val === s.val && !q.why)) chip("fast" + s.val, `剪两根 ${s.val}`, () => start({ k: "solo", solo: s, fast: true }), gearPic("9-9"));
    for (const s of can.specials) chip(s.k, s.k === "red3" ? "剪三根红线" : s.k === "red1" ? "剪那根红线" : s.k === "yellow1" ? "指出黄线" : s.k === "yellow3" ? "剪三根黄线" : `四根 ${s.val} 一起剪`, () => start({ k: "special", s }), undefined, s.must ? "good" : undefined);
    if (can.red) chip("red", "亮出红线", () => start({ k: "red" }), undefined, "good"); if (can.coffee) chip("coffee", "喝咖啡", () => start({ k: "coffee" }), gearPic("11"));
    if (can.accuse) chip("accuse", "指认短板", () => start({ k: "accuse" })); if (can.cons) chip("cons", "换约束", () => start({ k: "cons" })); if (can.pass) chip("pass", "跳过", () => start({ k: "pass" })); if (can.name) chip("name", "点名", () => start({ k: "name" })); if (can.foul) chip("foul", "有人说了数字", () => start({ k: "foul" }));
  }
  const waitText = v.step === "snip" ? can?.snip ? `谁来剪 ${v.top}？想剪就抢` : `谁有 ${v.top}？等人来抢` : v.asking && v.asking.seat !== me ? thinking(v, v.asking, name) : v.step === "free" ? "你的线剪完了，等队友" : v.players.some(p => p.alive) && my && !my.alive ? `你剪完了。等${name(v.doer)}` : `等${name(v.doer)}剪线`;
  const title = sure ? sure.why : playing ? note || "…" : plan && !(v.step === "snip" && !mode) ? plan.title : waitText, lw = lens && v.stands[lens.stand].wires.find(w => w.id === lens.id), box = root.current?.getBoundingClientRect(), turnMine = !playing && !!plan;
  const seen = card && card !== "order" && card !== "talk" && card !== "role" ? v.gear.find(g => g.id === card) : null, gearGo = (id: GearId) => { if (id === "6" || id === "9") { setCard(null); cue("pick"); void send({ type: "GEAR", id }); } else if (id === "3" || id === "5") start({ k: "cut", with: id }); else if (id === "10") start({ k: "cut", xy: "gear" }); else if (id === "9-9") { const s = can?.fast.find(q => !q.why); if (s) start({ k: "solo", solo: s, fast: true }); } else start({ k: "gear", id }); };
  const roleGo = () => { const r = my!.role; if (r === "double" || r === "triple") start({ k: "cut", with: r }); else if (r === "xy") start({ k: "cut", xy: "role" }); else start({ k: r === "walkie" ? "walkie" : "radar" }); }, stuckMine = can?.stuck && !playing && !ask;
  const grid = ask && !playing && (ask.k === "cell" && v.id !== 68 || ask.k === "link");
  // 看得见钳子架在哪根上，再决定剪不剪
  const aimed = !playing && !ask && (!mode || mode.k === "cut") && pick.their.length ? pick.their : null, hover = focus?.tone === "ask" ? { ids: focus.ids, text: "", grip: true } : aimed ? { ids: aimed, text: own0 ? pick.own.map(id => { const w = v.stands.flatMap(s => s.wires).find(q => q.id === id)!; return w.flip ? pick.val ? say(pick.val) : "" : say(wireVal(w)); }).filter(Boolean).join(" 或 ") : "", grip: busy } : null;
  return <section className="bb-table" ref={root} data-n={v.n} data-rows={others.length} data-mine={my?.stands.length ?? 0} data-turn={turnMine || undefined} data-dark={v.id === 50 || undefined} data-playing={playing || undefined} data-testid="bb-table" data-step={v.step} data-seq={v.seq}>
    <div className="bb-left"><Device v={v} clock={snap.clock === null ? null : clock} open={() => { cue("flip"); setCard("order"); }}/><Gears v={v} me={me} open={k => { cue("tap"); setCard(k); }}/></div>
    {/* 要在图上挑一格的时候，图占线架的位置，按钮留在下面 */}
    {grid ? <div className="bb-stands bb-gridbox"><Grid v={v} picks={ask.picks} on={pick.pick} pick={k => { cue("pick"); setRaw(r => ({ ...r, pick: k })); }}/></div> :
    <div className="bb-stands" style={{ "--r": others.length } as CSSProperties}>{others.map(({ i, s, k, two }) => <article key={s} className="bb-stand" data-stand={s} data-seat={i} data-doer={v.doer === i && v.step === "turn" || undefined} data-tagged={v.stands[s].wires.some(w => w.tags.length) || undefined}>{plate(i, k === 0, s)}{row(s, false)}{two && <span className="sr">{k ? "下面那架" : "上面那架"}</span>}</article>)}</div>}
    <div className="bb-dock" data-ask={ask ? ask.k : undefined}>
      {(aids.radar || aids.post.length > 0) && <div className="bb-public-signals" aria-label="本次公开提示">
        {aids.radar && <div className="bb-public-radar" data-testid="bb-radar-result" aria-label={`雷达 ${aids.radar.value}：${aids.radar.yes.map((yes, i) => name(i) + (yes ? "有" : "无")).join("、")}`}>
          <strong><Pic src={gearPic("8")}/> 雷达 {aids.radar.value}</strong>
          {aids.radar.yes.map((yes, i) => <span key={i} className="bb-radar-seat" data-seat={i} data-has={yes ? "yes" : "no"} title={name(i)}><Hat i={i}/><b>{name(i)}</b><i>{yes ? "有" : "无"}</i></span>)}
        </div>}
        {aids.post.map(p => <div className="bb-public-post" key={p.seq} data-testid="bb-post-result" data-wire-id={p.id} data-spoken={p.spoken || undefined}>
          <Pic src={gearPic("4")}/><span><strong>便签</strong> · {spotOf(v, p.id, name)}{p.spoken && (v.id === 50 ? "（本关不在线上贴提示）" : "（没有实体提示牌，请自己记住）")}</span>
        </div>)}
      </div>}
      <div className="bb-line" onClick={() => { if (playing) skip(); }}><p role="status" data-testid="bb-title" data-sure={!!sure || undefined}><span key={title}>{title}</span></p>{!playing && wait && wait.kind !== "brief" && wait.total > 0 && <span className="bb-count2" data-low={sec <= 10 || undefined} role="img" aria-label={`还有 ${sec} 秒`}><Seg text={String(sec)}/></span>}{me >= 0 && <button type="button" className="bb-talk" aria-label="给大家看表情" aria-expanded={card === "talk"} onClick={() => { cue("tap"); setCard(card === "talk" ? null : "talk"); }}>说</button>}</div>
      {card === "talk" && <div className="bb-emotes" role="group" aria-label="表情">{EMOTES.filter(e => ![44, 49, 63].includes(v.id) || e === "赞").map(e => <button type="button" key={e} onClick={() => { setCard(null); void go({ type: "EMOTE", emote: e }); }}>{e}</button>)}</div>}
      {plan?.vals && <div className="bb-vals" role="group" aria-label="选数字">{plan.vals.map(n => <button type="button" key={n} aria-pressed={pick.val === n} data-y={n === YEL || undefined} onClick={() => { cue("pick"); setRaw(r => ({ ...r, val: n })); }}>{n === YEL ? "黄" : say(n)}</button>)}</div>}
      {plan?.seats && <div className="bb-seats" role="group" aria-label="选人">{plan.seats.map(i => <button type="button" key={i} style={seatStyle(i)} aria-pressed={pick.seats.includes(i)} onClick={() => seatPick(i)}><Hat i={i}/>{i === me ? "我自己" : name(i)}</button>)}</div>}
      {ask?.k === "cons" && pick.pick && <p className="bb-tip">{CONS[pick.pick as "A"].text}</p>}
      {my && <div className="bb-hand" style={seatStyle(me)}>{my.stands.map((s, k) => <article key={s} className="bb-stand" data-stand={s} data-seat={me} data-tagged={v.stands[s].wires.some(w => w.tags.length) || undefined} data-chosen={!!plan?.stands && pick.seats.includes(s) || undefined}>{plate(me, k === 0, s)}{row(s, true)}</article>)}</div>}
      {me >= 0 && <div className="bb-acts">{plan?.picks && !grid && <div className="bb-picks" data-many={plan.picks.length > 5 || undefined} role="group">{plan.picks.map(([k, t]) => <button type="button" key={k} aria-pressed={pick.pick === k} disabled={off} onClick={() => { cue("pick"); setRaw(r => ({ ...r, pick: k })); }}>{t}</button>)}</div>}{chips.length > 0 && !plan?.picks && !plan?.vals && <div className="bb-chips">{chips}</div>}<div className="bb-go">
        {sure ? <button type="button" className="bb-btn" data-testid="bb-rethink" onClick={() => { cue("drop"); setSure(null); }}>再想想</button> : (plan?.back || picked.size > 0 && plan && !playing) && <button type="button" className="bb-btn" data-testid="bb-back" disabled={busy} onClick={() => { cue("drop"); clear(); }}>{plan?.back ? detector ? "取消探测" : "返回" : "重选"}</button>}
        {v.step === "snip" && !mode && can?.snip ? <button type="button" className="bb-btn main" data-testid="bb-go" disabled={off} onClick={() => { haptic("tap"); void send({ type: "SNIP" }); }}>我来剪 {v.top}</button> : <button type="button" className="bb-btn main" data-testid="bb-go" data-danger={plan?.danger || !!sure || undefined} data-ready={!!plan?.move || undefined} data-wait={sure && !sure.armed || undefined} disabled={off || !plan?.move} onClick={press}>{playing ? "看完再动手" : sure ? "确定" : plan ? plan.go : stuckMine ? "没有能剪的" : v.step === "free" && !v.asking ? "等队友" : `等${name(v.asking?.seat ?? v.doer)}`}</button>}
      </div></div>}
    </div>
    {hover && <Hover root={root} {...hover}/>}
    {lens && lw && box && !(lens.stand >= 0 && v.stands[lens.stand].seat === me) && <div className="bb-lens" style={{ left: Math.max(62, Math.min(box.width - 62, lens.x - box.left)), top: Math.max(118, lens.y - box.top - 6) }}><Tile w={{ ...lw, tags: [] }} tall pos={0}/><p><b>左起第 {v.stands[lens.stand].wires.findIndex(w => w.id === lens.id) + 1} 根</b>{lw.tags.map((t, i) => <span key={i}>{tagSay(t)}</span>)}{lw.cut ? <span>剪过了</span> : plan?.their && lw.no ? <span>{lw.no}</span> : null}</p></div>}
    {pop && <div className="bb-pop" key={pop.id} data-kind={pop.kind} aria-hidden="true">{pop.img && <Pic src={pop.img}/>}<b>{pop.title}</b>{pop.text && <small>{pop.text}</small>}</div>}
    {card === "order" && <Sheet title={`第 ${v.id} 关 ${mission(v.id).name}`} close={() => setCard(null)}><Brief v={v} name={name}/></Sheet>}
    {card === "role" && my && <Sheet title={ROLES[my.role].name} close={() => setCard(null)}><div className="bb-gearcard"><Pic src={rolePic(my.role)}/><p>{ROLES[my.role].text}</p></div><button type="button" className="bb-btn main" disabled={off || !!my.skill} onClick={roleGo}>{my.skill === "用过了" ? "这关用过了" : my.skill ?? (playing ? "看完再用" : "现在用")}</button></Sheet>}
    {seen?.id && <Sheet title={GEARS[seen.id].name} close={() => setCard(null)}><div className="bb-gearcard"><Pic src={gearPic(seen.id)}/><p>{GEARS[seen.id].text}</p></div>{!seen.open && <p className="bb-tip">{(l => typeof l === "string" ? "" : `剪掉两根${l.n === YEL ? "黄线" : " " + l.n} 就能用，现在剪了 ${l.cut} 根。`)(lockText(seen, v))}</p>}{me >= 0 && <button type="button" className="bb-btn main" disabled={off || !!seen.why} onClick={() => gearGo(seen.id!)}>{seen.used ? "用过了" : !seen.open ? "还没解锁" : seen.why ?? (playing ? "看完再用" : "现在用")}</button>}</Sheet>}
  </section>;
}
