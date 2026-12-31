import { hasRoomInvitation } from "../room-entry-intent.ts";
// 画物语：说书人猜图派对游戏的入口和候场。牌桌在 Table.tsx，结算在 Final.tsx；规则与布局见 docs/hua-wu-yu/。
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useState } from "react";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import type { HWSnapshot } from "../../../../packages/shared/src/hw-protocol.ts";
import { MIN_PLAYERS, TARGETS, VARIANTS, type HWVariant } from "../../../../packages/hua-wu-yu/src/index.ts";
import { useHWRoom } from "./hw-net.ts";
import { getNickname, setNickname } from "../nickname.ts";
import { artUrl, Face } from "./parts.tsx";
import { Scene } from "./Scene.tsx";
import { Game, type Room } from "./Table.tsx";
import { RulesText, VDESC } from "./rules.tsx";
import "../fonts/zcool-xiaowei.css";
import "./hw.css";

const stored = () => { try { return localStorage.getItem("hw:name") ?? ""; } catch { return ""; } };
const countText = (v: HWVariant) => { const c = VARIANTS.find((x) => x.id === v)!.counts; return c.length > 3 ? `${c[0]}–${c[c.length - 1]} 人` : c.join("、") + " 人"; };

function Logo({ small }: { small?: boolean }) {
  return (
    <div className={"hw-logo" + (small ? " small" : "")}>
      {!small && (
        <div className="hw-logo-fan" aria-hidden="true">
          {["hw-085", "hw-017", "hw-041"].map((id) => <i key={id}><img src={artUrl(id)} alt="" draggable={false} /></i>)}
        </div>
      )}
      <h1>画物语</h1>
      {!small && <p>3–12 人 · 看图说一句话，猜猜哪张是说书人的</p>}
    </div>
  );
}

function Rules({ variant }: { variant?: HWVariant }) {
  return (
    <details className="hw-panel hw-rules">
      <summary>怎么玩</summary>
      <RulesText variant={variant} />
    </details>
  );
}

/* ---------- 入口与大厅 ---------- */

export function HuaWuYu(credentials: { code?: string; token?: string } = {}) {
  const room = useHWRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const sv = s?.view;
  useSeenSync("hw", { code: s?.code, seated: s?.mySeat != null, inGame: !!sv && sv.phase !== "FINISHED" }, [...(sv?.hand ?? []), ...(sv?.table ?? [])], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => getNickname() || stored());
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); setNickname(n); }; // 全站统一昵称
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "hw", !!credentials.code, "hw-chip", (
      <main className="hw-app hw-entry">
        <Scene />
        <a className="hw-back" href="/">‹ 回大厅</a>
        <Logo />
        <section className="hw-panel hw-form">
          <label>昵称<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="hw-primary" disabled={room.pending} onClick={() => room.claim(name)}>坐进房间 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button className="hw-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="hw-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button className="hw-secondary" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>{code.length === 4 ? "加入这个房间" : "填 4 位房间号"}</button>
              </div>
            </>
          )}
          {room.error && <p className="hw-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "hw", !!credentials.code, "hw-chip", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".hw-top, .hw-head");
}

function Lobby({ room, s }: { room: Room; s: HWSnapshot }) {
  const me = s.players[s.mySeat!];
  const host = s.hostId === me.id;
  const full = s.players.length === s.settings.count;
  const allReady = full && s.players.every((p) => p.ready);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=hw&room=" + s.code); toast("已复制邀请链接", "success"); } catch {}
  };
  const set = (patch: Partial<HWSnapshot["settings"]>) => room.act({ type: "SET_SETTINGS", ...s.settings, variant: s.settings.variant ?? "classic", ...patch });
  const variant: HWVariant = s.settings.variant ?? "classic";
  const counts = VARIANTS.find((x) => x.id === variant)!.counts;
  const seated = Math.max(MIN_PLAYERS, s.players.length);
  /** 换玩法时人数跟着调到这个玩法允许的、不少于已入座的最近人数 */
  const fit = (v: HWVariant) => VARIANTS.find((x) => x.id === v)!.counts.find((c) => c >= Math.max(s.players.length, s.settings.count)) ?? VARIANTS.find((x) => x.id === v)!.counts.filter((c) => c >= s.players.length).pop();
  const prevCount = [...counts].reverse().find((c) => c < s.settings.count && c >= seated);
  const nextCount = counts.find((c) => c > s.settings.count);
  return (
    <main className="hw-app hw-lobby">
      <Scene />
      <a className="hw-back" href="/">‹ 回大厅</a>
      <header className="hw-head">
        <Logo small />
        <button className="hw-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>点这里复制邀请链接</small></button>
      </header>
      <section className="hw-panel">
        <h2 className="hw-h">玩法</h2>
        <div className="hw-seg two" role="radiogroup">
          {VARIANTS.map((x) => {
            const f = fit(x.id);
            return (
              <button key={x.id} role="radio" aria-checked={variant === x.id} className={variant === x.id ? "on" : ""} disabled={!host || f === undefined} onClick={() => f !== undefined && set({ variant: x.id, count: f })}>
                <b>{x.name} <small className="hw-vcount">{countText(x.id)}</small></b>
                <small>{f === undefined ? "已入座的人太多" : VDESC[x.id]}</small>
              </button>
            );
          })}
        </div>
        <h2 className="hw-h">线索怎么说</h2>
        <div className="hw-seg" role="radiogroup">
          {(["text", "voice"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={s.settings.mode === m} className={s.settings.mode === m ? "on" : ""} disabled={!host} onClick={() => set({ mode: m })}>
              <b>{m === "text" ? "打字" : "语音"}</b>
              <small>{m === "text" ? "说书人把线索写在手机上" : "开着语音直接说，线索可写可不写"}</small>
            </button>
          ))}
        </div>
        <h2 className="hw-h">到多少分结束</h2>
        <div className="hw-seg three" role="radiogroup">
          {TARGETS.map((t) => (
            <button key={t} role="radio" aria-checked={s.settings.target === t} className={s.settings.target === t ? "on" : ""} disabled={!host} onClick={() => set({ target: t })}>
              <b>{t} 分</b>
              <small>{t === 20 ? "约 20 分钟" : t === 30 ? "约 30 分钟" : "约 45 分钟"}</small>
            </button>
          ))}
        </div>
        {!host && <p className="hw-hint">由房主选择</p>}
      </section>
      <section className="hw-panel">
        <div className="hw-row">
          <h2 className="hw-h">座位 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="hw-stepper">
              <button disabled={prevCount === undefined} onClick={() => prevCount !== undefined && set({ count: prevCount })} aria-label="减少座位">−</button>
              <span>{s.settings.count} 人</span>
              <button disabled={nextCount === undefined} onClick={() => nextCount !== undefined && set({ count: nextCount })} aria-label="增加座位">+</button>
            </div>
          )}
        </div>
        <ul className="hw-seats">
          {Array.from({ length: s.settings.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                {p ? <Face i={i} name={p.name} /> : <span className="hw-face none" />}
                <span className="hw-seat-name">{p ? p.name : "等待加入"}{variant === "teams" && <em className="team">第 {(i % (s.settings.count / 2)) + 1} 队</em>}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em className="me">我</em>}</span>
                {p && <span className="hw-seat-state">{p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {p && p.id !== me.id && <button className="hw-ghost small" onClick={() => room.act({ type: "SWAP_SEAT", target: i })}>和 TA 换座</button>}
              </li>
            );
          })}
        </ul>
        {host && <HostKickList players={s.players} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <Rules variant={variant} />
      <div className="hw-dock">
        <button className={me.ready ? "hw-secondary" : "hw-primary"} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "我准备好了"}</button>
        {host && <button className="hw-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "发牌开局" : full ? "等大家准备" : `还差 ${s.settings.count - s.players.length} 人`}</button>}
        <button className="hw-danger" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开房间</button>
      </div>
    </main>
  );
}
