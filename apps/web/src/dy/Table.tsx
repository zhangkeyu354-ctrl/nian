import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Ptr, type ReactNode } from "react";
import { ANIMALS, CHAM, CRAB, CROC, HERMIT, HALVES, kindOf, MANTIS, mateOf, MONKEY, nameOf, PARROT, PEACOCK, poolOf } from "../../../../packages/collect/src/data.ts";
import type { Move, Side, View } from "../../../../packages/collect/src/engine.ts";
import { PHRASES, type DyAction, type DySnapshot } from "../../../../packages/collect/src/protocol.ts";
import { Card, Crowns, Head, hue, oneAway, short, track, WAY, wayText } from "./bits.tsx";
import { Finale } from "./Finale.tsx";
import { useFlip } from "./flip.ts";
import { fit, TALL } from "./layout.ts";
import { calm, Confirm, Sheet, useSeconds } from "./parts.tsx";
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
  const show = (look: Look, frame: Frame | null) => { try { mark(); } catch { /* 量不到就不飞 */ } setNow({ look, frame, key: ++n.current }); if (frame?.cue) cue(frame.cue); if (frame?.call !== undefined) cue(`call${frame.call}` as "call0", 90); };
  const settle = () => { clearTimeout(timer.current); timer.current = 0; queue.current = []; tail.current = { look: lookOf(latest.current), seq: latest.current.seq }; show(tail.current.look, null); setPlaying(false); };
  const step = () => { const f = queue.current.shift(); if (!f) return settle(); /* 先定好下一步再演，哪怕这一步出错也会往下走 */ timer.current = window.setTimeout(step, f.ms); show(f.look, f); };
  // 要在画到屏幕上以前就排好队，不然会先闪一下“新的步骤配旧的牌”
  useLayoutEffect(() => {
    if (first.current) { first.current = false; if (v.seq === 1) { tail.current = { look: { ...lookOf(v), rows: v.rows.map(() => []) }, seq: 0 }; } else return; }
    if (v.seq === tail.current.seq) { if (!timer.current) { tail.current.look = lookOf(v); setNow(o => ({ look: lookOf(v), frame: null, key: o.key })); } return; }
    const f = document.hidden ? [] : script(tail.current, v, name, me); if (!f.length || queue.current.reduce((a, x) => a + x.ms, 0) > 8000) { settle(); return; }
    tail.current = { look: f[f.length - 1].look, seq: v.seq }; queue.current.push(...f); if (!timer.current) { setPlaying(true); step(); }
  }, [v]);
  useEffect(() => { const back = () => { if (!document.hidden && timer.current) settle(); }; document.addEventListener("visibilitychange", back); return () => { document.removeEventListener("visibilitychange", back); clearTimeout(timer.current); timer.current = 0; }; }, []);
  return { ...now, playing };
}

interface RowProps { seat: number; cards: number[]; min: number; own?: boolean; edge?: number; marks: (c: number, i: number) => Record<string, true | undefined>; can: (c: number) => boolean; tap: (c: number) => void; children?: (left: number, right: number, w: number) => ReactNode }
/** 一个人的牌列 */
function Row({ seat, cards, min, own, edge = 0, marks, can, tap, children }: RowProps) {
  const [ref, S] = useSize<HTMLDivElement>(), f = fit(cards.length, S.W - edge * 2, S.H - 8, min);
  return <div className="dy-row" ref={ref} data-row={seat} data-spot={"row-" + seat} data-own={own || undefined} style={{ "--w": f.w + "px" } as CSSProperties}>
    {S.W > 0 && cards.map((c, i) => <button type="button" key={c} className="dy-slot" data-c={c} data-testid={"dy-card-" + c} {...marks(c, i)} data-can={can(c) || undefined} style={{ left: edge + f.at[i], zIndex: i + 1, "--i": i } as CSSProperties} aria-label={`${nameOf(kindOf(c))}，第 ${i + 1} 张`} onClick={() => tap(c)}><Card c={c} name={own && f.step > 44}/></button>)}
    {S.W > 0 && children?.(edge + (f.at[0] ?? S.W / 2 - edge), edge + (cards.length ? f.at[cards.length - 1] + f.w : S.W / 2 - edge), f.w)}
  </div>;
}

export function Table({ snap, me, go, busy, host, party }: { snap: DySnapshot; me: number; go: (a: DyAction) => Promise<boolean>; busy: boolean; host: boolean; party: boolean }) {
  const v = snap.view!, root = useRef<HTMLElement>(null), name = useCallback((i: number) => i === me ? "你" : short(snap.players[i]?.name ?? ""), [me, snap.players]), flip = useRef<() => void>(() => {});
  const { look, frame, key, playing } = useStage(v, me, name, () => flip.current()); flip.current = useFlip(root, frame, key);
  const [sel, setSel] = useState<number | null>(null), [to, setTo] = useState<number | null>(null), [bet, setBet] = useState<number | null>(null), [sent, setSent] = useState(false), [talk, setTalk] = useState(false), [log, setLog] = useState(false), [info, setInfo] = useState<number | null>(null), [drag, setDrag] = useState<{ x: number; y: number; at: Side | 0 | 1 | null } | null>(null), [ask, setAsk] = useState<{ title: string; text: string; yes: string; go: DyAction } | null>(null);
  const start = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null), swallow = useRef(false), team = v.opts.team, n = snap.players.length;
  const mine = v.active === me && me >= 0 && !playing && !sent && !busy, step = v.step, power = step === "power" ? kindOf(v.played!) : -1, secs = useSeconds(snap.wait?.seconds, `${v.seq}:${v.step}:${snap.wait?.offline ?? ""}`);
  const reset = () => { setSel(null); setTo(null); setBet(null); };
  // 桌面往前走了：手上选到一半的、拖到一半的、问到一半的都收起来
  useEffect(() => { reset(); setSent(false); setAsk(null); setDrag(null); start.current = null; }, [v.seq, v.step, v.turn]);
  // 送出去了却一直没动静，就把按钮还给他
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(false), 9000); return () => clearTimeout(t); }, [sent]);
  const turn = v.active === me && step === "draw" && !playing; useEffect(() => { if (turn) cue("turn"); }, [turn ? v.turn : -1]);
  /** 上一下还没送到时，再点多少下都不算 */ const flying = useRef(false);
  const act = async (a: DyAction) => { if (flying.current) return; flying.current = true; setSent(true); try { if (!await go(a)) setSent(false); } catch { setSent(false); } finally { flying.current = false; } };
  const play = (m: Move) => { if (mine) void act({ ...m, at: v.seq }); };
  // 半冠从牌堆边飞到赢家那里
  useLayoutEffect(() => {
    const p = frame?.prize, el = root.current, air = el?.querySelector(".dy-air"), a = el?.querySelector('[data-spot="bank"]')?.getBoundingClientRect(), b = p && el?.querySelector(`[data-spot="crowns-${p.seat}"]`)?.getBoundingClientRect(); if (!p || !el || !air || !a || !b || calm() || document.hidden) return;
    const base = el.getBoundingClientRect(), d = document.createElement("i"); d.className = "dy-prize"; if (!p.full) d.dataset.half = "l"; air.append(d); const at = (r: DOMRect, s: number, up = 0) => `translate(${r.left + r.width / 2 - base.left - 60}px,${r.top + r.height / 2 - base.top - 50 - up}px) scale(${s})`;
    try { const run = d.animate([{ transform: at(a, .3), opacity: 0 }, { transform: at(a, 1.1, 20), opacity: 1, offset: .3 }, { transform: at(b, .9, 60), offset: .75 }, { transform: at(b, .25), opacity: .6 }], { duration: 950, easing: "cubic-bezier(.3,.05,.2,1)", fill: "both" }); run.onfinish = run.oncancel = () => d.remove(); } catch { d.remove(); }
  }, [key]);

  if (v.step === "over" && !playing) return <><Finale v={v} players={snap.players} me={me}>{party ? <p>{host ? "回到房间可以再来一局" : "等房主回到房间"}</p> : host || !snap.players.some(p => p.host && p.online) ? <><button type="button" className="dy-btn main" data-testid="dy-again" disabled={busy} onClick={() => { cue("tap"); void go({ type: "START" }); }}>再来一局</button><button type="button" className="dy-btn" disabled={busy} onClick={() => { cue("sheet"); setAsk({ title: "回去改玩法、换人？", text: "所有人都会离开这个结算页，回到准备的地方。", yes: "回去改", go: { type: "LOBBY" } }); }}>改玩法、换人</button></> : <p role="status">等房主开下一局</p>}</Finale>
    {ask && <Confirm title={ask.title} text={ask.text} yes={ask.yes} no={() => setAsk(null)} ok={() => { const a = ask.go; setAsk(null); void go(a); }}/>}</>;

  /* ── 手边的预览 ── */
  const from = sel === null ? -1 : look.rows.findIndex(r => r.includes(sel)), rows = power === CRAB && sel !== null && to !== null && from >= 0 && !playing ? look.rows.map((r, i) => { if (i !== from) return r; const x = r.filter(c => c !== sel); x.splice(to, 0, sel); return x; }) : look.rows;
  const own = me >= 0 ? rows[me] : [], held = look.held, keep = mine && (step === "choose" || step === "place") && held !== null, left = keep ? wayText([held, ...own]) : "", right = keep ? wayText([...own, held]) : "";
  /** 打出变色龙会和自己那只碰头 */ const clash = keep && kindOf(held) === CHAM && own.some(c => kindOf(c) === CHAM);
  const pick = mine && step === "power" && [CROC, MANTIS, CRAB, MONKEY, PEACOCK].includes(power), can = (row: number, c: number) => pick && (power === MANTIS ? row === me : power === PEACOCK ? true : power === CRAB ? look.rows[row].length > 1 : c !== v.played);
  const tapCard = (row: number, c: number) => {
    if (!can(row, c)) { if (!pick) { cue("sheet"); setInfo(kindOf(c)); } return; } cue("tap");
    if (power === CRAB && sel !== null && row === from) { const at = rows[row].indexOf(c); if (c === sel) { if (to === null) setSel(null); setTo(null); } else setTo(at === look.rows[from].indexOf(sel) ? null : at); return; }
    setTo(null); setSel(sel === c ? null : c);
  };
  /** 现在点一摞牌会发生什么。没有就是不能点 */
  const deckDo = (d: number): { text: string; go: () => void } | null => {
    if (!mine) return null; const other = d ? "左" : "右";
    if (step === "draw") return look.decks[d] ? { text: "翻这摞", go: () => play({ type: "DRAW", deck: d }) } : null;
    if (step === "choose" && look.decks[0] + look.decks[1] > 0) return { text: "放回这摞", go: () => { const go = { type: "BACK" as const, deck: d, at: v.seq }; if (left || right) setAsk({ title: "这张能凑成", text: `把${nameOf(kindOf(held!))}放在${left ? "左" : "右"}边就是${left || right}。真的放回去，改翻${other}边那摞？`, yes: "放回去", go }); else void act(go); } };
    if (step === "put") return { text: "放回这摞", go: () => play({ type: "PUT", deck: d }) };
    if (step === "pair") return { text: "塞到底下", go: () => play({ type: "PAIR", deck: d }) };
    if (sel !== null && (power === CROC || power === MANTIS)) return { text: "塞到底下", go: () => play({ type: "BITE", card: sel, deck: d }) };
    if (sel !== null && power === PEACOCK) return { text: "用这摞换", go: () => play({ type: "TRADE", card: sel, deck: d }) };
    if (bet !== null && power === PARROT && look.decks[d]) return { text: "翻这摞", go: () => play({ type: "GUESS", kind: bet, deck: d }) }; return null;
  };

  /* ── 拖着翻出来的牌：拖到自己那列的左半边、右半边，或者拖回一摞 ── */
  const under = (x: number, y: number): Side | 0 | 1 | null => { const hit = (q: string) => { const r = root.current?.querySelector(q)?.getBoundingClientRect(); return r && x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14 ? r : null; }, r = hit(".dy-mine"); if (r) return x < r.left + r.width / 2 ? "l" : "r"; if (step === "choose") for (const d of [0, 1] as const) if (hit(`[data-spot="deck-${d}"]`)) return d; return null; };
  const down = (e: Ptr) => { if (!keep || e.button || start.current?.on) return; start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; };
  const move = (e: Ptr) => { const s = start.current; if (!s || s.id !== e.pointerId) return; if (!s.on) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 9) return; s.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); cue("tap"); } setDrag({ x: e.clientX, y: e.clientY, at: under(e.clientX, e.clientY - 20) }); };
  const up = (e: Ptr) => { const s = start.current; if (!s || s.id !== e.pointerId) return; start.current = null; if (!s.on) return; swallow.current = true; setTimeout(() => { swallow.current = false; }, 60); setDrag(null); if (e.type === "pointercancel") return; const at = under(e.clientX, e.clientY - 20); if (at === "l" || at === "r") play({ type: "KEEP", side: at }); else if (at !== null) deckDo(at)?.go(); };

  /* ── 该说的话 ── */
  const shine = frame?.shine ?? ((!playing && step === "round" || frame?.cue === "win") && v.last?.seat != null ? { seat: v.last.seat, proofs: v.last.proofs } : null), lit = new Set(shine?.proofs[0]?.at), on = playing ? frame?.who ?? v.active : step === "round" ? -1 : v.active, who = name(v.active), a = (k: number) => nameOf(k);
  const target = sel !== null ? a(kindOf(sel)) : "";
  const say = ((): [string, string?] => {
    if (playing) return [frame?.note ? `${name(frame.note.seat)}${/^两只/.test(frame.note.text) ? "的" : ""}${frame.note.text}` : on === me ? "你的回合" : `${name(on)}的回合`];
    if (snap.wait?.offline != null) return [`${name(snap.wait.offline)}掉线了，等一会儿由电脑代打`];
    if (step === "round") return v.last?.seat == null ? ["牌翻完了，这一轮没人赢", "大家的牌收回去，重新来一轮"] : [`${name(v.last.seat)}${v.last.proofs.map(p => WAY[p.way]).join("、")}，拿到${v.last.full ? "整冠" : "一枚半冠"}`, "两枚半冠或一枚整冠就赢下全场"];
    if (v.active !== me) return [`${who}${{ draw: "在选翻哪一摞", choose: `翻出${held === null ? "一张" : a(kindOf(held))}，在想要不要`, place: "必须收下这张", power: `在用${power >= 0 ? a(power) : ""}的本事`, put: "没猜中，在放回去", pair: "在收走两只变色龙", round: "", over: "" }[step]}`];
    switch (step) {
      case "draw": return ["轮到你，点一摞翻一张"];
      case "choose": return [clash ? "收下会和你那只变色龙碰头，两只都要走" : `翻出${a(kindOf(held!))}，要就放到左边或右边`, "不要就放回一摞，改翻另一摞，那张必须收下"];
      case "place": return [`这张${a(kindOf(held!))}必须收下，放左边还是右边`, clash ? "会和你那只变色龙碰头，两只都要走" : ANIMALS[kindOf(held!)].power];
      case "put": return [`没猜中，把${a(kindOf(held!))}放回哪一摞顶上`];
      case "pair": return [`${v.rows.findIndex(r => r.filter(c => kindOf(c) === CHAM).length > 1) === me ? "你的" : ""}两只变色龙碰头了，塞到哪一摞底下`];
      case "power": switch (power) {
        case CROC: return sel === null ? ["鳄鱼：点一张牌叼走", "谁的都行，自己的也行"] : [`叼走${target}，塞到哪一摞底下`];
        case MANTIS: return sel === null ? ["螳螂：点自己的一张牌拿掉", "必须拿掉一张，可以是螳螂自己"] : [`拿掉${target}，塞到哪一摞底下`];
        case PEACOCK: return sel === null ? ["孔雀：点一张要换掉的牌", "谁的都行"] : [`${target}塞到一摞底下，翻这摞的顶牌顶替`];
        case CRAB: return sel === null ? ["螃蟹：点一张要挪的牌", "谁的都行，只能在同一列里挪"] : to === null ? [`把${target}挪到哪里？点同一列的另一张`] : [`${target}挪到第 ${to + 1} 张`, wayText(rows[from]) ? `挪好就是${wayText(rows[from])}` : undefined];
        case MONKEY: return sel === null ? ["猴子：点一张牌，和猴子换位置", "谁的都行"] : [`猴子和${name(from) === "你" ? "你的" : name(from) + "的"}${target}换位置`, ((): string | undefined => { const r = look.rows.map(x => x.map(c => c === sel ? v.played! : c === v.played ? sel : c)), w = r.map(wayText), i = w.findIndex((x, i) => x && i === me); return i >= 0 ? `换好你就是${w[i]}` : undefined; })()];
        case PARROT: return bet === null ? ["鹦鹉：猜一种动物"] : [`猜${a(bet)}，翻哪一摞`];
        case HERMIT: return ["寄居蟹找到了螃蟹", "可以再来一回合"];
      }
    } return [""];
  })();
  const pct = snap.wait && !playing ? secs / snap.wait.total : 0, last = v.log.findLast(x => !["turn", "skip", "refill", "draw"].includes(x.b.t));
  const marks = (row: number) => (c: number, i: number) => ({ "data-grab": frame?.grab?.includes(c) || undefined, "data-actor": frame?.actor === c || !playing && step === "power" && v.played === c || undefined, "data-sel": !playing && sel === c || undefined, "data-lit": shine?.seat === row && lit.has(i) || undefined, "data-dim": shine && !(shine.seat === row && lit.has(i)) || mine && (pick && !can(row, c) && v.played !== c || power === CRAB && sel !== null && row !== from) || undefined, "data-pair": !playing && step === "pair" && kindOf(c) === CHAM && v.rows[row].filter(x => kindOf(x) === CHAM).length > 1 || undefined }) as Record<string, true | undefined>;
  const flag = (i: number) => { if (step === "round" || shine) return null; const w = wayText(look.rows[i]); return w && (v.active !== i || playing) ? <em className="dy-flag" data-hot>{i === me ? `${w}了，撑到你回合结束` : `${w}了，快拦`}</em> : !w && oneAway(look.rows[i], v.opts) ? <em className="dy-flag">差一张</em> : null; };
  const bubble = (i: number) => { const s = snap.chat.at(-1); return <>{frame?.note?.seat === i && <em className="dy-note" key={"n" + key}>{frame.note.text}</em>}{s?.seat === i && <em className="dy-say" key={"s" + s.id}>{PHRASES[s.n]}</em>}</>; };
  const order = Array.from({ length: n }, (_, i) => (Math.max(0, me) + (me < 0 ? 0 : 1) + i) % n).filter(i => i !== me);
  const band = (i: number) => { const p = snap.players[i]; return <li key={i} style={hue(i, team)} data-on={on === i || undefined} data-off={!p.online || undefined} data-win={shine?.seat === i || undefined}>
    <div className="dy-who"><b>{short(p.name)}</b>{(p.auto || team && me >= 0 && mateOf(me) === i || !p.online) && <small>{!p.online ? "掉线" : p.auto ? "代打" : "队友"}</small>}<Crowns halves={look.halves[i]} full={look.full === i} spot={"crowns-" + i}/></div>
    <Row seat={i} cards={rows[i]} min={30} marks={marks(i)} can={c => can(i, c)} tap={c => tapCard(i, c)}/>{flag(i)}{bubble(i)}</li>; };
  const deck = (d: 0 | 1) => { const x = deckDo(d); return <button type="button" className="dy-deck" key={d} data-spot={"deck-" + d} data-testid={"dy-deck-" + d} data-can={!!x || undefined} data-over={drag?.at === d || undefined} disabled={!x} aria-label={`${d ? "右边" : "左边"}那摞，${look.decks[d]} 张${x ? "，" + x.text : ""}`} onClick={() => { cue("tap"); x?.go(); }}><span className="dy-stack" data-n={Math.min(3, Math.ceil(look.decks[d] / 11))}><i/><b>{look.decks[d]}</b></span><em>{x?.text ?? " "}</em></button>; };
  const side = (s: Side, x: number, w: number) => { const way = s === "l" ? left : right; return <button type="button" className="dy-end" key={s} data-side={s} data-one={!own.length || undefined} data-testid={"dy-keep-" + s} data-win={way && !clash ? true : undefined} data-over={drag?.at === s || undefined} style={{ [s === "l" ? "right" : "left"]: s === "l" ? `calc(100% - ${x - 6}px)` : x + 6, height: Math.min(w * TALL, 150) }} onClick={() => play({ type: "KEEP", side: s })}><span>{own.length ? s === "l" ? "放左边" : "放右边" : "放这里"}</span>{way && !clash && <b>{way}</b>}</button>; };
  const readied = v.ready.includes(me);

  return <section className="dy-table" ref={root} data-testid="dy-table" data-n={n} data-me={me >= 0 || undefined} data-turn={v.active === me && step !== "round" || undefined} data-step={playing ? "play" : v.step} data-seq={v.seq} data-power={!playing && power >= 0 ? power : undefined}>
    <ul className="dy-foes" data-count={order.length}>{order.map(band)}</ul>
    <div className="dy-mid">
      <div className="dy-bank" data-spot="bank" role="img" aria-label={`还剩半冠 ${look.pool} 枚${look.full === null ? "，整冠 1 枚" : ""}`}><span>{Array.from({ length: HALVES }, (_, i) => <i key={i} className="dy-crown" data-half={i % 2 ? "r" : "l"} data-has={i < look.pool || undefined}/>)}</span><i className="dy-crown" data-full data-has={look.full === null || undefined}/><small>第 {v.round} 轮</small></div>
      {deck(0)}
      <div className="dy-held" data-spot="held" data-must={step === "place" && !playing || undefined}>{held !== null ? <span className="dy-slot" key={held} data-c={held} data-drag={drag ? true : undefined} data-can={keep || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!swallow.current) { cue("sheet"); setInfo(kindOf(held)); } }}><Card c={held} name/><i className="dy-back"/></span> : turn ? <strong key={v.turn}>轮到你</strong> : null}</div>
      {deck(1)}
      <div className="dy-side"><button type="button" className="dy-btn quiet" onClick={() => { cue("sheet"); setTalk(true); }}>说话</button><button type="button" className="dy-btn quiet" onClick={() => { cue("sheet"); setLog(true); }}>记录</button></div>
    </div>
    {me >= 0 && <div className="dy-mine" style={hue(me, team)} data-on={on === me || undefined} data-win={shine?.seat === me || undefined}><div className="dy-who"><b>你</b><Crowns halves={look.halves[me]} full={look.full === me} spot={"crowns-" + me}/>{track(own).map(t => <small key={t}>{t}</small>)}{flag(me)}</div>
      <Row seat={me} cards={own} min={46} own edge={keep ? 52 : 7} marks={marks(me)} can={c => can(me, c)} tap={c => tapCard(me, c)}>{(l, r, w) => keep ? own.length ? <>{side("l", l, w)}{side("r", r, w)}</> : side("l", l + 40, Math.max(w, 60)) : null}</Row>{bubble(me)}</div>}
    <div className="dy-dock" data-testid="dy-dock">
      <p role="status" data-testid="dy-status" data-mine={v.active === me && !playing && step !== "round" || undefined}><b key={say[0]}>{say[0]}</b>{say[1] && <small>{say[1]}</small>}{!say[1] && v.active !== me && !playing && last && <small>{story(last.b, name)}</small>}{pct > 0 && <i className="dy-time" data-hot={secs <= 10 || undefined} style={{ "--p": pct } as CSSProperties}/>}{pct > 0 && secs <= 10 && <em>{secs}</em>}</p>
      {mine && power === PARROT && <div className="dy-bets" role="group" aria-label="猜哪一种">{poolOf(v.opts).map(k => <button type="button" key={k} data-testid={"dy-bet-" + k} aria-pressed={bet === k} aria-label={a(k)} onClick={() => { cue("tap"); setBet(bet === k ? null : k); }}><Head k={k}/><small>{a(k)}</small></button>)}</div>}
      {mine && step === "power" && <div className="dy-acts">{power === HERMIT && <button type="button" className="dy-btn main" data-testid="dy-again-turn" onClick={() => play({ type: "AGAIN" })}>再来一回合</button>}
        {power === CRAB && to !== null && <button type="button" className="dy-btn main" data-testid="dy-shift" onClick={() => play({ type: "SHIFT", card: sel!, to })}>就挪到这里</button>}
        {power === MONKEY && sel !== null && <button type="button" className="dy-btn main" data-testid="dy-swap" onClick={() => play({ type: "SWAP", card: sel })}>换过来</button>}
        {power !== MANTIS && <button type="button" className="dy-btn" data-testid="dy-skip" onClick={() => play({ type: "SKIP" })}>{power === HERMIT ? "到此为止" : power === PARROT ? "不猜" : "不用本事"}</button>}</div>}
      {step === "round" && !playing && me >= 0 && <div className="dy-acts"><button type="button" className="dy-btn main" data-testid="dy-ready" disabled={busy || readied} onClick={() => { cue("tap"); void go({ type: "READY" }); }}>{readied ? `等其他人，${v.ready.length} / ${n}` : "看好了，下一轮"}</button></div>}
      {me < 0 && <p>你在旁观</p>}
    </div>
    {frame?.banner && <div className="dy-banner" key={"b" + frame.banner.text} data-tone={frame.banner.tone}><span>{frame.banner.kind !== undefined && <Head k={frame.banner.kind}/>}{frame.banner.crown && <i className="dy-crown" data-has data-full={frame.banner.crown === "full" || undefined} data-half={frame.banner.crown === "half" ? "l" : undefined}/>}{frame.banner.text}</span></div>}
    {drag && held !== null && <span className="dy-drag" style={{ left: drag.x - (root.current?.getBoundingClientRect().left ?? 0), top: drag.y - (root.current?.getBoundingClientRect().top ?? 0) }} data-over={drag.at !== null || undefined}><Card c={held}/></span>}
    <div className="dy-air" aria-hidden="true"/>
    {ask && mine && <Confirm title={ask.title} text={ask.text} yes={ask.yes} no={() => setAsk(null)} ok={() => { const x = ask.go; setAsk(null); void act(x); }}/>}
    {info !== null && <Sheet title={ANIMALS[info].name} close={() => setInfo(null)}><div className="dy-info"><Card c={info * 8}/><div><b>{ANIMALS[info].when}</b><p>{ANIMALS[info].power}</p></div></div></Sheet>}
    {talk && <Sheet title="说一句" close={() => setTalk(false)}><div className="dy-talk">{PHRASES.map((t, i) => <button type="button" className="dy-btn" key={t} disabled={busy} onClick={() => { cue("say"); setTalk(false); void go({ type: "SAY", n: i }); }}>{t}</button>)}</div></Sheet>}
    {log && <Sheet title="刚才发生的事" close={() => setLog(false)}><ol className="dy-log">{[...v.log].reverse().map(x => ({ q: x.seq, t: story(x.b, name) })).filter(x => x.t).map(x => <li key={x.q}>{x.t}</li>)}</ol></Sheet>}
  </section>;
}
