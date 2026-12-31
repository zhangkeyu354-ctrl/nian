import { hasRoomInvitation } from "../room-entry-intent.ts";
/** 犯罪现场的入口和候场。牌桌在 Table.tsx，联机在 cs-net.ts。 */
import { useState } from "react";
import { getNickname, setNickname } from "../nickname.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { HostKickList } from "../KickButton.tsx";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import CrimeRules from "./CrimeRules.tsx";
import { storageKey, useCrimeRoom, type Room } from "./cs-net.ts";
import { Card, Face } from "./parts.tsx";
import { Scene } from "./Scene.tsx";
import { cue } from "./sfx.ts";
import { Table } from "./Table.tsx";
import type { Snapshot } from "./types.ts";
import "../fonts/zcool-xiaowei.css";
import "./cs.css";
export type { View } from "./types.ts";

export default function CrimeScene(credentials: { code?: string; token?: string } = {}) {
  const room = useCrimeRoom(credentials), s = room.snapshot, party = !!credentials.code;
  useRoomErrorToast(room.error);
  return <TokenRoomLifecycle socket={room.socket} game="cs" code={room.code} host={!party && !!s && s.mySeat === s.hostSeat} buttonClass="cs-btn" tokenKey={storageKey(room.code)} actionTarget=".cs-room-actions">
    {!s ? <Entry room={room} /> : s.stage === "lobby" || !s.view ? <Lobby room={room} s={s} /> : <Table key={s.view.log[0]?.at} room={room} s={s} party={party} />}
  </TokenRoomLifecycle>;
}

function Entry({ room }: { room: Room }) {
  const [name, setName] = useState(getNickname), [rules, setRules] = useState(false);
  return <main className="cs-app cs-entry">
    <Scene />
    <header className="cs-top"><a href="/" className="cs-btn">‹ 大厅</a><button type="button" className="cs-btn" onClick={() => setRules(true)}>规则</button></header>
    <div className="cs-entry-in">
      <div className="cs-logo"><div className="cs-logo-cards" aria-hidden="true"><Card name="雨伞" kind="clue" /><Card name="匕首" kind="means" /><Card name="钥匙" kind="clue" /></div><h1>犯罪现场</h1><p>4–12 人 · 有人说谎，有人知道真相却不能开口</p></div>
      <section className="cs-paper">
        <label>你的昵称<input maxLength={12} value={name} onChange={(e) => { setName(e.target.value); setNickname(e.target.value); }} placeholder="输入昵称" /></label>
        {!hasRoomInvitation() && <button type="button" className="cs-primary" disabled={room.busy} onClick={() => { cue("badge"); void room.create(name); }}>创建房间</button>}
        <div className="cs-join"><input aria-label="房间号" value={room.code} onChange={(e) => room.setCode(e.target.value.toUpperCase())} placeholder="输入房间号" /><button type="button" className="cs-btn" disabled={room.busy || !room.code.trim()} onClick={() => void room.join(name)}>加入</button></div>
        {room.error && <p className="cs-error" role="alert">{room.error}</p>}
      </section>
    </div>
    {rules && <CrimeRules close={() => setRules(false)} />}
  </main>;
}

const LEVELS = [[3, "简单", "每类 3 张"], [4, "标准", "每类 4 张"], [5, "困难", "每类 5 张"]] as const;
const MODES = [["local", "同桌聊", "面对面或开语音"], ["online", "打字聊", "桌上多一个讨论区"]] as const;
function Lobby({ room, s }: { room: Room; s: Snapshot }) {
  const [rules, setRules] = useState(false), host = s.mySeat === s.hostSeat, n = s.players.length, expert = s.forensicSeat ?? 0;
  const set = (o: object) => { cue("tap"); void room.lobby({ type: "configure", ...o }); };
  return <main className="cs-app cs-lobby">
    <Scene />
    <header className="cs-top"><a href="/" className="cs-btn">‹ 大厅</a><b className="cs-top-title">犯罪现场</b><button type="button" className="cs-btn" onClick={() => setRules(true)}>规则</button></header>
    <div className="cs-lobby-in">
      <button type="button" className="cs-code" onClick={() => void navigator.clipboard?.writeText(location.origin + "/?game=crime-scene&room=" + s.code).then(() => toast("已复制邀请链接", "success"), () => {})}><small>房间号</small><b>{s.code}</b><span>点这里复制邀请链接</span></button>
      <section className="cs-paper"><h2>玩家席位 <small>{n}/12</small></h2>
        <ol className="cs-seats">{s.players.map((p) => <li key={p.seat} className={p.connected ? "" : "off"}><Face seat={p.seat} name={p.name} /><span className="cs-seat-name">{p.name}{p.seat === s.mySeat && <em>你</em>}{p.seat === s.hostSeat && <em>房主</em>}{!p.connected && <em className="off">离线</em>}</span>
          {host ? <button type="button" className={"cs-expert" + (p.seat === expert ? " on" : "")} aria-pressed={p.seat === expert} onClick={() => set({ forensicSeat: p.seat })}>{p.seat === expert ? "鉴证专家" : "让 TA 当专家"}</button> : p.seat === expert && <i className="cs-expert on">鉴证专家</i>}</li>)}
          {Array.from({ length: Math.max(0, 4 - n) }, (_, i) => <li key={"e" + i} className="empty"><span className="cs-face none" /><span className="cs-seat-name">等人加入</span></li>)}</ol>
        <p className="cs-tip">鉴证专家知道真相，只能放标记，不能说话。</p></section>
      <section className="cs-paper"><h2>发几张牌</h2><div className="cs-pick three">{LEVELS.map(([k, t, d]) => <button type="button" key={k} disabled={!host} aria-pressed={s.cardsPerKind === k} className={s.cardsPerKind === k ? "on" : ""} onClick={() => set({ cardsPerKind: k })}><b>{t}</b><small>{d}</small></button>)}</div>
        <h2>怎么讨论</h2><div className="cs-pick">{MODES.map(([k, t, d]) => <button type="button" key={k} disabled={!host} aria-pressed={s.mode === k} className={s.mode === k ? "on" : ""} onClick={() => set({ mode: k })}><b>{t}</b><small>{d}</small></button>)}</div>
        <h2>特殊事件</h2><div className="cs-pick">{([[false, "不用", "第一次玩推荐"], [true, "加入六种事件", "第二轮起可能抽到"]] as const).map(([k, t, d]) => <button type="button" key={t} disabled={!host} aria-pressed={s.eventsEnabled === k} className={s.eventsEnabled === k ? "on" : ""} onClick={() => set({ eventsEnabled: k })}><b>{t}</b><small>{d}</small></button>)}</div>
        {!host && <p className="cs-tip">由房主选择</p>}
        {host && <HostKickList players={s.players.map((p) => ({ id: String(p.seat), name: p.name }))} me={String(s.mySeat)} onKick={(id) => void room.lobby({ type: "kick", seat: Number(id) })} />}
        <div className="cs-room-actions" /></section>
    </div>
    <footer className="cs-dock">{host ? <button type="button" className="cs-primary" disabled={n < 4 || room.busy} onClick={() => { cue("lock"); void room.lobby({ type: "start" }); }}>{n < 4 ? `还差 ${4 - n} 人开局` : "开始游戏"}</button> : <p className="cs-say">{n < 4 ? `还差 ${4 - n} 人` : "等房主开始"}</p>}</footer>
    {rules && <CrimeRules close={() => setRules(false)} />}
  </main>;
}
