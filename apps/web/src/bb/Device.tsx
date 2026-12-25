import type { CSSProperties } from "react";
import { CHALLENGES, CONS, GRID68, GRID69, GRID70, mission, open70, path59, reach69, YEL, type View } from "../../../../packages/bomb-busters/src/engine.ts";
import { Pic, pic, Seg, wireVal } from "./art.tsx";
import { say } from "./words.ts";

const polar = (a: number, r: number) => { const t = (a - 90) * Math.PI / 180; return [50 + Math.cos(t) * r, 50 + Math.sin(t) * r]; };
const arc = (a: number, b: number, r: number) => { const [x, y] = polar(a, r), [p, q] = polar(b, r); return `M${x} ${y}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${p} ${q}`; };
/** 引爆盘：指针离爆炸还有几格 */
export function Dial({ left, total, nano }: { left: number; total: number; nano?: boolean }) {
  const span = 236 / total, from = -118, angle = from + span * (total - Math.max(0, left)), tone = (i: number) => { const rest = total - i; return rest <= 1 ? "#c5352a" : rest <= 2 ? "#e2822a" : rest <= 3 ? "#e6b52c" : "#4f9468"; };
  return <div className="bb-dial" data-testid="bb-dial" data-left={left} data-low={left <= 1 || undefined} role="img" aria-label={nano ? `纳诺离 12 还有 ${left} 格` : `离爆炸还有 ${left} 格`}>
    <Pic src={pic("dial")}/><svg viewBox="0 0 100 100" aria-hidden="true">{Array.from({ length: total }, (_, i) => <path key={i} d={arc(from + span * i + (total > 8 ? 1 : 2), from + span * (i + 1) - (total > 8 ? 1 : 2), 33)} stroke={tone(i)} strokeWidth="9" fill="none"/>)}</svg>
    <Pic className="bb-boomer" src={pic("bang")}/><span className="bb-needle" style={{ rotate: angle + "deg" }}><Pic src={pic("needle")}/></span><b>{Math.max(0, left)}</b>
  </div>;
}
/** 1 到 12 的数字槽：剪了几根、剪完没有、红线黄线可能在哪 */
function Rail({ v }: { v: View }) {
  const top = mission(v.id).blueTo ?? 12, dark = v.id === 50 && v.step !== "over", walker = v.id === 43 || v.id === 53, cards = v.id === 26 || v.id === 47;
  return <div className="bb-rail" data-pins={v.markers.red.length + v.markers.yellow.length > 0 || undefined}>{Array.from({ length: 12 }, (_, i) => { const n = i + 1, cut = v.stands.reduce((a, s) => a + s.wires.filter(w => w.cut && w.c === "b" && w.v === n).length, 0), up = v.nums.find(c => c.v === n)?.up; return <span key={n} className="bb-num" data-n={n} data-done={!dark && v.valid.includes(n) || undefined} data-off={n > top || undefined} data-danger={v.danger === n || undefined} data-goal={v.goal === n && !v.goalDone || undefined} data-dim={cards && !up || undefined}><b>{n}</b>{!dark && <i style={{ "--f": cut / 4 } as CSSProperties}/>}</span>; })}
    {(["red", "yellow"] as const).flatMap(k => v.markers[k].map(m => <span key={k + m.v} className="bb-pin" data-k={k} data-maybe={m.maybe || undefined} style={{ left: (Math.floor(m.v) + (k === "red" && v.markers.yellow.some(y => Math.floor(y.v) === Math.floor(m.v)) ? .3 : 0)) / 12 * 100 + "%" }} title={`${k === "red" ? "红线" : "黄线"}${m.maybe ? "可能" : ""}在 ${Math.floor(m.v)} 和 ${Math.floor(m.v) + 1} 之间`}>{m.maybe ? "?" : ""}</span>))}
    {walker && v.nano && <span className="bb-walker" style={{ left: `${(Math.max(.2, v.nano.pos) - .5) / 12 * 100}%` }} data-dir={v.nano.dir}><Pic src={pic("nano")} alt="纳诺"/></span>}</div>;
}
const Num = ({ n, off, on, k }: { n: number; off?: boolean; on?: boolean; k?: string }) => <span className="bb-card" data-off={off || undefined} data-on={on || undefined} data-k={k}>{n === YEL ? "黄" : n}</span>;
/** 面板右上角：这一关要盯着的东西 */
export function Extra({ v }: { v: View }) {
  const cut = (n: number) => v.stands.reduce((a, s) => a + s.wires.filter(w => w.cut && wireVal(w) === n).length, 0), tag = (c: string | null) => c ? <span className="bb-cons"><b>{CONS[c as "A"].name}</b></span> : <span className="bb-cons" data-none><b>没有约束</b></span>;
  switch (v.id) {
    case 9: case 16: { const need = v.id === 9 ? 2 : 4; let open = true; return <><small>从左到右剪</small><span className="bb-cards">{v.nums.map((c, i) => { const done = cut(c.v) >= need, on = open && !done; if (!done) open = false; return <span key={c.v} className="bb-seq">{i > 0 && <em>›</em>}<Num n={c.v} off={cut(c.v) >= 4} on={on || done && cut(c.v) < 4}/></span>; })}</span></>; }
    case 36: return v.nums.length ? <><small>从箭头那头剪</small><span className="bb-cards" data-end={v.end}>{v.end === 0 && <em className="bb-arrow">▶</em>}{v.nums.map((c, i) => <Num key={c.v} n={c.v} on={i === (v.end ? v.nums.length - 1 : 0)}/>)}{v.end === 1 && <em className="bb-arrow">◀</em>}</span></> : <small>五张都拿走了，随便剪</small>;
    case 62: return <><small>剪完一种，退一格</small><span className="bb-cards">{v.nums.map(c => <Num key={c.v} n={c.v} off={!c.up} on={c.up}/>)}</span></>;
    case 11: return <><small>蓝线 {v.danger} 当红线</small><span className="bb-cards"><Num n={v.danger} k="red"/></span></>;
    case 15: return v.top ? <><small>剪完它，翻开一件装备</small><span className="bb-cards"><Num n={v.top} on/></span></> : <small>装备都翻开了</small>;
    case 18: case 45: case 51: return <><small>{v.top ? "这回合剪" : "等着翻牌"}</small>{v.top && <span className="bb-cards"><Num n={v.top} on/></span>}</>;
    case 23: case 39: return v.goalDone ? <small>特别动作完成了</small> : v.goal ? <><small>四根一次剪完</small><span className="bb-cards"><Num n={v.goal} on/><small>还有 {v.deckLeft} {v.id === 23 ? "件装备" : "张牌"}</small></span></> : <small>放完提示再翻牌</small>;
    case 26: case 47: return <small>{v.id === 26 ? "亮着的数字能剪，剪一次灭一个" : "拿两张亮着的，加或减"}</small>;
    case 59: { const can = path59(v); return <span className="bb-walk">{v.nums.map((c, i) => <span key={c.v} data-off={!c.up || undefined} data-on={can.includes(c.v) || undefined} data-here={i === v.nano!.pos || undefined}><b>{c.v}</b>{i === v.nano!.pos && <i data-dir={v.nano!.dir}><Pic src={pic("nano")} alt={`纳诺，朝${v.nano!.dir > 0 ? "右" : "左"}`}/></i>}</span>)}</span>; }
    case 43: return <small>纳诺肚子里还有 {v.nano?.held ?? 0} 根线</small>; case 53: return <small>纳诺不能走到 12</small>;
    case 32: case 37: case 57: return <><small>{v.id === 57 && !v.cons.cur ? "剪完一种才有约束" : "大家都要遵守"}</small>{(v.cons.cur || v.id !== 57) && tag(v.cons.cur)}</>;
    case 31: case 34: case 61: { const p = v.players[v.me]; if (!p) return <small>每人一条约束</small>; const off = v.cons.off.includes(v.me) || v.cons.dead; return <><small>{v.cons.dead ? "约束作废了" : v.id === 34 ? v.weak ? "你是短板，偷偷遵守" : "你不是短板，不用守" : off ? "你不用守了" : "你的约束"}</small>{p.cons && !v.cons.dead && <span className="bb-cons" data-none={off || v.id === 34 && !v.weak || undefined}><b>{CONS[p.cons].name}</b></span>}</>; }
    case 44: return <span className="bb-oxy"><Pic src={pic("oxygen")}/><b>{v.pool}</b><small>剪 1–4 用一瓶<br/>5–8 两瓶，9–12 三瓶</small></span>;
    case 49: case 63: return <span className="bb-oxy"><Pic src={pic("oxygen")}/><b>{v.players[v.me]?.oxy ?? 0}</b><small>你的氧气{v.id === 63 && <><br/>公共池 {v.pool} 瓶</>}</small></span>;
    case 55: case 60: return <span className="bb-chals">{v.chal.map(c => <span key={c.id} data-done={c.done || undefined} data-dead={c.dead || undefined}>{CHALLENGES[c.id].name}{c.nums && ` ${c.nums.join("、")}`}</span>)}</span>;
    case 65: return <><small>你能剪的数字</small><span className="bb-cards" data-small>{v.players[v.me]?.cards.map(c => <Num key={c.v} n={c.v!} off={!c.up} on={c.up}/>)}</span></>;
    case 29: return <><small>{v.betVal ? `你暗放了 ${v.betVal}` : "你的数字牌"}</small><span className="bb-cards">{v.players[v.me]?.cards.map((c, i) => c.v !== null && <Num key={i} n={c.v} on/>)}</span></>;
    case 68: { const near = GRID68.flatMap(([a, b, d], r) => { const x = v.ticks.includes(r + ":0"), y = v.ticks.includes(r + ":1"); return x !== y && d ? [[x ? b : a, d]] : []; }); return near.length ? <><small>再剪会动引爆盘</small><span className="bb-cards" data-small>{near.slice(0, 5).map(([n, d]) => <span key={n} className="bb-near" data-d={d}><Num n={n}/>{d > 0 ? "进" : "退"}</span>)}</span></> : <small>点这里看走钢丝的表</small>; }
    case 69: return <><small>现在能剪，咖啡 {v.coffee} 杯</small><span className="bb-cards" data-small>{reach69(v.ticks).map((c, r) => c >= 0 && <Num key={r} n={GRID69[r][c]} on/>)}</span></>;
    case 70: { const l = Array.from({ length: YEL }, (_, i) => i + 1).filter(n => open70(v, n).length); return <><small>{l.length ? "现在能剪" : "还没连上线"}，咖啡 {v.coffee} 杯</small><span className="bb-cards" data-small>{l.map(n => <Num key={n} n={n} on/>)}</span></>; }
    case 71: return <span className="bb-oxy"><Pic src={pic("heart")}/><small>只能剪放着心的那一架</small></span>;
    case 50: return <small>停电了，红线黄线在哪要靠记</small>; case 25: return <small>大灰狼在偷听，别说数字</small>;
    case 35: return <small>{cut(YEL) >= v.yellows ? "黄线剪完了，X 能剪了" : "黄线剪完，才能剪带 X 的线"}</small>;
    default: return null;
  }
}
export function Device({ v, open, clock }: { v: View; open: () => void; clock: number | null }) {
  const all = v.stands.flatMap(s => s.wires), rest = all.filter(w => !w.cut).length + (v.nano?.held ?? 0), m = mission(v.id), extra = Extra({ v }), nano = v.id === 53, use = { r: all.filter(w => w.c === "r" && w.cut).length, y: all.filter(w => w.c === "y" && w.cut).length };
  return <button type="button" className="bb-device" data-testid="bb-device" aria-label="看任务" onClick={open}><Pic className="bb-panel" src={pic("panel")}/>
    {nano ? <Dial nano left={12 - v.nano!.pos} total={12}/> : <Dial left={v.dial} total={v.id === 68 ? v.start : Math.max(v.cap, v.dial)}/>}
    <span className="bb-info"><span className="bb-plate">{clock !== null && <strong className="bb-timer" data-low={clock <= 60 || undefined} role="img" aria-label={`还剩 ${Math.floor(clock / 60)} 分 ${clock % 60} 秒`}><Seg text={`${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, "0")}`}/></strong>}{extra ?? <span className="bb-count"><b aria-label={String(rest)}><Seg text={String(rest).padStart(2, "0")}/></b><small>根线<br/>没剪</small></span>}{!extra && v.yellows > 0 && <span className="bb-left" data-k="y">黄线 <span className="nb">{use.y}／{v.yellows}</span></span>}</span><Rail v={v}/></span><i className="bb-more">第 {v.id} 关 {m.name}</i></button>;
}
/** 67 以后几关的大表 */
export function Grid({ v, picks, pick, on: chosen }: { v: View; picks?: string[]; on?: string | null; pick?: (k: string) => void }) {
  const cell = (key: string, n: number, ok = false) => { const can = picks?.includes(key); return <button type="button" key={key} className="bb-cell" data-tick={v.ticks.includes(key) || undefined} data-ok={ok || undefined} data-pick={can || undefined} data-on={chosen === key || undefined} disabled={!can} onClick={() => pick?.(key)}>{n === YEL ? "黄" : n}</button>; };
  if (v.id === 68) return <div className="bb-grid68">{GRID68.map(([a, b, d], r) => <div key={r}>{cell(r + ":0", a)}{cell(r + ":1", b)}<span data-d={d}>{d > 0 ? "进一格" : d < 0 ? "退一格" : "不动"}</span></div>)}</div>;
  if (v.id === 69) { const h = reach69(v.ticks); return <div className="bb-grid69">{GRID69.map((row, r) => <div key={r}>{row.map((n, c) => cell(r + ":" + c, n, h[r] === c))}<Pic src={pic("g11")} alt="划完得一杯咖啡"/></div>)}</div>; }
  return <div className="bb-grid70"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{GRID70.map((g, i) => <line key={i} x1="50" y1="50" x2={g.x} y2={g.y} data-on={v.links.includes(i) || undefined}/>)}</svg><Pic className="bb-hub" src={pic("cutter")}/>{GRID70.map((g, i) => { const key = picks?.find(k => k === String(i) || k.startsWith(i + ":")), can = key !== undefined, on = v.links.includes(i); return <button type="button" key={i} className="bb-node" disabled={!can} data-on={on || undefined} data-chosen={can && chosen === key || undefined} data-pick={can || undefined} style={{ left: g.x + "%", top: g.y + "%" }} onClick={() => { if (key) pick?.(key); }}>{g.cells.map((n, j) => <span key={j} className="bb-cell" data-tick={v.ticks.includes(i + ":" + j) || undefined} data-ok={on || undefined}>{n === YEL ? "黄" : n}</span>)}{!g.cells.length && <Pic src={pic("g11")} alt="一杯咖啡"/>}{g.gift && <em>{g.gift === "coffee" ? "＋咖啡" : "再连一条"}</em>}</button>; })}</div>;
}
export { say };
