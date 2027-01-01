import type { CSSProperties } from "react";
import { ALARMS, alarmSet, BRAKES, blue, FLAPS, GEAR, has, ICE, noGear, orange, sc, silenced, spotsOf, stops, WIND, windNow, landing, glide, type State } from "../../../../packages/sky-team/src/engine.ts";
import { Die, Img } from "./art.tsx";
import L from "./layout.json" with { type: "json" };
import { spotName } from "./words.ts";
type XY = [number, number]; const S = L.sockets as unknown as Record<string, XY>, SW = L.switches as unknown as Record<string, XY>;
export const baysOf = (id: string) => { const l = spotsOf(id).map(x => x.id), out: ("fuel" | "intern" | "alarm")[] = []; const s = { cfg: { id } } as State; if (has(sc(s), "kerosene") || has(sc(s), "leak")) out.push("fuel"); if (l.includes("train0")) out.push("intern"); if (has(sc(s), "alarms")) out.push("alarm"); return out; };
export const heightOf = (id: string) => L.h + baysOf(id).length * (L.bay.h + 2);
/** 每个位置画在面板的哪里 */
export function placeOf(id: string, at: string): { x: number; y: number; w: number } | null {
  const n = Number(at.slice(-1)), bays = baysOf(id), y = (k: "fuel" | "intern" | "alarm") => L.h + 2 + bays.indexOf(k) * (L.bay.h + 2) + L.bay.h / 2;
  if (at.startsWith("ice")) return { x: L.ice.cols[n], y: L.ice.rows[at[3] === "A" ? 0 : 1], w: L.ice.size }; if (at === "fuel") return { x: L.bay.socket, y: y("fuel"), w: 40 }; if (at.startsWith("train")) return { x: L.bay.train[n], y: y("intern"), w: 40 }; if (at.startsWith("alarm")) return { x: L.bay.alarms[n - 1], y: y("alarm"), w: 42 };
  const p = S[at]; return p ? { x: p[0], y: p[1], w: L.size } : null;
}
const G = L.gauge as unknown as { at: XY; in: number; out: number; from: number; to: number }, ang = (k: number) => (G.from + k / 11 * (G.to - G.from)) * Math.PI / 180, pt = (k: number, r: number): XY => [G.at[0] + Math.cos(ang(k)) * r, G.at[1] + Math.sin(ang(k)) * r];
const wedge = (a: number, b: number, r0: number, r1: number) => { const [x0, y0] = pt(a, r1), [x1, y1] = pt(b, r1), [x2, y2] = pt(b, r0), [x3, y3] = pt(a, r0); return `M${x0} ${y0}A${r1} ${r1} 0 0 0 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 1 ${x3} ${y3}Z`; };
const at = (x: number, y: number, w: number, h = w): CSSProperties => ({ left: x - w / 2, top: y - h / 2, width: w, height: h });
const WANT: Record<string, string> = Object.fromEntries([...GEAR.map((v, i) => ["gear" + i, v.join(" / ")]), ...FLAPS.map((v, i) => ["flap" + i, v.join(" / ")]), ...BRAKES.map((v, i) => ["brake" + i, String(v)]), ...ICE.flatMap((v, i) => [["iceA" + i, String(v)], ["iceB" + i, String(v)]])]);
const word = (id: string) => WANT[id] ?? (id.startsWith("axis") ? "轴线" : id.startsWith("engine") ? "引擎" : id.startsWith("radio") ? "无线电" : id.startsWith("focus") ? "专注" : id === "fuel" ? "燃油" : id.startsWith("train") ? "训练" : "");
export interface Lit { at: string; cost: number }
/** 仪表盘。图是渲染好的，数字、指针、骰子叠在上面；所有坐标按 390 宽写，外面整体缩放 */
export function Panel({ s, k, lit, aim, choose, now, hot }: { s: State; k: number; lit: Lit[] | null; aim: { at: string; v: number; die: { seat: 0 | 1; black: boolean } } | null; choose: (at: string) => void; /** 正在演的那件事点亮哪里 */ now: string | null; hot: string }) {
  const id = s.cfg.id, sco = sc(s), H = heightOf(id), bays = baysOf(id), wind = has(sco, "wind"), sp = s.speed, sum = sp ? sp.sum : null, B = blue(s), O = orange(s), spots = spotsOf(id), e0 = s.spots.engine0, e1 = s.spots.engine1, last = landing(s), stop = stops(s), bayY = (n: number) => L.h + 2 + n * (L.bay.h + 2);
  return <div className="sky-panel-box" style={{ width: 390 * k, height: H * k }}><div className="sky-panel" style={{ width: 390, height: H, transform: `scale(${k})` }} data-hot={hot || undefined} data-choosing={!!lit || undefined}>
    <Img s="panel" className="sky-plate"/>
    {/* 地平仪 */}
    <div className="sky-dial" style={at(L.disc[0], L.disc[1], L.disc[2] * 2)}><div className="sky-horizon" style={{ transform: `rotate(${-s.axis * 17}deg)` }}><Img s="horizon"/></div>
      <svg viewBox="-58 -58 116 116">{[-3, -2, -1, 0, 1, 2, 3].map(a => <g key={a} transform={`rotate(${a * 17})`}>{Math.abs(a) === 3 ? <path d="M-3.4-53.4l6.8 6.8M3.4-53.4l-6.8 6.8" stroke="#ff5a4d" strokeWidth="2.6"/> : <path d={`M0-54v${a ? 7 : 10}`} stroke="#fff" strokeWidth={a ? 2 : 3}/>}</g>)}
        <g className="sky-needle" transform={`rotate(${s.axis * 17})`}><path d="M0-43l5.5 9h-11z" fill="#ffc83d" stroke="#1b2329" strokeWidth="1.2"/></g><path d="M-34 5h20l6 7M34 5H14l-6 7" stroke="#1b2329" strokeWidth="7" fill="none"/><path d="M-34 5h20l6 7M34 5H14l-6 7" stroke="#ffc83d" strokeWidth="4" fill="none"/><circle r="4" cy="5" fill="#ffc83d" stroke="#1b2329" strokeWidth="1.5"/></svg></div>
    <svg className="sky-ink" viewBox={`0 0 390 ${L.h}`} aria-hidden="true">
      {Array.from({ length: 11 }, (_, i) => { const v = i + 2, zone = last ? v <= stop ? "stop" : "two" : v <= B ? "stay" : v <= O ? "one" : "two", [x, y] = pt(i + .5, 87.5); return <g key={v} data-zone={zone} data-on={sum === v || undefined}><path d={wedge(i + .06, i + .94, G.in + 1.5, G.out - 1.5)}/><text x={x} y={y + 4.6}>{v}</text></g>; })}
      {last ? null : <><Mark at={B - 1} c="blue"/><Mark at={O - 1} c="orange"/></>}
      <text className="sky-cap" data-s="0" x="92" y="71">机长</text><text className="sky-cap" data-s="1" x="298" y="71">副机长</text>
    </svg>
    <b className="sky-side-word" style={{ left: 65, top: 128 }}>起落架</b><b className="sky-side-word" style={{ left: 311, top: 128 }}>襟翼</b>{!has(sco, "ice") && <b className="sky-side-word" style={{ left: 73, top: 266 }}>刹车</b>}
    {/* 速度读数 */}
    <div className="sky-lcd" style={at(195, 208, 98, 33)} data-on={sum !== null || undefined}>{glide(sco) ? <small>引擎停了</small> : sum !== null ? <><small>速度</small><b key={sum}>{sum}</b><small>{last ? sp?.ok ? "刹住了" : "" : sp?.go ? `进 ${sp.go}` : "不动"}</small></> : <><span>{e0?.v ?? "–"}</span><i>+</i><span>{e1?.v ?? "–"}</span>{wind && <><i>{windNow(s) < 0 ? "−" : "+"}</i><span>{Math.abs(windNow(s))}</span></>}</>}</div>
    {wind && <Wind s={s}/>}
    {/* 刹车 */}
    {has(sco, "ice") ? <div className="sky-ice" style={{ left: L.ice.x - 6, top: L.ice.y - 6, width: L.ice.w + 12 }}><Img s="ice"/><p>{ICE.map((v, i) => <span key={v} data-on={s.brake > i || undefined}>{v}</span>)}</p></div>
      : <div className="sky-stop" style={{ left: L.brakes.x + 2, top: L.brakes.y - L.brakes.h / 2 + 1.5, width: L.brakes.w - 4, height: L.brakes.h - 3 }}>{[1, 2, 3, 4, 5, 6].map(v => <span key={v} data-on={v <= stop || undefined} data-last={v === stop || undefined}>{v}</span>)}</div>}
    {Object.entries(SW).filter(([n]) => !(has(sco, "ice") && n.startsWith("brake"))).map(([n, p]) => { const i = Number(n.slice(-1)), on = n.startsWith("gear") ? s.gear[i] : n.startsWith("flap") ? s.flaps[i] : s.brake > i; return <span key={n} className="sky-switch-box" style={at(p[0], p[1], 40, 15)} data-on={on || undefined}><Img s="switch0"/><Img s="switch1"/></span>; })}
    {noGear(s) && <p className="sky-jam" style={{ left: 8, top: 116, width: 50, height: 206 }}>起落架卡住了</p>}
    {(L.cups as XY[]).map((p, i) => <span key={i} className="sky-cup" style={at(p[0] + 2, p[1], 33)} data-on={s.coffee > i || undefined}><Img s="coffee"/></span>)}
    <span className="sky-token" style={at(L.rerolls[0], L.rerolls[1], 38)} data-on={s.rerolls > 0 || undefined}><Img s="reroll"/>{s.rerolls > 1 && <b>{s.rerolls}</b>}</span>
    {bays.map((b, n) => <div key={b} className="sky-bay" style={{ top: bayY(n) }}><Img s={"bay-" + b}/>{b === "fuel" && has(sco, "leak") && <span className="sky-leak">漏油</span>}{b === "fuel" ? <div className="sky-tank" style={{ left: 64, width: 312 }} data-low={s.fuel <= 6 || undefined}><i style={{ transform: `scaleX(${Math.max(0, s.fuel) / 20})` }}/><b>{Math.max(0, s.fuel)}</b><small>{has(sco, "leak") ? "两引擎相差几点就多漏几格" : s.used.fuel ? "这一轮放过了" : "这一轮没放就用 6 格"}</small></div>
      : b === "intern" ? s.interns.map((v, i) => <span key={i} className="sky-intern" style={at(L.bay.interns[i], 27, 36, 40)} data-off={!v || undefined}><Img s={"intern" + (v || 0)}/></span>) : null}</div>)}
    {alarmSet(id).map(n => { const a = s.alarms.find(x => x.n === n && x.s !== "down"), p = placeOf(id, "alarm" + n)!, w = ALARMS[n]; return <span key={n} className="sky-alarm" style={at(p.x, p.y, 44, 40)} data-s={a?.s ?? "down"} data-seat={w.seat ?? "x"}><b>{w.name.replace("机长无线电", "机长台")}</b><small>{a?.s === "on" ? `${w.seat === 0 ? "蓝骰" : w.seat === 1 ? "橙骰" : "任意"} ${n}` : a ? "解除了" : "正常"}</small></span>; })}
    {/* 放骰子的位置 */}
    {spots.map(x => { const p = placeOf(id, x.id); if (!p) return null; const put = s.spots[x.id], l = lit?.find(y => y.at === x.id), dead = !x.id.startsWith("alarm") && silenced(s, x.id), aimed = aim?.at === x.id, alarm = x.id.startsWith("alarm"); if (x.id === "fuel" && has(sco, "leak")) return null;
      return <button type="button" key={x.id} className="sky-spot" data-testid={"sky-spot-" + x.id} data-at={x.id} style={at(p.x, p.y, p.w)} data-lit={l && !aimed || undefined} data-aim={aimed || undefined} data-put={!!put || undefined} data-dead={dead || undefined} data-now={now === x.id || undefined} data-seat={x.seat ?? "x"} disabled={!l} aria-label={`${spotName(x.id)}${WANT[x.id] ? `，要 ${WANT[x.id]}` : ""}${put ? `，已放 ${put.v}` : ""}`} onClick={() => choose(x.id)}>
        {put ? put.kind === "token" ? <Img s={"intern" + put.v} className="sky-put"/> : <Die v={put.v} seat={put.seat} black={put.kind === "black"} className="sky-put"/> : aimed ? <Die v={aim!.v} seat={aim!.die.seat} black={aim!.die.black} className="sky-ghost"/> : !alarm && <span data-long={word(x.id).length > 2 && !WANT[x.id] || undefined} data-num={!!WANT[x.id] || undefined}>{word(x.id)}</span>}
        {l && l.cost > 0 && !aimed && <em><Img s="coffee"/>{l.cost > 1 && l.cost}</em>}</button>; })}
  </div></div>;
}
/** 蓝、橙两个标记停在哪两格中间 */
const Mark = ({ at, c }: { at: number; c: "blue" | "orange" }) => { const [x, y] = pt(0, 104), a = (at) / 11 * (G.to - G.from); return <g className="sky-mark" data-c={c} style={{ transform: `rotate(${a}deg)`, transformOrigin: `${G.at[0]}px ${G.at[1]}px` }}><g transform={`translate(${x} ${y}) rotate(${G.from})`}><path d="M-8 0L1-6.5h8.5v13H1z"/></g></g>; };
/** 风盘：二十格围一圈，正上方那格就是现在的风 */
const Wind = ({ s }: { s: State }) => { const flip = sc(s).air === "NZIR" ? -1 : 1, w = windNow(s), turn = s.wind > 10 ? s.wind - 20 : s.wind; return <div className="sky-wind"><svg viewBox="-72 -72 144 144" style={{ transform: `rotate(${-turn * 18}deg)` }}>{WIND.map((v, i) => { const x = v * flip; return <text key={i} transform={`rotate(${i * 18}) translate(0 -62.5)`} data-k={x > 0 ? "up" : x < 0 ? "down" : ""} y="2.8">{x > 0 ? "+" + x : x < 0 ? "−" + -x : 0}</text>; })}</svg><b data-k={w > 0 ? "up" : w < 0 ? "down" : ""}>{w > 0 ? "+" + w : w < 0 ? "−" + -w : "0"}</b></div>; };
