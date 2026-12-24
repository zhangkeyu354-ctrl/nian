import { useEffect } from "react";
import { EQUIPS, leaderAt, PROMOS, SIDES, type Player } from "../../../../packages/good-cop/src/engine.ts";
import type { GcAction, GcSnapshot } from "../../../../packages/good-cop/src/protocol.ts";
import { Bust, Id, item, person, Pic, seatStyle, short } from "./art.tsx";
import { cue } from "./sfx.ts";

/** 结算：谁赢了、为什么，再把每个人的底细摊开 */
export function Final({ snap, me, host, party, go, busy }: { snap: GcSnapshot; me: number; host: boolean; party: boolean; go: (a: GcAction) => Promise<boolean>; busy: boolean }) {
  const s = snap.view!, r = s.result!, name = (i: number) => i === me ? "你" : short(snap.players[i].name), won = r.winners.includes(me), order = [...r.winners, ...s.players.map((_, i) => i).filter(i => !r.winners.includes(i))], medals = s.opts.module === "promoted";
  useEffect(() => { cue(me < 0 || won ? "win" : "lose"); }, []);
  const why = r.why === "both" ? `${name(r.winners[0])}一个人拿到了两张首领，自己赢` : r.why === "bite" ? `${name(r.fallen!)}受伤后又被咬了一口，僵尸赢` : `${name(r.fallen!)}是${s.players[r.fallen!].cards[leaderAt(s.players[r.fallen!] as unknown as Player)]?.k === "kingpin" ? "黑帮头目" : "探长"}，受伤后又中了一枪`;
  return <section className="gc-final" data-side={r.side ?? "solo"}><header><span className="gc-podium">{r.winners.slice(0, 5).map(i => <Bust key={i} i={i} zombie={s.players[i].zombie}/>)}</span><h2>{r.side ? `${SIDES[r.side]}赢了` : `${name(r.winners[0])}独自赢了`}</h2><p>{why}</p>{me >= 0 && <b data-good={won || undefined}>{won ? "你赢了" : "你输了"}</b>}</header>
    <ol>{order.map((i, k) => { const p = s.players[i]; return <li key={i} style={{ ...seatStyle(i), animationDelay: k * 70 + "ms" }} data-win={r.winners.includes(i) || undefined}><Bust i={i} zombie={p.zombie} out={p.out}/><div><b>{name(i)}</b><small>{SIDES[p.side!]}{p.out ? "，出局" : ""}{p.table.includes("PlantedEvidence") ? "，被栽赃" : ""}{p.held ? `，手里还有${p.hand!.map(h => EQUIPS[h].name).join("、")}` : ""}</small>{medals && <span className="gc-got"><span><Pic src={item("medal")}/>{p.medals} 枚</span>{p.promos.map(id => <span key={id}><Pic src={person(id)}/>{PROMOS[id].name}</span>)}</span>}</div><span className="gc-cards">{p.cards.map((c, j) => <Id key={j} c={{ ...c, up: true }}/>)}</span></li>; })}</ol>
    <footer>{host && !party && <button type="button" className="gc-btn main" data-testid="gc-again" disabled={busy} onClick={() => { cue("stamp"); void go({ type: "RESTART" }); }}>回到准备，再来一局</button>}{!host && !party && <p>等房主开下一局</p>}{party && <p>回到房间开下一局</p>}{medals && <p>{party ? "接着点「再来一局」，勋章和晋升牌都会留着" : "勋章和晋升牌会留到这间房的下一局"}</p>}</footer></section>;
}
