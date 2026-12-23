/** 女王花园牌桌：桌上的扩张板市场、自己的六角花园、仓库和付砖。 */
import React, { useEffect, useMemo, useState } from "react";
import { COLOR_NAMES, FEATURE_JOKERS, GARDEN_CARDS, CARD_ICONS, PAT_NAMES, SLOTS, WHEEL, around, at, defaultPicks, featuresOf, gColor, gPat, gVal, groupsOf, hexBlock, payBlock, payPlans, roundScore, slotBlock, slotCells, spacesOf, stored, takeBlock, takeOffer, type Display, type FeatureKind, type GPay, type GardenAction, type GardenPlayer, type GardenView, type Spoke } from "../../../../packages/shared/src/az/garden.ts";
import { gardenPreview } from "../../../../packages/shared/src/az/preview.ts";
import { Hint, Sheet, range, sum, tally, useBox, type Edition, type MainProps } from "./kit.tsx";
import { Tile, garTile } from "./Tile.tsx";
import { lift } from "./sfx.ts";
import type { Fx } from "./fx.ts";
import type { Art } from "./Mosaic.tsx";
import type { Move, Script } from "./stage.ts";

const INK = ["#1f6b46", "#55298f", "#2ba3df", "#43b52c", "#b07fdc", "#eda21c"], FEAT: Record<FeatureKind, [string, number]> = { fountain: ["喷泉", 1], bench: ["长椅", 2], statue: ["雕像", 3], pavilion: ["亭子", 4] };
const NAME = (h: number) => COLOR_NAMES[gColor(h)] + PAT_NAMES[gPat(h)], clone = <T,>(x: T): T => structuredClone(x);
const take1 = (list: number[], x: number) => { const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); };
const pos = (k: string): [number, number] => { const [q, r] = at(k); return [q + r / 2, r * .866]; };
const paid = (p: GardenPlayer, pay: GPay) => { pay.tiles.forEach(x => take1(p.tiles, x)); pay.exps.forEach(x => take1(p.exps, x)); p.jokers -= pay.jokers; };
const occ = (list: number[], h: number) => list.filter(x => x === h).length;

export const script: Script<GardenView> = (v, e: any, next, me) => {
  if (e.k === "deal") return { view: next, deal: true, wait: 700 };
  if (e.k === "end") return { view: next, wait: 700 };
  const w = clone(v), p = w.players[e.seat], mine = e.seat === me, o = `o${e.seat}`, to = (k: string) => mine ? k : o;
  const turn = () => { if (w.players.every(x => x.passed)) return; do w.turn = (w.turn + 1) % w.ids.length; while (w.players[w.turn].passed); };
  if (e.k === "take") {
    const moves: Move[] = []; let top = false;
    (e.got as [number, number, boolean][]).forEach(([h, loc, up], i) => {
      const d = w.display[loc], from = up ? `d${loc}` : `d${loc}-${h}`; if (up) { p.exps.push(h); d.id = -2; } else { take1(d.tiles, h); p.tiles.push(h); if (loc === 0 && w.top) top = true; }
      moves.push({ tile: garTile(h), from, to: to(up ? `e${h}` : `t${h}-${occ(p.tiles, h) - 1}`), delay: i * 80 });
    });
    if (top) w.top = false; w.display = w.display.filter(d => d.id !== -2); turn();
    return { view: w, moves };
  }
  if (e.k === "flip") { const d = w.display.find((x, i) => !x.up && !x.tiles.length && !(i === 0 && w.top)); if (d) { d.up = true; d.id = e.id; } return { view: w, wait: 220 }; }
  if (e.k === "tile" || e.k === "exp") {
    const h = e.k === "tile" ? e.tile : e.id, from = e.k === "tile" ? `t${h}-0` : `e${h}`, cell = e.k === "tile" ? e.cell : slotCells(e.slot)[e.rot];
    if (e.k === "tile") take1(p.tiles, h); else { take1(p.exps, h); p.plates[e.slot] = { id: h, rot: e.rot, up: true }; }
    paid(p, e.pay); p.cells[cell] = h; turn();
    const fx: Fx[] = mine ? groupsOf(p.cells, w.config.wheel).filter(g => g.cells.length === 6 && g.cells.includes(cell)).map(g => ({ kind: "bloom", keys: g.cells.map(c => "c" + c), from: "c" + cell, colors: g.kind === "color" ? [INK[g.v], "#fff4d8"] : ["#fff4d8", INK[gColor(h)]], text: `六块${g.kind === "color" ? COLOR_NAMES[g.v] : PAT_NAMES[g.v]}砖连成一片` })) : [];
    return { view: w, moves: mine ? [{ tile: garTile(h), from, to: "c" + cell, ms: 540 }] : [], shine: mine ? ["c" + cell] : [], wait: 200, fx };
  }
  if (e.k === "blank") { p.score -= 6; p.plates[e.slot] = { id: -1, rot: 0, up: false }; turn(); return { view: w, gain: [{ at: to("score"), text: "−6", bad: true }], sound: "deal", wait: 300 }; }
  if (e.k === "surround") { p.got.push(e.at); p.jokers += e.num; return { view: w, gain: [{ at: mine ? "f" + e.at : o, text: "百搭 +" + e.num }], sound: "big", wait: 520, ...(mine ? { fx: [{ kind: e.kind === "fountain" ? "ripple" as const : "bloom" as const, keys: around(e.at).map(c => "c" + c), from: "f" + e.at, colors: e.kind === "fountain" ? ["#a8e2ff"] : ["#ffd27a", "#fff1cd", "#9fd48c"], text: `围住${FEAT[e.kind as FeatureKind][0]}，百搭 +${e.num}` }] } : {}) }; }
  if (e.k === "card") { w.cards = w.cards.filter(c => c !== e.card); p.cards.push(e.card); return { view: w, sound: "score", wait: 420, ...(mine ? { toast: `拿到奖励牌：${GARDEN_CARDS[e.card].text}` } : {}) }; }
  if (e.k === "trade") { p.cards = p.cards.filter(c => !e.cards.includes(c)); p.score += e.pts; if (e.joker && stored(p) < 12) p.jokers++; return { view: w, gain: e.pts ? [{ at: to("score"), text: "+" + e.pts }] : [], sound: "score", wait: 250 }; }
  if (e.k === "pass") { p.passed = true; p.score += e.pts; if (e.first) w.nextFirst = e.seat; if (e.num) Object.assign(p, { tiles: next.players[e.seat].tiles, exps: next.players[e.seat].exps }); turn(); return { view: w, wait: 260, ...(e.pts ? { gain: [{ at: to("score"), text: "−" + -e.pts, bad: true }], sound: "bad" as const } : {}) }; }
  if (e.k === "score") { p.score += e.pts; return { view: w, shine: mine ? e.parts.flatMap((x: any) => x.cells.map((c: string) => "c" + c)) : [], gain: [{ at: to("score"), text: "+" + e.pts }], sound: mine ? "big" : "score", wait: 900, ...(mine ? { toast: `第 ${e.round} 轮花园得 ${e.pts} 分` } : {}) }; }
  return null;
};

const Cell = ({ i }: { i: number }) => <i className="az-gc" style={{ backgroundPosition: `${i * 25}% 0` }} />;
const Joker = () => <Tile t={garTile(38)} />;
export const SpokeChip = ({ s }: { s: Spoke }) => <span className="az-spk" aria-label={`${s.kind === "color" ? COLOR_NAMES[s.v] : PAT_NAMES[s.v]}每块 ${s.pts} 分`}>{s.kind === "color" ? <i className="az-hexc" style={{ background: INK[s.v] }} /> : <i className="az-hexp"><Tile t={garTile(s.v)} /></i>}<b>{s.pts}</b></span>;
function Map({ p, w, h, max, pre = "", hot, onCell, ghost, slots, onSlot, attempt }: { p: GardenPlayer; w: number; h: number; max: number; pre?: string; hot?: Set<string>; onCell?: (k: string) => void; ghost?: { cell: string; tile: number }; slots?: number[]; onSlot?: (i: number) => void; attempt?: number }) {
  const spaces = spacesOf(p), feats = featuresOf(p), extra = attempt !== undefined && !p.plates[attempt] ? slotCells(attempt) : [];
  const all = [...spaces, ...feats.map(f => f.k), ...(slots ? range(6).flatMap(slotCells) : [])].map(pos), x0 = Math.min(...all.map(a => a[0])) - .5, x1 = Math.max(...all.map(a => a[0])) + .5, y0 = Math.min(...all.map(a => a[1])) - .58, y1 = Math.max(...all.map(a => a[1])) + .64;
  const u = Math.min(max, w / (x1 - x0), h / (y1 - y0)), put = (k: string): React.CSSProperties => { const [x, y] = pos(k); return { left: (x - x0 - .5) + "em", top: (y - y0 - .5) + "em", zIndex: 10 + at(k)[1] }; };
  return <div className="az-map" style={{ fontSize: u, width: (x1 - x0) * u, height: (y1 - y0) * u }}>
    {slots?.filter(i => !p.plates[i] && i !== attempt).map(i => <button type="button" key={"s" + i} className="az-slot7" style={put(SLOTS[i].join())} onClick={() => onSlot!(i)} aria-label={`接到第 ${i + 1} 个方向`}>{range(7).map(j => { const [x, y] = j ? pos(slotCells(i)[j - 1]).map((a, z) => a - pos(SLOTS[i].join())[z]) : [0, 0]; return <i key={j} style={{ left: x + "em", top: y + "em" }} />; })}<b>＋</b></button>)}
    {feats.map(f => <span key={f.k} className={"az-hx" + (p.got.includes(f.k) ? " got" : "")} data-k={`${pre}f${f.k}`} style={put(f.k)}><Cell i={FEAT[f.kind][1]} /></span>)}
    {attempt !== undefined && !p.plates[attempt] && <span className="az-hx try" style={put(SLOTS[attempt].join())}><Cell i={4} /></span>}
    {[...spaces, ...extra].map(k => { const t = p.cells[k], open = hot?.has(k), El = open ? "button" : "span"; return <El key={k} className={"az-hx" + (open ? " hot" : hot && t === undefined ? " shut" : "") + (extra.includes(k) ? " try" : "")} style={put(k)} data-k={`${pre}c${k}`} {...(open ? { type: "button" as const, onClick: () => onCell!(k), "aria-label": "放在这一格" } : {})}>
      <Cell i={0} />{t !== undefined ? <Tile t={garTile(t)} /> : ghost?.cell === k ? <Tile t={garTile(ghost.tile)} cls="soon" /> : null}</El>; })}</div>;
}
/** 扩张板市场里的一块：没翻面时是托盘加 4 块砖，翻面后是能拿走的扩张板 */
const SPOT = [[], [[0, 0]], [[-.5, 0], [.5, 0]], [[-.5, -.43], [.5, -.43], [0, .43]], [[-.74, -.44], [.26, -.44], [-.26, .42], [.74, .42]]];
function Tray({ d, i, u, state, onPick, can }: { d: Display; i: number; u: number; state: (h: number, i: number) => string; onPick: (h: number, i: number) => void; can: boolean }) {
  if (d.up) return <button type="button" className={"az-tray up7" + state(d.id, i)} style={{ fontSize: u * .82, width: u * 2.8, height: u * 2.4 }} disabled={!can} onClick={() => onPick(d.id, i)} data-k={"d" + i} aria-label={`扩张板：${NAME(d.id)}`}><span className="az-flower">{range(7).map(j => { const [x, y] = j ? pos(slotCells(0)[j - 1]).map((a, z) => a - pos(SLOTS[0].join())[z]) : [0, 0]; return <span key={j} className="az-hx" style={{ left: x - .5 + "em", top: y - .5 + "em", zIndex: Math.round(y * 2) + 3 }}>{j === 5 ? <Tile t={garTile(d.id)} /> : <Cell i={j ? 0 : 4} />}</span>; })}</span></button>;
  return <div className="az-tray" style={{ fontSize: u, width: u * 2.8, height: u * 2.4 }}>{d.tiles.map((h, j) => <button type="button" key={h + "-" + occ(d.tiles.slice(0, j), h)} className={"az-pick" + state(h, i)} disabled={!can} style={{ left: `calc(50% + ${SPOT[Math.min(4, d.tiles.length)][j % 4][0]}em)`, top: `calc(48% + ${SPOT[Math.min(4, d.tiles.length)][j % 4][1]}em)`, "--j": j } as React.CSSProperties} onClick={() => onPick(h, i)} aria-label={NAME(h)}><Tile t={garTile(h)} k={`d${i}-${h}`} /></button>)}</div>;
}
const Store = ({ p, size, pre = "", sel, marks, onPick, off }: { p: GardenPlayer; size: number; pre?: string; sel?: { h: number; exp: boolean } | null; marks?: { tiles: number[]; exps: number[] }; onPick?: (h: number, exp: boolean) => void; off?: boolean }) => {
  const tiles = [...p.tiles].sort((a, b) => a - b), seen: Record<number, number> = {}, used: Record<number, number> = {};
  const item = (h: number, exp: boolean, key: string) => { const m = marks && (exp ? marks.exps.includes(h) : (used[h] = (used[h] ?? 0) + 1) <= occ(marks.tiles, h)); return <button type="button" key={key} data-k={pre + key} disabled={off || !onPick} className={"az-sti" + (exp ? " exp" : "") + (sel && sel.h === h && sel.exp === exp && key.endsWith(exp ? String(h) : "-0") ? " up" : "") + (m ? " mark" : "")} onClick={() => onPick!(h, exp)} aria-label={`${exp ? "扩张板" : ""}${NAME(h)}，价值 ${gVal(h)}`}><Tile t={garTile(h)} /><b>{gVal(h)}</b></button>; };
  return <div className="az-store" style={{ fontSize: size }}><span className="az-jn" data-k={pre + "jok"} aria-label={`百搭 ${p.jokers} 块`}><Joker /><b>{p.jokers}</b></span>{tiles.map(h => { const i = seen[h] = (seen[h] ?? -1) + 1; return item(h, false, `t${h}-${i}`); })}{p.exps.map(h => item(h, true, `e${h}`))}{!tiles.length && !p.exps.length && <small>仓库空着，先从桌上拿砖</small>}</div>;
};
const Aside = ({ v, seat }: { v: GardenView; seat: number }) => { const p = v.players[seat]; return <span className="az-aside store">{p.jokers > 0 && <i><Joker /><b>{p.jokers}</b></i>}{[...p.tiles].sort((a, b) => a - b).map((h, i) => <i key={i}><Tile t={garTile(h)} /></i>)}{p.exps.map(h => <i key={"e" + h} className="exp"><Tile t={garTile(h)} /></i>)}</span>; };
function Mini({ v, seat }: { v: GardenView; seat: number }) {
  const p = v.players[seat], sp = spacesOf(p), pt = (k: string) => { const [x, y] = pos(k); return range(6).map(i => { const a = (60 * i - 90) * Math.PI / 180; return `${(x + Math.cos(a) * .56).toFixed(2)},${(y + Math.sin(a) * .56).toFixed(2)}`; }).join(" "); }, xs = [...sp, ...featuresOf(p).map(f => f.k)].map(pos), a = Math.min(...xs.map(x => x[0])) - .7, b = Math.max(...xs.map(x => x[0])) + .7, c = Math.min(...xs.map(x => x[1])) - .7, d = Math.max(...xs.map(x => x[1])) + .7;
  return <svg className="az-mini-star az-mini-g" viewBox={`${a} ${c} ${b - a} ${d - c}`} aria-hidden="true">{sp.map(k => <polygon key={k} points={pt(k)} fill={p.cells[k] === undefined ? "#dfe3bf" : INK[gColor(p.cells[k])]} />)}{featuresOf(p).map(f => <polygon key={f.k} points={pt(f.k)} fill={p.got.includes(f.k) ? "#f2c56b" : "#e9dcc044"} />)}</svg>;
}
function Board({ v, seat, size }: { v: GardenView; seat: number; size: number }) { const p = v.players[seat]; return <div className="az-me az-gar-me still" style={{ width: size }}><div className="az-pav-head"><b>{p.score}</b><small>分</small><Wheel v={v} /></div><Map p={p} w={size - 20} h={size} max={50} pre="b" /><Store p={p} size={30} pre="b" /></div>; }
const Wheel = ({ v }: { v: GardenView }) => <span className="az-whl"><small>本轮</small>{WHEEL[v.config.wheel][v.round - 1].map((s, i) => <SpokeChip key={i} s={s} />)}</span>;

function Info({ v, seat }: { v: GardenView; seat: number }) {
  const p = v.players[seat], g = groupsOf(p.cells, v.config.wheel), alt = v.config.wheel === "alt";
  return <div className="az-bonus"><h3>四轮分别给谁加分（每块）</h3><div className="az-rounds">{WHEEL[v.config.wheel].map((r, i) => <div key={i} className={i + 1 === v.round ? "now" : i + 1 < v.round ? "past" : ""}><b>第{i + 1}轮</b>{r.map((s, j) => <SpokeChip key={j} s={s} />)}</div>)}</div><p>每座亭子每轮再加 1 分。你这一轮现在能得 {roundScore(p, WHEEL[v.config.wheel][v.round - 1]).total} 分。</p>
    <h3>围满六面，拿百搭</h3><div className="az-chips">{(Object.keys(FEAT) as FeatureKind[]).map(k => <span key={k}>{FEAT[k][0]} <b>{FEATURE_JOKERS[k]}</b></span>)}</div>
    <h3>终局连片</h3><p>同色或同图案连成 3 块以上，每块得它的价值（树 1、鸟 2、蝴蝶 3、花 4、枝叶 5、铃花 6）。{alt ? "连成 4、5、6 块再加 3、5、7 分。" : "六块全齐再加 6 分。"}没用掉的砖按价值扣分，百搭每块 1 分。</p>
    <div className="az-chips">{g.length ? g.map((x, i) => <span key={i} className="ok">{x.kind === "color" ? COLOR_NAMES[x.v] : PAT_NAMES[x.v]} {x.cells.length} 块 <b>{x.pts + x.bonus}</b></span>) : <span>你还没有连成 3 块的</span>}</div></div>;
}
function Cards({ v, seat, names, can, trade }: { v: GardenView; seat: number; names: string[]; can: boolean; trade: (c: number[]) => void }) {
  const p = v.players[seat], [on, set] = useState<number[]>([]), same = on.length === 2 && GARDEN_CARDS[on[0]].icon === GARDEN_CARDS[on[1]].icon;
  return <div className="az-bonus"><h3>你的奖励牌</h3>{p.cards.length ? <><div className="az-chips">{p.cards.map(c => <button type="button" key={c} className={"az-card" + (on.includes(c) ? " on" : "")} aria-pressed={on.includes(c)} onClick={() => set(on.includes(c) ? on.filter(x => x !== c) : [...on, c].slice(-2))}>{CARD_ICONS[GARDEN_CARDS[c].icon]}<small>{GARDEN_CARDS[c].text}</small></button>)}</div>
    <p>兑 1 张得 1 分；兑 2 张得 1 块百搭，两张图标相同再加 3 分。不占回合。</p><button type="button" className="az-btn sm main" disabled={!can || !on.length} onClick={() => trade(on)}>{!can ? "轮到你时能兑" : !on.length ? "先选牌" : on.length === 1 ? "兑换 1 分" : same ? "兑换百搭和 3 分" : "兑换百搭"}</button></> : <p>还没有。先达成下面条件的人拿走那张牌。</p>}
    <h3>还没被拿走的</h3><ul>{v.cards.map(c => <li key={c}>{GARDEN_CARDS[c].text}</li>)}</ul>{v.players.some((x, i) => i !== seat && x.cards.length) && <p>{v.players.map((x, i) => i !== seat && x.cards.length ? `${names[i]} ${x.cards.length} 张　` : "").join("")}</p>}</div>;
}

type Hold = { h: number; exp: boolean };
function Main({ v, seat, names, can, play, idle, dealing, say }: MainProps<GardenView>) {
  const [ref, box] = useBox<HTMLDivElement>(), [area, field] = useBox<HTMLDivElement>(), [plot, land] = useBox<HTMLDivElement>(), p = v.players[seat];
  const [pick, setPick] = useState<{ h: number; at: Record<number, number> } | null>(null), [hold, setHold] = useState<Hold | null>(null), [cell, setCell] = useState<string | null>(null), [slot, setSlot] = useState<{ i: number; rot: number } | null>(null), [own, setOwn] = useState<{ tiles: number[]; exps: number[] } | null>(null), [mode, setMode] = useState<"" | "blank" | "pass">(""), [sheet, setSheet] = useState<"" | "info" | "cards">("");
  const clear = () => { setPick(null); setHold(null); setCell(null); setSlot(null); setOwn(null); setMode(""); }; useEffect(clear, [v.stage, can]);
  const act = (a: GardenAction) => { play(a); clear(); };
  const offer = (by: "color" | "pat") => { if (!pick) return null; const val = by === "color" ? gColor(pick.h) : gPat(pick.h), o = takeOffer(v.display as Display[], by, val), picks = defaultPicks(v.display as Display[], o); for (const h of Object.keys(o).map(Number)) if (o[h].includes(pick.at[h])) picks[h] = pick.at[h]; return { val, by, picks, hs: Object.keys(o).map(Number), why: takeBlock(p, v.display as Display[], o, picks) }; };
  const oc = offer("color"), op = offer("pat"), glow = (h: number, i: number) => !pick ? "" : oc?.picks[h] === i || op?.picks[h] === i ? " up" : " dim";
  const plans = useMemo(() => hold ? payPlans(p, hold.h, hold.exp) : [], [hold, v]);
  const hot = useMemo(() => hold && !hold.exp && plans.length ? new Set(spacesOf(p).filter(k => p.cells[k] === undefined && !hexBlock(p.cells, k, hold.h))) : undefined, [hold, plans, v]);
  const rots = (i: number) => hold ? range(6).filter(r => !slotBlock(p, hold.h, i, r)) : [], slots = hold?.exp && plans.length ? range(6).filter(i => !p.plates[i] && rots(i).length) : mode === "blank" ? range(6).filter(i => !p.plates[i]) : undefined;
  const turnPlate = (i: number, from = -1) => { const r = rots(i); setSlot({ i, rot: r.find(x => x > from) ?? r[0] }); };
  const placed = hold && (hold.exp ? slot : cell), send = (pay: GPay) => act(hold!.exp ? { t: "exp", id: hold!.h, slot: slot!.i, rot: slot!.rot, pay } : { t: "tile", tile: hold!.h, cell: cell!, pay });
  const store = (h: number, exp: boolean) => {
    lift();
    if (mode === "pass" || own) { const cur = own ?? { tiles: [], exps: [] }, key = exp ? "exps" : "tiles", have = exp ? p.exps : p.tiles, n = occ(cur[key], h), room = occ(have, h) - (own && hold && hold.h === h && hold.exp === exp ? 1 : 0), list = [...cur[key]]; if (n < room) list.push(h); else range(n).forEach(() => take1(list, h)); return setOwn({ ...cur, [key]: list }); }
    setPick(null); setMode(""); setCell(null); setSlot(null); if (hold?.h === h && hold.exp === exp) return setHold(null);
    setHold({ h, exp }); const free = payPlans(p, h, exp).length; if (!free) say(`放${NAME(h)}要交 ${gVal(h)} 块同色或同图案的砖，还不够`);
  };
  const side = box.w > box.h * 1.12, big = Math.min(box.w, box.h) > 600, bw = side ? Math.min(box.w * .55, 900) : box.w, cnt = p.tiles.length + p.exps.length, ss = Math.min(big ? 56 : side ? 42 : 35, Math.max(27, (bw - 70) / Math.max(1, cnt) - 4)), full = p.plates.filter(Boolean).length > 1;
  const yard = side ? box.h - 160 : box.h * (full ? .47 : .40) + 53, n = v.display.length || 1;
  let u = big ? 104 : side ? 74 : 60; for (; u > 20; u -= .5) { const cols = Math.min(n, Math.floor((field.w + 8) / (u * 2.8 + 8))); if (cols && Math.ceil(n / cols) * (u * 2.4 + 12) <= field.h) break; }
  const ownPay: GPay | null = own && hold ? { ...own, jokers: Math.max(0, gVal(hold.h) - 1 - own.tiles.length - own.exps.length) } : null, ownWhy = ownPay ? payBlock(hold!.h, ownPay) ?? (ownPay.jokers > p.jokers ? `还差 ${ownPay.jokers - p.jokers} 块` : null) : null;
  const small = (hs: number[], jk = 0) => <span className="az-pays">{hs.map((h, i) => <Tile key={i} t={garTile(h)} />)}{range(jk).map(i => <Joker key={"j" + i} />)}</span>;
  let hint: React.ReactNode = p.passed && v.phase === "playing" ? "你停手了，" + (idle || "等别人") : idle, tone: "warn" | "go" | undefined = can ? "go" : undefined;
  if (pick && oc && op) hint = <span className="az-pay">{[oc, op].map(o => <button type="button" key={o.by} className="az-btn sm main" aria-label={`拿${o.by === "color" ? COLOR_NAMES[o.val] : PAT_NAMES[o.val]}，${o.hs.length} 块`} onClick={() => o.why ? say(o.why) : act({ t: "take", by: o.by, v: o.val, picks: o.picks })}>{o.by === "color" ? "同色" : "同图案"}{small(o.hs)}</button>)}</span>;
  else if (mode === "pass") { const lose = sum([...(own?.tiles ?? []), ...(own?.exps ?? [])].map(gVal)) + (v.nextFirst === null ? 1 : 0); tone = "warn"; hint = <><span>这一轮不再行动{v.nextFirst === null ? "，下轮先手" : ""}{lose ? `，扣 ${lose} 分` : ""}</span><button type="button" className="az-btn sm main" onClick={() => act({ t: "pass", ...(own ?? {}) })}>停手</button><button type="button" className="az-btn sm" onClick={clear}>再想想</button></>; }
  else if (mode === "blank") hint = "花 6 分接一块空地，点一个方向";
  else if (own && hold) hint = <><span>{ownWhy ?? `点仓库选要交的砖${ownPay!.jokers ? `，百搭补 ${ownPay!.jokers}` : ""}`}</span><button type="button" className="az-btn sm main" disabled={!!ownWhy} onClick={() => send(ownPay!)}>放下</button><button type="button" className="az-btn sm" onClick={() => setOwn(null)}>返回</button></>;
  else if (placed) { const x = gardenPreview(p, hold!.exp ? slotCells(slot!.i)[slot!.rot] : cell!, hold!.h, v.config.wheel, WHEEL[v.config.wheel][v.round - 1], hold!.exp ? { slot: slot!.i, at: { id: hold!.h, rot: slot!.rot, up: true } } : undefined);
    hint = <span className={"az-pay" + (plans.length + (cnt > 1 ? 1 : 0) + (hold!.exp ? 1 : 0) > 3 ? " many" : "")}>{x.round + x.end > 0 && <span className="az-worth">{x.round > 0 && <i>本轮 +{x.round}</i>}{x.end > 0 && <i>终局 +{x.end}</i>}</span>}{hold!.exp && rots(slot!.i).length > 1 && <button type="button" className="az-btn sm" onClick={() => turnPlate(slot!.i, slot!.rot)}>转一下</button>}{plans.map((x, i) => <button type="button" key={i} className={"az-btn sm" + (i ? "" : " main")} onClick={() => send(x)}>{gVal(hold!.h) === 1 ? "放下" : <>交{small([...x.tiles, ...x.exps], x.jokers)}</>}</button>)}{gVal(hold!.h) > 1 && cnt > 1 && <button type="button" className="az-btn sm" onClick={() => setOwn({ tiles: [], exps: [] })}>自己选</button>}</span>; }
  else if (hold) hint = !plans.length ? `要交 ${gVal(hold.h)} 块（含它自己），还不够` : hold.exp ? (slots!.length ? "扩张板接到哪个方向？" : "哪个方向都接不上") : hot?.size ? "放到哪一格？" : "没有能放的格子";
  else if (can) hint = <><span>轮到你：拿砖或放砖</span><button type="button" className="az-btn sm" onClick={() => { clear(); setMode("pass"); }}>停手</button></>;
  const ghost = hold && cell ? { cell, tile: hold.h } : hold && slot ? { cell: slotCells(slot.i)[slot.rot], tile: hold.h } : undefined;
  return <div className={"az-main az-gar" + (side ? " side" : "")} ref={ref} onClick={e => { if (!(e.target as HTMLElement).closest("button,.az-hint,.az-sheet-bg")) clear(); }}>
    <div className="az-field" ref={area}>{field.w > 0 && <div className={"az-trays" + (dealing ? " deal" : "")}>{!v.display.length && <p className="az-none">桌上的砖都拿完了，还能接着放砖</p>}{v.display.map((d, i) => <Tray key={i + "-" + (d.up ? d.id : v.round + "-" + v.stackLeft * (i ? 0 : 1))} d={d as Display} i={i} u={u} can={can} state={glow} onPick={(h, at) => { lift(); setHold(null); setCell(null); setSlot(null); setOwn(null); setMode(""); setPick({ h, at: { ...(pick?.at ?? {}), [h]: at } }); }} />)}</div>}</div>
    <div className="az-low"><Hint tone={tone}>{hint}</Hint><div className={"az-me az-gar-me" + (can ? " live" : "")} style={{ width: side ? bw : "100%" }}>
      <div className="az-pav-head"><div data-k="score"><b>{p.score}</b><small>分</small></div><Wheel v={v} /><span className="az-gbtn">{can && p.score >= 6 && v.supplyLeft > 0 && p.plates.some(x => !x) && <button type="button" className="az-info" aria-pressed={mode === "blank"} onClick={() => { const on = mode === "blank"; clear(); setMode(on ? "" : "blank"); }}>买空地</button>}{v.config.cards && <button type="button" className="az-info" onClick={() => setSheet("cards")}>奖励牌{p.cards.length ? ` ${p.cards.length}` : ""}</button>}<button type="button" className="az-info" onClick={() => setSheet("info")}>计分</button></span></div>
      {/* 花园和仓库合占一块固定高度：仓库多一排砖、选中扩张板时只有花园自己缩放，桌子和板都不动 */}
      <div className="az-yard" style={{ height: box.h ? yard : undefined }}><div className="az-mapw" ref={plot}><Map p={p} w={bw - 20} h={land.h - 4} max={big ? 112 : side ? 78 : 58} hot={hot} onCell={k => { setCell(k); setOwn(null); }} ghost={ghost} slots={slots} attempt={slot?.i} onSlot={i => mode === "blank" ? act({ t: "blank", slot: i }) : turnPlate(i)} /></div>
      <Store p={p} size={ss} sel={hold} marks={own ?? undefined} onPick={store} off={!can} /></div></div></div>
    {sheet === "info" && <Sheet title="计分" onClose={() => setSheet("")}><Info v={v} seat={seat} /></Sheet>}{sheet === "cards" && <Sheet title="奖励牌" onClose={() => setSheet("")}><Cards v={v} seat={seat} names={names} can={can} trade={c => { setSheet(""); act({ t: "trade", cards: c }); }} /></Sheet>}</div>;
}
function art(v: GardenView, seat: number): Art {
  const p = v.players[seat], sp = spacesOf(p), f = featuresOf(p), all = [...sp, ...f.map(x => x.k)].map(pos), x0 = Math.min(...all.map(a => a[0])) - .62, y0 = Math.min(...all.map(a => a[1])) - .7, at2 = (k: string) => { const [x, y] = pos(k); return { x: x - x0, y: y - y0 }; };
  return { w: Math.max(...all.map(a => a[0])) + .62 - x0, h: Math.max(...all.map(a => a[1])) + .74 - y0, tone: "#a8b886", beds: [...sp.map(k => ({ ...at2(k), img: "gce" as const, i: 0 })), ...f.map(x => ({ ...at2(x.k), img: "gce" as const, i: FEAT[x.kind][1] }))].sort((a, b) => a.y - b.y),
    tiles: sp.flatMap(k => p.cells[k] === undefined ? [] : [{ t: garTile(p.cells[k]), ...at2(k) }]) };
}
export const Garden: Edition<GardenView> = {
  did: (e: any) => e.k === "take" ? { ts: tally(e.got.map((x: number[]) => x[0]), garTile) } : e.k === "tile" ? { ts: [[garTile(e.tile), 1]], text: "放" } : e.k === "exp" ? { ts: [[garTile(e.id), 1]], text: "扩张" } : e.k === "blank" ? { text: "接空地" } : e.k === "pass" ? { text: "停手" } : null,
  Main, Mini, Aside, Board, art, script, material: "hex",
  note: (v, i) => { const p = v.players[i]; return p.passed ? "已停手" : `仓库 ${stored(p)}`; },
  log: (e: any, name) => {
    const w = name(e.seat);
    switch (e.k) {
      case "deal": return `第 ${e.round} 轮，${name(e.first)}先手`;
      case "take": return `${w}拿了 ${e.got.length} 块${e.by === "color" ? COLOR_NAMES[e.v] + "色" : PAT_NAMES[e.v] + "图案"}`;
      case "tile": return `${w}放了一块${NAME(e.tile)}`;
      case "exp": return `${w}接上一块扩张板（${NAME(e.id)}）`;
      case "blank": return `${w}花 6 分接了一块空地`;
      case "surround": return `${w}围住${FEAT[e.kind as FeatureKind][0]}，拿 ${e.num} 块百搭`;
      case "card": return `${w}拿到奖励牌：${GARDEN_CARDS[e.card].text}`;
      case "trade": return `${w}兑换奖励牌${e.pts ? `，得 ${e.pts} 分` : ""}${e.joker ? "，拿 1 块百搭" : ""}`;
      case "pass": return `${w}停手${e.pts ? `，扣 ${-e.pts} 分` : ""}`;
      case "score": return `${w}第 ${e.round} 轮花园得 ${e.pts} 分`;
      default: return null;
    }
  },
  intro: ["轮到你时，拿砖或者放砖。拿砖：选一种颜色或一种图案，桌上每款拿一块。", "放砖要付价值那么多块（含它自己）：同色的，或同图案的。砖上的数字就是价值，百搭能顶任何一块。", "相邻的砖要同色或同图案。把喷泉、长椅、雕像、亭子围满六面能拿百搭；同色、同图案连成 3 块以上，终局得大分。"],
};
