/** JinxO 的成绩：每轮先看板、连线一条条亮，三轮打完上领奖台。 */
import { useEffect, useRef, useState } from "react";
import { RollingNumber } from "../feel/index.ts";
import { Fx } from "../dd/fx.ts";
import { ROW_BONUS, COL_BONUS } from "../../../../packages/jinxo/src/index.ts";
import { LAST_ROUND_MS } from "../../../../packages/jinxo/src/show.ts";
import { Emblem, Logo, Scene } from "./Art.tsx";
import { Board, Countdown, boardSize, calm, fullLines, listed, useBox, type NameOf, type Room, type View } from "./parts.tsx";
import { Frame, Topics } from "./Table.tsx";
import { buzz, cue } from "./sfx.ts";

const PAPER = ["#ec1e79", "#ffd21c", "#0fa28c", "#ff8a1e", "#ffffff"];

export function RoundEnd({ room, v, me, name, wide, fx, last, onPodium }: { room: Room; v: View; me: number; name: NameOf; wide: boolean; fx: React.RefObject<Fx | null>; last: boolean; onPodium: () => void }) {
  const round = v.scores[v.scores.length - 1], seats = v.players.map((_, i) => i), order = [...seats].sort((a, b) => round[b].total - round[a].total || a - b);
  const [look, setLook] = useState(me), lines = fullLines(v.boards[look]), total = lines.rows.length + lines.cols.length;
  const [lit, setLit] = useState(calm() ? 99 : 0), [until] = useState(() => Date.now() + LAST_ROUND_MS), box = useRef<HTMLDivElement>(null);
  // 连成的行和列一条条亮
  useEffect(() => {
    if (calm()) return;
    setLit(0);
    const ts = Array.from({ length: total }, (_, k) => setTimeout(() => { setLit(k + 1); cue("line", k); }, 650 + k * 380));
    return () => ts.forEach(clearTimeout);
  }, [look, v.round]);
  useEffect(() => { cue("page"); }, []);
  const go = useRef(onPodium); go.current = onPodium;
  useEffect(() => { if (!last) return; const t = setTimeout(() => go.current(), LAST_ROUND_MS); return () => clearTimeout(t); }, [last]);
  const top = Math.max(...round.map((r) => r.total)), r = round[look], ready = v.nextReady.includes(me), waiting = seats.filter((i) => !v.nextReady.includes(i));
  const best = seats.filter((i) => round[i].total === top);
  const sum = [r.circles ? `${r.circles} 个圈` : "", r.stars ? `${r.stars} 颗星 ${r.stars * 2} 分` : "", r.bonus ? `连线 ${r.bonus} 分` : ""].filter(Boolean).join("，");
  return (
    <Frame wide={wide} stageMin={Math.min(62 + v.players.length * 38, wide ? 0 : 300)} className="ending"
      stage={<div className="jx-rank" ref={box}>
        <h2>{best.length > 2 ? `${best.length} 人并列，` : best.map((i) => (i === me ? "你" : name(i))).join("和")}{best.length > 2 ? "" : "这轮最高，"}{top} 分</h2>
        <ol>
          {order.map((i, k) => (
            <li key={i} style={{ animationDelay: k * 60 + "ms" }}>
              <button type="button" className={(i === look ? "on" : "") + (i === me ? " me" : "")} aria-pressed={i === look} onClick={() => { cue("pick"); setLook(i); }}>
                <Emblem i={i} /><span className={"who" + ([...name(i)].length > 7 && i !== me ? " long" : "")}>{i === me ? "我" : name(i)}{v.nextReady.includes(i) && <i className="jx-ok" aria-label="看完了" />}</span>
                <span className="bar"><i style={{ "--k": round[i].total / Math.max(1, top) } as React.CSSProperties} /></span>
                <b>+{round[i].total}</b><small>共 {v.totals[i]}</small>
              </button>
            </li>
          ))}
        </ol>
      </div>}
      board={(cw, ch) => <div className="jx-look"><p><b>{look === me ? "我的板" : name(look) + "的板"}</b>{sum || "这轮没拿到分"}</p><Board key={look} cells={v.boards[look]} cw={cw} ch={Math.max(26, ch - 9)} rows={new Set(lines.rows.slice(0, lit))} cols={new Set(lines.cols.slice(0, Math.max(0, lit - lines.rows.length)))} label={name(look) + "的答题板"} />{wide && <Topics v={v} />}</div>}
      dock={last
        ? <button type="button" className="jx-main-btn" onClick={onPodium}>看总成绩 <Countdown deadline={until} offset={0} /></button>
        : ready ? <p className="jx-wait">等 {listed(waiting.map(name))} 看完</p>
        : <button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => { cue("next"); void room.act({ type: "NEXT_ROUND" }); }}>看完了，去第 {v.round + 1} 轮</button>} />
  );
}

export function Final({ room, v, me, host, name, live }: { room: Room; v: View; me: number; host: boolean; name: NameOf; live: boolean }) {
  const [root, box] = useBox<HTMLElement>(), wide = box.w > box.h * 1.05 && box.w >= 560;
  const seats = v.players.map((_, i) => i), order = [...seats].sort((a, b) => v.totals[b] - v.totals[a] || a - b), top = v.totals[order[0]], winners = seats.filter((i) => v.totals[i] === top), won = winners.includes(me);
  const place = (i: number) => 1 + seats.filter((j) => v.totals[j] > v.totals[i]).length;
  const sum = (i: number, k: "circles" | "stars" | "bonus" | "crosses") => v.scores.reduce((a, r) => a + (r[i][k] ?? 0), 0);
  const show = useRef(live && !calm()).current, canvas = useRef<HTMLCanvasElement>(null), [look, setLook] = useState<number | null>(null);
  useEffect(() => {
    if (!show) return;
    const f = canvas.current && new Fx(canvas.current), ts: ReturnType<typeof setTimeout>[] = [];
    [200, 650, 1100].forEach((ms, i) => ts.push(setTimeout(() => cue("podium", i), ms)));
    ts.push(setTimeout(() => {
      cue("win"); if (won) buzz([30, 50, 30, 50, 60]);
      if (!f || !canvas.current) return;
      const w = canvas.current.clientWidth, h = canvas.current.clientHeight;
      for (const x of [0.15, 0.5, 0.85]) f.burst("paper", w * x, h * 0.32, { count: 46, colors: PAPER, speed: 620, size: 11, life: 2800 });
    }, 1550));
    return () => { ts.forEach(clearTimeout); f?.stop(); };
  }, []);
  const awards = ([["心有灵犀", "stars", "次 JinxO"], ["大众嘴替", "circles", "个答案撞上"], ["连线高手", "bonus", "分连线加分"], ["脑回路清奇", "crosses", "个答案没人写"]] as const).map(([t, k, d]) => {
    const m = Math.max(...seats.map((i) => sum(i, k)));
    return { t, d: `${m} ${d}`, who: m > 0 ? seats.filter((i) => sum(i, k) === m) : [] };
  }).filter((x) => x.who.length && x.who.length <= Math.max(1, seats.length >> 1)); // 一大半人并列的称号没意义，不显示
  const podium = [order[1], order[0], order[2]], size = boardSize(Math.min(box.w - 24, 460), 330);
  return (
    <main ref={root} data-round={3} className={"jx-app jx-final" + (show ? " show" : "") + (wide ? " wide" : "")}>
      <Scene round={3} wide={wide} />
      <canvas ref={canvas} className="jx-fx" aria-hidden="true" />
      <header className="jx-top"><a className="jx-chip" href="/">‹ 大厅</a><Logo small /></header>
      <div className="jx-final-cols">
        <div>
          <h2 className="jx-champ">{won && winners.length === 1 ? "你赢了" : `${winners.map((i) => (i === me ? "你" : name(i))).join("、")}${winners.length > 1 ? "并列第一" : "赢了"}`}</h2>
          <div className="jx-podium">
            {podium.map((i) => (
              <div key={i} className={"p" + place(i) + (i === me ? " me" : "")}>
                <Emblem i={i} /><b>{i === me ? "我" : name(i)}</b><span className="step"><strong>{show ? <RollingNumber value={v.totals[i]} /> : v.totals[i]}</strong><small>分</small><em>{place(i)}</em></span>
              </div>
            ))}
          </div>
        </div>
        <div>
          {awards.length > 0 && <ul className="jx-awards">{awards.map((a) => <li key={a.t}><b>{a.t}</b><span>{a.who.map((i) => (i === me ? "我" : name(i))).join("、")}</span><small>{a.d}</small></li>)}</ul>}
          <table className="jx-table">
            <thead><tr><th>名次</th><th>玩家</th><th>第 1 轮</th><th>第 2 轮</th><th>第 3 轮</th><th>总分</th></tr></thead>
            <tbody>{order.map((i) => (
              <tr key={i} className={i === me ? "me" : ""}><td>{place(i)}</td><td><span><Emblem i={i} />{i === me ? "我" : name(i)}</span></td>{v.scores.map((r, j) => <td key={j}>{r[i].total}</td>)}<td><b>{v.totals[i]}</b></td></tr>
            ))}</tbody>
          </table>
          <section className="jx-lastboards">
            <h3>第 3 轮大家写了什么</h3>
            <div className="jx-tabs">{seats.map((i) => <button type="button" key={i} aria-pressed={look === i} className={look === i ? "on" : ""} onClick={() => { cue("pick"); setLook(look === i ? null : i); }}><Emblem i={i} />{i === me ? "我" : name(i)}</button>)}</div>
            {look !== null && <><Board cells={v.boards[look]} cw={size.cw} ch={size.ch} rows={new Set(fullLines(v.boards[look]).rows)} cols={new Set(fullLines(v.boards[look]).cols)} label={name(look) + "的答题板"} /><Topics v={v} /></>}
          </section>
        </div>
      </div>
      <div className="jx-dock">
        {host ? <button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => void room.act({ type: "REMATCH" })}>再来一局</button> : <p className="jx-wait">等房主开下一局</p>}
        <a className="jx-second" href="/">回大厅</a>
      </div>
    </main>
  );
}
