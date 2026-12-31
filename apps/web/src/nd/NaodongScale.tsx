import { hasRoomInvitation, invitedRoomCode } from "../room-entry-intent.ts";
/** 脑洞量表的入口和候场。牌桌在 Table.tsx，结算在 Final.tsx；画面和演出的说明见 docs/naodong-scale/画面.md。 */
import { useEffect, useState } from "react";
import type { NDAction, NDSnapshot } from "../../../../packages/shared/src/nd-protocol.ts";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import { HostKickList } from "../KickButton.tsx";
import { getNickname, setNickname } from "../nickname.ts";
import { useSeenSync } from "../seen.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { Menu, Rules, type Page } from "./Menu.tsx";
import { useNDRoom } from "./nd-net.ts";
import { Face, Vial, warm } from "./parts.tsx";
import { Scene } from "./Scene.tsx";
import { cue } from "./sfx.ts";
import { Game, Top, type Room } from "./Table.tsx";
import "../fonts/zcool-kuaile.css";
import "./nd.css";

const Logo = ({ small }: { small?: boolean }) => (
  <div className={"nd-logo" + (small ? " small" : "")}>
    {!small && <div className="nd-logo-vials" aria-hidden="true">{[2, 4, 6, 8, 10].map((n) => <Vial key={n} n={n} />)}</div>}
    <h1>脑洞量表</h1>{!small && <p>4–9 人，一队合作。按秘密数字写一句话，看队长能不能排对。</p>}
  </div>
);

export function NaodongScale(credentials: { code?: string; token?: string } = {}) {
  const room = useNDRoom(credentials), s = room.snapshot, v = s?.view, me = s?.mySeat ?? null;
  useRoomErrorToast(room.error);
  useSeenSync("nd", { code: s?.code, seated: me !== null, inGame: !!v && v.phase !== "FINISHED" }, [...(v?.choices.map((q) => q.id) ?? []), v?.topic?.id], (ids) => room.act({ type: "SEEN", ids }));
  useEffect(() => { document.title = "脑洞量表"; }, []);
  const [name, setName] = useState(getNickname), [code, setCode] = useState(() => invitedRoomCode());
  const body = !s || me === null ? (
    <main className="nd-world nd-entry" data-mood="day">
      <Scene />
      <header className="nd-top nd-room-actions"><a className="nd-chip" href="/">‹ 大厅</a></header>
      <Logo />
      <form className="nd-panel nd-form" onSubmit={(e) => { e.preventDefault(); if (hasRoomInvitation() && !code.trim() && !s) return; void (s ? room.claim(name) : code ? room.join(code, name) : room.create(name)); }}>
        <label>你的昵称<input value={name} maxLength={10} required placeholder="朋友怎么称呼你" onChange={(e) => { setName(e.target.value); setNickname(e.target.value); }} /></label>
        {!s && <label>房间号<input value={code} readOnly={hasRoomInvitation()} maxLength={4} placeholder={hasRoomInvitation() ? "邀请房号" : "加入朋友时填，留空就新开一间"} onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>}
        <button className="nd-primary" disabled={room.pending || !room.online}>{room.pending || !room.online ? "连接中" : s ? "加入这桌" : code || hasRoomInvitation() ? "加入房间" : "创建房间"}</button>
      </form>
      <details className="nd-panel"><summary>怎么玩</summary><Rules /></details>
    </main>
  ) : v ? <Game key={s.code} room={room} s={s} v={v} party={!!credentials.code} /> : <Lobby room={room} s={s} me={me} />;
  return tokenRoomView(room, "nd", !!credentials.code, "nd-chip", body, ".nd-room-actions");
}

function Lobby({ room, s, me }: { room: Room; s: NDSnapshot; me: number }) {
  const [page, setPage] = useState<Page | null>(null), n = s.settings.count, seated = s.players.length, mine = s.players.find((p) => p.seat === me)!, host = mine.id === s.hostId, off = room.pending || !room.online;
  const full = seated === n, all = full && s.players.every((p) => p.ready);
  const set = (p: Omit<Extract<NDAction, { type: "SET_SETTINGS" }>, "type">) => void room.act({ type: "SET_SETTINGS", ...p });
  const copy = async () => { try { await navigator.clipboard.writeText(`${location.origin}/?game=nd&room=${s.code}`); toast("已复制邀请链接", "success"); } catch { toast("复制不了，把地址栏的链接发给朋友就行"); } };
  useEffect(warm, []);
  useEffect(() => { cue("arrive"); }, [seated]);
  const pick = <T extends string | number | boolean>(title: string, now: T, list: [T, string, string][], go: (x: T) => void) => (
    <div className="nd-pick"><h2>{title}</h2><div className="nd-seg" role="radiogroup" aria-label={title}>{list.map(([x, a, b]) => <button type="button" key={String(x)} role="radio" aria-checked={now === x} className={now === x ? "on" : ""} disabled={!host || off || (x === "expert" && n === 9)} onClick={() => { cue("select"); go(x); }}><b>{a}</b><small>{x === "expert" && n === 9 ? "9 人局不能用" : b}</small></button>)}</div></div>
  );
  return (
    <main className="nd-world nd-lobby" data-mood="day">
      <Scene />
      <Top room={room} s={s} left={null} onMenu={() => setPage("menu")} />
      <Logo small />
      <div className="nd-cols">
        <section className="nd-panel nd-sidebar">
          <div className="nd-row"><h2>座位 {seated}/{n}</h2>{host && <div className="nd-stepper"><button type="button" aria-label="减少座位" disabled={off || n <= Math.max(4, seated)} onClick={() => set({ count: n - 1, ...(s.settings.firstCaptain >= n - 1 ? { firstCaptain: 0 } : {}) })}>−</button><span>{n} 人</span><button type="button" aria-label="增加座位" disabled={off || n >= 9} onClick={() => set({ count: n + 1, ...(n + 1 === 9 ? { expert: false } : {}) })}>+</button></div>}</div>
          <ul className="nd-seats">{Array.from({ length: n }, (_, i) => { const p = s.players.find((x) => x.seat === i); return (
            <li key={i} className={!p ? "empty" : p.ready ? "ready" : ""}>{p ? <Face i={i} name={p.name} /> : <span className="nd-face none" />}<span>{p?.name ?? "等人加入"}{i === s.settings.firstCaptain && <em>先当队长</em>}{p?.id === s.hostId && <em>房主</em>}{i === me && <em className="me">我</em>}</span>{p && <small>{!p.connected ? "掉线了" : p.ready ? "已准备" : "没准备"}</small>}{p && i !== me && <button type="button" className="nd-chip" disabled={off} onClick={() => { cue("drop"); void room.act({ type: "SWAP_SEAT", target: i }); }}>和 TA 换座</button>}</li>); })}</ul>
          <p className="nd-note">队长按座位顺序轮流当。</p>
          {host && <HostKickList players={s.players.map((p) => ({ id: String(p.seat), name: p.name }))} me={String(me)} onKick={(id) => void room.act({ type: "KICK", target: Number(id) })} />}
          <button type="button" className="nd-secondary wide" onClick={() => void copy()}>复制邀请链接</button>
        </section>
        <section className="nd-panel">
          {pick("玩法", s.settings.expert ? "expert" : s.settings.naming ? "naming" : "base", [["base", "排好再翻", "先从小排到大"], ["naming", "点名翻牌", "点一个，翻一个"], ["expert", "专家", "队长猜准确数字"]], (x) => set({ expert: x === "expert", naming: x === "naming" }))}
          {pick("题目", s.settings.scale, [["open", "放开聊", "带点刺激的题也有"], ["normal", "普通", "和长辈同事也能玩"]], (x) => set({ scale: x }))}
          {pick("计时", s.settings.seconds, [[0, "不限时", "慢慢想"], [60, "60 秒", "写卡到点自动收"], [120, "120 秒", "写卡到点自动收"]], (x) => set({ seconds: x }))}
          {!host && <p className="nd-note">由房主来选。</p>}
          <details><summary>怎么玩</summary><Rules /></details>
        </section>
      </div>
      <div className="nd-dock">
        <button type="button" className={mine.ready ? "nd-secondary" : "nd-primary"} disabled={off} onClick={() => { cue("select"); void room.act({ type: "READY" }); }}>{mine.ready ? "先等等，取消准备" : "准备好了"}</button>
        {host && <button type="button" className="nd-primary" disabled={off || !all} onClick={() => { cue("submit"); void room.act({ type: "START" }); }}>{all ? "开始" : full ? "等大家准备" : `还差 ${n - seated} 人`}</button>}
      </div>
      {page && <Menu page={page} go={setPage} room={room} s={s} />}
    </main>
  );
}
