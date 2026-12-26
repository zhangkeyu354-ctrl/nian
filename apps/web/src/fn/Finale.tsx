import type { CSSProperties } from "react";
import { SPECIES } from "../../../../packages/cubirds/src/data.ts";
import type { View } from "../../../../packages/cubirds/src/engine.ts";
import type { FnPlayer } from "../../../../packages/cubirds/src/protocol.ts";
import { Card, goals, House, hue, Nest, short } from "./bits.tsx";

const WHY = { seven: "收齐了七种鸟", pairs: "两种鸟各收了三只", short: "牌不够发了，收藏最多" };
export function Finale({ v, players, me, children }: { v: View; players: FnPlayer[]; me: number; children: React.ReactNode }) {
  const winners = v.winners, mine = winners.includes(me), stars = [...new Set(winners.flatMap(i => v.kept[i]))].slice(0, 9), order = players.map((_, i) => i).sort((a, b) => +winners.includes(b) - +winners.includes(a) || goals(v.kept[b]).kinds - goals(v.kept[a]).kinds || v.kept[b].length - v.kept[a].length);
  return <section className="fn-finale" data-testid="fn-finale">
    <div className="fn-parade" aria-hidden="true">{stars.map((c, i) => <Card key={c} c={c} style={{ "--i": i, "--n": stars.length } as CSSProperties}/>)}</div>
    <div className="fn-feathers" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ "--x": (i * 37) % 100, "--d": (i * 53) % 40 / 10, "--s": 5 + (i * 29) % 40 / 10, "--k": `var(--k${i % SPECIES.length})` } as CSSProperties}/>)}</div>
    <h2>{mine ? winners.length > 1 ? "一起赢了" : "你赢了" : `${winners.map(i => short(players[i].name)).join("、")}赢了`}</h2><p className="fn-why">{WHY[v.why ?? "short"]}</p>
    <ol className="fn-board">{order.map((i, r) => { const g = goals(v.kept[i]); return <li key={i} style={{ ...hue(i), "--i": r } as CSSProperties} data-win={winners.includes(i) || undefined} data-me={i === me || undefined}><House i={i}/><span className="fn-who"><b>{short(players[i].name)}</b><small>{g.kinds} 种，共 {v.kept[i].length} 只</small></span><Nest kept={v.kept[i]} seat={i}/><small className="fn-stat">成群 {v.stats.flocks[i]} 次，夹走 {v.stats.took[i]} 只，最多一次 {v.stats.best[i]} 只</small></li>; })}</ol>
    <footer>{children}</footer></section>;
}
