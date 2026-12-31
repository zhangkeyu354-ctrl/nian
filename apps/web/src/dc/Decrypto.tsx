import { hasRoomInvitation } from "../room-entry-intent.ts";
// 截码战 Decrypto。这里是入口和候场；牌桌在 Table.tsx，揭晓在 Reveal.tsx，终局在 Final.tsx。
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useState } from "react";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import { getNickname, setNickname } from "../nickname.ts";
import type { DCSnapshot } from "../../../../packages/shared/src/dc-protocol.ts";
import { TEAM_NAMES, type Team } from "../../../../packages/decrypto/src/index.ts";
import { useDCRoom } from "./dc-net.ts";
import { Agent, Door, Scene } from "./Art.tsx";
import { Game } from "./Table.tsx";
import { RulesText } from "./rules.tsx";
import { TC, type Room } from "./parts.tsx";
import { cue } from "./sfx.ts";
import "./dc.css";

const stored = () => { try { return localStorage.getItem("dc:name") ?? ""; } catch { return ""; } };
const Rules = () => <details className="dc-card dc-how"><summary>怎么玩</summary><RulesText /></details>;
const Logo = () => <h1 className="dc-logo">截码战</h1>;

export function Decrypto(credentials: { code?: string; token?: string } = {}) {
  const room = useDCRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  useSeenSync("dc", { code: s?.code, seated: s?.mySeat != null, inGame: !!s?.view && s.view.phase !== "FINISHED" }, s?.view ? s.view.myWords : [], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => getNickname() || stored());
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); setNickname(n); }; // 全站统一昵称
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "dc", !!credentials.code, "dc-chip", (
      <main className="dc-app dc-entry">
        <Scene />
        <header className="dc-top"><a className="dc-chip" href="/">‹ 大厅</a></header>
        <div className="dc-poster"><img src="/assets/hall/dc-card.webp" alt="" width="720" height="540" /><Logo /></div>
        <p className="dc-slogan">4–8 人分两队，线索要让队友懂，别让对手截走</p>
        <section className="dc-card dc-form">
          <label>昵称<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button type="button" className="dc-primary" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button type="button" className="dc-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="dc-join">
                <input value={code} maxLength={4} aria-label="房间号" onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button type="button" className="dc-second" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>{code.length === 4 ? "加入这个房间" : "填 4 位房间号"}</button>
              </div>
            </>
          )}
          {room.error && <p className="dc-bad">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "dc", !!credentials.code, "dc-chip", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".dc-top");
}

const MODES = [
  { k: "标准", on: { hard: false, mix: false }, d: "日常的词，第一次玩选这个" },
  { k: "进阶", on: { hard: true, mix: false }, d: "抽象概念、典故、成语，线索难写" },
  { k: "混合", on: { mix: true }, d: "标准和进阶混着抽" },
];
function Lobby({ room, s }: { room: Room; s: DCSnapshot }) {
  const me = s.players[s.mySeat!], host = s.hostId === me.id, full = s.players.length === s.settings.count;
  const teamsOk = [0, 1].every((t) => s.players.filter((p) => p.team === t).length >= 2), allReady = full && teamsOk && s.players.every((p) => p.ready);
  const mode = s.settings.mix ? 2 : s.settings.hard ? 1 : 0;
  const share = async () => { try { await navigator.clipboard.writeText(location.origin + "/?game=dc&room=" + s.code); toast("已复制邀请链接", "success"); } catch {} };
  const act = (a: Parameters<Room["act"]>[0]) => { cue("pick"); void room.act(a); };
  return (
    <main className="dc-app dc-lobby">
      <Scene />
      <header className="dc-top"><a className="dc-chip" href="/">‹ 大厅</a></header>
      <div className="dc-head"><Logo /><button type="button" className="dc-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>点这里复制邀请链接</small></button></div>
      <section className="dc-card">
        <div className="dc-row">
          <h2>入座 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="dc-stepper">
              <button type="button" disabled={room.pending || s.settings.count <= Math.max(4, s.players.length)} onClick={() => act({ type: "SET_SETTINGS", count: s.settings.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.settings.count} 人</span>
              <button type="button" disabled={room.pending || s.settings.count >= 8} onClick={() => act({ type: "SET_SETTINGS", count: s.settings.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <div className="dc-row mode">
          <p><b>词库{host ? "" : `：${MODES[mode].k}`}</b><small>{MODES[mode].d}</small></p>
          {host && <div className="dc-seg" role="radiogroup" aria-label="词库">{MODES.map((m, i) => <button type="button" key={m.k} role="radio" aria-checked={mode === i} className={mode === i ? "on" : ""} disabled={room.pending} onClick={() => act({ type: "SET_SETTINGS", ...m.on })}>{m.k}</button>)}</div>}
        </div>
      </section>
      <div className="dc-teams">
        {([0, 1] as Team[]).map((t) => {
          const list = s.players.map((p, i) => ({ ...p, i })).filter((p) => p.team === t);
          return (
            <section key={t} className={"dc-team " + TC[t]}>
              <h3><Door t={t} />{TEAM_NAMES[t]}<small>{list.length} 人</small></h3>
              <ul>
                {list.map((p) => <li key={p.id} className={p.ready ? "ready" : ""}><Agent i={p.i} team={t} /><span><b>{p.name}</b><small>{[p.id === me.id ? "你" : "", p.id === s.hostId ? "房主" : "", !p.connected ? "离线" : p.ready ? "准备好了" : "还没准备"].filter(Boolean).join(" · ")}</small></span></li>)}
              </ul>
              {me.team !== t && <button type="button" className="dc-second" disabled={room.pending} onClick={() => act({ type: "TEAM", team: t })}>换到{TEAM_NAMES[t]}</button>}
            </section>
          );
        })}
      </div>
      {host && <button type="button" className="dc-second wide" disabled={room.pending || s.players.length < 2} onClick={() => act({ type: "SHUFFLE_TEAMS" })}>随机分队</button>}
      {!teamsOk && full && <p className="dc-wait">每队至少 2 人才能开始</p>}
      {host && s.players.length > 1 && <div className="dc-card slim"><HostKickList players={s.players} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} /></div>}
      <Rules />
      <div className="dc-dock dc-dock-lobby">
        <button type="button" className={me.ready ? "dc-second" : "dc-primary"} disabled={room.pending} onClick={() => { cue(me.ready ? "pull" : "plug"); void room.act({ type: "READY" }); }}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button type="button" className="dc-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : !full ? `还差 ${s.settings.count - s.players.length} 人` : !teamsOk ? "先分好队" : "等大家准备"}</button>}
        <button type="button" className="dc-chip leave" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
    </main>
  );
}
