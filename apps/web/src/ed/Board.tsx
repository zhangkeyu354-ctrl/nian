import type { CSSProperties, ReactNode } from "react";
import { COLNAME, finisher, INFO, limitOf, puzzle, RECIPES, recipeName, SEATS, shared, slots, TASKS, type AnyRecipe, type Awake, type Card as C, type Eid, type Ev } from "../../../../packages/eternal-decks/src/engine.ts";
import type { View } from "../../../../packages/eternal-decks/src/view.ts";
import { Card, Field, Img, Laid, nameOf, RSHORT, Sign } from "./art.tsx";
/** 桌上能点的东西都走 tap(位置码) */
export interface Desk { v: View; e: Ev | null; tap: (id: string) => void; ok: (id: string) => boolean; /** 选了牌以后，哪些地方亮、哪些暗 */ aim: boolean; ghost: { card: C; at: string; flip?: boolean; face?: boolean } | null; picked: string[]; best?: string }
/** 沟通圆片：谁放在这里 */
export const Marks = ({ v, id }: { v: View; id: string }) => { const l = v.seats.flatMap((p, i) => p.marks.some(m => m === id) ? [[p.col, i] as const] : []); return l.length ? <span className="ed-marks">{l.map(([c, i]) => <Img key={i} s={"t/disc-" + c} alt="圆片"/>)}</span> : null; };
function Folk({ a, d, slot, own }: { a: Awake; d: Desk; slot?: string; own?: boolean }) {
  const id = "e:" + a.e; return <button type="button" className="ed-folk" data-at={id} data-testid={id} data-gem={!!a.jewel || undefined} data-own={own ? a.own : undefined} data-dim={d.aim && !d.ok(id) || undefined} data-ok={d.aim && d.ok(id) || undefined} data-on={d.picked.includes(id) || undefined} data-new={d.e?.t === "wake" && d.e.e === a.e || undefined} data-hit={(d.e?.t === "jewel" || d.e?.t === "steal") && d.e.e === a.e || undefined} data-slot={slot} aria-label={`${nameOf(a.e)}，${a.jewel ? "戴着宝石" : INFO[a.e].curse}`} onClick={() => d.tap(id)}><Img s={`e/${a.e}-s`}/><i className="ed-foot"/>{a.jewel ? <><Img s="t/gem" className="ed-gem"/>{a.jewel !== "golem" && a.jewel !== "store" && a.jewel !== "cat" && <small>{RSHORT[a.jewel]}</small>}</> : <Sign e={a.e}/>}<Marks v={d.v} id={id}/></button>;
}
/** 复苏区：九个位置，前三、四到六、第九个位置管着星星 */
export function AwakeZone({ d }: { d: Desk }) {
  const v = d.v, l = shared(v), own = v.awake.filter(a => a.own), has = (s: string) => (v.left as string[]).includes(s) || v.stars.some(x => x.src === s), got = (s: string) => v.stars.some(x => x.src === s);
  const group = (from: number, n: number, star: string, text: string) => <div className="ed-group" style={{ "--n": n } as CSSProperties} data-got={got(star) || undefined}>{Array.from({ length: n }, (_, i) => l[from + i] ? <Folk key={l[from + i].e} a={l[from + i]} d={d}/> : <span key={i} className="ed-hole" aria-hidden="true"/>)}{has(star) && <span className="ed-prize" title={text}><Img s="t/star"/>{text}</span>}</div>;
  return <section className="ed-awake" data-at="awake" aria-label="醒来的族">{v.cfg.stage === "B" && <div className="ed-group" data-town style={{ "--n": 1 } as CSSProperties}>{v.town ? <Folk a={v.town} d={d}/> : <span className="ed-hole"/>}<span className="ed-prize">镇上</span></div>}{group(0, 3, "j1", "三个都戴宝石")}{group(3, 3, "j2", "三个都戴宝石")}{group(6, 3, "nine", "九族全醒")}{own.length > 0 && <div className="ed-group" data-own style={{ "--n": own.length } as CSSProperties}>{own.map(a => <Folk key={a.e} a={a} d={d} own/>)}<span className="ed-prize">个人</span></div>}</section>;
}
const Sleep = ({ e, d, next }: { e: Eid; d: Desk; next: boolean }) => <button type="button" className="ed-sleep" data-next={next || undefined} aria-label={`${nameOf(e)}还在睡`} onClick={() => d.tap("e:" + e)}><Img s={`e/${e}-z`}/><b data-n={nameOf(e).length}><span>{nameOf(e)}</span></b></button>;
const REWARD: [string, string, string][] = [["m/camp", "营地牌", "放满以后得到一张营地牌"], ["t/heart", "爱心满", "放满以后爱心回满"], ["t/ring", "星星", "放满以后得到一颗星星"]];
export function Rows({ d, puz }: { d: Desk; puz: Set<string> }) {
  const v = d.v; return <div className="ed-field-area">{v.rows.map((r, i) => {
    const n = slots(v, i), id = "f" + i, ok = d.ok(id), rw = v.cfg.stage === "P" ? null : v.cfg.stage === "F" && i === 2 ? v.dragon ? null : ["e/dragon-s", "龙", "放满以后龙会醒来"] : REWARD[i], full = r.closed;
    return <div className="ed-row" key={i} data-closed={full || undefined} data-dim={d.aim && !ok || undefined} data-ok={d.aim && ok || undefined} data-row={i}>
      <button type="button" className="ed-land" data-testid={"ed-row-" + i} data-new={d.e?.t === "field" && d.e.row === i || undefined} onClick={() => d.tap(id)}><Field f={r.fields[0]} key={r.fields[0]}/></button>
      {Array.from({ length: 8 }, (_, k) => {
        const cell = r.cells[k], at = `${id}-${k}`, g = d.ghost?.at === at ? d.ghost : null, asleep = !full && k >= n ? r.sleep[k - n] : undefined;
        if (cell) return <button type="button" key={k} className="ed-cell" data-at={at} data-testid={at} data-puz={puz.has(`${i}${k}`) || undefined} data-under={cell.under.length || undefined} data-on={d.picked.includes(at) || undefined} data-can={d.ok(at) || undefined} data-c={cell.card ? cell.card.id : "camp" + i} onClick={() => d.tap(at)}><Laid x={cell}/>{g && <span className="ed-peek"><Laid x={{ card: g.card, under: [], ...(g.face ? { face: true } : {}), ...(g.card.k === "n" && !g.face ? { lr: lr(g.card, g.flip) } : {}) }}/></span>}<Marks v={v} id={at}/></button>;
        if (k < n && !full) return <button type="button" key={k} className="ed-cell" data-empty data-next={k === r.cells.length || undefined} data-at={at} data-testid={at} aria-label={`第 ${k + 1} 格，空着`} onClick={() => d.tap(at)}>{g && <span className="ed-peek"><Laid x={{ card: g.card, under: [], ...(g.face ? { face: true } : {}), ...(g.card.k === "n" && !g.face ? { lr: lr(g.card, g.flip) } : {}) }}/></span>}<Marks v={v} id={at}/></button>;
        if (asleep) return <Sleep key={k} e={asleep} d={d} next={k === n}/>;
        if (k === 7 && rw) return <span key={k} className="ed-reward" data-got={full || undefined} role="img" aria-label={rw[2]}><Img s={rw[0]}/><small>{full ? "拿到了" : rw[1]}</small></span>;
        return <span key={k} className="ed-gap" aria-hidden="true"/>;
      })}{full && v.cfg.stage === "P" && <em className="ed-done">三个族都醒了</em>}</div>;
  })}</div>;
}
const lr = (c: C, flip?: boolean) => { const p = c.c === "RG" ? ["R", "G"] : c.c === "BY" ? ["B", "Y"] : [c.c!, c.c!]; return (flip ? [p[1], p[0]] : p) as ["R", "G"]; };
export function River({ d }: { d: Desk }) {
  const v = d.v, ok = d.ok("v"), last = v.discard.at(-1), g = d.ghost?.at === "v" ? d.ghost.card : null;
  return <div className="ed-row" data-river data-dim={d.aim && !ok || undefined} data-ok={d.aim && ok || undefined} data-hot={v.river.length === 4 || undefined}>
    <button type="button" className="ed-pile" data-at="x" data-testid="x" onClick={() => d.tap("x")} aria-label={`弃牌堆，${v.discard.length} 张`}><span>{last ? <Card c={last}/> : <i/>}</span><b>弃牌<em>{v.discard.length}</em></b><Marks v={v} id="x"/></button>
    <button type="button" className="ed-water" data-at="v" data-testid="v" data-on={d.picked.includes("v") || undefined} aria-label={`河，${v.river.length} 张，满 5 张冲走`} onClick={() => d.tap("v")}>{Array.from({ length: 5 }, (_, i) => { const c = v.river[i]; return <span key={i} className="ed-cell" data-empty={!c || undefined} data-c={c?.id} data-on={c && d.picked.includes("c" + c.id) || undefined} onClick={c && d.ok("c" + c.id) ? x => { x.stopPropagation(); d.tap("c" + c.id); } : undefined}>{c ? <Card c={c}/> : g && i === v.river.length && <span className="ed-peek"><Card c={g}/></span>}</span>; })}<Marks v={v} id="v"/></button>
    <button type="button" className="ed-bank" data-testid="ed-bank" data-none={!v.bonus.length || undefined} onClick={() => d.tap("v!")} aria-label={`河边还有 ${v.bonus.length} 张奖励牌`}>{v.bonus.length ? v.bonus.slice(-3).map((c, i) => <span key={c.id} className="ed-cell" data-c={c.id} style={{ "--i": i } as CSSProperties}><Card c={c}/></span>) : <span className="ed-cell" data-empty/>}<b>{v.bonus.length ? <>奖励<em>{v.bonus.length}</em></> : "没奖励了"}</b></button></div>;
}
/** 八种宝石（龙那关是河里能换的东西也在这） */
export function Gems({ d }: { d: Desk }) {
  const v = d.v, F = v.cfg.stage === "F", l: AnyRecipe[] = [...(v.town && !v.town.jewel ? ["four", "town2"] as AnyRecipe[] : []), ...v.recipes, ...(F ? ["key", "star", "disc"] as AnyRecipe[] : [])]; if (!l.length) return null;
  return <div className="ed-gems" style={{ "--n": Math.ceil(l.length / 2) } as CSSProperties} aria-label="宝石配方">{l.map(r => { const id = "j:" + r, used = v.used.includes(r), star = r === "r159" && !F && (v.left.includes("r159") || v.stars.some(s => s.src === "r159")); return <button type="button" key={r} data-testid={id} data-at={id} data-used={used || undefined} data-town={r === "four" || r === "town2" || undefined} data-ok={d.aim && d.ok(id) || undefined} data-on={d.picked.includes(id) || undefined} aria-label={`${recipeName(r)}${used ? "，做过了" : ""}`} onClick={() => d.tap(id)}><Img s={r in RECIPES ? "t/r-" + r : r === "key" ? "t/key-Y" : r === "star" ? "t/star" : r === "disc" ? "t/disc-Y" : "t/gem"}/><span>{RSHORT[r]}</span>{used && <Img s="t/gem" className="ed-made"/>}{star && <Img s="t/star" className="ed-tiny"/>}<Marks v={v} id={id}/></button>; })}</div>;
}
const Pattern = ({ p, off }: { p: string[]; off?: boolean }) => <span className="ed-pattern" data-off={off || undefined} style={{ "--w": p[0].length } as CSSProperties} role="img" aria-label="谜题图案">{p.flatMap((l, y) => [...l].map((c, x) => <i key={y + "-" + x} data-col={c === "." ? undefined : c}/>))}</span>;
/** 每一关自己的目标 */
export function StagePanel({ v, e }: { v: View; e: Ev | null }) {
  const st = v.cfg.stage, every = v.seats.length === 3 ? 3 : 4, wait = every - v.acts % every, gk = v.gk && <span className="ed-gk" data-at="gk"><Img s="m/b-k"/><span><b>{wait === 1 ? "这回合后" : `${wait} 回合后`}它行动</b><small>{v.gk.length <= 3 ? `再翻 ${v.gk.length} 张就输` : `牌剩 ${v.gk.length} 张`}</small></span></span>;
  if (st === "A") { const l = v.left.includes("abil") || v.stars.some(s => s.src === "abil"); return l ? <div className="ed-panel" data-k="A"><span className="ed-gk"><Img s="t/star"/><span><b>自然族的能力牌用了 {Math.min(3, v.abil)} / 3 张</b><small>用满三张得一颗星星</small></span></span></div> : null; }
  if (st === "B") return gk ? <div className="ed-panel">{gk}</div> : null;
  if (st === "C") { const plus = v.cfg.level === "plus", lv = Math.min(3, v.level), a = puzzle(v, 0, lv), b = puzzle(v, 1, lv); return <div className="ed-panel" data-k="C"><span className="ed-steps">{SEATS.map((c, i) => <i key={c} data-col={c} data-got={i < v.level || undefined} data-on={i === v.level || undefined}>{i + 1}</i>)}</span><span className="ed-puz"><Pattern p={a}/><em>{plus ? "和" : "或"}</em><Pattern p={b}/></span><small>{v.level > 3 ? "四层都解开了" : plus ? "两个都要拼出来，左边那张在左" : "三行里拼出一个"}</small></div>; }
  if (st === "D") { const lim = limitOf(v), plus = v.cfg.level === "plus"; return <div className="ed-panel" data-k="D"><span className="ed-boss" data-hit={e?.t === "hurt" || undefined} data-at="boss"><Img s="e/keeper-s"/>{e?.t === "hurt" && <em key={e.n}>−{e.v}</em>}</span><span className="ed-hp"><b>体力 {v.hp}</b><span><i style={{ width: v.hp * 5 + "%" }}/><u style={{ left: lim * 5 + "%" }}/></span><small>打到 {lim} 拿钥匙{plus && `，${finisher(v).length === v.seats.length ? "谁打都行" : `要${COLNAME[SEATS[v.keys.length]] ?? "黄"}色来打`}`}</small></span>{gk}</div>; }
  if (st === "E") return <div className="ed-panel" data-k="E">{SEATS.map(c => <span key={c} className="ed-half"><Img s={(v.keyc[c] ?? 0) >= 2 ? "t/key-" + c : "t/key-x"}/><b>{v.keyc[c] ?? 0} / 2</b></span>)}<small>两个任务换一把钥匙</small></div>;
  if (st === "F") { const j = ["any3", "trio", "r159"].filter(r => v.used.includes(r as AnyRecipe)).length, b = SEATS.filter(c => v.discsOn[c]).length; return <div className="ed-panel" data-k="F">{([["三种宝石", j, 3], ["个人复苏", b, 4], ["五张5/7", v.used.includes("key") ? 1 : 0, 1], ["星星", Math.min(4, v.stars.length), 4]] as const).map(([t, a, n]) => <span key={t} className="ed-cond" data-got={a >= n || undefined}><b>{a} / {n}</b><small>{t}</small></span>)}</div>; }
  return null;
}
/** 我的任务，静默那关一直看得见 */
export const MyTasks = ({ v, me }: { v: View; me: number }) => v.cfg.stage !== "E" || !v.seats[me] ? null : <div className="ed-tasks">{v.seats[me].tasks.map(t => <span key={t.id} data-done={t.done || undefined}><b>{TASKS[t.k].name}</b></span>)}</div>;
