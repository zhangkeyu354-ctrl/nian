import { type Ev, type View } from "../../../../packages/bomb-busters/src/engine.ts";
import { Hat, seatStyle } from "./art.tsx";
import { spot, tell, type Name } from "./words.ts";
type Spot = { stand: number; at: number; id: number };
function label(e: Ev) {
  switch(e.t) {
    case "deal":case "go":case "turn":return "回合";
    case "try":case "point":return "报数";
    case "cut":return "剪中";
    case "miss":case "saved":return e.t === "saved" ? "挡住" : "剪错";
    case "hint":case "aside":case "tie":return "提示";
    case "radar":return "雷达";
    case "use":case "skill":case "open":case "again":case "newGear":return "装备";
    case "dial":return "引爆盘";
    case "win":case "boom":return "结局";
    default:return "操作";
  }
}
/** Record only already-public event positions (the positions as of the event, not a current guess). */
function positions(e: Ev, v: View, name: Name): string | null {
  const list = e.t === "cut" ? e.wires : e.t === "miss" || e.t === "saved" || e.t === "try" || e.t === "point" ? e.at : null;
  if(!Array.isArray(list) || !list.length) return null;
  return (list as Spot[]).map(s => spot(v,s.stand,s.at,name)).filter(Boolean).join("；") || null;
}
export function EventLog({v, players, me}: {v: View; players: {name:string}[]; me:number}) {
  const name: Name = i => players[i]?.name || "系统";
  const rows = v.events.flatMap(e => { const text = tell(e,v,name); return text ? [{e,text,places:positions(e,v,name)}] : []; }).reverse();
  return <section className="bb-records" data-testid="bb-records">
    <div className="bb-records-cap"><span>最新记录在上 · 按操作分条</span><b>{rows.length} 条</b></div>
    <ol className="bb-log bb-event-log" aria-label="这局的公开操作记录" reversed>
      {rows.map(({e,text,places}) => <li key={e.n} data-event={e.t} data-seq={e.n} data-actor={e.p >= 0 ? e.p : undefined}>
        <div className="bb-log-meta">
          <span className="bb-log-index">#{e.n}</span>
          <span className="bb-log-player" style={e.p >= 0 ? seatStyle(e.p) : undefined}>
            {e.p >= 0 && <Hat i={e.p}/>}<b>{name(e.p)}</b>{e.p === me && <small>你</small>}
          </span>
          <span className="bb-log-kind">{label(e)}</span>
        </div>
        <p>{text}</p>
        {places && <small className="bb-log-place">位置：{places}</small>}
      </li>)}
      {!rows.length && <li><p>还没有人动过</p></li>}
    </ol>
  </section>;
}
