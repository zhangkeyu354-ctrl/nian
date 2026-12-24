import { useState } from "react";
import { COVERS, EQUIPS, KINDS, PROMOS, SIDES, type EquipId } from "../../../../packages/good-cop/src/engine.ts";
import type { GcAction, GcSnapshot } from "../../../../packages/good-cop/src/protocol.ts";
import { Bust, face, Gear, Id, item, person, Pic, seatStyle } from "./art.tsx";
import { Sheet } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { goal, spoken } from "./words.ts";

/** 点一个人：看清底细、桌上的装备，也能说说自己看到了什么 */
export function Person({ snap, me, i, close, go, name, canUse, playGear }: { snap: GcSnapshot; me: number; i: number; close: () => void; go: (a: GcAction) => Promise<boolean>; name: (i: number) => string; canUse: boolean; playGear: (id: EquipId) => void }) {
  const v = snap.view!, p = v.players[i], mine = i === me, [at, setAt] = useState<number>(() => { const k = p.cards.findIndex(c => c.k && !c.up); return k < 0 ? 0 : k; }), said = v.events.filter(e => e.t === "say" && (e.q === i || e.p === i)).slice(-5).reverse(), who = name(i);
  return <Sheet title={mine ? "你的牌" : who} close={close}><div className="gc-person" style={seatStyle(i)}>
    <div className="gc-face"><Bust i={i} zombie={p.zombie} out={p.out}/><p>{mine ? <><b data-side={p.side}>{SIDES[p.side!]}</b>{goal(p.side, v.opts.module === "zombies")}</> : <><b>{p.out ? "已经出局" : p.zombie ? "僵尸" : p.gun ? "拿着枪" : "没有枪"}</b>{p.aim === null ? "" : p.aim === i ? "手还指着自己。" : `正瞄准${name(p.aim)}。`}{p.held ? `手里有 ${p.held} 张装备。` : "手里没有装备。"}</>}</p></div>
    <div className="gc-row still">{p.cards.map((c, k) => <button type="button" key={k} className="gc-pickcard" data-on={at === k && me >= 0 || undefined} onClick={() => { cue("pick"); setAt(k); }}><Id c={c} at={k} big open={mine || !!c.k} cover={p.cover?.at === k ? p.cover.id : null}/><small>{c.up ? "已翻开" : mine ? "盖着" : c.k ? "只有你看过" : "没看过"}</small></button>)}</div>
    {me >= 0 && !v.players[me].out && v.step !== "arrange" && v.step !== "over" && <div className="gc-claim"><p>跟大家说：{mine ? "我" : who}的第 {at + 1} 张是</p><div>{(["honest", "crooked", "agent", "kingpin"] as const).map(k => <button type="button" key={k} data-k={k} onClick={() => { void go({ type: "SAY", seat: i, at, k }).then(ok => { if (ok) close(); }); }}><Pic src={face(k)}/>{KINDS[k]}</button>)}</div><small>可以说真话，也可以骗人</small></div>}
    {mine && !!p.hand?.length && <><h3>手里的装备</h3>{p.hand.map((id, k) => <div className="gc-line" key={k}><Gear id={id}/><p><b>{EQUIPS[id].name}</b>{EQUIPS[id].text}{!v.usable[id]?.ok && <small>{v.usable[id]?.why}</small>}</p>{canUse && v.usable[id]?.ok && <button type="button" className="gc-btn main" onClick={() => playGear(id)}>用</button>}</div>)}</>}
    {p.cover && <><h3>卧底身份</h3><div className="gc-line"><Pic className="who" src={person(p.cover.id)}/><p><b>{COVERS[p.cover.id].name}</b>{COVERS[p.cover.id].text}被它盖住的底细不能调查。</p></div></>}
    {p.table.length > 0 && <><h3>面前的装备</h3>{p.table.map((id, k) => <div className="gc-line" key={k}><Pic src={item(id)}/><p><b>{EQUIPS[id].name}</b>{EQUIPS[id].text}</p></div>)}</>}
    {p.promos.length > 0 && <><h3>晋升牌</h3>{p.promos.map(id => <div className="gc-line" key={id}><Pic className="who" src={person(id)}/><p><b>{PROMOS[id].name}</b>{PROMOS[id].text}</p></div>)}</>}
    {said.length > 0 && <><h3>说过的话</h3><ul className="gc-said">{said.map(e => <li key={e.n}><b>{name(e.p)}</b>{spoken(e, name)}</li>)}</ul></>}
  </div></Sheet>;
}
