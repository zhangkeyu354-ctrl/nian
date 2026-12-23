import { useState } from "react";
import type { AgSnapshot } from "../../../../packages/agricola/src/protocol.ts";
import type { Act } from "./Ask.tsx";
import { Farm } from "./Farm.tsx";
import { TEAM, tint } from "./parts.tsx";
import { teamScore } from "../../../../packages/agricola/src/team.ts";
import { cardName, metaOf } from "./words.ts";

const ROWS: [string, string][] = [["fields", "田地"], ["pastures", "牧场"], ["grains", "谷物"], ["vegetables", "蔬菜"], ["sheeps", "羊"], ["boars", "野猪"], ["cattles", "牛"], ["horses", "马"], ["empty", "空地"], ["stables", "围起来的畜栏"], ["clayRooms", "砖屋"], ["stoneRooms", "石屋"], ["farmers", "家人"], ["canals", "水渠"], ["trees", "果树"], ["fruits", "水果"], ["mills", "磨坊"], ["cards", "牌面分"], ["parentCards", "父母"], ["cardBonusVp", "牌的加分"], ["beggings", "乞讨牌"]];
export function Final({ snap, me, host, party, act, busy }: { snap: AgSnapshot; me: number; host: boolean; party: boolean; act: Act; busy: boolean }) {
  const v = snap.view!, scores = v.scores ?? [], of = v.players.map(p => scores.find(s => s.playerId === p.id)), best = Math.max(...of.map(s => s?.total ?? -99)), [look, setLook] = useState(Math.max(0, me)), alone = v.players.length === 1;
  const spare = (i: number) => { const r = v.players[i].resources; return r.wood + r.clay + r.reed + r.stone; }, tied = v.players.map((_, i) => i).filter(i => of[i]?.total === best), most = Math.max(...tied.map(spare)), win = tied.filter(i => spare(i) === most);
  const teams = v.team ? [0, 1].map(t => ({ ...teamScore(of[t], of[t + 2]), spare: spare(t) + spare(t + 2) })) : null, top = teams && Math.max(...teams.map(t => t.total)), level = teams?.filter(t => t.total === top) ?? [], stock = Math.max(...level.map(t => t.spare)), champs = teams?.flatMap((t, i) => t.total === top && t.spare === stock ? [i] : []) ?? [];
  const rows = ROWS.filter(([k]) => of.some(s => s?.categories.some(c => c.key === k && (c.total || c.quantity !== undefined && k !== "horses" && k !== "clayRooms" && k !== "stoneRooms"))));
  const cards = (of[look]?.categories ?? []).flatMap(c => ((c as { entries?: { cardId?: string; score: number }[] }).entries ?? []).filter(e => e.cardId && e.score));
  return <section className="ag-final" data-testid="ag-final"><header><h2>{teams ? champs.length > 1 ? "两队打平" : me >= 0 && me % 2 === champs[0] ? "你们队赢了" : `${TEAM[champs[0]]}队赢了` : alone ? `你得了 ${best} 分` : win.map(i => i === me ? "你" : v.players[i].name).join("、") + (win.length > 1 ? "并列第一" : "赢了")}</h2>{(teams ? level.length > 1 && champs.length === 1 : tied.length > 1 && win.length === 1) && <p>同分，比谁剩的建材多</p>}</header>
    {teams && <div className="ag-score ag-teams"><table><thead><tr><th/>{teams.map((_, t) => <th key={t} data-win={champs.includes(t) || undefined}><i className="ag-team">{TEAM[t]}</i>{v.players[t].name}、{v.players[t + 2].name}</th>)}</tr></thead><tbody>{ROWS.filter(([k]) => teams.some(t => t.rows.get(k))).map(([k, name]) => <tr key={k}><th>{name}</th>{teams.map((t, i) => <td key={i} data-neg={(t.rows.get(k) ?? 0) < 0 || undefined}>{String(t.rows.get(k) ?? 0).replace("-", "−")}</td>)}</tr>)}</tbody><tfoot><tr><th>队分</th>{teams.map((t, i) => <td key={i}>{String(t.total).replace("-", "−")}</td>)}</tr></tfoot></table><p>每一项取两人里低的那个。下面是各家自己的分</p></div>}
    <div className="ag-score"><table><thead><tr><th/>{v.players.map((p, i) => <th key={p.id} style={tint(p.color)} data-win={(teams ? champs.includes(i % 2) : win.includes(i)) || undefined}><button type="button" aria-pressed={look === i} onClick={() => setLook(i)}>{p.name}</button></th>)}</tr></thead>
      <tbody>{rows.map(([k, name]) => <tr key={k}><th>{name}</th>{of.map((s, i) => { const c = s?.categories.find(x => x.key === k); return <td key={i} data-neg={(c?.total ?? 0) < 0 || undefined}>{String(c?.total ?? 0).replace("-", "−")}{c?.quantity !== undefined && <small>{c.quantity}</small>}</td>; })}</tr>)}</tbody>
      <tfoot><tr><th>总分</th>{of.map((s, i) => <td key={i}>{String(s?.total ?? 0).replace("-", "−")}</td>)}</tr></tfoot></table></div>
    <h3>{v.players[look].name}的农场</h3><Farm p={v.players[look]} view={v}/>
    {cards.length > 0 && <ul className="ag-points">{cards.map((e, n) => <li key={n}><span>{metaOf(e.cardId!) ? cardName(e.cardId!) : "父母"}</span><b>{e.score}</b></li>)}</ul>}
    <footer>{party ? <p>回到派对房开始下一局</p> : host ? <button type="button" className="ag-btn main" data-testid="ag-again" disabled={busy} onClick={() => void act({ t: "RESTART" })}>再来一局</button> : <p role="status">等房主开下一局</p>}</footer></section>;
}
