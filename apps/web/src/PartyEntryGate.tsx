import React, { useState } from "react";
import "./party-entry.css";
type Mode = "text" | "voice";
export type EntryGate = { target: string; create: true } | { target: string; create: false; mode: Mode };
export function PartyEntryGate({gate,busy,enter}:{gate:EntryGate;busy:boolean;enter:(gate:EntryGate, mode:Mode)=>void}) {
  const [chosen,choose] = useState<Mode>("text");
  const mode = gate.create ? chosen : gate.mode;
  return <section className="party-entry-gate" aria-label={gate.create?"创建派对房":"加入派对房"}>
    <p className="entry-kicker">{gate.create ? "朋友聚会" : "好友邀请 · " + gate.target}</p>
    <h2>{gate.create ? "这桌怎么聊？" : mode === "voice" ? "朋友邀请你进语音房" : "朋友邀请你进文字房"}</h2>
    {gate.create && <fieldset disabled={busy}><legend>房间类型</legend>{(["text","voice"] as const).map(m=><label key={m}><input type="radio" name="party-entry-mode" checked={mode===m} onChange={()=>choose(m)}/><span><strong>{m==="text"?"文字房":"语音房"}</strong><small>{m==="text"?"打字聊天，不用麦克风":"边玩边聊，也可以只听"}</small></span></label>)}</fieldset>}
    <p className="entry-note">{mode==="voice"?"点下方按钮后会申请麦克风。不同意也能打字、玩游戏。":"不会申请麦克风。换游戏也会留在同一个房间。"}</p>
    <button type="button" disabled={busy} onClick={()=>enter(gate,mode)}>{busy?"正在连接…":(gate.create?"创建":"加入")+(mode==="text"?"文字房":"语音房")}</button>
    <a href="/">回游戏大厅</a>
  </section>;
}
