/** 忍者之夜结算：两派按数字从小到大逐对翻牌比较，先看清谁为什么赢，再看标记；整局结束后是总成绩。 */
import React, { useEffect, useMemo, useState } from "react";
import { RollingNumber, staggerStyle } from "../feel/index.ts";
import { WIN_SCORE, houseName, type NNView } from "../../../../packages/night-ninja/src/index.ts";
import { Pic, Shuriken } from "./Art.tsx";
import { LIGHT, calm } from "./fx.ts";
import { cue } from "./sfx.ts";
import type { Room } from "./Table.tsx";

const plain = (n: string) => n.replace(/^🤖/, "");
const SIDE: Record<string, string> = { lotus: "莲花", crane: "仙鹤", none: "无人获胜", tie: "平手" };

/** 比较的结果：在第几对分出胜负（没有则为 -1） */
export function duelOf(v: NNView) {
  const r = v.result!;
  const col = (side: "lotus" | "crane") => r.houses.map((h, i) => ({ h, i })).filter((x) => r.alive[x.i] && x.h.side === side && x.h.rank > 0).sort((a, b) => a.h.rank - b.h.rank);
  const L = col("lotus"), C = col("crane"), rows = Math.max(L.length, C.length);
  let decisive = -1;
  for (let i = 0; i < rows; i++) if (L[i]?.h.rank !== C[i]?.h.rank) { decisive = i; break; }
  return { L, C, rows, decisive, ronin: r.houses.findIndex((h, i) => h.side === "ronin" && h.rank === 0 && r.alive[i]), dead: r.alive.map((a, i) => (a ? -1 : i)).filter((i) => i >= 0) };
}

export function RoundResult({ room, v, onFinal }: { room: Room; v: NNView; onFinal: () => void }) {
  const r = v.result, duel = useMemo(() => (r ? duelOf(v) : null), [v.round]);
  const shown = duel ? (r!.mastermind === null && duel.decisive >= 0 ? duel.decisive + 1 : duel.rows) : 0;
  const end = shown + 1;
  const [step, setStep] = useState(() => (calm() ? end + 1 : 0));
  const done = step > end;
  const gain = !!r?.gainers.includes(v.me);
  const mine = v.notes.filter((n) => n.round === v.round && n.info?.why === "流派揭晓").at(-1)?.info?.token;
  useEffect(() => {
    if (step > end) return;
    const t = setTimeout(() => {
      if (step < shown) cue(step === duel?.decisive && r?.mastermind === null ? "clash" : "flip");
      else if (step === end) cue(gain ? "win" : "lose");
      setStep(step + 1);
    }, step === 0 ? 650 : step >= shown ? 520 : 760);
    return () => clearTimeout(t);
  }, [step]);
  if (!r || !duel) return null;
  const win = r.winner, nm = (i: number) => plain(v.players[i].name);
  const art = win === "lotus" || win === "crane" ? win : "ronin";
  const title = win === "lotus" ? "莲花派获胜" : win === "crane" ? "仙鹤派获胜" : win === "none" ? "无人获胜" : "两派平手";
  const d = duel.decisive, why = r.mastermind !== null ? `${r.mastermind + 1}号 ${nm(r.mastermind)} 的首脑活到了最后`
    : win === "tie" ? "存活者的数字完全一样"
    : d >= 0 ? (!duel.L[d] || !duel.C[d] ? `${duel.L[d] ? "仙鹤" : "莲花"}派${duel.rows && d > 0 ? "后面没人了" : "没有人活下来"}` : `${d > 0 ? "前面打平，" : ""}${Math.min(duel.L[d].h.rank, duel.C[d].h.rank)} 比 ${Math.max(duel.L[d].h.rank, duel.C[d].h.rank)} 更大`) : "";
  const tile = (x: { h: { side: string; rank: number }; i: number } | undefined, row: number, side: string) => {
    const open = step > row || done;
    return x ? (
      <div className={["nn-duel-tile", side, open && "open", (done || step > shown) && r.gainers.includes(x.i) && "won", x.i === v.me && "me"].filter(Boolean).join(" ")}>
        <span className="in"><span className="bk"><Pic name="house-back" /></span><span className="fr"><Pic name={side} /><i>{x.h.rank}</i></span></span>
        <b>{x.i + 1}号 {x.i === v.me ? "你" : nm(x.i)}</b>
      </div>
    ) : <div className={"nn-duel-tile none " + side}>{open ? <small>没有人了</small> : null}</div>;
  };
  const last = v.phase === "FINISHED", acked = v.acked.filter(Boolean).length;
  return (
    <div className={"nn-duel" + (done ? " done" : "")} data-testid="nn-round-result" onClick={() => !done && setStep(end + 1)}>
      <div className={"nn-verdict w-" + art + (step > shown ? " on" : "")} style={{ "--glow": LIGHT[art] } as React.CSSProperties}>
        <Pic name={step > shown ? art : "house-back"} />
        <div>{step > shown ? <><h2>{title}</h2><p>{why}</p></> : <><h2 className="hush">流派揭晓</h2><p>存活者从最小的数字开始，一对一对比</p></>}</div>
      </div>
      <div className="nn-duel-cols">
        <header><b className="lotus">莲花</b><span>{r.mastermind !== null && step > shown ? "首脑在场，不比数字" : "数字小的赢"}</span><b className="crane">仙鹤</b></header>
        {duel.rows === 0 && <p className="nn-hint">两派都没有人活下来</p>}
        {Array.from({ length: duel.rows }, (_, i) => (
          <div key={i} className={"nn-duel-row" + (i === d && step > i && r.mastermind === null ? " decide " + win : "")}>
            {tile(duel.L[i], Math.min(i, shown), "lotus")}<i className="vs" aria-hidden="true">{step > i || done ? (r.mastermind !== null ? "·" : i !== d ? (duel.L[i] && duel.C[i] && duel.L[i].h.rank === duel.C[i].h.rank ? "平" : "·") : win === "lotus" ? "‹" : "›") : "·"}</i>{tile(duel.C[i], Math.min(i, shown), "crane")}
          </div>
        ))}
        {(duel.ronin >= 0 || duel.dead.length > 0) && <p className="nn-duel-rest">
          {duel.ronin >= 0 && step > shown && <span className="ronin">浪人 {duel.ronin === v.me ? "你" : nm(duel.ronin)} 活着，得 1 枚</span>}
          {duel.dead.map((i) => { const h = r.houses[i]; return <span key={i} className={step > shown && r.gainers.includes(i) ? "won" : ""}>亡 {i + 1}号 {i === v.me ? "你" : nm(i)}{h.rank >= 0 ? `（${houseName(h)}）` : ""}{step > shown && r.gainers.includes(i) ? " +1" : ""}</span>; })}
        </p>}
      </div>
      {done && (
        <div className={"nn-reward" + (gain ? " gain" : "")}>
          {gain ? <><span className="star"><Shuriken value={mine} size={58} /></span><div><b>{mine ? `你拿到一枚 ${mine} 分的标记` : "你拿到一枚标记"}</b><small>现在共 {v.myTokens.reduce((a, b) => a + b, 0)} 分，{WIN_SCORE} 分获胜。分值只有你知道</small></div></>
            : <div><b>这轮你没有拿到标记</b><small>现在共 {v.myTokens.reduce((a, b) => a + b, 0)} 分，{WIN_SCORE} 分获胜</small></div>}
        </div>
      )}
      {done && <ul className="nn-tally">{v.players.map((p, i) => <li key={i} className={i === v.me ? "me" : ""}><span>{i + 1} {plain(p.name)}</span><em>{Array.from({ length: Math.min(6, p.tokenCount) }, (_, k) => <Shuriken key={k} hidden size={14} />)}{p.tokenCount === 0 && <small>还没有</small>}</em>{r.gainers.includes(i) && <b>+1</b>}</li>)}</ul>}
      <div className="nn-acts nn-foot-acts">
        {last ? <button className="nn-primary" data-testid="nn-to-final" onClick={(e) => { e.stopPropagation(); onFinal(); }}>有人满 {WIN_SCORE} 分，看总成绩</button>
          : <button className="nn-primary" data-testid="nn-ack" disabled={room.pending || v.acked[v.me]} onClick={(e) => { e.stopPropagation(); cue("tap"); void room.act({ type: "ACK" }); }}>{v.acked[v.me] ? `等其他人（${acked}/${v.acked.length}）` : "继续下一轮"}</button>}
      </div>
    </div>
  );
}

export function Final({ room, v }: { room: Room; v: NNView }) {
  const nm = (i: number) => plain(v.players[i].name);
  const host = room.snapshot?.hostId === room.snapshot?.mySeat;
  const ranking = v.players.map((p, i) => ({ ...p, i })).sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || b.tokenCount - a.tokenCount);
  const place = (x: (typeof ranking)[number]) => 1 + ranking.filter((y) => (y.score ?? 0) > (x.score ?? 0)).length;
  const iWin = v.winners.includes(v.me), st = v.stats;
  useEffect(() => { cue(iWin ? "win" : "lose", 0.2); }, []);
  const award = (arr: number[] | undefined, label: string, unit: string, art: string) => {
    const top = arr ? Math.max(...arr) : 0;
    return top > 0 ? { label, art, text: `${top} ${unit}`, who: arr!.map((x, i) => (x === top ? i : -1)).filter((i) => i >= 0) } : null;
  };
  const awards = [award(st?.kills, "刺客之王", "次击杀", "shinobi"), award(st?.survived, "不死之身", "轮存活", "monk"), award(st?.houseWins, "忠义之士", "次随派获胜", "lotus"), award(st?.plays, "忍术大师", "张牌", "troublemaker")].filter((x) => !!x);
  const podium = [ranking[1], ranking[0], ranking[2]].filter(Boolean);
  return (
    <div className="nn-final" data-testid="nn-final">
      <div className={"nn-crown" + (iWin ? " win" : "")}>
        <Pic name={iWin ? "back" : "mastermind"} />
        <div><h2>{iWin ? "荣耀归你" : `${v.winners.map(nm).join("、")} 获胜`}</h2><p>{v.winners.length > 1 ? "并列，" : ""}{ranking[0]?.score} 分，共 {v.round} 轮</p></div>
      </div>
      <div className="nn-podium3">
        {podium.map((p, k) => <div key={p.i} className={"p" + [2, 1, 3][k] + (p.i === v.me ? " me" : "") + (v.winners.includes(p.i) ? " win" : "")}><span className="nn-no">{p.i + 1}</span><b>{nm(p.i)}</b><i><RollingNumber value={p.score ?? 0} /><small>分</small></i></div>)}
      </div>
      <ol className="nn-podium feel-stagger">
        {ranking.map((p, k) => <li key={p.i} style={staggerStyle(k)} className={(v.winners.includes(p.i) ? "win" : "") + (p.i === v.me ? " me" : "")}><span className="rank">{place(p)}</span><b>{nm(p.i)}{p.i === v.me ? "（我）" : ""}</b><small>{p.tokenCount} 枚</small><strong>{p.score} 分</strong></li>)}
      </ol>
      {awards.length > 0 && <div className="nn-awards">{awards.map((a) => <div key={a.label}><span className="ic"><Pic name={a.art} /></span><p><b>{a.label}</b><small>{a.who.slice(0, 3).map(nm).join("、")}{a.who.length > 3 ? ` 等 ${a.who.length} 人` : ""}</small><em>{a.text}</em></p></div>)}</div>}
      <ol className="nn-timeline">
        {v.history.map((h) => <li key={h.round}><b>第 {h.round} 轮</b><span className={"tag " + h.winner}>{h.winner === "lotus" || h.winner === "crane" ? SIDE[h.winner] + "胜" : SIDE[h.winner]}</span><small>{h.dead.length ? `阵亡 ${h.dead.map((i) => i + 1).join("、")}号` : "无人阵亡"}{h.gainers.includes(v.me) ? "，你 +1" : ""}</small></li>)}
      </ol>
      <div className="nn-acts nn-foot-acts">
        <button className="nn-quiet" onClick={() => (location.href = "/")}>回大厅</button>
        {host ? <button className="nn-primary" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button> : <button className="nn-primary" disabled>等房主开下一局</button>}
      </div>
    </div>
  );
}
