import { useEffect, useRef, useState, type CSSProperties } from "react";
import { SCORE_ROW_MS } from "../../../../packages/agricola/src/show.ts";
import type { AgSnapshot, AgView } from "../../../../packages/agricola/src/protocol.ts";
import type { Act } from "./Ask.tsx";
import { Farm } from "./Farm.tsx";
import { calm } from "./num.tsx";
import { Bit, Piece, TEAM, tint } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { teamScore } from "../../../../packages/agricola/src/team.ts";
import { cardName, metaOf } from "./words.ts";

const ROWS: [string, string][] = [["fields", "田地"], ["pastures", "牧场"], ["grains", "谷物"], ["vegetables", "蔬菜"], ["sheeps", "羊"], ["boars", "野猪"], ["cattles", "牛"], ["horses", "马"], ["empty", "空地"], ["stables", "围起来的畜栏"], ["clayRooms", "砖屋"], ["stoneRooms", "石屋"], ["farmers", "家人"], ["canals", "水渠"], ["trees", "果树"], ["fruits", "水果"], ["mills", "磨坊"], ["cards", "牌面分"], ["parentCards", "父母"], ["cardBonusVp", "牌的加分"], ["beggings", "乞讨牌"]];
/** 每一项前面的小图。 */
const ICONS: Record<string, string> = { fields: "field-icon", pastures: "fence", grains: "grain", vegetables: "vegetable", sheeps: "sheep", boars: "boar", cattles: "cattle", horses: "horse", stables: "stable", clayRooms: "room-clay", stoneRooms: "room-stone", farmers: "farmer", canals: "canal", trees: "tree", fruits: "fruit", mills: "mill", cards: "score", cardBonusVp: "score", beggings: "begging" };
const signed = (n: number) => String(Math.round(n * 100) / 100).replace("-", "−");
/** 局中看分：现在就算账的话，每家多少分、分从哪来。终局才有的牌面加分照现在的样子算。 */
export function Tally({ v, me }: { v: AgView; me: number }) {
  const of = v.players.map(p => v.scores?.find(s => s.playerId === p.id)), rows = ROWS.filter(([k]) => of.some(s => s?.categories.some(c => c.key === k && c.total)));
  const cards = (of[me]?.categories ?? []).flatMap(c => ((c as { entries?: { cardId?: string; score: number }[] }).entries ?? []).filter(e => e.cardId && e.score));
  return <div className="ag-tally" data-testid="ag-tally" data-many={v.players.length > 4 || undefined}><p className="ag-tip">现在就算账的话是这些分。空地和还没有的东西都先扣着分，后面能补回来</p>
    {v.team && <p className="ag-tip">队分每一项取两人里低的：{[0, 1].map(t => `${TEAM[t]}队 ${signed(teamScore(of[t], of[t + 2]).total)}`).join("，")}</p>}
    <div className="ag-score"><table><thead><tr><th/>{v.players.map((p, i) => <th key={p.id} style={tint(p.color)}><span>{i === me ? "你" : p.name}</span></th>)}</tr></thead>
      <tbody><tr className="ag-all"><th>总分</th>{of.map((s, i) => <td key={i}>{signed(s?.total ?? 0)}</td>)}</tr>{rows.map(([k, name]) => <tr key={k}><th>{ICONS[k] ? <Bit k={ICONS[k]} size={20}/> : <i className="ag-blank"/>}{name}</th>{of.map((s, i) => { const c = s?.categories.find(x => x.key === k); return <td key={i} data-neg={(c?.total ?? 0) < 0 || undefined}>{signed(c?.total ?? 0)}{c?.quantity !== undefined && <small>×{c.quantity}</small>}</td>; })}</tr>)}</tbody></table></div>
    {cards.length > 0 && <><h3>你的牌加的分</h3><ul className="ag-points">{cards.map((e, n) => <li key={n}><span>{metaOf(e.cardId!) ? cardName(e.cardId!) : "父母"}</span><b>{signed(e.score)}</b></li>)}</ul></>}</div>;
}
export function Final({ snap, me, host, party, act, busy }: { snap: AgSnapshot; me: number; host: boolean; party: boolean; act: Act; busy: boolean }) {
  const v = snap.view!, scores = v.scores ?? [], of = v.players.map(p => scores.find(s => s.playerId === p.id)), best = Math.max(...of.map(s => s?.total ?? -99)), [look, setLook] = useState(Math.max(0, me)), alone = v.players.length === 1;
  const spare = (i: number) => { const r = v.players[i].resources; return r.wood + r.clay + r.reed + r.stone; }, tied = v.players.map((_, i) => i).filter(i => of[i]?.total === best), most = Math.max(...tied.map(spare)), win = tied.filter(i => spare(i) === most);
  const teams = v.team ? [0, 1].map(t => ({ ...teamScore(of[t], of[t + 2]), spare: spare(t) + spare(t + 2) })) : null, top = teams && Math.max(...teams.map(t => t.total)), level = teams?.filter(t => t.total === top) ?? [], stock = Math.max(...level.map(t => t.spare)), champs = teams?.flatMap((t, i) => t.total === top && t.spare === stock ? [i] : []) ?? [];
  const rows = ROWS.filter(([k]) => of.some(s => s?.categories.some(c => c.key === k && (c.total || c.quantity !== undefined && k !== "horses" && k !== "clayRooms" && k !== "stoneRooms"))));
  const cards = (of[look]?.categories ?? []).flatMap(c => ((c as { entries?: { cardId?: string; score: number }[] }).entries ?? []).filter(e => e.cardId && e.score));
  // 一行一行加分，加完才亮名次；点一下就跳到最后
  const [step, setStep] = useState(calm() ? 99 : 0), told = step > rows.length, box = useRef<HTMLElement>(null), order = v.players.map((_, i) => i).sort((a, b) => Number(win.includes(b)) - Number(win.includes(a)) || (of[b]?.total ?? 0) - (of[a]?.total ?? 0));
  useEffect(() => { if (told) return; const t = setTimeout(() => { setStep(step + 1); if (step < rows.length) cue("coin", 0, step % 8); else cue("cheer"); }, step === rows.length ? 650 : step ? SCORE_ROW_MS : 700); return () => clearTimeout(t); }, [step, told]);
  useEffect(() => { if (told && !calm()) dispatchEvent(new Event("ag-told")); if (told && !calm()) setLook(teams ? champs[0] ?? 0 : win[0] ?? 0); }, [told]);
  const so = (i: number) => rows.slice(0, step).reduce((n, [k]) => n + (of[i]?.categories.find(c => c.key === k)?.total ?? 0), 0), sum = (i: number) => Math.round((told ? of[i]?.total ?? 0 : so(i)) * 100) / 100;
  return <section className="ag-final" ref={box} data-testid="ag-final" data-told={told || undefined} onClick={() => { if (!told) setStep(99); }}><header><h2 key={String(told)}>{!told ? "年终算账" : teams ? champs.length > 1 ? "两队打平" : me >= 0 && me % 2 === champs[0] ? "你们队赢了" : `${TEAM[champs[0]]}队赢了` : alone ? `你得了 ${best} 分` : win.map(i => i === me ? "你" : v.players[i].name).join("、") + (win.length > 1 ? "并列第一" : "赢了")}</h2>{told && (teams ? level.length > 1 && champs.length === 1 : tied.length > 1 && win.length === 1) && <p>同分，比谁剩的建材多</p>}</header>
    <div className="ag-sum"><div className="ag-podium" data-n={v.players.length}>{(told ? order : v.players.map((_, i) => i)).map((i, n) => <button type="button" key={v.players[i].id} style={{ ...tint(v.players[i].color), "--n": n } as CSSProperties} data-win={told && (teams ? champs.includes(i % 2) : win.includes(i)) || undefined} aria-pressed={look === i} onClick={e => { e.stopPropagation(); setLook(i); }}><Piece k="farmer" color={v.players[i].color} size={38}/><span>{v.players[i].name}</span><b>{String(sum(i)).replace("-", "−")}</b></button>)}</div>
    <div className="ag-yard"><Farm p={v.players[look]} view={v}/><p>{v.players[look].name}的农场</p></div></div>
    <div className="ag-bill">{teams && told && <div className="ag-score ag-teams"><table><thead><tr><th/>{teams.map((_, t) => <th key={t} data-win={champs.includes(t) || undefined}><i className="ag-team">{TEAM[t]}</i>{v.players[t].name}、{v.players[t + 2].name}</th>)}</tr></thead><tbody>{ROWS.filter(([k]) => teams.some(t => t.rows.get(k))).map(([k, name]) => <tr key={k}><th>{name}</th>{teams.map((t, i) => <td key={i} data-neg={(t.rows.get(k) ?? 0) < 0 || undefined}>{String(t.rows.get(k) ?? 0).replace("-", "−")}</td>)}</tr>)}</tbody><tfoot><tr><th>队分</th>{teams.map((t, i) => <td key={i}>{String(t.total).replace("-", "−")}</td>)}</tr></tfoot></table><p>每一项取两人里低的那个。下面是各家自己的分</p></div>}
    <div className="ag-score"><table><thead><tr><th/>{v.players.map((p, i) => <th key={p.id} style={tint(p.color)} data-win={told && (teams ? champs.includes(i % 2) : win.includes(i)) || undefined}><button type="button" aria-pressed={look === i} onClick={() => setLook(i)}>{p.name}</button></th>)}</tr></thead>
      <tbody>{rows.map(([k, name], n) => <tr key={k} data-hide={n >= step || undefined}><th>{ICONS[k] ? <Bit k={ICONS[k]} size={20}/> : <i className="ag-blank"/>}{name}</th>{of.map((s, i) => { const c = s?.categories.find(x => x.key === k); return <td key={i} data-neg={(c?.total ?? 0) < 0 || undefined}>{String(c?.total ?? 0).replace("-", "−")}{c?.quantity !== undefined && <small>×{c.quantity}</small>}</td>; })}</tr>)}</tbody>
      <tfoot><tr><th>总分</th>{of.map((s, i) => <td key={i}>{(void s, String(sum(i)).replace("-", "−"))}</td>)}</tr></tfoot></table></div>
    {cards.length > 0 && <ul className="ag-points">{cards.map((e, n) => <li key={n}><span>{metaOf(e.cardId!) ? cardName(e.cardId!) : "父母"}</span><b>{e.score}</b></li>)}</ul>}</div>
    <footer>{party ? <p>回到派对房开始下一局</p> : host ? <button type="button" className="ag-btn main" data-testid="ag-again" disabled={busy} onClick={() => void act({ t: "RESTART" })}>再来一局</button> : <p role="status">等房主开下一局</p>}</footer></section>;
}
