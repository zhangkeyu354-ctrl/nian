import { hasRoomInvitation } from "../room-entry-intent.ts";
/** 双胞胎的入口和候场。对局在 Table.tsx，做法见 docs/twins/画面.md。 */
import { useState } from "react";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import type { TWSnapshot } from "../../../../packages/shared/src/tw-protocol.ts";
import { ROUNDS } from "../../../../packages/twins/src/index.ts";
import { useTWRoom } from "./tw-net.ts";
import { Face, Pic, art, type Room } from "./parts.tsx";
import { Table } from "./Table.tsx";
import "./tw.css";

const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};

export function Twins(credentials: { code?: string; token?: string } = {}) {
  const room = useTWRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  useSeenSync("tw", { code: s?.code, seated: s?.mySeat != null, inGame: !!s?.view && s.view.phase !== "FINISHED" }, s?.view?.slots ?? [], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => storage.get("tw:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("tw:name", n); };
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "tw", !!credentials.code, "tw-chip-btn", (
      <main className="tw-app tw-start">
        <div className="tw-wool" aria-hidden="true" />
        <a className="tw-back" href="/">‹ 回大厅</a>
        <header className="tw-brand">
          <div className="tw-fan" aria-hidden="true">{["tw023", "tw001", "tw053", "tw002"].map((id) => <span key={id}><Pic id={id} /></span>)}</div>
          <Logo />
          <p>3–8 人，看谁和你想到一块去</p>
        </header>
        <section className="tw-card tw-form">
          <label>你的名字<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="别人会看到这个名字" /></label>
          {s && s.mySeat === null ? (
            <button className="tw-primary" disabled={room.pending} onClick={() => room.claim(name)}>坐进房间 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button className="tw-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="tw-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button className="tw-secondary" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>{code.length === 4 ? "加入这个房间" : "输入 4 位房间号"}</button>
              </div>
            </>
          )}
          {room.error && <p className="tw-error">{room.error}</p>}
        </section>
        <details className="tw-card tw-rules"><summary>怎么玩</summary><RulesText /></details>
      </main>
    ));
  }
  return tokenRoomView(room, "tw", !!credentials.code, "tw-chip-btn", s.view ? <Table room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".tw-acts");
}

function Logo({ small }: { small?: boolean }) {
  return <h1 className={"tw-logo" + (small ? " small" : "")} aria-label="双胞胎"><span>双</span><span>胞</span><span>胎</span></h1>;
}

export function RulesText() {
  return (
    <ol className="tw-rules-list">
      <li>一局 {ROUNDS} 轮。每轮桌上摆出 <b>11 张图</b>，所有人看到的一样。</li>
      <li><b>90 秒</b>内，每人偷偷把其中 10 张两两系成 <b>5 对</b>：颜色、形状、用途、谐音，怎么联想都行。剩下的 1 张是<b>烂苹果</b>。</li>
      <li>点一张再点另一张，或者从一张拉到另一张，就系在一起。点系好的图能拆开；直接连到别的图上就是换搭档。</li>
      <li>揭晓时，同一对图有几个人（2 人以上）都这样系，每人就得几分；只有你一个人这么系，0 分。</li>
      <li>烂苹果<b>分数翻倍</b>：几个人（2 人以上）剩下同一张，每人得人数的两倍。</li>
      <li>没有标准答案，理由不计分，揭晓时尽管吐槽。</li>
      <li>时间到还没系完，只算已经系好的；没系满 5 对就没有烂苹果。</li>
      <li>{ROUNDS} 轮总分最高的人赢，同分一起赢。</li>
    </ol>
  );
}

function Lobby({ room, s }: { room: Room; s: TWSnapshot }) {
  const me = s.players[s.mySeat!], host = s.hostId === me.id, left = s.settings.count - s.players.length;
  const allReady = !left && s.players.every((p) => p.ready);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=tw&room=" + s.code); toast("已复制邀请链接", "success"); } catch {}
  };
  return (
    <main className="tw-app tw-lobby">
      <div className="tw-wool" aria-hidden="true" />
      <div className="tw-row"><a className="tw-back" href="/">‹ 回大厅</a><span className="tw-acts" /></div>
      <header className="tw-head">
        <Logo small />
        <button className="tw-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>点这里复制邀请链接</small></button>
      </header>
      <section className="tw-card">
        <div className="tw-row">
          <h2>座位 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="tw-stepper">
              <button disabled={s.settings.count <= Math.max(3, s.players.length)} onClick={() => room.act({ type: "SET_SETTINGS", count: s.settings.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.settings.count} 人</span>
              <button disabled={s.settings.count >= 8} onClick={() => room.act({ type: "SET_SETTINGS", count: s.settings.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <ul className="tw-seats">
          {Array.from({ length: s.settings.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                {p ? <Face i={i} name={p.name} /> : <span className="tw-face none" />}
                <span className="tw-seat-name"><span>{p ? p.name : "空位"}</span>{p?.id === s.hostId && <em>房主</em>}{p?.id === me.id && <em className="me">我</em>}</span>
                {p && <span className="tw-seat-state">{p.bot ? "人机" : p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {p?.bot && host && <button className="tw-mini" onClick={() => room.act({ type: "KICK", target: i })}>移除</button>}
                {!p && host && <button className="tw-mini" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })}>加人机</button>}
              </li>
            );
          })}
        </ul>
        {host && <HostKickList players={s.players.filter((p) => !p.bot)} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <details className="tw-card tw-rules"><summary>怎么玩</summary><RulesText /></details>
      <img className="tw-lobby-art" src={art("mittens")} alt="" />
      <div className="tw-dock tw-dock-lobby">
        {room.settingNotice && <p className="tw-setting-notice" role="status">{room.settingNotice}</p>}
        <button className={me.ready ? "tw-secondary" : "tw-primary"} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="tw-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : left ? `还差 ${left} 人` : "等大家准备"}</button>}
        <button className="tw-leave" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开房间</button>
      </div>
    </main>
  );
}
