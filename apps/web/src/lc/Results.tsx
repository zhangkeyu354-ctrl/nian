import { useEffect, useState } from "react";
import type { LCRoomSnapshot } from "../../../../packages/shared/src/lc-protocol.ts";
import { Bust } from "./Faces.tsx";
import type { Net } from "./LaCuenta.tsx";
import { celebrate } from "./fx.ts";
import { awards } from "./model.ts";
import { lcSound } from "./sfx.ts";

export function Results({ net, snap, me, faces, party, host }: { net: Net; snap: LCRoomSnapshot; me: number; faces: number[]; party: boolean; host: boolean }) {
  const v = snap.view!, name = (i: number) => (i === me ? "你" : v.players[i].name);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const won = v.winners.includes(me);
  useEffect(() => { lcSound("win"); const t = setTimeout(() => celebrate(won), 260); return () => clearTimeout(t); }, []);
  const place = (i: number) => v.players.filter((p) => p.money > v.players[i].money).length + 1;
  return (
    <div className="lc-front lc-results" data-testid="lc-results">
      <header className="lc-title"><div className={"lc-winners n" + Math.min(4, v.winners.length)}>{v.winners.map((i) => <span key={i}><svg className="lc-crown" viewBox="0 0 60 36" aria-hidden="true"><path d="M6 32 3 9l14 11L30 3l13 17L57 9l-3 23z" fill="#ffc94d" stroke="#2b1510" strokeWidth="3" strokeLinejoin="round" /><path d="M8 27h44" stroke="#bf8110" strokeWidth="4" /></svg><Bust who={faces[i]} mood="happy" /></span>)}</div><p>一共吃了 {v.round} 家店</p><h1>{won ? (v.winners.length > 1 ? "并列第一" : "你赢了") : v.winners.length > 2 ? `${v.winners.length} 人并列第一` : `${v.winners.map(name).join("、")}赢了`}</h1><p>钱包里还剩 {v.players[v.winners[0]].money}</p></header>
      <ol className="lc-paper lc-rank">
        {v.ranking!.map((i, k) => (
          <li key={i} className={(place(i) === 1 ? "first" : "") + (i === me ? " me" : "")} style={{ animationDelay: k * 80 + "ms" }}>
            <b>{place(i)}</b><Bust who={faces[i]} mood={v.players[i].money <= 0 ? "broke" : place(i) === 1 ? "happy" : v.players[i].money <= 300 ? "worry" : "calm"} />
            <span>{v.players[i].name}<small>付过 {v.players[i].stats!.paid}，买了 {v.players[i].stats!.calls} 次单</small></span>
            <em>{v.players[i].money ? "€" + v.players[i].money : "花光了"}</em>
          </li>
        ))}
      </ol>
      <ul className="lc-awards">{awards(v).map((a) => <li key={a.title}><b>{a.title}</b><span>{a.seats.map((i) => v.players[i].name).join("、")}</span><small>{a.note}</small></li>)}</ul>
      {!party && <div className="lc-row lc-end-tools"><span className="lc-room-tools" /></div>}
      {msg && <p className="lc-error" role="alert">{msg}</p>}
      {!party && <div className="lc-foot">
        <a className="lc-btn" href="/">回大厅</a>
        {host ? <><button type="button" className="lc-btn gold" data-testid="lc-reopen" disabled={busy || !net.connected} onClick={async () => { setBusy(true); try { setMsg((await net.lobby({ type: "REOPEN", match: snap.match })) ?? ""); } finally { setBusy(false); } }}>回房间改设置</button><button type="button" className="lc-btn" data-testid="lc-again" disabled={busy || !net.connected} onClick={async () => { setBusy(true); try { setMsg((await net.lobby({ type: "START" })) ?? ""); } finally { setBusy(false); } }}>沿用设置再来</button></> : <p>等房主再开一场</p>}
      </div>}
    </div>
  );
}
