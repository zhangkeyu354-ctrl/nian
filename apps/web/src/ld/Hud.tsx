import { coop, debt, MODES, WATER, type Team, type View } from "../../../../packages/landmarks/src/engine.ts";
import type { LdPlayer } from "../../../../packages/landmarks/src/protocol.ts";
import { Compass, Face, Item, TEAMS, teamStyle } from "./parts.tsx";
import type { Act } from "./stage.ts";

/** 顶上一条：合作看水壶和收获，对抗看两队各拿到什么。hit 是这一步刚变的那一样。 */
export function Hud({ v, act, players, me }: { v: View; act: Act | null; players: LdPlayer[]; me: number }) {
  const hit = act?.beat === "count" ? act.step : null, g = v.got[0], total = MODES[v.mode].treasures;
  if (coop(v)) return <section className="ld-hud" aria-label={`水还剩 ${v.water} 格，宝藏 ${g.gold} 份，诅咒 ${g.curse}，护身符 ${g.amulet}`}>
    <span className="ld-water" data-low={v.water <= 2 || undefined}>{Array.from({ length: WATER }, (_, i) => { const id = i >= v.cap ? "gone" : i < v.water ? "full" : "dry"; return <Item key={i + id} id={id}/>; })}<b key={v.water}>{v.water}<small>格水</small></b></span>
    <span className="ld-loot"><span data-hit={hit?.kind === "treasure" || undefined}>{Array.from({ length: total }, (_, i) => <Item key={i} id="treasure" className={i < g.gold ? "" : "want"}/>)}</span>
      <span data-hit={hit && ["curse", "amulet"].includes(hit.kind) || undefined}><Item id="amulet" className={g.amulet ? "" : "want"}/><Item id="curse" className={g.curse ? debt(g) ? "bad" : "safe" : "want"}/></span></span>
  </section>;
  return <section className="ld-hud versus">{([0, 1] as Team[]).map(t => { const x = v.got[t], live = v.phase !== "over" && v.turn === t; return <div key={t} className="ld-side" data-live={live || undefined} data-hit={hit?.to === t && hit.kind !== "empty" || undefined} style={teamStyle(t)} aria-label={`${TEAMS[t]}：宝藏 ${x.gold} 份，诅咒 ${x.curse}，护身符 ${x.amulet}`}>
    <header><b>{TEAMS[t]}{v.teams[me] === t && <small>你在这队</small>}</b><span><Compass size={16}/>{players[v.navs[t]]?.name}</span></header>
    <span className="ld-loot"><span>{Array.from({ length: 4 }, (_, i) => <Item key={i} id={t ? "blue" : "green"} className={i < x.gold ? "" : "want"}/>)}</span><span className="ld-count" data-bad={debt(x) > 0 || undefined}><Item id="amulet"/>{x.amulet}<Item id="curse"/>{x.curse}</span></span>
  </div>; })}</section>;
}
/** 谁在桌上：罗盘是向导，旗子是这一步拍板的人。 */
export function Crew({ v, players, me }: { v: View; players: LdPlayer[]; me: number }) {
  const many = players.length > (coop(v) ? 5 : 3);
  return <ul className="ld-crew" data-many={many || undefined}>{players.map((p, i) => { const nav = v.navs.includes(i), lead = v.phase === "place" && v.leads[v.turn] === i; return <li key={p.id} data-lead={lead || undefined} data-nav={nav || undefined} data-off={!p.online || undefined} style={coop(v) ? undefined : teamStyle(v.teams[i])} title={p.name}><Face seat={i} name={p.name} small/>{(!many || i === me || lead) && <span>{i === me ? "你" : p.name}</span>}{nav && <Compass size={15}/>}{lead && <em>拍板</em>}{!p.online && <em>离线</em>}</li>; })}</ul>;
}
