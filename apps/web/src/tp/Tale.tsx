import { hasRoomInvitation, invitedRoomCode } from "../room-entry-intent.ts";
/** 传情画意的入口和候场。对局在 Table.tsx；画面和演出的说明见 docs/drawing-party/传情画意_画面.md。 */
import { useEffect, useState } from "react";
import { useRoomErrorToast } from "../feel/index.ts";
import { KickButton } from "../KickButton.tsx";
import { getNickname, setNickname } from "../nickname.ts";
import { useSeenSync } from "../seen.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { invite, Menu, Rules, type MenuPage } from "./Menu.tsx";
import { Face, Scene, stage } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { Game, Top } from "./Table.tsx";
import { tokenKey, useTpRoom, type Room, type TpSnapshot } from "./tp-net.ts";
import "../fonts/zcool-kuaile.css";
import "./tp.css";

const Logo = ({ small }: { small?: boolean }) => (
  <div className={"tp-logo" + (small ? " small" : "")}>
    {!small && <div className="tp-logo-art" aria-hidden="true"><img className="b1" src={stage("book")} alt="" /><img className="b2" src={stage("book")} alt="" /><b>戴帽子的猫</b><svg viewBox="0 0 100 80"><path d="M30 36 27 14l14 12q9-3 18 0l14-12-3 22q6 16-4 28-16 10-32 0-10-12-4-28Z" fill="none" stroke="#242333" strokeWidth="3.4" strokeLinejoin="round" /><circle cx="42" cy="44" r="2.8" /><circle cx="58" cy="44" r="2.8" /><path d="m46 53 4 4 4-4" fill="none" stroke="#ed5368" strokeWidth="3" /><path d="M24 20h52M34 19q2-16 16-16t16 16" fill="none" stroke="#ed5368" strokeWidth="4.4" strokeLinecap="round" /></svg><img className="fly" src={stage("plane")} alt="" /></div>}
    <h1>传情画意</h1>{!small && <p>一句话变成一幅画，再变成一句话。传到最后，看看跑偏了多远。</p>}
  </div>
);

export function Tale(credentials: { code?: string; token?: string } = {}) {
  const room = useTpRoom(credentials), s = room.snapshot, v = s?.view, party = !!credentials.code;
  useRoomErrorToast(room.error);
  useSeenSync("tp", { code: s?.code, seated: !!s?.me, inGame: !!v }, (v?.wordOffers ?? []).map((w) => w.id), (ids) => room.act({ type: "SEEN", ids }));
  useEffect(() => { document.title = "传情画意"; }, []);
  const [name, setName] = useState(getNickname), [code, setCode] = useState(() => invitedRoomCode()), [count, setCount] = useState(4);
  const body = !s?.me ? (
    <main className="tp-world tp-entry" data-mood="lamp">
      <Scene mood="lamp" />
      <header className="tp-top"><a className="tp-chip" href="/">‹ 大厅</a></header>
      <Logo />
      <div className="tp-entry-side">
        <form className="tp-panel tp-form" onSubmit={(e) => { e.preventDefault(); if (hasRoomInvitation() && !code.trim() && !s) return; cue("submit"); void (s ? room.claim(name) : code ? room.join(code.trim(), name) : room.create(name, count)); }}>
          <label>你的昵称<input value={name} maxLength={12} required aria-label="你的昵称" placeholder="朋友怎么称呼你" onChange={(e) => { setName(e.target.value); setNickname(e.target.value); }} /></label>
          {!s && <label>房间号<input value={code} readOnly={hasRoomInvitation()} maxLength={6} aria-label="房间号" placeholder={hasRoomInvitation() ? "邀请房号" : "加入朋友时填，留空就新开一间"} autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>}
          {!s && !code && !hasRoomInvitation() && <div className="tp-row"><span>几个人玩</span><Stepper n={count} min={3} set={setCount} /></div>}
          <button className="tp-go" disabled={room.pending || !room.online || !name.trim()}>{!room.online ? "连接中" : s ? "加入这桌" : code || hasRoomInvitation() ? "加入房间" : "创建房间"}</button>
        </form>
        <details className="tp-panel"><summary>怎么玩</summary><Rules /></details>
      </div>
    </main>
  ) : v ? <Game key={s.code + v.id} room={room} s={s} v={v} party={party} /> : <Lobby room={room} s={s} party={party} />;
  return <TokenRoomLifecycle socket={room.socket} game="tp" code={s?.code ?? ""} host={!party && !!s?.me && s.host === s.me} buttonClass="tp-chip" tokenKey={tokenKey(s?.code ?? "")} actionTarget=".tp-actions" party={party}>{body}</TokenRoomLifecycle>;
}
const Stepper = ({ n, min, off, set }: { n: number; min: number; off?: boolean; set: (n: number) => void }) => (
  <div className="tp-stepper"><button type="button" aria-label="减少座位" disabled={off || n <= min} onClick={() => { cue("tap"); set(n - 1); }}>−</button><b>{n} 人</b><button type="button" aria-label="增加座位" disabled={off || n >= 10} onClick={() => { cue("tap"); set(n + 1); }}>+</button></div>
);

function Lobby({ room, s, party }: { room: Room; s: TpSnapshot; party: boolean }) {
  const [page, setPage] = useState<MenuPage | null>(null), host = s.host === s.me, me = s.players.find((p) => p.id === s.me)!, off = !room.online, seated = s.players.length, full = seated === s.count, all = full && s.players.every((p) => p.ready), words = s.words !== false;
  useEffect(() => { cue("arrive"); }, [seated]);
  return (
    <main className="tp-world tp-lobby" data-mood="lamp">
      <Scene mood="lamp" />
      <Top room={room} s={s} onMenu={() => setPage("menu")} />
      <Logo small />
      <div className="tp-cols">
        <section className="tp-panel">
          <div className="tp-row"><h2>座位 {seated}/{s.count}</h2>{host && <Stepper n={s.count} min={Math.max(3, seated)} off={off} set={(count) => void room.act({ type: "COUNT", count })} />}</div>
          <ul className="tp-chairs">{Array.from({ length: s.count }, (_, i) => { const p = s.players[i]; return <li key={p?.id ?? i} className={!p ? "empty" : p.ready ? "ready" : ""}>{p ? <Face i={i} /> : <span className="tp-face none" />}<span className="who"><b>{p?.name ?? "等人加入"}</b>{p && <small>{[p.id === s.me && "我", p.id === s.host && "房主", !p.connected ? "掉线了" : p.ready ? "准备好了" : "没准备"].filter(Boolean).join("、")}</small>}</span>{host && p && p.id !== s.me && <KickButton name={p.name} onKick={() => void room.act({ type: "KICK", playerId: p.id })} />}</li>; })}</ul>
          <p className="tp-muted">本子按座位顺序，从上往下传。</p>
          <button type="button" className="tp-second wide" onClick={() => void invite(s.code)}>复制邀请链接</button>
        </section>
        <section className="tp-panel">
          <h2>出题方式</h2>
          <div className="tp-seg" role="radiogroup" aria-label="出题方式">{([[true, "给词卡", "挑一张，或者自己写"], [false, "自由出题", "全靠自己想"]] as const).map(([x, a, b]) => <button type="button" key={a} role="radio" aria-checked={words === x} disabled={!host || off} onClick={() => { cue("card"); void room.act({ type: "WORDS", on: x }); }}><b>{a}</b><small>{b}</small></button>)}</div>
          {!host && <p className="tp-muted">由房主来选。</p>}
          <details><summary>怎么玩</summary><Rules /></details>
        </section>
      </div>
      <div className="tp-dock">
        <button type="button" className={me.ready ? "tp-second" : "tp-go"} disabled={off} onClick={() => { cue(me.ready ? "back" : "submit"); void room.act({ type: "READY" }); }}>{me.ready ? "先等等，取消准备" : "准备好了"}</button>
        {host && <button type="button" className="tp-go" disabled={off || !all} onClick={() => { cue("submit"); void room.act({ type: "START" }); }}>{all ? "开始" : full ? "等大家准备" : `还差 ${s.count - seated} 人`}</button>}
        {!host && !s.players.find((p) => p.id === s.host)?.connected && <button type="button" className="tp-second" onClick={() => void room.act({ type: "TAKE_HOST" })}>房主掉线了，我来当</button>}
      </div>
      {page && <Menu page={page} go={setPage} room={room} s={s} party={party} />}
    </main>
  );
}
