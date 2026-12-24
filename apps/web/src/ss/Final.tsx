/** 终局：天亮了，数瓶盖排名次。 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Counter, Critter } from "./Critter.tsx";
import { A, Caps, Hall, Sheet } from "./parts.tsx";
import { cue } from "./sfx.ts";
import type { View } from "./stage.ts";
import { arrestText, eventCopy, recapByRound, winnerTitles } from "./ui-model.ts";
import type { EventId, PublicAction } from "../../../../packages/soda-smugglers/src/index.ts";

function line(a: PublicAction, v: View) {
  const t = a.target === undefined ? "" : v.players[a.target].name;
  if (["CONFISCATE", "WRONGFUL", "RELEASE"].includes(a.type)) { const x = arrestText(a); return `${t}（${(a.bottles ?? []).join("+")} 瓶）${x.title.replace(/！$/, "")}，${x.detail}`; }
  if (a.type === "ACCEPT") return `收下${t}的 ${a.amount ?? 0} 瓶盖`;
  if (a.type === "INSPECT" || a.type === "DOG_REVEAL") return `打开${t}的一只箱子，${a.bottles?.[0] ?? 0} 瓶`;
  if (a.type === "BIRTHDAY_BONUS") return `警长生日，领 ${a.amount ?? 0} 瓶盖`;
  if (a.type === "DESPERATE_PAYMENT") return `警长先付出 ${a.amount ?? 0} 瓶盖`;
  if (a.type.startsWith("EVENT_")) return `事件：${eventCopy[a.type.slice(6) as EventId]?.title ?? ""}`;
  return "";
}
export function Final({ v, seat, host, party, busy, onRematch }: { v: View; seat: number; host: boolean; party: boolean; busy: boolean; onRematch: () => void }) {
  const [recap, setRecap] = useState(false);
  const order = useMemo(() => v.players.map((p, i) => ({ ...p, i, rank: 1 + v.players.filter((q) => q.caps > p.caps).length })).sort((a, b) => a.rank - b.rank || a.i - b.i), [v]);
  const win = order.filter((p) => p.rank === 1), rest = order.filter((p) => p.rank > 1), most = Math.max(1, win[0].caps), titles = winnerTitles(v.players);
  useEffect(() => { cue("win"); }, []);
  return <div className="ss-final" data-testid="ss-result">
    <Hall mood="is-dawn" />
    <div className="ss-confetti" aria-hidden="true">{Array.from({ length: 16 }, (_, k) => <img key={k} src={`${A}cap-${[1, 3, 5, 10, 20, 30][k % 6]}.webp`} alt="" style={{ left: `${(k * 37 + 6) % 97}%`, animationDelay: `${(k % 8) * .35}s`, width: 20 + (k % 3) * 7 } as CSSProperties} />)}</div>
    <h1>{win.length > 1 ? "并列第一" : "头号走私犯"}</h1>
    <div className={`ss-winners n${Math.min(4, win.length)}`}>{win.map((p) => <figure key={p.i} data-testid={`ss-seat-${p.i}`}><Counter seat={p.i} mood="smug" /><figcaption><b className="ss-name">{p.name}</b><Caps n={p.caps} /></figcaption></figure>)}</div>
    {rest.length > 0 && <ol className="ss-ranks">{rest.map((p, k) => <li key={p.i} data-testid={`ss-seat-${p.i}`} className={p.i === seat ? "is-me" : ""} style={{ "--k": k, "--w": p.caps / most } as CSSProperties}><b>{p.rank}</b><Critter seat={p.i} /><span className="ss-name">{p.name}</span><i /><Caps n={p.caps} /></li>)}</ol>}
    {titles.length > 0 && <p className="ss-titles">{titles.slice(0, 3).map((t) => <span key={t.name + t.label}><b>{t.label}</b>{t.name} {t.value} 瓶</span>)}</p>}
    <div className="ss-final-btns">
      {!party && (host ? <button type="button" className="ss-primary" data-testid="ss-rematch" disabled={busy} onClick={onRematch}>再来一局</button> : <p>等房主再开一局</p>)}
      <button type="button" className="ss-second" onClick={() => setRecap(true)}>每轮回顾</button>
      {!party && <a className="ss-second" href="/">回大厅</a>}
    </div>
    {recap && <Sheet title="每轮回顾" onClose={() => setRecap(false)}><div className="ss-recap">{recapByRound(v.history).map((r) => <section key={r.round}><h3>第 {r.round} 轮，{v.players[r.actions[0].seat].name}当警长</h3>{r.actions.map((a, i) => <p key={i}>{line(a, v)}</p>)}</section>)}</div></Sheet>}
  </div>;
}
