import type { CSSProperties } from "react";
import type { View } from "../../../../packages/collect/src/engine.ts";
import type { DyPlayer } from "../../../../packages/collect/src/protocol.ts";
import { Card, Crowns, hue, short, WAY } from "./bits.tsx";

export function Finale({ v, players, me, children }: { v: View; players: DyPlayer[]; me: number; children: React.ReactNode }) {
  const mine = v.winners.includes(me), last = v.last?.seat ?? v.winners[0], row = v.rows[last], lit = new Set(v.last?.proofs[0]?.at), score = (i: number) => (v.winners.includes(i) ? 100 : 0) + (v.full === i ? 10 : 0) + v.halves[i], order = players.map((_, i) => i).sort((a, b) => score(b) - score(a));
  const names = v.winners.map(i => i === me ? "你" : short(players[i].name)).join("和"), why = v.full !== null ? "拿到了整冠" : "攒齐了两枚半冠";
  return <section className="dy-finale" data-testid="dy-finale">
    <div className="dy-drops" aria-hidden="true">{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ "--x": i % 2 ? (i * 7) % 15 : 81 + (i * 7) % 15, "--d": (i * 53) % 40 / 10, "--s": 4 + (i * 29) % 30 / 10, "--c": `var(--d${i % 5})` } as CSSProperties}/>)}</div>
    <div className="dy-big" aria-hidden="true"><i className="dy-crown" data-full data-has/></div>
    <h2>{mine && v.winners.length === 1 ? "你赢了" : `${names}赢了`}</h2><p className="dy-why">{v.opts.team ? `${last === me ? "你" : short(players[last].name)}${why}` : why}，最后一轮是{v.last?.proofs.map(p => WAY[p.way]).join("、")}</p>
    <div className="dy-parade" style={{ "--n": row.length } as CSSProperties}>{row.map((c, i) => <Card key={c} c={c} className={lit.has(i) ? "lit" : ""} style={{ "--i": i } as CSSProperties}/>)}</div>
    <ol className="dy-board">{order.map((i, r) => { const w = v.stats.ways[i], how = (["four", "lion", "octopus"] as const).filter(k => w[k]).map(k => `${WAY[k]} ${w[k]} 次`); return <li key={i} style={{ ...hue(i, v.opts.team), "--i": r } as CSSProperties} data-win={v.winners.includes(i) || undefined}><b>{short(players[i].name)}{i === me ? "（你）" : ""}</b><Crowns halves={v.halves[i]} full={v.full === i}/><small>{how.length ? how.join("，") : "这局没凑成"}，用了 {v.stats.powers[i]} 次本事{v.stats.guess[i] ? `，猜中 ${v.stats.guess[i]} 次` : ""}</small></li>; })}</ol>
    <footer>{children}</footer></section>;
}
