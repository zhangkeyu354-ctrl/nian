import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { HgAction, HgSnapshot } from "../../../../packages/halli-galli/src/protocol.ts";
import { OVER_MS } from "../../../../packages/halli-galli/src/pace.ts";
import { A } from "./Face.tsx";
import { calm } from "./fly.ts";
import { cue } from "./sfx.ts";
import { seconds, short } from "./words.ts";

/** 名次：牌多的在前；出局的，撑得久的在前。牌一样多就并列 */
export function standings(snap: HgSnapshot) {
  const v = snap.view!, fell = (i: number) => snap.tally[i]?.fell || Infinity, order = v.seats.map((_, i) => i).sort((a, b) => v.seats[b].score - v.seats[a].score || fell(b) - fell(a) || a - b);
  let rank = 0; return order.map((i, k) => { const p = order[k - 1]; if (!k || v.seats[p].score !== v.seats[i].score || fell(p) !== fell(i)) rank = k + 1; return { seat: i, rank, score: v.seats[i].score, ...snap.tally[i] }; });
}
/** 几个小称号，只给确实有的 */
export function honours(snap: HgSnapshot) {
  const t = snap.tally.map((x, seat) => ({ seat, ...x })), name = (i: number) => short(snap.players[i]?.name ?? ""), out: { title: string; who: string; text: string }[] = [], least = (key: "best" | "close") => t.filter(x => x[key] > 0).sort((a, b) => a[key] - b[key])[0];
  const quick = least("best"); if (quick) out.push({ title: "最快的手", who: name(quick.seat), text: `${seconds(quick.best)}就按到了` });
  const sad = least("close"); if (sad) out.push({ title: "最冤的一次", who: name(sad.seat), text: `只慢了 ${seconds(sad.close)}` });
  const clean = t.filter(x => x.got > 0 && !x.bad).sort((a, b) => b.got - a.got)[0]; if (clean) out.push({ title: "一次没按错", who: name(clean.seat), text: `按对 ${clean.got} 次` });
  const wild = t.filter(x => x.bad > 2).sort((a, b) => b.bad - a.bad)[0]; if (wild && out.length < 3) out.push({ title: "铃都怕你", who: name(wild.seat), text: `按错 ${wild.bad} 次` });
  return out.slice(0, 3);
}
export function Finale({ snap, me, host, party, busy, go }: { snap: HgSnapshot; me: number; host: boolean; party: boolean; busy: boolean; go: (a: HgAction) => Promise<boolean> }) {
  const v = snap.view!, list = useMemo(() => standings(snap), [snap.match]), prizes = useMemo(() => honours(snap), [snap.match]), [all, setAll] = useState(calm()), rang = useRef(false), name = (i: number) => i === me ? "你" : short(snap.players[i]?.name ?? "");
  useEffect(() => { if (!rang.current) { rang.current = true; cue("over"); } const t = setTimeout(() => setAll(true), OVER_MS); return () => clearTimeout(t); }, []);
  const winners = v.winners.map(name).join("、"), lead = host || !snap.players.some(p => p.host && p.online), step = Math.min(420, 1700 / list.length);
  return <section className="hg-finale" data-testid="hg-finale" data-all={all || undefined} onPointerDown={() => setAll(true)}>
    <div className="hg-drop" aria-hidden="true">{["banana", "strawberry", "lime", "plum", "strawberry", "lime", "banana", "plum", "lime", "banana"].map((f, i) => <img key={i} src={`${A}${f}.webp`} alt="" style={{ "--x": `${(i * 37 + 6) % 92}%`, "--d": `${(i * 53) % 12 / 10}s`, "--r": `${(i * 97) % 360}deg`, width: 44 + (i * 17) % 30 } as CSSProperties}/>)}</div>
    <div className="hg-board"><h2>{winners}{v.winners.length > 1 ? "并列第一" : "赢了"}</h2><p>{v.last === "time" ? "时间到了，牌最多的赢" : v.last === "rule" ? "最后一次铃按完，牌最多的赢" : v.seats.filter(s => !s.out).length > 1 ? "没人再按铃，牌最多的赢" : "其他人都没牌了"}</p>
      <ol>{list.map((r, k) => <li key={r.seat} data-me={r.seat === me || undefined} data-win={v.winners.includes(r.seat) || undefined} style={{ "--late": `${500 + (list.length - 1 - k) * step}ms` } as CSSProperties}><i>{r.rank}</i><span><b>{name(r.seat)}</b><small>按对 {r.got} 次，按错 {r.bad} 次{r.best ? `，最快 ${seconds(r.best)}` : ""}</small></span><strong>{v.seats[r.seat].out ? <em>出局</em> : <>{r.score}<em>张</em></>}</strong></li>)}</ol>
      {prizes.length > 0 && <ul className="hg-prizes">{prizes.map(p => <li key={p.title}><small>{p.title}</small><b>{p.who}</b><span>{p.text}</span></li>)}</ul>}</div>
    <footer>{party ? <p>{host ? "回到房间可以再来一局" : "等房主回到房间"}</p> : lead ? <><button type="button" className="hg-btn main" data-testid="hg-again" disabled={busy} onClick={() => { cue("tap"); void go({ type: "START" }); }}>再来一局</button><button type="button" className="hg-btn" disabled={busy} onClick={() => { cue("tap"); void go({ type: "LOBBY" }); }}>换玩法、换人</button></> : <p role="status">等房主开下一局</p>}</footer>
  </section>;
}
