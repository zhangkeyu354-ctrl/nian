/** 彩绘玻璃牌桌：八条花窗、玻璃匠和宫殿窗 */
import React, { useEffect, useState } from "react";
import { ANY, BROKEN, ORNAMENT, WINDOW_POINTS, canBack, patternOf, sinFinal, slotsFor, stripChoices, type SinAction, type SinPlayer, type SinView } from "../../../../packages/shared/src/az/sintra.ts";
import { sinPreview } from "../../../../packages/shared/src/az/preview.ts";
import { Hint, Pools, Sheet, range, sourceKeys, sum, useBox, useDrag, type Edition, type MainProps, type PoolSel } from "./kit.tsx";
import { Tile, sinTile } from "./Tile.tsx";
import type { Fx } from "./fx.ts";
import type { Art } from "./Mosaic.tsx";
import type { Move, Script } from "./stage.ts";

const NAME = ["橙", "粉", "蓝", "黄", "白"], LIGHT = ["#ff9a2e", "#ff4f9e", "#36b4f2", "#ffe04a", "#f2fbff"];
const clone = <T,>(x: T): T => structuredClone(x), cnt = (a: number[], c: number) => a.filter(t => t === c).length;

export const script: Script<SinView> = (v, e: any, next, me) => {
  if (e.k === "deal") return { view: next, deal: true, wait: 900, toast: `这一轮${NAME[e.bonus]}玻璃每块多 1 分` };
  if (e.k === "end") return { view: next, wait: 700 };
  const w = clone(v), p = w.players[e.seat], mine = e.seat === me, o = `o${e.seat}`, to = (k: string) => mine ? k : o;
  if (e.k === "take") {
    const src = sourceKeys(e.from < 0 ? w.center : w.factories[e.from], e.from), moves: Move[] = [];
    range(e.num).forEach(i => { const slot = e.slots[i]; moves.push({ tile: sinTile(e.color), from: src(e.color), to: to(slot === undefined ? "broken" : `g${e.col}-${slot}`), delay: i * 65 + (slot === undefined ? 130 : 0) }); });
    (e.rest as number[]).forEach((c, i) => moves.push({ tile: sinTile(c), from: src(c), to: "m" + c, delay: 110 + i * 40, quiet: i > 1 }));
    if (e.from < 0) w.center = w.center.filter(t => t !== e.color); else { w.factories[e.from] = []; w.center.push(...e.rest); }
    if (e.first) { w.centerFirst = false; w.nextFirst = e.seat; moves.push({ tile: sinTile(-1), from: "m-1", to: to("score"), delay: 60 }); }
    if (e.col >= 0) { p.glazier = e.col; for (const i of e.slots) p.windows[e.col].fill[i] = e.color; }
    w.turn = (w.turn + 1) % w.ids.length;
    return { view: w, moves };
  }
  if (e.k === "broken") { p.broken = e.at; return { view: w, gain: [{ at: to("broken"), text: `碎 ${e.num}`, bad: true }], sound: "bad", wait: 260 }; }
  if (e.k === "crash") { p.score += e.pts; p.broken = 0; p.lost += 18; return { view: w, gain: [{ at: to("score"), text: "−" + -e.pts, bad: true }], sound: "bad", wait: 600, toast: mine ? "碎满 9 块，扣 18 分，重新数起" : undefined }; }
  if (e.k === "back") { p.glazier = e.to; return { view: w, wait: 420, sound: "tap" }; }
  if (e.k === "window") {
    const win = p.windows[e.col], from = Math.max(0, win.fill.lastIndexOf(e.color)); win.panes.push(e.color);
    const fx: Fx[] = mine ? [{ kind: "shaft", keys: range(5).map(i => `g${e.col}-${i}`), colors: win.fill.map(t => LIGHT[t ?? e.color]), tiles: win.fill.map(t => sinTile(t ?? e.color)), text: e.bonus ? `花窗装满 +${e.pts}，${NAME[w.bonus[w.round - 1]]}玻璃 +${e.bonus}` : `花窗装满 +${e.pts}` }] : [];
    win.fill = Array(5).fill(null); if (e.second) win.strip = null; else win.side = 1 - win.side; p.score += e.pts + e.bonus; w.keep = null;
    const pane = `p${e.col}-${win.panes.length - 1}`;
    return { view: w, moves: mine ? [{ tile: sinTile(e.color), from: `g${e.col}-${from}`, to: pane, ms: 560 }] : [], shine: (e.lit as number[]).flatMap(c => p.windows[c].panes.map((_, i) => `p${c}-${i}`)), gain: [{ at: to(pane), text: `+${e.pts + e.bonus}` }], sound: "big", wait: 520, fx };
  }
  return null;
};
function Columns({ v, p, pre = "", choice, color = 0, n = 0, over, put }: { v: SinView; p: SinPlayer; pre?: string; choice?: number[] | null; color?: number; n?: number; over?: string | null; put?: (c: number) => void }) {
  return <div className="az-win">
    <div className="az-glazier" style={{ transform: `translateX(calc(var(--c) * ${p.glazier} + ${p.glazier * 3}px))` }} aria-label={`玻璃匠在第 ${p.glazier + 1} 扇窗`}><svg viewBox="0 0 40 34" aria-hidden="true"><path d="M20 2c4 0 7 3 7 7 0 3-1 5-3 6 6 2 9 7 9 17H7C7 22 10 17 16 15c-2-1-3-3-3-6 0-4 3-7 7-7Z" /><path className="hat" d="M10 8c1-5 5-8 10-8s9 3 10 8c-6-2-14-2-20 0Z" /></svg></div>
    {range(8).map(c => { const w = p.windows[c], pat = patternOf(p, c), can = choice?.includes(c), slots = can ? slotsFor(p, c, color).slice(0, n) : [], more = n - slots.length, full = can && w.fill.filter(t => t !== null).length + slots.length === 5, pts = can ? sinPreview(p, c, v.bonus[Math.min(5, v.round - 1)], slots.map(() => color)) : 0;
      return <button type="button" key={c} disabled={!can} className={"az-col" + (can ? " can" : choice ? " no" : c < p.glazier ? " past" : "") + (over === "line" + c ? " over" : "")} {...(can ? { onClick: () => put!(c), "data-drop": "line" + c, "aria-label": `放到第 ${c + 1} 条花窗` } : {})}>
        <span className="az-strip" key={`${w.strip}-${w.side}`}>{range(5).map(i => { const t = w.fill[i]; return <span key={i} className={"az-g" + (pat ? pat[i] === ANY ? " any" : " g" + pat[i] : " none")} data-k={`${pre}g${c}-${i}`}>{t !== null ? <Tile t={sinTile(t)} /> : slots.includes(i) ? <Tile t={sinTile(color)} cls="soon" /> : null}</span>; })}{can && <em className={"az-tag" + (more ? " bad" : full ? " full" : "")}>{more ? `碎${more}` : full ? "装满" : `差${5 - w.fill.filter(t => t !== null).length - slots.length}`}</em>}</span>
        <span className="az-arch">{[0, 1].map(i => <i key={i} data-k={`${pre}p${c}-${i}`}>{w.panes[i] !== undefined && <Tile t={sinTile(w.panes[i])} />}</i>)}</span><b className={can ? "gain" + (full ? " full" : "") : w.panes.length ? "lit" : ""}>{can ? "+" + pts : WINDOW_POINTS[c]}</b></button>; })}</div>;
}
const Head = ({ v, p, children }: { v: SinView; p: SinPlayer; children?: React.ReactNode }) => <div className="az-pav-head"><div data-k={children ? "score" : undefined}><b>{p.score}</b><small>分</small></div>
  <span className="az-brk" data-k={children ? "broken" : undefined} aria-label={`碎了 ${p.broken} 块玻璃`}><small>碎玻璃</small><span>{range(9).map(i => <i key={i} className={i < p.broken ? "on" : ""} />)}</span><em>{BROKEN[p.broken] ? `终局 −${BROKEN[p.broken]}` : "没有碎"}</em></span>
  <span className="az-bon"><Tile t={sinTile(v.bonus[Math.min(5, v.round - 1)])} /><small>每块 +1</small></span>{children}</div>;
function Mini({ v, seat }: { v: SinView; seat: number }) { const p = v.players[seat]; return <span className="az-mini-sin" data-k={`o${seat}-m`}>{p.windows.map((w, c) => <i key={c} className={c === p.glazier ? "at" : ""}><s>{range(5).map(i => { const t = w.fill[i]; return <u key={i} className={t === null ? "" : "g" + t} />; })}</s><s>{[0, 1].map(i => <u key={i} className={w.panes[i] === undefined ? "" : "g" + w.panes[i]} />)}</s></i>)}</span>; }
function Board({ v, seat, size }: { v: SinView; seat: number; size: number }) { const p = v.players[seat]; return <div className="az-me az-sin-me still" style={{ "--c": Math.min(52, (size - 40) / 8) + "px" } as React.CSSProperties}><Head v={v} p={p} /><Columns v={v} p={p} pre="b" /></div>; }
function Info({ v, names }: { v: SinView; names: string[] }) {
  return <div className="az-bonus"><h3>每轮的加分颜色</h3><div className="az-order">{v.bonus.map((c, i) => <span key={i} className={i + 1 === v.round ? "now" : i + 1 < v.round ? "past" : ""}><Tile t={sinTile(c)} /><b>第{i + 1}轮</b></span>)}</div>
    <h3>装满一条花窗</h3><p>得这扇窗下面的分，再加右边每一扇已经有玻璃的窗的分。</p>
    <h3>碎玻璃（碎满 9 块扣 18 分并重新数）</h3><div className="az-chips">{range(8).map(i => <span key={i}>{i + 1} 块 <b>−{BROKEN[i + 1]}</b></span>)}</div>
    <h3>终局</h3><p>{v.config.side === "A" ? `相邻两扇窗合成一处装饰，4 个窗格填了 2、3、4 格，分别得 ${ORNAMENT.slice(2).join("、")} 分。` : "两格都填满的窗有几扇，乘以窗格里最多的那种颜色有几块。"}条上没装满的玻璃，每 3 块 1 分。</p>
    <div className="az-tabl">{v.players.map((p, i) => <div key={i}><span><b>{names[i]}</b><small>{sinFinal(v.config.side, p).parts.map(x => `${x.label} ${x.pts}`).join("，")}</small></span></div>)}</div></div>;
}
function Main({ v, seat, names, can, play, idle, dealing }: MainProps<SinView>) {
  const [ref, box] = useBox<HTMLDivElement>(), [area, field] = useBox<HTMLDivElement>(), p = v.players[seat];
  const [sel, setSel] = useState<PoolSel | null>(null), [ask, setAsk] = useState<number | null>(null), [back, setBack] = useState(false), [info, setInfo] = useState(false);
  const clear = () => { setSel(null); setAsk(null); setBack(false); }; useEffect(clear, [v.stage, can]);
  const act = (a: SinAction) => { play(a); clear(); }, taking = can && !v.keep, poolOf = (f: number) => f < 0 ? v.center : v.factories[f];
  const n = sel ? cnt(poolOf(sel.from), sel.color) : 0, choice = sel ? stripChoices(p, sel.color) : null, first = !!sel && sel.from < 0 && v.centerFirst, brk = (k: number) => sum(range(k).map(i => BROKEN[Math.min(9, p.broken + i + 1)] - BROKEN[Math.min(9, p.broken + i)]));
  const put = (col: number, sure = false) => { if (!sel) return; const lost = n - (col < 0 ? 0 : slotsFor(p, col, sel.color).length); if (!sure && lost >= 2) return setAsk(col); act({ t: "take", ...sel, col }); };
  const { grab, over } = useDrag(k => { if (k?.startsWith("line")) put(+k.slice(4)); });
  const side = box.w > box.h * 1.12, c = Math.max(26, Math.min(side ? 88 : box.w > 700 ? 76 : 46, ((side ? Math.min(box.w * .54, 800) : box.w) - 38) / 8, side ? (box.h - 132) / 6.75 : (box.h * .54 - 116) / 6.75)), big = Math.min(box.w, box.h) > 600, m = Math.min(big ? 78 : side ? 64 : 50, field.w * .128, field.h * .15);
  let hint: React.ReactNode = idle, tone: "warn" | "go" | undefined = can ? "go" : undefined;
  if (ask !== null) { const lost = n - (ask < 0 ? 0 : slotsFor(p, ask, sel!.color).length) + (first ? 1 : 0); tone = "warn"; hint = <><span>会碎 {lost} 块，终局多扣 {brk(lost)} 分</span><button type="button" className="az-btn sm main" onClick={() => put(ask, true)}>就这样放</button><button type="button" className="az-btn sm" onClick={() => setAsk(null)}>换一条</button></>; }
  else if (can && v.keep) hint = <><span>哪块留在宫殿窗上？</span>{v.keep.colors.map(t => <button type="button" key={t} className="az-stk" aria-label={`留${NAME[t]}玻璃`} onClick={() => act({ t: "keep", color: t })}><Tile t={sinTile(t)} /></button>)}</>;
  else if (sel && !choice!.length) { tone = "warn"; hint = <><span>没有花窗能放，{n} 块全碎</span><button type="button" className="az-btn sm main" onClick={() => put(-1, true)}>拿走</button></>; }
  else if (sel) hint = <span>{NAME[sel.color]} ×{n}{first ? "，拿走先手（碎 1 块）" : ""}，放到哪条花窗？</span>;
  else if (back) hint = <><span>玻璃匠回到最左边，这一手就用掉</span><button type="button" className="az-btn sm main" onClick={() => act({ t: "back" })}>回去</button><button type="button" className="az-btn sm" onClick={() => setBack(false)}>不回</button></>;
  else if (taking) hint = <><span>轮到你，拿一种颜色</span>{canBack(p) && <button type="button" className="az-btn sm" onClick={() => setBack(true)}>工匠回最左</button>}</>;
  return <div className={"az-main" + (side ? " side" : "")} ref={ref} style={{ "--c": c + "px" } as React.CSSProperties} onClick={e => { if (sel && !(e.target as HTMLElement).closest("button,[data-drop]")) clear(); }}>
    <div className="az-field" ref={area}>{field.w > 0 && <Pools box={field} plates={v.factories} center={v.center} first={v.centerFirst} firstTile={sinTile(-1)} sprite={sinTile} unit={.375} max={Math.min(field.w * .36, field.h * .36, big ? 250 : side ? 215 : 150)} m={m} core={[m * 3.8, m * 2.6]} kind={3} round={v.round} dealing={dealing} can={taking} name={t => NAME[t] + "玻璃"}
      arrange={j => ({ x: j % 2 ? .53 : -.53, y: j > 1 ? .53 : -.53 })} state={(f, t) => !sel ? "" : sel.from === f && sel.color === t ? " up" : " dim"}
      grab={(e, from, color) => { const pick = () => { setAsk(null); setBack(false); setSel({ from, color }); }; if (e) grab(e, { sprite: sinTile(color), n: cnt(poolOf(from), color), size: c * 1.1 }, pick); else pick(); }} />}</div>
    <div className="az-low"><Hint tone={tone}>{hint}</Hint><div className={"az-me az-sin-me" + (can ? " live" : "")}><Head v={v} p={p}><button type="button" className="az-info" onClick={() => setInfo(true)}>计分</button></Head>
      <Columns v={v} p={p} choice={ask !== null && ask >= 0 ? [ask] : choice} color={sel?.color} n={n} over={over} put={put} /></div></div>
    {info && <Sheet title="加分与终局" onClose={() => setInfo(false)}><Info v={v} names={names} /></Sheet>}</div>;
}

/** 宫殿的八扇窗，排成两层；装上的玻璃透着光 */
function art(v: SinView, seat: number): Art {
  const p = v.players[seat], w = 2.5, h = 3.72, at = (c: number) => ({ x: (c % 4 + .5) * w, y: (Math.floor(c / 4)) * h + .1 }), half = (i: number) => i ? "M.05 1.2V.16C.62.2 1.02.62 1.05 1.2Z" : "M-.05 1.2V.16C-.62.2-1.02.62-1.05 1.2Z";
  const spot = (c: number, i: number, row: number) => ({ x: at(c).x + (i ? .53 : -.53), y: at(c).y + 1.77 + row * 1.03 });
  return { w: 4 * w, h: 2 * h - .1, tone: "#a9adb8", beds: range(8).flatMap(c => [{ ...at(c), path: "M-1.19 3.46V1.1A1.19 1.1 0 011.19 1.1V3.46Z", fill: "#cfc5b0", line: "#f3e8cf", flat: true }, { ...at(c), path: "M-1.08 3.36V1.1A1.08 1 0 011.08 1.1V3.36Z", fill: "#17222e" }, ...[0, 1].map(i => { const t = p.windows[c].panes[i]; return { ...at(c), path: half(i), fill: t === undefined ? "#2f4152" : LIGHT[t], alpha: t === undefined ? 1 : .94, line: "#5a5d63", flat: t !== undefined }; }), ...[0, 1].flatMap(i => [0, 1].map(row => ({ ...spot(c, i, row), size: 1, fill: "#2f4152" })))]),
    tiles: range(8).flatMap(c => p.windows[c].panes.flatMap((t, i) => [0, 1].map(row => ({ t: sinTile(t), ...spot(c, i, row) })))) };
}
export const Sintra: Edition<SinView> = {
  Main, Mini, Board, art, script, material: "glass",
  did: (e: any) => e.k === "take" ? { t: sinTile(e.color), text: "×" + e.num } : e.k === "back" ? { text: "回最左" } : null,
  note: (v, i) => { const p = v.players[i]; return p.broken ? `碎 ${p.broken}` : `窗 ${sum(p.windows.map(w => w.panes.length))}`; },
  log: (e: any, name) => {
    const w = name(e.seat);
    switch (e.k) {
      case "deal": return `第 ${e.round} 轮，${NAME[e.bonus]}玻璃加分，${name(e.first)}先手`;
      case "take": return `${w}拿了 ${e.num} 块${NAME[e.color]}玻璃，${e.col < 0 ? "没地方放" : `装到第 ${e.col + 1} 条花窗`}${e.first ? "，拿走先手标记" : ""}`;
      case "broken": return `${w}碎了 ${e.num} 块玻璃`;
      case "crash": return `${w}碎满 9 块，扣 ${-e.pts} 分`;
      case "back": return `${w}的玻璃匠回到最左边`;
      case "window": return `${w}装满第 ${e.col + 1} 扇窗，得 ${e.pts + e.bonus} 分`;
      default: return null;
    }
  },
  intro: ["拿走一种颜色的全部玻璃，装进同一条花窗。装不下的会碎，碎得越多扣得越多。", "玻璃匠站到你装的那条上面，下次只能装他脚下或右边的花窗。想回最左边，要用掉一手。", "一条装满就得分：这扇窗的分，加上右边每一扇已经有玻璃的窗的分。每条能装两次。"],
};
