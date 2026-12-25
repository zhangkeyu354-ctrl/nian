import { useEffect, type CSSProperties } from "react";
import { cardName, ranking, type State, type View } from "../../../../packages/petiquette/src/engine.ts";
import type { PqAction, PqSnapshot } from "../../../../packages/petiquette/src/protocol.ts";
import { Card, short } from "./Card.tsx";
import { cue } from "./sfx.ts";

/** 有自己就把自己放前面 */
const b0 = (x: { a: number; b: number; k: number }, me: number) => x.b === me ? { a: x.b, b: x.a, k: x.k } : x;
/** 整局里对上次数最多的一对 */
function closest(v: View) {
  let best = { a: 0, b: 0, k: 0 }; for (let a = 0; a < v.n; a++) for (let b = a + 1; b < v.n; b++) { const k = v.log.filter(r => r.picks[a] !== null && r.gains[a] && r.picks[a] === r.picks[b]).length; if (k > best.k || k === best.k && k && best.a !== v.me && best.b !== v.me && (a === v.me || b === v.me)) best = { a, b, k }; } return b0(best, v.me);
}
const list = (all: string[], xs = [...all].sort((a, b) => +(b === "你") - +(a === "你"))) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join("、")}和${xs.at(-1)}`;
export function Final({ snap, me, host, party, go, busy }: { snap: PqSnapshot; me: number; host: boolean; party: boolean; go: (a: PqAction) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, coop = v.mode === "coop", name = (i: number) => i === me ? "你" : short(snap.players[i].name), hits = v.log.filter(r => r.hit).length, all = hits === v.rounds, won = coop ? all : v.winners.includes(me), pair = closest(v), order = ranking(v as unknown as State), top = Math.max(...v.score);
  useEffect(() => { cue(coop ? hits * 2 >= v.rounds ? "win" : "lose" : me < 0 || won ? "win" : "end"); }, []);
  // 先挑一张对上过的肖像挂在最上面
  const spare = v.log.at(-1)?.picks[coop ? v.log.at(-1)!.lead! : Math.max(0, me)] ?? null, star = coop ? v.log.find(r => r.hit)?.team ?? spare : v.log.flatMap(r => v.winners.some(w => r.gains[w]) ? [r.picks[v.winners.find(w => r.gains[w])!]] : []).at(-1) ?? spare;
  return <section className="pq-final"><div className="pq-scroll">
    <header><span className="pq-frame"><Card card={star}/></span><div><h2>{coop ? all ? "全部对上" : `${v.rounds} 轮对上 ${hits} 轮` : top === 0 ? "谁也没对上谁" : `${v.winners.length > 3 ? `${v.winners.length} 个人` : list(v.winners.map(name))}赢了`}</h2><p>{coop ? all ? "这桌人想到一块儿去了" : hits ? "差一点就全中，再来一局" : "各有各的审美" : top === 0 ? "全桌 0 分并列，各有各的审美" : `${top} 分${v.winners.length > 1 ? "，并列第一" : ""}`}</p></div></header>
    {!coop && <ol className="pq-ranks">{order.map((i, k) => <li key={i} data-win={v.winners.includes(i) || undefined} data-me={i === me || undefined} style={{ "--i": k } as CSSProperties}><b>{v.score.filter(x => x > v.score[i]).length + 1}</b><span>{name(i)}</span><i>{Array.from({ length: v.score[i] }, (_, x) => <img key={x} src="/assets/pq/rosette.webp" alt=""/>)}</i><em>{v.score[i]}</em></li>)}</ol>}
    {!coop && pair.k > 0 && <p className="pq-pair">最合拍的是<b>{name(pair.a)}</b>和<b>{name(pair.b)}</b>，对上 {pair.k} 次</p>}
    <h3>挂过的画</h3><ol className="pq-recap">{v.log.map((r, k) => {
      const seen = coop ? r.picks[r.lead!] !== null ? [r.picks[r.lead!]!] : [] : [...new Set(r.picks.filter((c, i) => c !== null && r.gains[i]))] as number[], put = seen[0] ?? null, best = coop ? r.hit ? `大家猜中了${name(r.lead!)}选的${cardName(r.team!)}` : `${name(r.lead!)}选的是${r.picks[r.lead!] === null ? "空着" : cardName(r.picks[r.lead!]!)}，大家${r.team === null ? "没交" : `猜了${cardName(r.team)}`}` : seen.length ? seen.map(c => `${list(r.picks.flatMap((x, i) => x === c ? [name(i)] : []))}都挂了${cardName(c)}`).join("；") : "没有人对上";
      return <li key={k}><div className="pq-long" data-mini="">{r.line.map((c, i) => <span key={i} data-put={c === null && put !== null || undefined}><Card card={c ?? put} small/></span>)}</div><p>{best}</p></li>; })}</ol>
  </div><footer>{host && !party ? <button type="button" className="pq-btn main" data-testid="pq-again" disabled={busy} onClick={() => { cue("hang"); void go({ type: "RESTART" }); }}>回到准备，再来一局</button> : <p>{party ? "回到房间开下一局" : "等房主开下一局"}</p>}</footer></section>;
}
