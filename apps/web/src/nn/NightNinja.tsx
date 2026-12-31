import { hasRoomInvitation } from "../room-entry-intent.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useEffect, useState } from "react";
import "../fonts/zcool-xiaowei.css";
import "./nn.css";
import "./table.css";
import { KickButton } from "../KickButton.tsx";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import { useNNRoom } from "./nn-net.ts";
import { NinjaCard, PaperScene, PALETTE } from "./Art.tsx";
import { Game } from "./Table.tsx";
import { type NNSnapshot } from "../../../../packages/shared/src/nn-protocol.ts";
import { MIN_PLAYERS, MAX_PLAYERS, WIN_SCORE, housesFor } from "../../../../packages/night-ninja/src/index.ts";

type Room = ReturnType<typeof useNNRoom>;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};

/* ---------------- 规则说明 ---------------- */
function Rules({ open }: { open?: boolean }) {
  const sample = [0, 6, 12, 13, 14, 15, 16, 17, 18, 24, 30, 31, 32];
  return (
    <details className="nn-panel nn-rules" open={open}>
      <summary>怎么玩</summary>
      <ol>
        <li>每人暗拿一张<b>流派牌</b>：<b>莲花</b>或<b>仙鹤</b>，数字 1 最大；奇数人数时多一张<b>浪人</b>（谁都不帮）。只有你自己能看。</li>
        <li><b>轮抽</b>：每人拿 3 张忍者牌，留 1 张、其余 2 张传给下一位；再从 2 张里留 1 张，另一张弃掉。最后每人手里 2 张。</li>
        <li><b>夜晚</b>按顺序进行五个阶段：<b>密探 → 隐士 → 骗徒 → 盲眼刺客 → 上忍</b>。每个阶段，手里有这类牌的人可以选择亮出；同阶段按牌上的数字 1→6 依次结算。<b>不亮就作废</b>，过了这个阶段就不能再用。</li>
        <li>被击杀的人推倒立牌，<b>不公开流派</b>，还没结算的牌全部失效——但仍可以说话、继续出主意（或者骗人）。</li>
        <li><b>还施僧、殉道者</b>是反应牌：被盲眼刺客或上忍击杀时才打出。<b>首脑</b>活到最后，你的流派直接获胜。</li>
        <li><b>流派揭晓</b>：存活者翻开流派牌。存活者里数字最小（等级最高）的一方获胜，相同就比下一位；<b>获胜流派全员（包括阵亡的人）</b>各得 1 枚荣誉标记。完全平手则所有存活者各得 1 枚。浪人只要活着就得 1 枚。</li>
        <li>荣誉标记是 2、3、4 分的手里剑，只有自己知道分值。某轮结束时有人累计 <b>{WIN_SCORE} 分</b>，最高分者获胜（同分共享胜利）。</li>
        <li>整局<b>随便聊</b>：可以说真话、说假话、互相试探，靠语音或面对面讨论。</li>
      </ol>
      <div className="nn-cardlist">{sample.map((id) => <NinjaCard key={id} id={id} size="md" />)}</div>
    </details>
  );
}

/* ---------------- 入口 ---------------- */
export function NightNinja(credentials: { code?: string; token?: string } = {}) {
  const room = useNNRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const [name, setName] = useState(() => storage.get("nn:name") || storage.get("sk:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("nn:name", n); };
  useEffect(() => { document.title = "忍者之夜 · 再来一局"; }, []);
  if (s?.kicked) {
    return (
      <main className="nn-app nn-kicked-page">
        <section className="nn-panel nn-kicked-card" data-testid="nn-kicked">
          <h2>你已被移出本局</h2>
          <p>{credentials.code ? "这局结束后会自动回到房间，语音不受影响。" : "你的座位已由人机接替，本局无法再操作。"}</p>
          {!credentials.code && <a className="nn-primary" href="/?game=nn">回到忍者之夜大厅</a>}
        </section>
      </main>
    );
  }
  if (!s || s.mySeat === null) {
    return (
      <main className="nn-app">
        <div className="nn-hero">
          <PaperScene k="sky" pal={PALETTE.crane} seed={11} moon={[72, 30]} />
          <img src="/assets/night-ninja/shinobi.webp" alt="" onError={(e) => (e.currentTarget.style.display = "none")} />
          <a className="nn-back" href="/">‹ 大厅</a>
          <div className="nn-logo"><h1>忍者之夜</h1><p>NIGHT OF THE NINJA</p></div>
        </div>
        <section className="nn-panel nn-form">
          <label>昵称<input data-testid="nn-name" value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="nn-primary" data-testid="nn-claim" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button className="nn-primary" data-testid="nn-create" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="nn-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button className="nn-secondary" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="nn-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    );
  }
  return tokenRoomView(room, "nn", !!credentials.code, "nn-ghost", s.view ? <Game room={room} s={s} v={s.view} rules={<Rules open />} /> : <Lobby room={room} s={s} />, ".nn-room-actions");
}

/* ---------------- 房间 ---------------- */
function Lobby({ room, s }: { room: Room; s: NNSnapshot }) {
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const host = s.hostId === me.id;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=nn&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const houses = housesFor(s.count);
  return (
    <main className="nn-app">
      <a className="nn-back" href="/">‹ 大厅</a>
      <header className="nn-head">
        <h1>忍者之夜</h1>
        <button className="nn-code" onClick={share}><span>房间号</span><b data-testid="nn-room-code">{s.code}</b><small>{copied ? "已复制邀请链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="nn-panel">
        <div className="nn-row">
          <h2>座位 {s.players.length}/{s.count}</h2>
          {host && (
            <div className="nn-stepper">
              <button disabled={s.count <= Math.max(MIN_PLAYERS, s.players.length)} onClick={() => room.act({ type: "SET_COUNT", count: s.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.count} 人</span>
              <button disabled={s.count >= MAX_PLAYERS} onClick={() => room.act({ type: "SET_COUNT", count: s.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <p className="nn-hint" style={{ textAlign: "left", margin: "0 0 10px" }}>
          本局流派牌：莲花 1–{Math.floor(s.count / 2)}、仙鹤 1–{Math.floor(s.count / 2)}{s.count % 2 ? "、浪人" : ""}（共 {houses.length} 张）
        </p>
        <ul className="nn-seats">
          {Array.from({ length: s.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="nn-seat-no">{i + 1}</span>
                <span className="nn-seat-name">{p ? p.name.replace(/^🤖/, "") : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em>我</em>}</span>
                {p && <span className="nn-seat-state">{p.bot ? "人机" : p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {host && p && p.bot && <button className="nn-ghost" style={{ minHeight: 30, padding: "2px 8px" }} onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>移除</button>}
                {host && p && !p.bot && p.id !== me.id && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
              </li>
            );
          })}
        </ul>
        {host && !full && <button className="nn-ghost" style={{ width: "100%", marginTop: 10 }} data-testid="nn-add-bot" onClick={() => room.act({ type: "ADD_BOT" })}>＋ 加一个人机</button>}
      </section>
      {room.error && <p className="nn-error">{room.error}</p>}
      <Rules />
      <div className="nn-dock">
        <button className={me.ready ? "nn-secondary" : "nn-primary"} data-testid="nn-ready" disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="nn-primary" data-testid="nn-start" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="nn-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
    </main>
  );
}
