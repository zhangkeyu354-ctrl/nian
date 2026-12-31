import { hasRoomInvitation } from "../room-entry-intent.ts";
import React, { useEffect, useRef, useState } from "react";
import "../fl/flip7.css";
import "./flip7v.css";
import { KickButton } from "../KickButton.tsx";
import { RollingNumber, staggerStyle, toast, useRoomErrorToast } from "../feel/index.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { Lights } from "../fl/Lights.tsx";
import { Sparks } from "../fl/sparks.ts";
import { nameInitial } from "../nickname.ts";
import { useScrollTop } from "../scroll-top.ts";
import { flSound } from "../fl/sfx.ts";
import { useFVRoom } from "./fv-net.ts";
import { CardFace } from "./cards.tsx";
import { AV, Rules, STAGE, STATUS, pts, short, sortLine, useLeft, type Room } from "./common.tsx";
import { useStaged } from "./staged.ts";
import { Table } from "./Table.tsx";
import type { FVSnapshot } from "../../../../packages/shared/src/fv-protocol.ts";
import { FLIP7_BONUS, MAX_PLAYERS, MIN_PLAYERS, signed, type Card, type FVView } from "../../../../packages/flip7-vengeance/src/index.ts";

const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const Title = () => <h1><span>FLIP <em>7</em></span><b>复仇版</b></h1>;

/* ---------------- 入口 ---------------- */
export function Flip7V(credentials: { code?: string; token?: string } = {}) {
  const room = useFVRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const scene = useStaged(s);
  const [name, setName] = useState(() => storage.get("fv:name") || storage.get("fl:name") || storage.get("hd:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("fv:name", n); };
  useEffect(() => { document.title = "Flip 7 复仇版 · 再来一局"; }, []);
  if (s?.kicked) {
    return (
      <main className="fl-app fl-kicked" data-testid="fv-kicked">
        <div className="fl-kicked-card">
          <h2>你已被移出本局</h2>
          {credentials.code ? (
            <p className="fl-kicked-note">这局结束后会自动回到房间，语音不受影响。</p>
          ) : (
            <>
              <p className="fl-kicked-note">你的座位已由人机接替继续完成本局。</p>
              <a className="fl-primary" href="/?game=fv">回到 Flip 7 复仇版</a>
            </>
          )}
        </div>
      </main>
    );
  }
  if (!s || s.mySeat === null) {
    return (
      <div className="fl-world fv"><Lights mood="idle" anchor=".fl-hero-fan" dir={STAGE} /><main className="fl-app fl-entry">
        <a className="fl-back-link" href="/">‹ 大厅</a>
        <div className="fl-hero">
          <div className="fl-hero-fan">
            {(["steal", "n12", "u7", "m8", "four"] as Card[]).map((c, i) => <span key={c} style={{ "--i": i - 2 } as React.CSSProperties}><CardFace card={c} size="lg" /></span>)}
          </div>
          <Title />
          <p>偷牌 · 换牌 · 停了也躲不掉</p>
        </div>
        <section className="fl-panel fl-form">
          <label>昵称<input data-testid="fv-name" value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="fl-primary" data-testid="fv-claim" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button className="fl-primary" data-testid="fv-create" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="fl-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button className="fl-secondary" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="fl-error">{room.error}</p>}
        </section>
        <Rules />
      </main></div>
    );
  }
  // 牌桌先把最后几步演完，再翻到结算
  const content = !s.view ? <Lobby room={room} s={s} />
    : !scene ? <div className="fl-world fv"><Lights mood="play" dir={STAGE} /><main className="fl-app" /></div>
    : scene.v.phase !== "PLAY" && scene.v.result ? <Result key={scene.v.round} room={room} s={s} v={scene.v} />
    : <Table room={room} s={s} scene={scene} />;
  return tokenRoomView(room, "fv", !!credentials.code, "fl-secondary", content, ".fl-tools, .fl-room-tools");
}

/* ---------------- 房间 ---------------- */
function Lobby({ room, s }: { room: Room; s: FVSnapshot }) {
  useScrollTop("lobby");
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const host = s.hostId === me.id, full = s.players.length === s.count, allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=fv&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  return (
    <div className="fl-world fv"><Lights mood="idle" dir={STAGE} /><main className="fl-app fl-lobby">
      <div className="fl-room-tools"><a className="fl-back-link" href="/">‹ 大厅</a></div>
      <header className="fl-head">
        <Title />
        <button className="fl-code" onClick={share}><span>房间号</span><b data-testid="fv-room-code">{s.code}</b><small>{copied ? "已复制邀请链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="fl-panel">
        <div className="fl-row">
          <h2>座位 {s.players.length}/{s.count}</h2>
          {host && (
            <div className="fl-stepper">
              <button disabled={s.count <= Math.max(MIN_PLAYERS, s.players.length)} onClick={() => room.act({ type: "SET_COUNT", count: s.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.count} 人</span>
              <button disabled={s.count >= MAX_PLAYERS} onClick={() => room.act({ type: "SET_COUNT", count: s.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <ul className="fl-seats">
          {Array.from({ length: s.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="fl-av sm" style={{ "--c": AV[i % AV.length] } as React.CSSProperties}>{p ? nameInitial(short(p.name)) : i + 1}</span>
                <span className="fl-seat-name">{p ? short(p.name) : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em>我</em>}</span>
                {p && <span className="fl-seat-state">{p.bot ? "人机" : p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {host && p && p.bot && <button className="fl-ghost sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>移除</button>}
                {host && p && !p.bot && p.id !== me.id && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
              </li>
            );
          })}
        </ul>
        {host && !full && <button className="fl-ghost wide" data-testid="fv-add-bot" onClick={() => room.act({ type: "ADD_BOT" })}>＋ 加一个人机</button>}
      </section>
      <section className="fl-panel fv-options">
        <h2>房间设置</h2>
        <div className="fl-opt">
          <span>目标分</span>
          <div className="fl-seg">
            {[100, 200, 300].map((t) => <button key={t} className={s.target === t ? "on" : ""} disabled={!host} onClick={() => room.act({ type: "SET_OPTIONS", target: t })}>{t}{t === 200 ? "（标准）" : ""}</button>)}
          </div>
        </div>
        <div className="fl-opt">
          <span>残酷模式</span>
          <div className="fl-seg" data-testid="fv-brutal">
            {[false, true].map((on) => <button key={String(on)} className={s.brutal === on ? "on" : ""} disabled={!host} onClick={() => room.act({ type: "SET_OPTIONS", brutal: on })}>{on ? "开" : "关"}</button>)}
          </div>
        </div>
        <p className="fl-small">残酷模式：分数能扣成负的，爆了牌也会被塞减分牌，凑满 7 张可以选别人 −{FLIP7_BONUS}。{host ? "" : "由房主设置。"}</p>
      </section>
      {room.error && <p className="fl-error">{room.error}</p>}
      <Rules />
      <div className="fl-dock">
        <button className={me.ready ? "fl-secondary" : "fl-primary"} data-testid="fv-ready" disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="fl-primary" data-testid="fv-start" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="fl-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
    </main></div>
  );
}

/* ---------------- 结算：整页 ---------------- */
function Result({ room, s, v }: { room: Room; s: FVSnapshot; v: FVView }) {
  useScrollTop("result");
  const r = v.result!, done = v.phase === "FINISHED";
  const [final, setFinal] = useState(false);
  const left = useLeft(s.deadline, room.offset.current);
  const name = (i: number) => (i === v.me ? "你" : short(v.players[i].name));
  const host = s.hostId === s.mySeat, gain = r.gains[v.me], iWon = v.winners.includes(v.me), top = Math.max(...r.gains), best = r.gains.indexOf(top);
  // 最后一轮先看这一轮的分，再看总排名
  const total = done && final;
  const order = v.players.map((_, i) => i).sort((a, b) => (done && !final ? r.gains[b] - r.gains[a] : v.players[b].score - v.players[a].score));
  const cv = useRef<HTMLCanvasElement>(null);
  const cheer = total ? iWon : r.flip7 === v.me;
  // 分数条先停在上一轮的位置，再往前冲
  const [run, setRun] = useState(false);
  useEffect(() => { const t = setTimeout(() => setRun(true), 420); return () => clearTimeout(t); }, []);
  useEffect(() => {
    flSound(total ? (iWon ? "win" : "lose") : gain > 0 ? "win" : "lose");
    if (!cheer) return;
    const fx = new Sparks(cv.current!), ts = [150, 750, 1400].map((d) => setTimeout(() => { const b = cv.current!.getBoundingClientRect(); for (const k of [0, 1]) fx.burst(b.left + b.width * k, b.top + b.height * 0.7, { n: 46, colors: ["#ffc93c", "#ff2c48", "#8fe05a", "#fff3cf", "#b77be0"], kind: "paper", up: k ? -2.2 : -0.94, spread: 0.9, speed: 1050, g: 640, drag: 1.5, life: 2400, size: 6 }); }, d));
    return () => { ts.forEach(clearTimeout); fx.stop(); };
  }, [total]);
  const max = Math.max(v.target, ...v.players.map((p) => p.score)), w = (x: number) => Math.max(0, Math.min(100, (x / max) * 100)) + "%";
  return (
    <div className="fl-world fv">
      <Lights mood={total || r.flip7 !== null ? "win" : "idle"} tick={total ? 1 : 0} anchor=".fl-result-hero" dir={STAGE} />
      <main className={"fl-app fl-result" + (total ? " final" : "")}>
        <div className="fl-room-tools end" />
        <section className="fl-result-hero" key={String(total)}>
          <p className="fl-result-round">{total ? `第 ${v.round} 轮后，有人到 ${v.target} 分` : `第 ${v.round} 轮结束${done ? "，最后一轮" : ""}`}</p>
          <h2>{total ? (iWon ? "你赢了！" : `${v.winners.map(name).join("、")}获胜`) : r.flip7 !== null ? `${name(r.flip7)} FLIP 7！` : top <= 0 ? "谁都没捞着" : `${name(best)}本轮最高 +${top}`}</h2>
          {total ? <p className="fl-mine good">总分 {pts(v.players[v.winners[0]].score)}</p> : <p className={"fl-mine" + (gain > 0 ? " good" : " bad")}>{r.revenge !== null ? `${name(r.revenge)}被报复 −${FLIP7_BONUS} · ` : ""}你本轮 {signed(gain)} 分</p>}
        </section>
        <ul className={"fl-score feel-stagger" + (v.players.length > 3 ? " two" : "")} key={"l" + total}>
          {order.map((i, k) => {
            const l = r.lines[i], sc = v.players[i].score, dead = l.status === "bust" && l.bustCard;
            return (
              <li key={i} style={staggerStyle(k)} className={(i === v.me ? "me " : "") + (total && v.winners.includes(i) ? "win " : "") + "s-" + l.status}>
                <span className="fl-av" style={{ "--c": AV[i % AV.length] } as React.CSSProperties}>{nameInitial(short(v.players[i].name))}<i className="rk">{k + 1}</i></span>
                <span className="nm"><b>{short(v.players[i].name)}</b><span className={"fl-chip s-" + l.status}>{STATUS[l.status]}</span>{r.revenge === i && <span className="fl-chip s-bust">被报复</span>}</span>
                <span className={"gain" + (r.gains[i] < 0 ? " neg" : "")}>{signed(r.gains[i])}</span>
                <span className="tot"><RollingNumber value={run ? sc : sc - r.gains[i]} format={pts} /></span>
                <span className="cards">
                  {sortLine(l.line).map((c) => <CardFace key={c} card={c} size="xs" />)}
                  {dead && <CardFace card={dead} size="xs" className="bust" />}
                  {l.mods.map((c) => <CardFace key={c} card={c} size="xs" />)}
                  {!l.line.length && !l.mods.length && <small>没有牌</small>}
                </span>
                <span className="bar"><i style={{ width: run ? w(sc) : w(sc - r.gains[i]), background: AV[i % AV.length] }} /></span>
              </li>
            );
          })}
        </ul>
        <p className="fl-small fl-how">数字相加，有 ÷2 先减半，再减去减分牌{v.brutal ? "，可以是负分" : "，最低 0 分"}；FLIP 7 {v.brutal ? `自己 +${FLIP7_BONUS} 或让别人 −${FLIP7_BONUS}` : `再 +${FLIP7_BONUS}`}。</p>
        <div className="fl-dock">
          {done && !final ? <button className="fl-primary" data-testid="fv-final" onClick={() => setFinal(true)}>看最终排名</button>
            : done ? (
              <>
                <button className="fl-primary" disabled={!host || room.pending} onClick={() => room.act({ type: "REMATCH" })}>{host ? "再来一场" : "等房主开新一场"}</button>
                <a className="fl-ghost" href="/">回大厅</a>
              </>
            ) : (
              <button className={v.ack[v.me] ? "fl-secondary wait" : "fl-primary"} data-testid="fv-ack" disabled={v.ack[v.me] || room.pending} onClick={() => room.act({ type: "ACK" })}>
                {v.ack[v.me] ? `等其他人看完（${v.ack.filter(Boolean).length}/${v.players.length}）${left !== null ? ` ${left} 秒` : ""}` : "下一轮"}
              </button>
            )}
        </div>
        <canvas ref={cv} className="fl-sparks" aria-hidden="true" />
      </main>
    </div>
  );
}
