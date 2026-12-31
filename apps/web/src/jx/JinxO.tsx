import { hasRoomInvitation } from "../room-entry-intent.ts";
// JinxO：想到一块去的文字派对。这里是入口和候场；牌桌在 Table.tsx，成绩在 Result.tsx。
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useState } from "react";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import { getNickname, setNickname } from "../nickname.ts";
import type { JXSnapshot } from "../../../../packages/shared/src/jx-protocol.ts";
import { useJXRoom } from "./jx-net.ts";
import { Emblem, Logo, Scene } from "./Art.tsx";
import { Game } from "./Table.tsx";
import { RulesText } from "./rules.tsx";
import { TopicPicker } from "./TopicPicker.tsx";
import type { Room } from "./parts.tsx";
import { cue } from "./sfx.ts";
import "../fonts/zcool-kuaile.css";
import "./jx.css";

const stored = () => { try { return localStorage.getItem("jx:name") ?? ""; } catch { return ""; } };
const wideNow = () => typeof innerWidth === "number" && innerWidth > innerHeight;
const Rules = () => <details className="jx-panel jx-how"><summary>怎么玩</summary><RulesText /></details>;

export function JinxO(credentials: { code?: string; token?: string } = {}) {
  const room = useJXRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  useSeenSync("jx", { code: s?.code, seated: s?.mySeat != null, inGame: !!s?.view && s.view.phase !== "FINISHED" }, s?.view?.card?.sourceIds ?? [s?.view?.card?.id], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => getNickname() || stored());
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); setNickname(n); }; // 全站统一昵称
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "jx", !!credentials.code, "jx-chip", (
      <main className="jx-app jx-entry" data-round={1}>
        <Scene wide={wideNow()} />
        <a className="jx-chip" href="/">‹ 大厅</a>
        <Logo />
        <p className="jx-slogan">4–8 人，想到一块去就得分</p>
        <section className="jx-panel jx-form">
          <label>昵称<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => room.claim(name)}>坐进房间 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="jx-join">
                <input value={code} maxLength={4} aria-label="房间号" onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button type="button" className="jx-second" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>{code.length === 4 ? "加入这个房间" : "填 4 位房间号"}</button>
              </div>
            </>
          )}
          {room.error && <p className="jx-bad">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "jx", !!credentials.code, "jx-chip", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".jx-top");
}

function Lobby({ room, s }: { room: Room; s: JXSnapshot }) {
  const me = s.players[s.mySeat!], host = s.hostId === me.id, full = s.players.length === s.settings.count, allReady = full && s.players.every((p) => p.ready);
  const share = async () => { try { await navigator.clipboard.writeText(location.origin + "/?game=jx&room=" + s.code); toast("已复制邀请链接", "success"); } catch {} };
  const count = (n: number) => { cue("pick"); void room.act({ type: "SET_SETTINGS", count: n }); };
  return (
    <main className="jx-app jx-lobby" data-round={1}>
      <Scene wide={wideNow()} />
      <header className="jx-top"><a className="jx-chip" href="/">‹ 大厅</a></header>
      <div className="jx-head">
        <Logo small />
        <button type="button" className="jx-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>点这里复制邀请链接</small></button>
      </div>
      <section className="jx-panel">
        <div className="jx-row">
          <h2>座位 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="jx-stepper">
              <button type="button" disabled={room.pending || s.settings.count <= Math.max(4, s.players.length)} onClick={() => count(s.settings.count - 1)} aria-label="减少座位">−</button>
              <span>{s.settings.count} 人</span>
              <button type="button" disabled={room.pending || s.settings.count >= 8} onClick={() => count(s.settings.count + 1)} aria-label="增加座位">+</button>
            </div>
          )}
        </div>
        <ul className="jx-list">
          {Array.from({ length: s.settings.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={p?.id ?? i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                {p ? <Emblem i={i} /> : <i className="jx-hole" />}
                <span className="who">{p ? p.name : "等人来坐"}{p?.id === s.hostId && <em>房主</em>}{p?.id === me.id && <em className="me">我</em>}</span>
                {p && <span className="state">{!p.connected ? "离线" : p.ready ? "准备好了" : "还没准备"}</span>}
                {p && p.id !== me.id && <button type="button" className="jx-quiet" onClick={() => { cue("drop"); void room.act({ type: "SWAP_SEAT", target: i }); }}>和 TA 换座</button>}
              </li>
            );
          })}
        </ul>
        {host && <HostKickList players={s.players} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <section className="jx-panel">
        <TopicPicker value={s.settings.topics} ballot={s.settings.topicBallot} locked={!host} disabled={room.pending}
          onChange={(topics) => { cue("pick"); void room.act({ type: "SET_SETTINGS", count: s.settings.count, topics }); }}
          onBallotChange={(topicBallot) => { cue("pick"); void room.act({ type: "SET_SETTINGS", count: s.settings.count, topicBallot }); }} />
      </section>
      <Rules />
      <div className="jx-dock">
        <button type="button" className={me.ready ? "jx-second" : "jx-main-btn"} disabled={room.pending} onClick={() => { cue(me.ready ? "back" : "claim"); void room.act({ type: "READY" }); }}>{me.ready ? "取消准备" : "我准备好了"}</button>
        {host && <button type="button" className="jx-main-btn" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : `还差 ${s.settings.count - s.players.length} 人`}</button>}
        <button type="button" className="jx-leave" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开房间</button>
      </div>
    </main>
  );
}
