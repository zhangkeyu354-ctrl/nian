/** 续作牌桌：别人的身份牌都亮着，自己的是牌背；猜自己是谁，或者点一个人决斗。 */
import { useEffect, useRef, useState } from "react";
import { COPIES, ROLES, WHO_GOAL, WHO_LIFE, type WhoEvent, type WhoMove, type WhoOptions, type WhoView } from "../../../../packages/abraca/src/who.ts";
import { whoUnseen } from "../../../../packages/abraca/src/who-bot.ts";
import type { RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import { haptic, toast } from "../feel/index.ts";
import { Burst, Wizard } from "../ab/art.tsx";
import { SayBar, Sheet, useFit, useLeft, type Go } from "../ab/kit.tsx";
import { cue } from "../ab/sfx.ts";
import { Candles, Card, Gem, RoleArt, tint } from "./art.tsx";
import { ROLE } from "./text.ts";

type Snap = RoomSnapshot<WhoView, WhoOptions>;
export const story = (e: WhoEvent, name: (i: number) => string) => {
  const all = "hurt" in e && e.hurt.length > 2 && e.hurt.every(([i, d]) => i !== e.seat && d === e.hurt[0]![1]), pain = all ? `，别人都 −${e.hurt[0]![1]}` : "hurt" in e ? e.hurt.map(([i, d]) => `，${name(i)} −${d}`).join("") : "";
  if (e.t === "guess") return `${name(e.seat)}猜自己是${ROLE[e.n]!.name}${e.ok ? "，猜中了" : `，其实是${ROLE[e.card]!.name}`}${e.peek ? `，偷看到${ROLE[e.peek]!.name}，已放到牌堆底` : ""}${e.gem ? `，拿 ${e.gem} 颗宝石` : ""}${e.heal ? `，回 ${e.heal}` : ""}${pain}`;
  if (e.t === "duel") return `${name(e.seat)}的${ROLE[e.cards[0]]!.name}对${name(e.to)}的${ROLE[e.cards[1]]!.name}${pain}${e.gem !== null ? `，${name(e.gem)}拿 1 颗宝石` : ""}`;
  return e.t === "dare" ? `${name(e.seat)}找${name(e.to)}决斗` : e.t === "refuse" ? `${name(e.seat)}不打，改猜自己` : `${name(e.seat)}补了一张牌`;
};
export function Table({ snap, me, go, busy, playing, say }: { snap: Snap; me: number; go: Go<WhoMove, WhoOptions>; busy: boolean; playing: boolean; say: (k: number) => void }) {
  const v = snap.view!, n = v.seats.length, now = v.dare ? v.dare.to : v.turn, mine = me >= 0 && now === me, name = (i: number) => i === me ? "我" : snap.players[i]!.name, [pick, setPick] = useState<number | null>(null), [foe, setFoe] = useState<number | null>(null), [log, setLog] = useState(false), left = useLeft(snap), box = useRef<HTMLElement>(null);
  useFit(box, [n, mine, v.round]); useEffect(() => { setPick(null); setFoe(null); }, [now, v.round, v.log.length]);
  const foes = me >= 0 ? Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n) : v.seats.map((_, i) => i), remain = me >= 0 ? whoUnseen(v, me) : null, can = mine && !busy && !playing, down = me >= 0 && v.seats[me]!.hp <= 0, dared = mine && !!v.dare && !v.dare.refused, forced = mine && !!v.dare?.refused, duelOk = mine && !v.dare;
  const act = (m: WhoMove) => { if (!can) return; setPick(null); setFoe(null); void go(m); }, last = v.log.findLast(e => e.t !== "draw");
  const status = down ? "你倒下了，下一轮复活" : dared ? `${name(v.turn)}找你决斗，打不打？` : forced ? "不打就得猜：你是谁？" : mine ? "轮到你：猜自己，或点人决斗" : v.dare ? `等${name(now)}决定${v.dare.refused ? "自己是谁" : "打不打"}` : `${name(now)}在想自己是谁`;
  return <section className="ab-table aw-table" ref={box} data-mine={mine || undefined} data-n={n} data-foes={foes.length}>
    <ol className="aw-foes">{foes.map(i => { const p = v.seats[i]!; return <li key={i} data-seat={i} className="aw-foe" data-turn={now === i || undefined} data-down={p.hp <= 0 || undefined} data-aim={foe === i || dared && i === v.turn || undefined}><button type="button" disabled={!mine || p.hp <= 0} aria-pressed={foe === i} aria-label={`${snap.players[i]!.name}，${p.card ? ROLE[p.card]!.name : "没有牌"}，${p.hp} 点生命，${p.gems} 颗宝石`} onClick={() => { if (!duelOk) return toast(dared ? "先决定要不要应战" : "这次只能猜自己是谁"); cue("pick"); haptic("tap"); setPick(null); setFoe(foe === i ? null : i); }}>
      <span className="aw-hold">{p.card !== null ? <Card n={p.card} name={p.card ? ROLE[p.card]!.name : undefined}/> : <i className="aw-none"/>}</span>
      <span className="aw-tag"><Wizard i={i} mood={p.hp <= 0 ? "out" : undefined}/><strong>{snap.players[i]!.name}</strong></span><span className="aw-stat"><Candles hp={p.hp} max={WHO_LIFE}/><span className="aw-gems"><Gem/>{p.gems}</span></span>{!snap.players[i]!.online && <em>掉线</em>}</button></li>; })}</ol>
    <div className="ab-stage"><Burst className="ab-circle" a="#d3c5f0"/><div className="aw-deck" aria-label={`牌堆还有 ${v.deck} 张`}><Card n={0}/><small>牌堆 {v.deck}</small></div><p>{last ? story(last, name) : <><b>第 {v.round} 轮</b>只有你自己的身份看不见</>}</p></div>
    <div className="ab-status" data-mine={mine || undefined}><button type="button" className="ab-logbtn" onClick={() => { cue("tap"); setLog(true); }}>记录</button><span role="status">{status}</span><b data-hurry={left !== null && left <= 10 || undefined}>{left !== null && !playing ? left + " 秒" : ""}</b></div>
    <div className="aw-book">{ROLES.map(k => <button type="button" key={k} data-role={k} style={tint(k)} aria-pressed={pick === k} data-dry={remain?.[k] === 0 || undefined} aria-label={`${k} 号${ROLE[k]!.name}，${ROLE[k]!.short}${remain ? `，还有 ${remain[k]} 张没露面` : ""}`} onClick={() => { if (!mine) return toast("还没轮到你"); if (dared) return toast("先决定要不要应战"); cue("pick"); haptic("tap"); setFoe(null); setPick(pick === k ? null : k); }}>
      <b>{k}</b><RoleArt n={k}/><strong>{ROLE[k]!.name}</strong><small>{ROLE[k]!.short}</small><span className="ab-pips" aria-hidden="true">{Array.from({ length: COPIES[k]! }, (_, i) => <i key={i} data-on={!!remain && i >= COPIES[k]! - remain[k]! || undefined}/>)}</span></button>)}</div>
    {me >= 0 && <div className="ab-me aw-me" data-seat={me} data-me="" data-turn={mine || undefined} data-down={down || undefined}><span className="aw-hold">{v.seats[me]!.card !== null ? <Card n={v.seats[me]!.card} name={v.seats[me]!.card ? ROLE[v.seats[me]!.card!]!.name : undefined}/> : <i className="aw-none"/>}</span>
      <div><span className="aw-self"><Wizard i={me} mood={down ? "out" : undefined}/><strong>{snap.players[me]!.name}<small>（我）</small></strong></span><Candles hp={v.seats[me]!.hp} max={WHO_LIFE}/><span className="aw-gems" aria-label={`${v.seats[me]!.gems} 颗宝石，${WHO_GOAL} 颗赢`}>{Array.from({ length: WHO_GOAL }, (_, i) => <Gem key={i} on={i < v.seats[me]!.gems}/>)}</span></div></div>}
    {me >= 0 && <footer className="ab-acts">{!mine ? <SayBar say={say}/> : dared ? <><button type="button" className="ab-btn" data-testid="aw-refuse" disabled={!can} onClick={() => act({ type: "REFUSE" })}><b>不打</b><small>马上猜自己是谁</small></button><button type="button" className="ab-btn main" data-testid="aw-accept" disabled={!can} onClick={() => act({ type: "ACCEPT" })}><b>应战</b><small>对方是 {v.seats[v.turn]!.card} 号{ROLE[v.seats[v.turn]!.card!]?.name}</small></button></>
      : foe !== null ? <button type="button" className="ab-btn main" data-testid="aw-duel" disabled={!can} onClick={() => act({ type: "DUEL", to: foe })}><b>找{name(foe)}决斗</b><small>对方是 {v.seats[foe]!.card} 号{ROLE[v.seats[foe]!.card!]?.name}，号码小的掉血</small></button>
      : <button type="button" className="ab-btn main" data-testid="aw-guess" data-dry={pick !== null && remain?.[pick] === 0 || undefined} disabled={!can || pick === null} onClick={() => pick !== null && act({ type: "GUESS", n: pick })}>{pick === null ? forced ? "挑一个身份" : "挑一个身份，或者点一个人" : <><b>我是{ROLE[pick]!.name}！</b><small>{remain?.[pick] ? "猜错掉 1 点生命" : "这种牌全露面了，猜了一定出包"}</small></>}</button>}</footer>}
    {log && <Sheet title="这一轮的记录" close={() => setLog(false)}>{v.log.length ? <ol className="ab-log">{[...v.log].reverse().filter(e => e.t !== "draw").map(e => <li key={e.id} data-kind={e.t === "guess" ? e.ok ? "ok" : "bad" : "end"}>{story(e, name)}</li>)}</ol> : <p>还没有人行动</p>}</Sheet>}
  </section>;
}
