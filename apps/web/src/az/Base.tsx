/** 花砖物语（基础版和它的全部模块）牌桌 */
import React, { useEffect, useState } from "react";
import { FIRST, FLOOR, JOKER, canDouble, colorBlock, endBonus, factoryBlock, floorCosts, layCols, lineFull, lockAt, neighbours, type BaseAction, type BasePlayer, type BaseView, type FactoryKind } from "../../../../packages/shared/src/az/base.ts";
import { baseLeft, basePreview, type Preview } from "../../../../packages/shared/src/az/preview.ts";
import { Hint, Pile, Plate, Points, Sheet, range, ring, sum, tally, useBox, useDrag, type Edition, type MainProps } from "./kit.tsx";
import { Tile, baseTile } from "./Tile.tsx";
import type { Fx } from "./fx.ts";
import type { Art } from "./Mosaic.tsx";
import type { Move, Script } from "./stage.ts";

const NAME = ["蓝", "黄", "红", "黑", "青白", "百搭"];
const KIND: Record<Exclude<FactoryKind, "">, [string, string]> = {
  plus: ["＋1", "这块工厂多放 1 块砖"], pull: ["吸", "开轮时从左右两边各吸来一块指定颜色"], stay: ["留", "拿完以后，剩下的砖留在这里，不去中央"], split: ["分", "剩下的砖由你分给左边或右边的工厂"],
  guard: ["挡", "拿这里的人把工厂带走，这一轮替你挡掉第一块掉下的砖"], rainbow: ["彩", "一次把每种颜色各拿一块，分别放到不同的行"], big: ["大", "放 6 块砖，等别的工厂都拿空才能动"],
};
const INK = ["#4f8ff0", "#ffc23c", "#ff6a55", "#5fd0dc", "#8fe0f2"];
const clone = <T,>(x: T): T => structuredClone(x);
const cnt = (a: number[], c: number) => a.filter(t => t === c).length;
/** 先手标记不占挡砖的名额 */
function spill(p: BasePlayer, t: number) { if (t !== FIRST && p.guard === -1) p.guard = t; else if (p.floor.length < 7) p.floor.push(t); }
function pour(p: BasePlayer, line: number, color: number, n: number) { for (let i = 0; i < n; i++) { const l = p.lines[line]; if (!l || lineFull(l, line)) spill(p, color); else if (color === JOKER) l.j++; else { l.c = color; l.n++; } } }

export const script: Script<BaseView> = (v, e: any, next, me) => {
  if (e.k === "deal") return { view: next, deal: true, wait: 900 };
  if (e.k === "end") return { view: next, wait: 700 };
  const w = clone(v), p = w.players[e.seat], mine = e.seat === me, moves: Move[] = [];
  if (e.k === "take") {
    const pool = e.from < 0 ? w.center : w.factories[e.from].tiles, used: Record<number, number> = {};
    const src = (c: number) => { if (e.from < 0) return `m${c}`; let k = used[c] ?? -1; do k++; while (k < pool.length && pool[k] !== c); used[c] = k; return `f${e.from}-${k}`; };
    const taken: [number, number][] = e.rainbow ? e.rainbow.map(([c, r]: number[]) => [c, r]) : [...Array(e.num - e.jokers).fill([e.color, e.line]), ...Array(e.jokers).fill([JOKER, e.line])];
    const old = clone(p), list = taken.map(([c, r]) => ({ c, r, from: src(c) })), rest = (e.rest as number[]).map(c => ({ c, from: src(c) })), gone = (e.moved ?? []).map(([c, to]: number[]) => ({ c, to, from: src(c) }));
    const f = w.factories[e.from];
    if (e.from < 0) w.center = w.center.filter(t => t !== e.color && !(e.jokers && t === JOKER));
    else { f.tiles = f.kind === "stay" ? f.tiles.filter(t => t !== e.color && !(e.jokers && t === JOKER)) : []; if (f.kind === "guard") { p.guard = -1; f.gone = true; } w.center.push(...e.rest); }
    gone.forEach((g: any) => { w.factories[g.to].tiles.push(g.c); g.key = `f${g.to}-${w.factories[g.to].tiles.length - 1}`; });
    if (e.first) { w.centerFirst = false; spill(p, FIRST); moves.push({ tile: baseTile(FIRST), from: "m-1", to: mine ? `x${p.floor.length - 1}` : `o${e.seat}`, delay: 60 }); }
    list.forEach((t, i) => {
      const l = p.lines[t.r], at = l && !lineFull(l, t.r) ? `l${t.r}-${l.n + l.j}` : null, had = p.guard, n0 = p.floor.length; pour(p, t.r, t.c, 1);
      const to = at ?? (had === -1 ? "g" : p.floor.length > n0 ? `x${p.floor.length - 1}` : "x6");
      moves.push({ tile: baseTile(t.c, i), from: t.from, to: mine ? to : `o${e.seat}`, delay: i * 65 + (at ? 0 : 130), ms: at ? undefined : 520 });
    });
    [...rest.map(r => ({ ...r, key: `m${r.c}` })), ...gone].forEach((r, i) => moves.push({ tile: baseTile(r.c, i), from: r.from, to: r.key, delay: 110 + i * 40, quiet: i > 1 }));
    const lost = sum(floorCosts(w.config.wall).slice(old.floor.length, p.floor.length));
    w.turn = (w.turn + 1) % w.ids.length;
    return { view: w, moves, ...(lost && mine ? { gain: [{ at: `x${old.floor.length}`, text: "−" + lost, bad: true }], sound: "bad" as const } : {}) };
  }
  if (e.k === "laying") { w.step = "lay"; return { view: w, toast: "这一轮的砖拿完了，开始贴墙", wait: 650 }; }
  if (e.k === "lay") {
    p.wall[e.row][e.col] = e.tile; p.lines[e.row] = { c: null, n: 0, j: 0 }; p.score += e.pts; if (e.x2) w.doubles[v.players[e.seat].lines[e.row].c!] = false;
    const base = mine ? "" : `o${e.seat}-`, fx: Fx[] = [], b = endBonus(w.config.wall), five = range(25).filter(i => p.wall[Math.floor(i / 5)][i % 5] === e.tile);
    if (mine && e.full) fx.push({ kind: "band", keys: range(5).map(c => `w${e.row}-${c}`), text: `横行连满，终局 +${b.row}` });
    if (mine && p.wall.every(row => row[e.col] !== null)) fx.push({ kind: "band", keys: range(5).map(r => `w${r}-${e.col}`), text: `竖列贴满，终局 +${b.col}` });
    if (mine && e.tile < 5 && five.length === 5) fx.push({ kind: "bloom", keys: five.map(i => `w${Math.floor(i / 5)}-${i % 5}`), from: `w${e.row}-${e.col}`, colors: [INK[e.tile], "#ffe6ae"], text: `五块${NAME[e.tile]}砖集齐，终局 +${b.set}` });
    return { view: w, moves: mine ? [{ tile: baseTile(e.tile, e.row + e.col), from: `l${e.row}-${e.row}`, to: `w${e.row}-${e.col}`, ms: 520 }] : [], shine: [`${base}w${e.row}-${e.col}`, ...e.cells.map(([r, c]: number[]) => `${base}w${r}-${c}`)], gain: [{ at: `${base}w${e.row}-${e.col}`, text: `+${e.pts}` }], sound: e.full ? "big" : "score", wait: mine ? 520 : 420, fx };
  }
  if (e.k === "drop") { const l = p.lines[e.row]; p.lines[e.row] = { c: null, n: 0, j: 0 }; for (let i = 0; i < l.n; i++) spill(p, l.c!); for (let i = 0; i < l.j; i++) spill(p, JOKER); return { view: w, toast: mine ? `第 ${e.row + 1} 行没有位置能贴，砖掉到地板线` : undefined, sound: "bad", wait: 500 }; }
  if (e.k === "floor") { p.floor = []; p.guard = null; p.score += e.pts; return { view: w, gain: e.pts ? [{ at: mine ? "score" : `o${e.seat}`, text: `−${-e.pts}`, bad: true }] : [], sound: "bad", wait: 420 }; }
  return null;
};

type Mark = Preview & { full: boolean };
/** 墙上一格：贴了砖就是实物，没贴就是印在釉板上的图案 */
function Cell({ v, r, c, t, k, cls = "", onClick, mark }: { v: BaseView; r: number; c: number; t: number | null; k?: string; cls?: string; onClick?: () => void; mark?: Mark }) {
  const kind = v.config.wall, print = kind === "color" ? (c - r + 5) % 5 : lockAt(kind, r, c), El = onClick ? "button" : "span";
  return <El className={`az-cell ${print === undefined ? "blank" : ""} ${kind.startsWith("crystal") && print !== undefined ? "lock" : ""} ${cls}`} data-k={k} onClick={onClick} {...(onClick ? { type: "button" as const, "aria-label": `贴到第 ${c + 1} 列` } : {})}>
    {print !== undefined && <i className="az-print" style={{ backgroundPosition: `${print * 20}% 0` }} />}{kind === "crystal" && print !== undefined && t === null && <em>×2</em>}{t !== null && <Tile t={baseTile(t, r + c)} />}{mark && <Points m={mark} />}</El>;
}
const Wall = ({ v, p, pre = "", cols, onCol, marks }: { v: BaseView; p: BasePlayer; pre?: string; marks?: Mark[]; cols?: { r: number; list: number[] }; onCol?: (c: number) => void }) =>
  <div className="az-wall">{range(25).map(i => { const r = Math.floor(i / 5), c = i % 5, hot = cols?.r === r && cols.list.includes(c); return <Cell key={i} v={v} r={r} c={c} t={p.wall[r][c]} k={`${pre}w${r}-${c}`} cls={hot ? "hot" : ""} mark={marks?.find(m => m.r === r && m.c === c)} onClick={hot ? () => onCol!(c) : undefined} />; })}</div>;

function Mini({ v, seat }: { v: BaseView; seat: number }) {
  const p = v.players[seat];
  return <span className="az-mini-wall">{p.wall.map((row, r) => row.map((t, c) => <s key={r + "-" + c} data-k={`o${seat}-w${r}-${c}`} className={t === null ? "" : "on"} style={v.config.wall === "color" && t === null ? { "--p": `var(--c${(c - r + 5) % 5})` } as React.CSSProperties : undefined}>{t !== null && <Tile t={baseTile(t, r + c)} />}</s>))}</span>;
}
const Aside = ({ v, seat }: { v: BaseView; seat: number }) => <span className="az-aside rows">{v.players[seat].lines.map((l, r) => <span key={r}>{range(r + 1).reverse().map(j => { const t = j < l.n ? l.c : j < l.n + l.j ? JOKER : null; return <s key={j}>{t !== null && <Tile t={baseTile(t, j + r)} />}</s>; })}</span>)}</span>;
const Row = ({ p, r, ghost = 0, color = 0, pre }: { p: BasePlayer; r: number; ghost?: number; color?: number; pre: string }) => { const l = p.lines[r]; return <>{range(r + 1).reverse().map(j => {
  const t = j < l.n ? l.c : j < l.n + l.j ? JOKER : null, soon = t === null && j < l.n + l.j + ghost;
  return <span key={j} className="az-slot" data-k={`${pre}l${r}-${j}`}>{t !== null ? <Tile t={baseTile(t, j + r)} /> : soon ? <Tile t={baseTile(color, j)} cls="soon" /> : null}</span>; })}</>; };
function Floor({ v, p, pre, soon = 0 }: { v: BaseView; p: BasePlayer; pre: string; soon?: number }) {
  const cost = floorCosts(v.config.wall);
  return <>{cost.map((c, i) => <span key={i} className={"az-fcell" + (i >= p.floor.length && i < p.floor.length + soon ? " risk" : "")}><span data-k={`${pre}x${i}`}>{p.floor[i] !== undefined && <Tile t={baseTile(p.floor[i], i)} />}</span><b>{c ? "−" + c : "0"}</b></span>)}
    {p.guard !== null && <span className="az-fcell guard"><span data-k={`${pre}g`}>{p.guard >= 0 && <Tile t={baseTile(p.guard)} />}</span><b>挡</b></span>}</>;
}
function Board({ v, seat, size }: { v: BaseView; seat: number; size: number }) {
  const p = v.players[seat], c = Math.min(46, (size - 34) / 10.4);
  return <div className="az-me az-base-me still" style={{ "--c": c + "px" } as React.CSSProperties}><div className="az-score"><b>{p.score}</b><small>分</small></div>
    <div className="az-lines">{range(5).map(r => <div className="az-row" key={r}><Row p={p} r={r} pre="b" /></div>)}</div><Wall v={v} p={p} pre="b" /><div className="az-floor"><Floor v={v} p={p} pre="b" /></div></div>;
}

/** 离三种终局奖励各差几块 */
function Goals({ v, p }: { v: BaseView; p: BasePlayer }) {
  const b = endBonus(v.config.wall), left = baseLeft(v.config, p.wall), chip = (n: number, key: number, what: React.ReactNode) => <span key={key} className={n ? n === 1 ? "near" : "" : "ok"}>{what} <b>{n ? `差 ${n}` : "已拿"}</b></span>;
  return <div className="az-bonus"><h3>连满一横行，每行 +{b.row}</h3><div className="az-chips">{left.rows.map((n, r) => chip(n, r, `第 ${r + 1} 行`))}</div><h3>贴满一竖列，每列 +{b.col}</h3><div className="az-chips">{left.cols.map((n, c) => chip(n, c, `第 ${c + 1} 列`))}</div>
    <h3>集齐五块同色，每种 +{b.set}</h3><div className="az-chips">{left.sets.map((n, k) => chip(n, k, <Tile t={baseTile(k)} />))}</div><p>有人连满一横行，这一轮结束后就结算。</p></div>;
}

type Sel = { from: number; color: number; j?: boolean };
function Main({ v, seat, can, play, idle, dealing, say }: MainProps<BaseView>) {
  const [ref, box] = useBox<HTMLDivElement>(), [area, field] = useBox<HTMLDivElement>();
  const [sel, setSel] = useState<Sel | null>(null), [ask, setAsk] = useState<number | null>(null), [split, setSplit] = useState<{ line: number; to: Record<number, "L" | "R"> } | null>(null), [multi, setMulti] = useState<Record<number, number>>({}), [x2, setX2] = useState(false), [info, setInfo] = useState<number | null>(null), [goal, setGoal] = useState(false);
  const p = v.players[seat], taking = can && v.step === "take", laying = can && v.step === "lay";
  useEffect(() => { setSel(null); setAsk(null); setSplit(null); setMulti({}); setX2(false); }, [v.stage, can]);
  const pool = sel ? (sel.from < 0 ? v.center : v.factories[sel.from].tiles) : [], jok = sel && sel.color !== JOKER ? cnt(pool, JOKER) : 0, withJ = !!sel && sel.j !== false && jok > 0;
  const rainbow = !!sel && sel.from >= 0 && v.factories[sel.from].kind === "rainbow", left = rainbow ? [...new Set(pool)].filter(c => multi[c] === undefined) : [], colour = rainbow ? left[0] : sel?.color ?? 0;
  const n = !sel ? 0 : rainbow ? 1 : cnt(pool, sel.color) + (withJ ? jok : 0);
  const costs = floorCosts(v.config.wall), first = !!sel && sel.from < 0 && v.centerFirst;
  /** 放到这一行会怎样 */
  const test = (r: number) => {
    if (!sel || colour === undefined) return null;
    const why = r === FLOOR ? null : colorBlock(v, p, r, colour) ?? (rainbow && Object.values(multi).includes(r) ? "这一行刚放过" : null);
    if (why) return { why, fit: 0, over: 0, cost: 0, need: 0 };
    const free = r === FLOOR ? 0 : r + 1 - p.lines[r].n - p.lines[r].j, over = Math.max(0, n - free), guard = p.guard === -1 || (sel.from >= 0 && v.factories[sel.from].kind === "guard") ? 1 : 0, start = p.floor.length + (first ? 1 : 0);
    return { why: null, fit: Math.min(free, n), over, need: free - n, cost: sum(costs.slice(start, start + Math.max(0, over - guard))) };
  };
  /** 每一行装满以后会贴到哪一格、得几分 */
  const marks: Mark[] = !sel ? [] : range(5).flatMap(r => { const t = test(r), x = t && !t.why ? basePreview(v, p, r, colour, withJ) : null; return x ? [{ ...x, full: t!.need <= 0 }] : []; }), prize = marks.find(m => m.full && m.end);
  const send = (line: number, to?: Record<number, "L" | "R">) => { play({ t: "take", from: sel!.from, color: sel!.color, line, ...(withJ ? { j: true } : {}), ...(to ? { split: to } : {}) } satisfies BaseAction); setSel(null); setAsk(null); setSplit(null); };
  const put = (line: number, sure = false) => {
    const t = test(line); if (!t || !sel) return;
    if (t.why) return say(t.why);
    if (rainbow) { const m = { ...multi, [colour]: line }; if (left.length > 1) return setMulti(m); play({ t: "rainbow", from: sel.from, lines: m } satisfies BaseAction); setSel(null); return; }
    if (!sure && t.over >= 2 && line !== FLOOR) return setAsk(line);
    if (sel.from >= 0 && v.factories[sel.from].kind === "split") { const rest = [...new Set(pool.filter(c => c !== sel.color))]; if (rest.length) { setAsk(null); return setSplit({ line, to: Object.fromEntries(rest.map((c, i) => [c, i % 2 ? "R" : "L"])) }); } }
    send(line);
  };
  const { grab, over } = useDrag(k => { if (k?.startsWith("line")) put(+k.slice(4)); });
  const pick = (from: number, color: number) => () => {
    if (!taking) return;
    const why = from >= 0 ? factoryBlock(v, from) : null; if (why) return say(why);
    setAsk(null); setSplit(null); setMulti({}); setSel(s => (s && s.from === from && s.color === color && !("ontouchstart" in window && over) ? s : { from, color }));
  };
  const side = box.w > box.h * 1.12, bw = side ? Math.min(box.w * .54, 900) : box.w, c = Math.max(24, Math.min(side ? 82 : box.w > 700 ? 72 : 46, (bw - 43) / 10.05, side ? (box.h - 66) / 6.05 : (box.h * .5 - 52) / 6));
  const nF = v.factories.length, big = Math.min(box.w, box.h) > 600, m = Math.min(big ? 78 : side ? 64 : 50, field.w * .128, field.h * .15), g = ring(nF, field.w, field.h, Math.min(field.w * .36, field.h * .36, big ? 250 : side ? 215 : 150), () => [m * 3.6, m * 2.5], m * 1.75);
  const cols = laying && p.row < 5 ? { r: p.row, list: layCols(v, p, p.row) } : undefined, dbl = laying && canDouble(v, p, p.row), kinds = [...new Set(v.center)].sort();
  let hint: React.ReactNode = idle, tone: "warn" | "go" | undefined = can ? "go" : undefined;
  if (ask !== null) { const t = test(ask)!; tone = "warn"; hint = <><span>会掉 {t.over} 块，扣 {t.cost} 分</span><button type="button" className="az-btn sm main" onClick={() => put(ask, true)}>就这样放</button><button type="button" className="az-btn sm" onClick={() => setAsk(null)}>换一行</button></>; }
  else if (split && sel) { const nb = neighbours(v, sel.from); void nb; hint = <><span>剩下的砖分给</span>{Object.keys(split.to).map(k => <button type="button" key={k} className="az-btn sm az-lr" aria-label={`${NAME[+k]}砖给${split.to[+k] === "L" ? "左边" : "右边"}，点一下换边`} onClick={() => setSplit({ ...split, to: { ...split.to, [k]: split.to[+k] === "L" ? "R" : "L" } })}><span>{split.to[+k] === "L" ? "‹ 左" : ""}</span><Tile t={baseTile(+k)} /><span>{split.to[+k] === "R" ? "右 ›" : ""}</span></button>)}<button type="button" className="az-btn sm main" onClick={() => send(split.line, split.to)}>放下</button></>; }
  else if (sel) hint = <><span>{NAME[colour]}{n > 1 ? ` ×${n}` : ""}，{prize ? `第 ${prize.r + 1} 行放满，终局再 +${prize.end}` : "放到哪一行？"}</span>{jok > 0 && !rainbow && <button type="button" className="az-btn sm" aria-pressed={withJ} onClick={() => setSel({ ...sel, j: !withJ })}>{withJ ? `带上百搭 ×${jok}` : "不带百搭"}</button>}</>;
  else if (taking) hint = "轮到你，拿一种颜色的砖";
  else if (laying) hint = <><span>第 {p.row + 1} 行：{cols!.list.length > 1 ? "选一格贴上去" : "点亮着的格子贴上去"}</span>{dbl && <button type="button" className="az-btn sm" aria-pressed={x2} onClick={() => setX2(!x2)}>{x2 ? "得分翻倍" : "用翻倍色标"}</button>}</>;
  return <div className={"az-main" + (side ? " side" : "")} ref={ref} onClick={e => { if (sel && !(e.target as HTMLElement).closest("button,[data-drop]")) setSel(null); }} style={{ "--c": c + "px", "--p": g.p + "px", "--m": m + "px" } as React.CSSProperties}>
    <div className="az-field" ref={area}>{field.w > 0 && <>
      {v.factories.map((f, i) => !f.gone && <Plate key={v.round + "-" + f.id} kind={f.kind ? 1 : 0} cls={(dealing ? "deal " : "") + (f.tiles.length ? "" : "empty ") + (f.kind === "big" ? "big" : "")} style={{ left: g.pts[i][0], top: g.pts[i][1], "--i": i, "--r": [-4, 3, -3, 4, -2, 3, -4, 2, 0][i % 9] + "deg" } as React.CSSProperties}>
        <div className={"az-quad n" + f.tiles.length}>{f.tiles.map((t, j) => <button type="button" key={j} className={"az-pick" + (sel ? sel.from === i && (rainbow || t === sel.color || (withJ && t === JOKER)) ? " up" : " dim" : "")} style={{ "--j": j } as React.CSSProperties} aria-label={`工厂里的${NAME[t]}砖`} disabled={!taking} onPointerDown={e => taking && grab(e, { sprite: baseTile(t, j), n: f.kind === "rainbow" ? 1 : cnt(f.tiles, t), size: c * 1.15 }, pick(i, t))} onKeyDown={e => (e.key === "Enter" || e.key === " ") && pick(i, t)()}><Tile t={baseTile(t, i + j)} k={`f${i}-${j}`} /></button>)}</div>
        {f.kind && <button type="button" className="az-badge" onClick={() => setInfo(info === i ? null : i)} aria-label={KIND[f.kind][1]}>{f.kind === "pull" ? <><i style={{ background: `var(--c${f.color})` }} />吸</> : KIND[f.kind][0]}</button>}
      </Plate>)}
      <div className="az-center" style={{ top: g.cy, width: g.cw || m * 3.7 }}>{v.centerFirst && <span className="az-first" data-k="m-1"><Tile t={baseTile(FIRST)} /></span>}
        {kinds.map(t => <button type="button" key={t} className={"az-pick" + (sel ? sel.from < 0 && (sel.color === t || (withJ && t === JOKER)) ? " up" : " dim" : "")} disabled={!taking} aria-label={`中央的${NAME[t]}砖 ${cnt(v.center, t)} 块`} onPointerDown={e => taking && grab(e, { sprite: baseTile(t), n: cnt(v.center, t), size: c * 1.15 }, pick(-1, t))} onKeyDown={e => (e.key === "Enter" || e.key === " ") && pick(-1, t)()}><Pile t={baseTile(t, t)} n={cnt(v.center, t)} k={`m${t}`} /></button>)}</div>
      {info !== null && v.factories[info]?.kind && <button type="button" className="az-tip" onClick={() => setInfo(null)}>{KIND[v.factories[info].kind as "plus"][1]}</button>}
      {v.config.double && <div className="az-doubles" aria-label="还能用的翻倍色标">{v.doubles.map((on, i) => <i key={i} className={on ? "" : "off"} style={{ background: `var(--c${i})` }}>×2</i>)}</div>}</>}
    </div>
    <div className="az-low"><Hint tone={tone}>{hint}</Hint>
      <div className={"az-me az-base-me" + (sel ? " sel" : "") + (can ? " live" : "")}>
        <div className="az-score" data-k="score"><b>{p.score}</b><small>分</small></div>{!sel && <button type="button" className="az-info az-goal" onClick={() => setGoal(true)}>终局奖励</button>}
        <div className="az-lines">{range(5).map(r => { const t = test(r), chosen = split?.line === r || ask === r || multi[colour] === r; return <button type="button" key={r} className={"az-row" + (t ? t.why ? " no" : " can" : "") + (over === "line" + r || chosen ? " over" : "")} data-drop={"line" + r} disabled={!sel} onClick={() => put(r)} aria-label={`第 ${r + 1} 行`}>
          <Row p={p} r={r} pre="" ghost={t && !t.why ? t.fit : 0} color={colour} />{t && !t.why && !rainbow && <em className={"az-tag" + (t.over ? " bad" : t.need ? "" : " full")}>{t.over ? `掉 ${t.over}` : t.need ? `差 ${t.need}` : "放满"}</em>}</button>; })}</div>
        <Wall v={v} p={p} marks={marks} cols={cols} onCol={col => { play({ t: "lay", col, ...(x2 && dbl ? { x2: true } : {}) } satisfies BaseAction); setX2(false); }} />
        <button type="button" className={"az-floor" + (sel ? " can" : "") + (over === "line5" ? " over" : "")} data-drop="line5" disabled={!sel} onClick={() => put(FLOOR)} aria-label="直接放到地板线"><Floor v={v} p={p} pre="" soon={sel && over ? (test(+over.slice(4))?.over ?? 0) : 0} /></button>
      </div></div>
    {goal && <Sheet title="终局奖励" onClose={() => setGoal(false)}><Goals v={v} p={p} /></Sheet>}
  </div>;
}
function art(v: BaseView, seat: number): Art {
  const { wall } = v.players[seat], kind = v.config.wall, s = 1.035, xy = (i: number) => ({ x: (i % 5 + .5) * s, y: (Math.floor(i / 5) + .5) * s });
  return { w: 5 * s, h: 5 * s + .06, beds: range(25).map(i => { const r = Math.floor(i / 5), c = i % 5, print = kind === "color" ? (c - r + 5) % 5 : lockAt(kind, r, c); return { ...xy(i), size: .97, fill: "#e2d3b0", ...(print === undefined ? {} : { img: "base-print" as const, i: print }) }; }),
    tiles: wall.flat().flatMap((t, i) => t === null ? [] : [{ t: baseTile(t, i), ...xy(i) }]) };
}
export const Base: Edition<BaseView> = {
  Main, Mini, Aside, Board, art, script, material: "tile",
  did: (e: any) => e.k === "take" ? { ts: tally(e.rainbow ? e.rainbow.map((x: number[]) => x[0]) : [...Array(e.num - e.jokers).fill(e.color), ...Array(e.jokers).fill(JOKER)], baseTile) } : e.k === "lay" ? { ts: [[baseTile(e.tile), 1]], text: "+" + e.pts } : null,
  note: (v, i) => { const p = v.players[i]; return p.floor.length ? `掉 ${p.floor.length}` : ""; },
  log: (e: any, name) => {
    const w = name(e.seat);
    switch (e.k) {
      case "deal": return `第 ${e.round} 轮，${name(e.first)}先手`;
      case "take": return e.rainbow ? `${w}从彩虹工厂每色拿了一块` : `${w}拿了 ${e.num} 块${NAME[e.color]}砖，${e.line === FLOOR ? "放到地板线" : `放到第 ${e.line + 1} 行`}${e.dropped && e.line !== FLOOR ? `，掉了 ${e.dropped} 块` : ""}${e.first ? "，拿走先手标记" : ""}`;
      case "lay": return `${w}在第 ${e.row + 1} 行贴了${NAME[e.tile]}砖，得 ${e.pts} 分${e.x2 ? "（翻倍）" : ""}`;
      case "drop": return `${w}第 ${e.row + 1} 行贴不上，砖掉到地板线`;
      case "floor": return `${w}地板线扣 ${-e.pts} 分`;
      default: return null;
    }
  },
  intro: ["从一个工厂拿走同一种颜色的全部砖，剩下的推到中央。中央的砖也能拿。", "把拿到的砖放进左边同一行。放不下的掉到地板线，要扣分。", "一轮拿完后，填满的行会贴一块到右边墙上，挨着越多分越高。有人连满一横行就结束。"],
};
