import { useEffect, useRef, useState } from "react";
import { CARDS } from "../../../../packages/muffin-time/src/cards.ts";
import type { Move, Params, View } from "../../../../packages/muffin-time/src/engine.ts";
import { Card } from "./Card.tsx";
import { Fuse, Puff, Seg, Sheet } from "./parts.tsx";
import { fill, lacking, marks, People, Plan } from "./Plan.tsx";
import { cue } from "./sfx.ts";
import { ARM, nameOf, POSES, RPS } from "./words.ts";

import { responseContext } from "./public-play.ts";

type P = { v: View; me: number; names: string[]; go: (m: Move) => void; busy: boolean; left: number; total: number };
const LIVE_RULE: Partial<Record<string, string>> = { race: "按钮一亮就按，最慢的人弃 3 张", duel: "按钮一亮就按，快的人摸 3 张", stop: "心里数到 8 秒按下去，最接近的人摸 3 张" };

/** 别人出牌了，手里有能反击的 */
export function Answer({ v, me, names, go, busy, left, total }: P) {
  const a = v.ask as Extract<View["ask"], { k: "window" }>, p = v.plays.find(x => x.id === a.p)!, can = a.can ?? [], [on, setOn] = useState<number | null>(can.length === 1 ? can[0] : null), [x, setX] = useState<Params>({}), call = p.kind === "call", full = on === null ? x : fill(v, me, on, x), why = on === null ? "先选一张" : lacking(v, me, on, full);
  const mine = p.hits.filter(h => h.w === me).map(h => h.k === "drop" ? h.n > 90 ? "你要弃光手牌" : `你要弃 ${Math.min(h.n, v.sizes[me])} 张` : h.k === "steal" && h.t !== me ? h.n > 90 ? `${names[h.t]}拿走你的整手牌` : `${names[h.t]}抽走你 ${Math.min(h.n, v.sizes[me])} 张` : h.k === "skip" ? "你下一回合跳过" : h.k === "draw" ? `你摸 ${h.n} 张` : "").filter(Boolean);
  const info = responseContext(p, v, i => i === me ? "你" : names[i]);
  return <div className="mt-veil" role="dialog" aria-label="要反击吗"><div className="mt-head"><Puff i={p.by} n={v.sizes[p.by]}/><div className="mt-play-context"><b>{info.speaker}{call ? "喊了" : "打出"}{info.title}</b>{info.prior && <span>{info.prior}</span>}{!(info.prior && info.targets === "回应前一张牌") && <span>{info.targets}</span>}{info.copied && <span>{info.copied}</span>}</div></div>
    <div className="mt-duel">{call ? <span className="mt-shout"><Puff i={p.by} n={v.sizes[p.by]}/></span> : <Card c={p.c} big/>}</div>
    <div className="mt-answer"><Fuse left={left} total={total}/><p>{mine.length ? `不管的话，${mine.join("，")}` : "要插一手吗？"}</p>
      <div className="mt-row" data-many={can.length > 2 || undefined}>{can.map(c => <button type="button" key={c} aria-pressed={on === c} onClick={() => { cue("pick"); setOn(c); setX({}); }}><Card c={c} on={on === c}/></button>)}</div>
      {on !== null && <><p className="mt-what">{CARDS[on].text}</p><Plan v={v} me={me} names={names} c={on} x={x} set={setX}/></>}
      <div className="mt-two"><button type="button" className="mt-alt" data-testid="mt-pass" disabled={busy} onClick={() => go({ type: "PASS" })}>不管</button><button type="button" className="mt-go" data-testid="mt-counter" disabled={busy || !!why} onClick={() => go({ type: "PLAY", c: on!, ...full })}>{why ?? `用${nameOf(on!)}`}</button></div></div></div>;
}
const PICK: Record<string, [string, string]> = { give: ["送哪一张？", "送出去"], look5: ["牌库顶上 5 张，留哪张？", "留这张"], trick: ["从牌库里挑 1 张", "就要这张"], keep1: ["抽到的牌只留 1 张", "留这张"], lose1: ["弃掉哪张陷阱？", "弃这张"], peek: ["挑走哪一张？", "拿走"], force: ["让对方马上打哪张？", "就打这张"] };
export function Choose({ v, me, names, go, busy, left, total }: P) {
  const a = v.ask as Extract<View["ask"], { k: "pick" }>, [on, setOn] = useState<number | null>(null), [x, setX] = useState<Params>({}), [kind, setKind] = useState(0), fuse = <Fuse left={left} total={total}/>;
  if (a.f === "sentence") return <Sheet title="选一个"><div className="mt-stack2">{fuse}<button type="button" className="mt-go" disabled={busy} onClick={() => go({ type: "ANS", v: 0 })}>跳过我的下一回合</button><button type="button" className="mt-go" disabled={busy} onClick={() => go({ type: "ANS", v: 1 })}>弃 3 张牌</button></div></Sheet>;
  if (a.f === "aim") { const c = a.cards[0], full = fill(v, me, c, x), why = lacking(v, me, c, full), need = marks(v, me, c, x), hand = (v.hands[me] ?? []).filter(y => y !== c); return <Sheet title="这张你得马上打出"><div className="mt-stack2">{fuse}<span className="mt-one"><Card c={c} big/></span>{need > 0 && <Shelf cards={CARDS[c].need === "with" && x.with === undefined ? hand.filter(y => CARDS[y].kind === "action") : hand} on={x.with === undefined ? x.cs ?? [] : [x.with, ...(x.cs ?? [])]} pick={y => setX(toggle(v, me, c, x, y))}/>}<Plan v={v} me={me} names={names} c={c} x={x} set={setX}/><button type="button" className="mt-go" disabled={busy || !!why} onClick={() => go({ type: "ANS", ...full } as Move)}>{why ?? "打出"}</button></div></Sheet>; }
  const [title, yes] = PICK[a.f] ?? ["选一张", "选好了"], long = a.cards.length > 24, list = long ? a.cards.filter(c => CARDS[c].kind === (["action", "trap", "counter"] as const)[kind]) : a.cards;
  return <Sheet title={title} wide><div className="mt-stack2">{fuse}{long && <Seg label="牌的种类" list={ARM.map((t, i) => [i, t] as [number, string])} on={kind} set={setKind}/>}<Shelf cards={list} on={on === null ? [] : [on]} pick={setOn}/>{on !== null && <p className="mt-what">{CARDS[on].text}</p>}<button type="button" className="mt-go" disabled={busy || on === null} onClick={() => go({ type: "ANS", cs: [on!] })}>{on === null ? "先点一张" : `${yes}：${CARDS[on].name}`}</button></div></Sheet>;
}
export const Shelf = ({ cards, on, pick }: { cards: number[]; on: number[]; pick: (c: number) => void }) => <div className="mt-grid">{cards.map(c => <button type="button" key={c} aria-pressed={on.includes(c)} onClick={() => { cue("pick"); pick(c); }}><Card c={c} on={on.includes(c)}/></button>)}</div>;
/** 给一张牌搭上、或者撤下另一张手牌 */
export function toggle(v: View, me: number, c: number, x: Params, y: number): Params {
  if (CARDS[c].need === "with" && (x.with === undefined || x.with === y)) return x.with === y ? {} : CARDS[y].kind === "action" && CARDS[y].need !== "with" ? { with: y } : x;
  const max = marks(v, me, c, x), cs = x.cs ?? []; return max ? { ...x, cs: cs.includes(y) ? cs.filter(z => z !== y) : [...cs, y].slice(-max) } : x;
}
export function Seat({ v, me, names, go, busy, left, total }: P) { const [on, setOn] = useState<number>(); return <Sheet title="挑一个人，弃掉整手牌"><div className="mt-stack2"><Fuse left={left} total={total}/><People v={v} me={me} names={names} on={[on]} pick={setOn} self/><button type="button" className="mt-go" disabled={busy || on === undefined} onClick={() => go({ type: "ANS", v: on })}>{on === undefined ? "先选一个人" : `就是${on === me ? "我自己" : names[on]}`}</button></div></Sheet>; }
export function Poll({ v, me, go, busy, left, total, names }: P) {
  const a = v.ask as Extract<View["ask"], { k: "poll" }>, p = v.plays.find(x => x.id === a.p)!, done = a.ans[me] !== null, wait = a.ans.filter(x => x === null).length;
  return <Sheet title={a.q}><div className="mt-stack2"><Fuse left={left} total={total}/><p className="mt-hint">{p.by === me ? "你" : names[p.by]}打出{nameOf(p.d)}，每个人都要答</p><span className="mt-one" data-small><Card c={p.d} big/></span>{done ? <p className="mt-hint">答好了，还差 {wait} 个人</p> : <div className="mt-opts" data-three={a.a.length > 6 || undefined}>{a.a.map((t, i) => <button type="button" key={t} className="mt-alt" disabled={busy} onClick={() => go({ type: "ANS", v: i })}>{t}</button>)}<button type="button" className="mt-plain" disabled={busy} onClick={() => go({ type: "ANS", v: -1 })}>不想说，跳过</button></div>}</div></Sheet>;
}
export function Court({ v, me, names, go, busy, left, total }: P) {
  const a = v.ask as Extract<View["ask"], { k: "admit" | "vote" }>, mine = a.k === "admit";
  return <Sheet title={mine ? `${names[a.by]}说抓到你了` : `${names[a.who]}不认，大家说呢？`}><div className="mt-stack2"><Fuse left={left} total={total}/><span className="mt-one" data-small><Card c={a.c} big/></span><p className="mt-hint">{mine ? "刚才真的这样了吗？不认就让大家投票" : `${names[a.by]}说${names[a.who]}中了这张，算不算？`}</p><div className="mt-two" data-even><button type="button" className="mt-alt" disabled={busy} onClick={() => go({ type: "ANS", v: 0 })}>{mine ? "没有" : "不算"}</button><button type="button" className="mt-go" disabled={busy} onClick={() => go({ type: "ANS", v: 1 })}>{mine ? "好吧，我认" : "算"}</button></div>{!mine && <button type="button" className="mt-plain" disabled={busy} onClick={() => go({ type: "ANS", v: -1 })}>没看到，跳过</button>}</div></Sheet>;
}
/** 抢按、掐秒 */
function Press({ stop, send, busy }: { stop: boolean; send: (ms: number) => void; busy: boolean }) {
  const [st, setSt] = useState<"ready" | "wait" | "lit" | "sent" | "early">("ready"), t0 = useRef(0), timer = useRef(0); useEffect(() => () => clearTimeout(timer.current), []);
  const begin = () => { if (stop) { t0.current = performance.now(); setSt("lit"); return; } setSt("wait"); timer.current = window.setTimeout(() => { t0.current = performance.now(); setSt("lit"); cue("turn"); }, 1200 + Math.random() * 2200); };
  const hit = () => { if (st === "ready") begin(); else if (st === "wait") { clearTimeout(timer.current); setSt("early"); send(9000); } else if (st === "lit") { setSt("sent"); cue("play"); send(Math.max(120, Math.round(performance.now() - t0.current))); } };
  return <button type="button" className="mt-buzz" data-st={st} disabled={busy || st === "sent" || st === "early"} onPointerDown={hit} onKeyDown={e => { if (!e.repeat && (e.key === " " || e.key === "Enter")) hit(); }}>{st === "ready" ? "开始" : st === "wait" ? "等它亮…" : st === "lit" ? stop ? "到 8 秒就按！" : "按！" : st === "early" ? "抢早了" : "好了"}</button>;
}
export function Game({ v, me, names, go, busy, left, total }: P) {
  const a = v.ask as Extract<View["ask"], { k: "game" }>, i = a.who.indexOf(me), done = i < 0 || a.ans[i] !== null, p = v.plays.find(x => x.id === a.p), send = (n: number) => go({ type: "ANS", v: n }), arrows = a.q?.startsWith("记住："), [seen, setSeen] = useState(false), [on, setOn] = useState<number>();
  useEffect(() => { if (!arrows) return; const t = setTimeout(() => setSeen(true), 4000); return () => clearTimeout(t); }, []);
  const by = p ? names[p.by] : "", title = done ? "等其他人" : a.g === "rps" ? (a.round ?? 1) > 1 ? "平手，再来一次" : "猜拳" : a.g === "point" ? "拔枪！你指谁？" : a.g === "pose" ? "合影，摆个姿势" : a.g === "lie" ? "说两句话，一真一假" : a.g === "guesslie" ? `${by}哪一句是真的？` : a.g === "quiz" ? arrows ? seen ? "刚才是哪一串？" : "记住这一串" : a.q! : p ? CARDS[p.d].name : "";
  return <Sheet title={title}><div className="mt-stack2"><Fuse left={left} total={total}/>{done ? <p className="mt-hint">还差 {a.ans.filter(x => x === null).length} 个人</p>
    : a.g === "race" || a.g === "duel" || a.g === "stop" ? <><p className="mt-hint">{LIVE_RULE[a.g]}</p><Press stop={a.g === "stop"} send={send} busy={busy}/></>
    : a.g === "rps" || a.g === "pose" ? <div className="mt-opts" data-three>{(a.g === "rps" ? RPS : POSES).map((t, k) => <button type="button" key={t} className="mt-alt" disabled={busy} onClick={() => send(k)}>{t}</button>)}</div>
    : a.g === "point" ? <><People v={v} me={me} names={names} on={[on]} pick={setOn}/><button type="button" className="mt-go" disabled={busy || on === undefined} onClick={() => send(on!)}>{on === undefined ? "先选一个人" : `指${names[on]}`}</button></>
    : a.g === "lie" ? <><p className="mt-hint">开麦说给{p ? names[p.to] : "对方"}听，说完点哪一句是真的。对方猜错，被你抽走 3 张</p><div className="mt-two" data-even><button type="button" className="mt-alt" disabled={busy} onClick={() => send(0)}>第一句真</button><button type="button" className="mt-alt" disabled={busy} onClick={() => send(1)}>第二句真</button></div></>
    : a.g === "guesslie" ? <div className="mt-two" data-even><button type="button" className="mt-alt" disabled={busy} onClick={() => send(0)}>第一句</button><button type="button" className="mt-alt" disabled={busy} onClick={() => send(1)}>第二句</button></div>
    : arrows && !seen ? <b className="mt-arrows">{a.q!.slice(3)}</b> : <div className="mt-opts">{a.a!.map((t, k) => <button type="button" key={t} className="mt-alt" disabled={busy} onClick={() => send(k)}>{t}</button>)}</div>}</div></Sheet>;
}
