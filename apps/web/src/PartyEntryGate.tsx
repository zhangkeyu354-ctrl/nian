import React, { useState } from "react";
import "./party-entry.css";
type Mode = "text" | "voice";
export type EntryGate = { target: string; create: true } | { target: string; create: false; mode: Mode; modeVersion: number; changed?: boolean };
export function PartyVoiceChoices({ choose, disabled, restore }: { choose: (listen: boolean) => void; disabled?: boolean; restore?: boolean }) {
  return <div className="party-voice-choices" role="group" aria-label="选择语音加入方式">
    <button type="button" disabled={disabled} onClick={() => choose(false)}>{restore ? "点一下恢复开麦" : "开麦加入"}</button>
    <button type="button" disabled={disabled} onClick={() => choose(true)}>闭麦加入（只听）</button>
  </div>;
}
export function PartyEntryGate({ gate, busy, enter }: { gate: EntryGate; busy: boolean; enter: (gate: EntryGate, mode: Mode, listen?: boolean) => void }) {
  const [chosen, choose] = useState<Mode>("text");
  const mode = gate.create ? chosen : gate.mode;
  return <section className="party-entry-gate" aria-label={gate.create ? "创建房间" : "加入房间"}>
    <p className="entry-kicker">{gate.create ? "朋友聚会" : "好友邀请 · " + gate.target}</p>
    <h2>{gate.create ? "这桌怎么聊？" : mode === "voice" ? "朋友邀请你进语音房" : "朋友邀请你进文字房"}</h2>
    {!gate.create && gate.changed && <p className="entry-note" role="status">房型已变，请按现在的房型加入。</p>}
    {gate.create && <fieldset disabled={busy}><legend>房间类型</legend>{(["text", "voice"] as const).map(m => <label key={m}><input type="radio" name="party-entry-mode" checked={mode === m} onChange={() => choose(m)} /><span><strong>{m === "text" ? "文字房" : "语音房"}</strong><small>{m === "text" ? "打字聊天，不用麦克风" : "边玩边聊，也可以只听"}</small></span></label>)}</fieldset>}
    <p className="entry-note">{mode === "voice" ? "正在用微信语音的话，请选文字房或闭麦加入。只听不申请麦克风，进房后也能开麦。" : "不会申请麦克风。换游戏也会留在同一个房间。"}</p>
    {mode === "voice" ? <PartyVoiceChoices disabled={busy} choose={listen => enter(gate, "voice", listen)} /> : <button type="button" disabled={busy} onClick={() => enter(gate, "text")}>{busy ? "正在连接…" : gate.create ? "创建文字房" : "加入文字房"}</button>}
    <a href="/">回游戏大厅</a>
  </section>;
}
