import React, { useState } from "react";
import { scoredCount, type SPView } from "../../../../packages/spots/src/index.ts";
import { Tag, art, dogArt } from "./parts.tsx";

/** 结算：赢家的六只狗在草地上蹦 */
export function Final({ v, me, names, host, onAgain }: { v: SPView; me: number; names: string[]; host: boolean; onAgain: () => void }) {
  const [open, setOpen] = useState(true);
  if (!open) return <button className="sp-btn main sp-finish-reopen" onClick={() => setOpen(true)}>查看结果</button>;
  const win = v.winner === me;
  const rows = v.players.map((p, i) => ({ name: names[i], seat: i, dogs: p.dogs.filter((d) => d.scored).map((d) => d.card), n: scoredCount(p) }));
  if (v.aila) rows.push({ name: "Aila", seat: -1, dogs: v.aila.scored, n: v.aila.scored.length });
  rows.sort((a, b) => Number(b.seat === v.winner) - Number(a.seat === v.winner) || b.n - a.n);
  return (
    <div className="sp-final" data-testid="sp-finish">
      <div className="sp-final-in">
        <img className="sp-final-art" src={art("cut-win")} alt="" />
        <h2>{win ? "狗运亨通，你赢了！" : v.winner === -1 ? "Aila 抢先完成 6 只狗" : `${names[v.winner!]} 先完成 6 只狗`}</h2>
        <div className="sp-parade" aria-hidden="true">{rows[0].dogs.slice(0, 6).map((c, i) => <img key={c} src={dogArt(c)} alt="" style={{ "--i": i } as React.CSSProperties} />)}</div>
        <div className="sp-ranks">
          {rows.map((r, i) => (
            <div key={r.seat} className={r.seat === v.winner ? "top" : ""} style={{ "--i": i } as React.CSSProperties}>
              <Tag name={r.name} seat={r.seat} /><b>{r.name}{r.seat === me ? "（你）" : ""}</b>
              <span className="sp-rank-dogs">{i > 0 && r.dogs.map((c) => <img key={c} src={dogArt(c)} alt="" />)}</span>
              <strong>{r.n}<small> 只</small></strong>
            </div>
          ))}
        </div>
        <div className="sp-row2">
          <button className="sp-btn" onClick={() => setOpen(false)}>看看牌桌</button>
          {host ? <button className="sp-btn main grow" onClick={onAgain} data-testid="sp-again">再来一局</button> : <span className="sp-wait-host">等房主开下一局</span>}
        </div>
        <a className="sp-link" href="/">返回游戏大厅</a>
      </div>
    </div>
  );
}
