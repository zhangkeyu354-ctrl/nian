/** 原作牌桌：对手的石头架在上，自己的在下，中间念咒，八个法术钮按数字排好。 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { GOAL, LIFE, neighbour, type WhatEvent, type WhatMove, type WhatOptions, type WhatView } from "../../../../packages/abraca/src/what.ts";
import { unseen } from "../../../../packages/abraca/src/what-bot.ts";
import type { RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import { haptic, toast } from "../feel/index.ts";
import { Hearts, SpellArt, StoneFace, TINT, Wizard } from "./art.tsx";
import { SayBar, Sheet, useFit, useLeft, type Go } from "./kit.tsx";
import { cue } from "./sfx.ts";
import { SPELL } from "./text.ts";

type Snap = RoomSnapshot<WhatView, WhatOptions>;
const NUMS = [1, 2, 3, 4, 5, 6, 7, 8];
/** 念了会怎样，写在按钮上 */
function promise(v: WhatView, me: number, n: number, name: (i: number) => string) {
  const L = name(neighbour(v, me, 1)), R = name(neighbour(v, me, -1)), two = L === R;
  return ({ 1: "别人都掉 1–3 点", 2: "别人都掉 1 点，我回 1 点", 3: "我回 1–3 点", 4: "拿一颗秘密石", 5: two ? `打${L}` : `打${L}和${R}`, 6: `打左边的${L}`, 7: `打右边的${R}`, 8: "我回 1 点" } as Record<number, string>)[n]!;
}
/** 有人刚倒下、这一轮马上结束时，左右先别换人 */
const beside = (v: WhatView, seat: number, d: 1 | -1) => v.opts.last ? neighbour(v, seat, d) : (seat + d + v.seats.length) % v.seats.length;
const say = (e: WhatEvent, name: (i: number) => string) => e.t === "end" ? `${name(e.seat)}${e.why === "stop" ? "收手" : "停下"}${e.drew ? `，补了 ${e.drew} 颗` : ""}`
  : `${name(e.seat)}念「${SPELL[e.n]!.name}」${e.ok ? "，有！" : e.foul ? "，顺序错了" : "，没有"}${e.roll ? `，掷出 ${e.roll}` : ""}${e.hurt.map(([i, d]) => `，${name(i)} −${d}`).join("")}${e.heal ? `，回 ${e.heal}` : ""}${e.owl ? "，拿走一颗秘密石" : ""}`;

export function Table({ snap, me, go, busy, playing, root, say: shout }: { snap: Snap; me: number; go: Go<WhatMove, WhatOptions>; busy: boolean; playing: boolean; root: RefObject<HTMLElement | null>; say: (k: number) => void }) {
  const v = snap.view!, n = v.seats.length, seat = me >= 0 ? me : -1, mine = seat >= 0 && v.turn === seat, name = (i: number) => i === seat ? "我" : snap.players[i]!.name, [pick, setPick] = useState<number | null>(null), [log, setLog] = useState(false), left = useLeft(snap);
  const order = seat >= 0 ? Array.from({ length: n - 1 }, (_, i) => (seat + 1 + i) % n) : v.seats.map((_, i) => i), L = seat >= 0 ? beside(v, seat, 1) : -1, R = seat >= 0 ? beside(v, seat, -1) : -1;
  const remain = seat >= 0 ? unseen(v, seat) : null, low = !v.opts.easy && v.chain ? v.chain : 1, can = mine && !busy && !playing, down = seat >= 0 && v.seats[seat]!.hp <= 0;
  const box = useRef<HTMLElement>(null); useFit(box, [n, mine, v.round]);
  useEffect(() => { setPick(null); }, [v.turn, v.chain, v.round]);
  // 这一回合已经念中的法术
  const from = v.log.findLastIndex(e => e.t === "end") + 1, run = v.log.slice(from).flatMap(e => e.t === "cast" && e.ok ? [e.n] : []), before = v.log.findLast(e => e.t === "cast");
  const cast = (k: number) => { if (can) { setPick(null); void go({ type: "CAST", n: k }); } };
  const refuse = (k: number) => { if (!mine) return toast("还没轮到你"); if (k < low) { cue("bad"); haptic("error"); toast(`接着念只能从小到大：${low} 或更大的`); return true; } return false; };
  const drag = useSpellDrag(root, can, k => { if (!refuse(k)) cast(k); });
  const dry = pick !== null && remain?.[pick] === 0;
  const status = seat < 0 ? `轮到${name(v.turn)}念咒` : down ? "你倒下了，下一轮复活" : !mine ? `${name(v.turn)}${v.chain ? "还在念" : "在想念什么"}` : v.chain ? `念对了！接着念${low === 1 ? "别的" : " " + low + " 或更大的"}，或者收手` : "轮到你，挑一个法术念出来";
  return <section className="ab-table" ref={box} data-n={n} data-mine={mine || undefined}>
    <ol className="ab-foes">{order.map(i => { const p = v.seats[i]!, side = seat < 0 ? "" : i === L && i === R ? "两边都是" : i === L ? "左边" : i === R ? "右边" : ""; return <li key={i} className="ab-foe" data-seat={i} data-turn={v.turn === i || undefined} data-down={p.hp <= 0 || undefined} data-aim={pick !== null && aimed(v, seat, pick).includes(i) || undefined}>
      <span className="ab-face"><Wizard i={i} mood={p.hp <= 0 ? "out" : undefined}/><b title="塔上第几层">{p.score}</b></span>
      <span className="ab-who"><strong>{snap.players[i]!.name}</strong><Hearts hp={p.hp} max={LIFE}/><small>{side && <i data-side={side}>{side}</i>}{!snap.players[i]!.online && <em>掉线</em>}{p.secrets > 0 && <em className="ab-sec" aria-label={`有 ${p.secrets} 颗秘密石`}><StoneFace n={null}/>{p.secrets}</em>}</small></span>
      <span className="ab-rack">{p.stones.map(x => <StoneFace key={x.id} id={x.id} n={x.n}/>)}</span></li>; })}</ol>
    <div className="ab-stage" data-drop="cast">
      <Circle/><div className="ab-pool" aria-label={`石头堆还有 ${v.pool} 颗`}><Pile n={v.pool}/><small>石头堆 {v.pool}</small></div>
      <div className="ab-run" data-many={run.length > 4 || undefined}>{run.length ? run.map((k, i) => <StoneFace key={i} n={k}/>) : before && <p>{say(before, name)}</p>}</div>
      <div className="ab-vault" aria-label={`秘密石还有 ${v.vault} 颗`}><Pile n={v.vault}/><small>秘密石 {v.vault}</small></div>
    </div>
    <div className="ab-status" data-mine={mine || undefined}><button type="button" className="ab-logbtn" onClick={() => { cue("tap"); setLog(true); }}>记录</button><span role="status">{status}</span><b data-hurry={left !== null && left <= 10 || undefined}>{left !== null && !playing ? left + " 秒" : ""}</b></div>
    <div className="ab-book" {...drag}>{NUMS.map(k => { const [c, d] = TINT[k]!, off = mine && k < low, used = v.cast.filter(x => x === k).length + v.removed.filter(x => x === k).length; return <button type="button" key={k} data-spell={k} data-drag={k} style={{ "--c": c, "--d": d } as React.CSSProperties} aria-pressed={pick === k} data-off={off || undefined} data-dry={remain?.[k] === 0 || undefined}
      aria-label={`${k} 号${SPELL[k]!.name}，${SPELL[k]!.short}${remain ? `，还有 ${remain[k]} 颗没露面` : ""}`} onClick={() => { if (refuse(k)) return; cue("pick"); haptic("tap"); setPick(pick === k ? null : k); }}>
      <b>{k}</b><SpellArt n={k}/><strong>{SPELL[k]!.name}</strong><small>{SPELL[k]!.short}</small><span className="ab-pips" aria-hidden="true">{Array.from({ length: k }, (_, i) => <i key={i} data-on={i >= used || undefined}/>)}</span>{remain && <em>{remain[k] ? `藏着 ${remain[k]}` : "全露面了"}</em>}</button>; })}</div>
    {seat >= 0 && <Mine v={v} seat={seat} name={snap.players[seat]!.name} turn={mine} down={down}/>}
    {seat >= 0 && <footer className="ab-acts">{!mine ? <SayBar say={shout}/> : <>
      {v.chain !== null && <button type="button" className="ab-btn" data-testid="ab-stop" disabled={!can} onClick={() => { cue("stop"); void go({ type: "STOP" }); }}>收手，补满石头</button>}
      <button type="button" className="ab-btn main" data-testid="ab-cast" data-dry={dry || undefined} disabled={!can || pick === null} onClick={() => pick !== null && cast(pick)}>{pick === null ? v.chain !== null ? "再挑一个" : "先挑一个法术" : <><b>念「{SPELL[pick]!.name}」</b><small>{dry ? `${pick} 号全露面了，念了一定出包` : promise(v, seat, pick, name)}</small></>}</button></>}</footer>}
    {log && <Sheet title="这一轮的记录" close={() => setLog(false)}>{v.log.length ? <ol className="ab-log">{[...v.log].reverse().map(e => <li key={e.id} data-kind={e.t === "end" ? "end" : e.ok ? "ok" : "bad"}>{say(e, name)}</li>)}</ol> : <p>还没有人念过</p>}{v.removed.length > 0 && <><h3>开局就拿掉的石头</h3><p className="ab-gone">{v.removed.map((k, i) => <StoneFace key={i} n={k}/>)}</p></>}</Sheet>}
  </section>;
}
const aimed = (v: WhatView, seat: number, n: number) => seat < 0 ? [] : n <= 2 ? v.seats.flatMap((p, i) => i !== seat && p.hp > 0 ? [i] : []) : [n === 5 || n === 6 ? neighbour(v, seat, 1) : -1, n === 5 || n === 7 ? neighbour(v, seat, -1) : -1];

/** 自己这排：石头背对自己，念错过的数字记在下面 */
function Mine({ v, seat, name, turn, down }: { v: WhatView; seat: number; name: string; turn: boolean; down: boolean }) {
  const p = v.seats[seat]!, not = [...new Set(p.stones.flatMap(x => x.not))].length > 0;
  return <div className="ab-me" data-seat={seat} data-me="" data-turn={turn || undefined} data-down={down || undefined}>
    <div className="ab-mine"><span className="ab-face"><Wizard i={seat} mood={down ? "out" : undefined}/><b title={`塔上第 ${p.score} 层，${GOAL} 层赢`}>{p.score}</b></span><span className="ab-who"><strong>{name}<small>（我）</small></strong><Hearts hp={p.hp} max={LIFE}/></span>
      <span className="ab-secrets">{p.known?.length ? <><small>我的秘密石</small>{p.known.map((k, i) => <StoneFace key={i} n={k}/>)}</> : <small>{turn ? "石头背对着你，别人都看得见" : "你的石头只有别人看得见"}</small>}</span></div>
    <div className="ab-rack">{p.stones.map(x => <span key={x.id} className="ab-slot"><StoneFace id={x.id} n={x.n}/>{not && x.n === null && <small>{x.not.length ? "不是 " + [...x.not].sort().join(" ") : "新补的"}</small>}</span>)}</div>
  </div>;
}
const Pile = ({ n }: { n: number }) => <span className="ab-pile" data-empty={!n || undefined}>{Array.from({ length: Math.min(4, Math.ceil(n / 3)) || (n ? 1 : 0) }, (_, i) => <StoneFace key={i} n={null} style={{ "--k": i } as React.CSSProperties}/>)}</span>;
const Circle = () => <svg className="ab-circle" viewBox="0 0 200 200" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="100" cy="100" r="95" strokeWidth="3"/><circle cx="100" cy="100" r="84" strokeWidth="1.5"/><path d="M100 16l72.7 126H27.300zM100 184L27.3 58h145.400z" strokeWidth="2.5"/><circle cx="100" cy="100" r="42" strokeWidth="2.5"/></g></svg>;

/** 把法术钮拖到桌子中间也能念 */
function useSpellDrag(root: RefObject<HTMLElement | null>, on: boolean, drop: (n: number) => void) {
  const st = useRef<{ n: number; x: number; y: number; id: number; ghost: HTMLElement | null } | null>(null), skip = useRef(false);
  const over = (x: number, y: number) => { const r = root.current?.querySelector(".ab-stage")?.getBoundingClientRect(); return !!r && x > r.left && x < r.right && y > r.top - 60 && y < r.bottom + 6; };
  const end = (ok: boolean, x = 0, y = 0) => { const s = st.current; st.current = null; if (!s?.ghost) return; s.ghost.remove(); root.current?.removeAttribute("data-dragging"); root.current?.querySelector(".ab-stage")?.removeAttribute("data-over"); skip.current = true; setTimeout(() => { skip.current = false; }, 60); if (ok && over(x, y)) drop(s.n); };
  useEffect(() => { if (!on) end(false); }, [on]);
  return {
    onPointerDown(e: React.PointerEvent) { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-drag]"); if (on && b && e.button === 0) st.current = { n: Number(b.dataset.drag), x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null }; },
    onPointerMove(e: React.PointerEvent) {
      const s = st.current, box = root.current; if (!s || !box || s.id !== e.pointerId) return;
      if (!s.ghost) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10) return; const art = box.querySelector(`[data-spell="${s.n}"] .ab-spell-art`)?.cloneNode(true); s.ghost = document.createElement("div"); s.ghost.className = "ab-held"; s.ghost.style.setProperty("--c", TINT[s.n]![0]); s.ghost.style.setProperty("--d", TINT[s.n]![1]); if (art) s.ghost.append(art); box.append(s.ghost); box.setAttribute("data-dragging", ""); cue("pick"); haptic("tap"); try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 手指已经离开 */ } }
      const r = box.getBoundingClientRect(); s.ghost.style.transform = `translate(${e.clientX - r.left}px,${e.clientY - r.top}px) translate(-50%,-70%)`; box.querySelector(".ab-stage")?.toggleAttribute("data-over", over(e.clientX, e.clientY));
    },
    onPointerUp(e: React.PointerEvent) { end(true, e.clientX, e.clientY); }, onPointerCancel() { end(false); },
    onClickCapture(e: React.MouseEvent) { if (skip.current) { e.stopPropagation(); e.preventDefault(); } },
  };
}
