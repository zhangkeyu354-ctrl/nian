/** 双人对决牌桌：四个小工厂围着大工厂，日面拿完翻成月面；下方是穹顶板市场，再下面是自己的六排和穹顶。 */
import React, { useEffect, useState } from "react";
import { BREAK, CHIPS, DJ, DS, TABLETS, canDraw, canPlate, duelLineBlock, layState, plateCells, tabletScore, topMoon, type DuelAction, type DuelPlayer, type DuelView } from "../../../../packages/shared/src/az/duel.ts";
import { duelPreview, type Preview } from "../../../../packages/shared/src/az/preview.ts";
import { Hint, Plate, Points, Sheet, range, sum, useBox, useDrag, type Edition, type MainProps } from "./kit.tsx";
import { Tile, duelTile } from "./Tile.tsx";
import type { Fx } from "./fx.ts";
import type { Art } from "./Mosaic.tsx";
import type { Move, Script } from "./stage.ts";

const NAME = ["深蓝", "黄", "红", "黑", "青"], INK = ["#2744b8", "#f0a015", "#d3202b", "#262c33", "#25adc4"], COST = [1, 2, 3, 4];
const clone = <T,>(x: T): T => structuredClone(x), cnt = (a: number[], c: number) => a.filter(t => t === c).length;
const spill = (p: DuelPlayer, t: number) => { if (p.broken.length < 4) p.broken.push(t); };

export const script: Script<DuelView> = (v, e: any, next, me) => {
  if (e.k === "deal") return { view: { ...next, phase: "playing" }, deal: true, wait: 900 };
  if (e.k === "end") return { view: next, wait: 700 };
  const w = clone(v), p = w.players[e.seat], mine = e.seat === me, o = `o${e.seat}`;
  if (e.k === "laying") { w.step = "lay"; w.players.forEach(q => { q.row = 0; q.done = false; }); return { view: w, toast: "砖拿完了，两边一起贴上穹顶", wait: 650 }; }
  if (e.k === "reveal") { Object.assign(w.small[e.f], { up: true, chip: e.id, hasChip: true }); return { view: w, wait: 260 }; }
  if (e.k === "chip") { w.small[e.f].chip = null; (w.small[e.f] as any).hasChip = false; p.chips.push(e.id); p.took++; w.turn = 1 - e.seat; return { view: w, sound: "tap", wait: 220 }; }
  if (e.k === "draw") { p.score--; return { view: w, gain: [{ at: mine ? "score" : o, text: "−1", bad: true }] }; }
  if (e.k === "plate") { if (e.from >= 0) w.display[e.from] = null; p.plates[e.slot] = { id: e.id, rot: e.rot }; if (w.step !== "init") p.tokens--; w.drawn = null; w.turn = 1 - e.seat; return { view: w, sound: "deal", wait: 320 }; }
  if (e.k === "take") {
    const moves: Move[] = [], src: string[] = [], rest: { c: number; from: string; to: string }[] = [], n0 = p.broken.length;
    if (e.sun) {
      const f = e.from[0], pool = f === 4 ? w.big : w.small[f], left = pool.sun.map((c, j) => ({ c, j })).filter(x => x.c !== e.color);
      pool.sun.forEach((c, j) => c === e.color && src.push(`f${f}-${j}`));
      (e.rest as number[]).forEach((c, k) => { const i = left.findIndex(x => x.c === c), [x] = left.splice(i, 1); rest.push({ c, from: `f${f}-${x.j}`, to: `n${f}-${pool.moon.length + k}` }); });
      pool.sun = []; pool.moon.push(...e.rest);
    } else for (const f of e.from) { if (f < 4) { src.push(`n${f}-${w.small[f].moon.length - 1}`); w.small[f].moon.pop(); } else { w.big.moon.forEach((c, j) => c === e.color && src.push(`n4-${j}`)); w.big.moon = w.big.moon.filter(c => c !== e.color); } }
    if (e.first) { w.big.first = false; p.first = true; moves.push({ tile: duelTile(-1), from: "m-1", to: mine ? "first" : o, delay: 60 }); }
    src.slice(0, e.num).forEach((from, i) => { const l = p.lines[e.line], fit = l && l.n <= e.line; let to = "x3"; if (fit) { l.c = e.color; to = `l${e.line}-${l.n++}`; } else { spill(p, e.color); to = `x${p.broken.length - 1}`; } moves.push({ tile: duelTile(e.color), from, to: mine ? to : o, delay: i * 65 + (fit ? 0 : 130) }); });
    rest.forEach((r, i) => moves.push({ tile: duelTile(r.c), from: r.from, to: r.to, delay: 130 + i * 90, ms: 360, quiet: i > 1 }));
    const lost = sum(COST.slice(n0, p.broken.length)); w.turn = 1 - e.seat;
    return { view: w, moves, ...(lost && mine ? { gain: [{ at: `x${n0}`, text: "−" + lost, bad: true }], sound: "bad" as const } : {}) };
  }
  const pre = mine ? "" : o + "-";
  if (e.k === "lay") { p.dome[e.row][e.col] = e.color; const l = p.lines[e.row].n; p.lines[e.row] = { c: null, n: 0 }; p.score += e.pts; p.chips = p.chips.filter(c => !e.chips.includes(c)); p.row = e.row + 1;
    const fx: Fx[] = [], s = Math.floor(e.row / 2) * 3 + Math.floor(e.col / 2), four = range(4).map(i => [Math.floor(s / 3) * 2 + (i >> 1), (s % 3) * 2 + (i & 1)]), pl = p.plates[s];
    if (mine) {
      if (pl && !plateCells(pl.id, pl.rot).includes(DS) && four.every(([r, c]) => p.dome[r][c] !== null)) fx.push({ kind: "band", keys: four.map(([r, c]) => `d${r}-${c}`), text: "这块穹顶板拼满了" });
      if (p.dome[e.row].every(t => t !== null)) fx.push({ kind: "band", keys: range(6).map(c => `d${e.row}-${c}`), text: "横行连满" });
      if (p.dome.every(r => r[e.col] !== null)) fx.push({ kind: "band", keys: range(6).map(r => `d${r}-${e.col}`), text: "竖列贴满" });
    }
    return { view: w, moves: mine ? [{ tile: duelTile(e.color), from: `l${e.row}-${Math.max(0, l - 1)}`, to: `d${e.row}-${e.col}`, ms: 520 }] : [], shine: [`${pre}d${e.row}-${e.col}`, ...e.cells.map(([r, c]: number[]) => `${pre}d${r}-${c}`)], gain: [{ at: mine ? `d${e.row}-${e.col}` : o, text: "+" + e.pts }], sound: e.pts >= 6 ? "big" : "score", wait: 420, fx }; }
  if (e.k === "special") { p.dome[e.row][e.col] = DS; p.score += e.pts; return { view: w, shine: [`${pre}d${e.row}-${e.col}`], gain: [{ at: mine ? `d${e.row}-${e.col}` : o, text: "+" + e.pts }], sound: "big", wait: 460, ...(mine ? { fx: [{ kind: "star" as const, keys: range(4).map(i => `d${(e.row & ~1) + (i >> 1)}-${(e.col & ~1) + (i & 1)}`), from: `d${e.row}-${e.col}`, colors: ["#ffcf6b"], text: `围满三格，特殊砖 +${e.pts} 分` }] } : {}) }; }
  if (e.k === "drop") { p.lines[e.row] = { c: null, n: 0 }; for (let i = 0; i < e.num; i++) spill(p, e.color); return { view: w, sound: "bad", wait: 420, ...(mine ? { toast: `第 ${e.row + 1} 行没地方贴，全碎了` } : {}) }; }
  if (e.k === "floor") { p.broken = []; p.done = true; p.score += e.pts; return { view: w, gain: e.pts ? [{ at: mine ? "score" : o, text: "−" + -e.pts, bad: true }] : [], sound: "bad", wait: 380 }; }
  return null;
};

const Chip = ({ id, k, cls = "" }: { id: number; k?: string; cls?: string }) => { const [a, b] = CHIPS[id].map(c => c < 0 ? "#f4ead2" : INK[c]); return <i className={"az-chip " + cls} data-k={k} style={{ background: `linear-gradient(115deg,${a} 49%,#fff 49% 51%,${b} 51%)` }} />; };
const Socket = ({ kind }: { kind: number }) => <i className={"az-sock" + (kind === DJ ? " any" : kind === DS ? " star" : "")} style={kind < 5 ? { backgroundPosition: `${kind * 25}% 0` } : undefined} />;
const Dome4 = ({ id, rot = 0 }: { id: number; rot?: number }) => <span className="az-dome4">{plateCells(id, rot).map((c, i) => <Socket key={i} kind={c} />)}</span>;

const Aside = ({ v, seat }: { v: DuelView; seat: number }) => <span className="az-aside rows six">{v.players[seat].lines.map((l, r) => <span key={r}>{range(r + 1).reverse().map(j => <s key={j}>{j < l.n && <Tile t={duelTile(l.c!)} />}</s>)}</span>)}</span>;
interface Try { slot: number; id: number; rot: number }
function Dome({ p, pre = "", slots, onSlot, attempt, row, cols, onCol, marks }: { marks?: (Preview & { full: boolean })[]; p: DuelPlayer; pre?: string; slots?: boolean; onSlot?: (s: number) => void; attempt?: Try; row?: number; cols?: number[]; onCol?: (c: number) => void }) {
  return <div className="az-dome">{range(9).map(s => { const t = attempt?.slot === s ? attempt : null, pl = p.plates[s] ?? t, open = slots && !p.plates[s];
    const body = pl ? plateCells(pl.id, pl.rot).map((kind, i) => { const r = Math.floor(s / 3) * 2 + (i >> 1), c = (s % 3) * 2 + (i & 1), v = p.dome[r][c], hot = row === r && cols?.includes(c), mark = marks?.find(m => m.r === r && m.c === c), El = hot ? "button" : "span";
      return <El key={i} className={"az-dc" + (hot ? " hot" : "")} data-k={`${pre}d${r}-${c}`} {...(hot ? { type: "button" as const, onClick: () => onCol!(c), "aria-label": `贴到第 ${c + 1} 列` } : {})}><Socket kind={kind} />{v !== null && <Tile t={duelTile(v)} />}{mark && <Points m={mark} />}</El>; }) : null;
    return open ? <button type="button" key={s} className={"az-dp open" + (t ? " try" : "")} onClick={() => onSlot!(s)} aria-label={`放到第 ${s + 1} 个位置`}>{body}</button> : <div key={s} className={"az-dp" + (pl ? " on" : "")}>{body}</div>; })}</div>;
}
const Lines = ({ p, r, ghost = 0, color = 0, pre = "" }: { p: DuelPlayer; r: number; ghost?: number; color?: number; pre?: string }) => { const l = p.lines[r]; return <>{range(r + 1).reverse().map(j => <span key={j} className="az-ds" data-k={`${pre}l${r}-${j}`}>{j < l.n ? <Tile t={duelTile(l.c!)} /> : j < l.n + ghost ? <Tile t={duelTile(color)} cls="soon" /> : null}</span>)}</>; };
const Foot = ({ p, pre = "", risk = 0 }: { p: DuelPlayer; pre?: string; risk?: number }) => <>{range(4).map(i => <span key={i} className={"az-fcell" + (i >= p.broken.length && i < p.broken.length + risk ? " risk" : "")}><span data-k={`${pre}x${i}`}>{p.broken[i] !== undefined && <Tile t={duelTile(p.broken[i])} />}</span><b>−{COST[i]}</b></span>)}</>;
const Chips = ({ p }: { p: DuelPlayer }) => <span className="az-chiprow" aria-label={`${p.chips.length} 枚筹码`}>{p.chips.length ? p.chips.map((c, i) => <Chip key={i} id={c} />) : <small>没有筹码</small>}</span>;
function Mini({ v, seat }: { v: DuelView; seat: number }) { return <span className="az-mini-wall az-mini-dome">{v.players[seat].dome.map((row, r) => row.map((t, c) => <s key={r + "-" + c} data-k={`o${seat}-d${r}-${c}`} className={t === null ? "" : "on"}>{t !== null && <Tile t={duelTile(t)} />}</s>))}</span>; }
function Board({ v, seat, size }: { v: DuelView; seat: number; size: number }) {
  const p = v.players[seat], c = Math.min(46, (size - 34) / 11.1);
  return <div className="az-me az-duel-me still" style={{ "--c": c + "px" } as React.CSSProperties}><div className="az-score"><b>{p.score}</b><small>分</small></div><div className="az-lines">{range(6).map(r => <div key={r} className="az-row"><Lines p={p} r={r} pre="b" /></div>)}</div><Dome p={p} pre="b" /><div className="az-dfoot"><div className="az-floor"><Foot p={p} pre="b" /></div><Chips p={p} /></div></div>;
}
const Tablets = ({ v, names }: { v: DuelView; names: string[] }) => <div className="az-tabl"><p>打完五轮后，两边都按这几块计分。右边是现在就结算能拿的分。</p>{v.tablets.map(t => { const x = TABLETS[t[0]][t[1]]; return <div key={t.join()}><span><b>{x.name}</b><small>{x.text}</small></span>{v.players.map((p, i) => <em key={i}><small>{names[i]}</small>{tabletScore(p, t)}</em>)}</div>; })}</div>;

type Sel = { sun: boolean; f: number; color: number };
type Pick = { i: number; id: number; slot: number | null; rot: number };
function Main({ v, seat, names, can, play, idle, dealing, say }: MainProps<DuelView>) {
  const [ref, box] = useBox<HTMLDivElement>(), [area, field] = useBox<HTMLDivElement>(), p = v.players[seat];
  const [sel, setSel] = useState<Sel | null>(null), [ask, setAsk] = useState<number | null>(null), [stack, setStack] = useState<{ line: number; order: number[] } | null>(null), [pl, setPl] = useState<Pick | null>(null), [chip, setChip] = useState<number | null>(null), [deck, setDeck] = useState(false), [info, setInfo] = useState(false);
  const clear = () => { setSel(null); setAsk(null); setStack(null); setPl(null); setChip(null); setDeck(false); };
  useEffect(clear, [v.stage, can]);
  const act = (a: DuelAction) => { play(a); clear(); }, turn = can && v.step !== "lay", taking = turn && v.step === "take" && !v.drawn, laying = can && v.step === "lay" && !p.done, look = turn && !!v.drawn?.look, plating = turn && (look || (!v.drawn && canPlate(v, p)));
  const n = !sel ? 0 : sel.sun ? cnt((sel.f === 4 ? v.big : v.small[sel.f]).sun, sel.color) : v.small.filter(f => topMoon(f) === sel.color).length + cnt(v.big.moon, sel.color), first = !!sel && !sel.sun && v.big.first && v.big.moon.includes(sel.color);
  const test = (r: number) => { if (!sel) return null; const why = r === BREAK ? null : duelLineBlock(p, r, sel.color); if (why) return { why, fit: 0, over: 0, need: 0, cost: 0 }; const free = r === BREAK ? 0 : r + 1 - p.lines[r].n, over = Math.max(0, n - free); return { why: null, fit: Math.min(free, n), over, need: free - n, cost: sum(COST.slice(p.broken.length, p.broken.length + over)) }; };
  const marks = !sel ? [] : range(6).flatMap(r => { const t = test(r), x = t && !t.why ? duelPreview(p, r, sel.color) : null; return x ? [{ ...x, full: t!.need <= 0 }] : []; });
  const send = (line: number, order?: number[]) => act(sel!.sun ? { t: "sun", f: sel!.f, color: sel!.color, line, ...(order ? { order } : {}) } : { t: "moon", color: sel!.color, line });
  const put = (line: number, sure = false) => {
    const t = test(line); if (!t || !sel) return; if (t.why) return say(t.why);
    if (!sure && t.over >= 2 && line !== BREAK) return setAsk(line);
    const rest = sel.sun && sel.f < 4 ? v.small[sel.f].sun.filter(c => c !== sel.color) : [];
    if (new Set(rest).size > 1) { setAsk(null); return setStack({ line, order: rest }); }
    send(line);
  };
  const { grab, over } = useDrag(k => { if (k?.startsWith("line")) put(+k.slice(4)); });
  const pick = (s: Sel) => () => { setAsk(null); setStack(null); setPl(null); setChip(null); setDeck(false); setSel(s); };
  const side = box.w > box.h * 1.12, bw = side ? Math.min(box.w * .55, 900) : box.w, c = Math.max(22, Math.min(side ? 76 : box.w > 700 ? 66 : 44, (bw - 34) / 11.1, side ? (box.h - 118) / 6.1 : (box.h * .5 - 92) / 6));
  const k = Math.min(field.w / 374, field.h / 344, 2.4), sp = 112 * k, bp = 138 * k, cx = field.w / 2, y0 = (field.h - 344 * k) / 2 + 118 * k, spots = [[-128, -58], [128, -58], [-128, 58], [128, 58]];
  const lit = (on: boolean) => sel ? on ? " up" : " dim" : "", moonLit = (t: number) => sel ? !sel.sun && sel.color === t ? " up" : " dim" : "";
  const sunTiles = (list: number[], f: number) => list.map((t, j) => { const m = list.length, a = m === 1 ? 0 : 2 * Math.PI * j / m - Math.PI / 2 - (m === 4 ? Math.PI / 4 : 0), r = [0, 0, .54, .62, .74, .9][m]; return <button type="button" key={j} className={"az-pick" + lit(!!sel?.sun && sel.f === f && sel.color === t)} disabled={!taking} aria-label={`日面的${NAME[t]}砖`} style={{ left: `calc(50% + ${Math.cos(a) * r}em)`, top: `calc(48% + ${Math.sin(a) * r}em)`, "--j": j } as React.CSSProperties} onPointerDown={e => taking && grab(e, { sprite: duelTile(t), n: cnt(list, t), size: c * 1.2 }, pick({ sun: true, f, color: t }))} onKeyDown={e => (e.key === "Enter" || e.key === " ") && pick({ sun: true, f, color: t })()}><Tile t={duelTile(t)} k={`f${f}-${j}`} /></button>; });
  const moonTile = (t: number, key: string, style: React.CSSProperties, top: boolean) => top ? <button type="button" key={key} className={"az-pick" + moonLit(t)} disabled={!taking} aria-label={`月面的${NAME[t]}砖`} style={style} onPointerDown={e => taking && grab(e, { sprite: duelTile(t), n: 1, size: c * 1.2 }, pick({ sun: false, f: -1, color: t }))} onKeyDown={e => (e.key === "Enter" || e.key === " ") && pick({ sun: false, f: -1, color: t })()}><Tile t={duelTile(t)} k={key} /></button> : <span key={key} className="az-pick" style={style}><Tile t={duelTile(t)} k={key} /></span>;
  const lay = laying ? layState(p, p.row) : null, market = look ? v.drawn!.ids : v.display, tryAt = pl && pl.slot !== null ? { slot: pl.slot, id: pl.id, rot: pl.rot } : undefined;
  let hint: React.ReactNode = v.step === "lay" && p.done && v.phase === "playing" ? "你贴完了，等对手" : idle, tone: "warn" | "go" | undefined = can ? "go" : undefined;
  if (ask !== null) { const t = test(ask)!; tone = "warn"; hint = <><span>会碎 {t.over} 块，扣 {t.cost} 分</span><button type="button" className="az-btn sm main" onClick={() => put(ask, true)}>就这样放</button><button type="button" className="az-btn sm" onClick={() => setAsk(null)}>换一行</button></>; }
  else if (stack) hint = <><span>剩下的叠起来，点谁谁在最上</span>{stack.order.map((t, i) => <button type="button" key={i + "-" + t} className={"az-stk" + (i === stack.order.length - 1 ? " top" : "")} aria-label={`把${NAME[t]}砖放到最上面`} onClick={() => { const o = [...stack.order]; o.push(...o.splice(i, 1)); setStack({ ...stack, order: o }); }}><Tile t={duelTile(t)} /></button>)}<button type="button" className="az-btn sm main" onClick={() => send(stack.line, stack.order)}>叠好</button></>;
  else if (sel) hint = <span>{NAME[sel.color]} ×{n}{first ? "，拿走先手（扣 2 分）" : ""}，放到哪一行？</span>;
  else if (pl) hint = pl.slot === null ? "放到穹顶的哪个空位？" : <><button type="button" className="az-btn sm" onClick={() => setPl({ ...pl, rot: (pl.rot + 1) % 4 })}>转一下</button><button type="button" className="az-btn sm main" onClick={() => act({ t: "plate", i: pl.i, slot: pl.slot!, rot: pl.rot })}>放这里</button></>;
  else if (chip !== null) hint = <><span>拿这枚筹码？可以补一行缺的砖</span><button type="button" className="az-btn sm main" onClick={() => act({ t: "chip", f: chip })}>拿走</button></>;
  else if (deck) hint = <><span>摸一张穹顶板{p.score > 0 ? "，付 1 分" : "，这次免费"}？</span><button type="button" className="az-btn sm main" onClick={() => act({ t: "draw" })}>摸</button><button type="button" className="az-btn sm" onClick={() => setDeck(false)}>不摸</button></>;
  else if (turn && v.drawn && !look) hint = <><span>摸了 {v.drawn.kinds.length} 张</span><button type="button" className="az-btn sm main" onClick={() => act({ t: "look" })}>翻开来选</button>{v.deckLeft > 0 && canDraw(v, p) && <button type="button" className="az-btn sm" onClick={() => act({ t: "draw" })}>再摸一张，付 1 分</button>}</>;
  else if (look) hint = "选一张放到穹顶，其余放回牌堆底";
  else if (turn && v.step === "init") hint = "先选一块穹顶板，放到你的穹顶";
  else if (taking) hint = "轮到你，拿砖" + (canPlate(v, p) ? "、放穹顶板" : "") + (p.took < 2 && v.small.some(f => f.up && f.chip !== null) ? "或拿筹码" : "");
  else if (lay) { const need = p.row + 1 - p.lines[p.row].n; hint = <><span>第 {p.row + 1} 行{lay.chips ? `差 ${need} 块，点亮着的格子用 ${lay.chips.length} 枚筹码补` : "：选一格贴上去"}</span>{lay.chips && <button type="button" className="az-btn sm" onClick={() => act({ t: "skip" })}>先不贴</button>}</>; }
  return <div className={"az-main az-duel" + (side ? " side" : "")} ref={ref} style={{ "--c": c + "px", "--k": k } as React.CSSProperties} onClick={e => { if ((sel || pl) && !(e.target as HTMLElement).closest("button,[data-drop]")) clear(); }}>
    <div className="az-field" ref={area}>{field.w > 0 && <>
      {v.small.map((f, i) => <Plate key={v.round + "-" + i} kind={f.sun.length ? 4 : 5} cls={(dealing ? "deal " : "") + (!f.sun.length && !f.moon.length && f.chip === null ? "empty" : "")} style={{ left: cx + spots[i][0] * k, top: y0 + spots[i][1] * k, "--p": sp + "px", "--i": i } as React.CSSProperties}>
        <div className="az-set4" style={{ fontSize: sp * .35 }}>{sunTiles(f.sun, i)}{f.moon.map((t, j) => moonTile(t, `n${i}-${j}`, { left: "50%", top: `calc(56% - ${j * .27}em)` }, j === f.moon.length - 1))}</div>
        {f.up && f.chip !== null && <button type="button" className={"az-chipb" + (chip === i ? " on" : "")} disabled={!taking || p.took >= 2} onClick={() => { clear(); setChip(i); }} aria-label="拿这枚筹码"><Chip id={f.chip} /></button>}</Plate>)}
      <Plate key={"big" + v.round} kind={v.big.sun.length ? 4 : 5} cls={dealing ? "deal" : ""} style={{ left: cx, top: y0, "--p": bp + "px", "--i": 4 } as React.CSSProperties}><div className="az-set4" style={{ fontSize: bp * (v.big.moon.length > 3 ? .27 : .3) }}>{sunTiles(v.big.sun, 4)}
        {v.big.first && <span className="az-pick" style={{ left: "50%", top: v.big.sun.length ? "48%" : "24%", ...(v.big.sun.length ? { fontSize: ".6em" } : {}) }}><Tile t={duelTile(-1)} k="m-1" /></span>}
        {v.big.moon.map((t, j, a) => { const up = a.length > 2 ? Math.ceil(a.length / 2) : a.length, row = j < up ? 0 : 1, m = row ? a.length - up : up, x = (row ? j - up : j) - (m - 1) / 2; return moonTile(t, `n4-${j}`, { left: `calc(50% + ${x * 1.04}em)`, top: `calc(${a.length > 2 ? 48 : 58}% + ${a.length > 2 ? row * 1.02 : 0}em)` }, true); })}</div></Plate>
      <div className={"az-market" + (plating ? " can" : "")} style={{ top: y0 + 128 * k, height: 96 * k, gap: 9 * k }}>{market.map((id, i) => id === null ? <span key={i} className="az-dbtn gone" /> : <button type="button" key={(look ? "k" : "") + i + "-" + id} className={"az-dbtn" + (pl?.i === i ? " on" : "")} disabled={!plating} onClick={() => { clear(); setPl({ i, id, slot: null, rot: 0 }); }} aria-label="选这块穹顶板"><Dome4 id={id} rot={pl?.i === i ? pl.rot : 0} /></button>)}
        {!look && <button type="button" className="az-dbtn deck" disabled={!taking || !canPlate(v, p) || !v.deckLeft || !canDraw(v, p)} onClick={() => { clear(); setDeck(true); }} aria-label={`穹顶板牌堆，还有 ${v.deckLeft} 张`}><span className="az-dtop"><Socket kind={v.deckTop === "special" ? DS : DJ} /></span><small>牌堆 {v.deckLeft}</small></button>}</div></>}
    </div>
    <div className="az-low"><Hint tone={tone}>{hint}</Hint>
      <div className={"az-me az-duel-me" + (sel ? " sel" : "") + (can ? " live" : "")}>
        <div className="az-score" data-k="score"><b>{p.score}</b><small>分</small></div>
        <div className="az-lines">{range(6).map(r => { const t = test(r); return <button type="button" key={r} className={"az-row" + (t ? t.why ? " no" : " can" : "") + (over === "line" + r || ask === r || stack?.line === r ? " over" : "") + (laying && p.row === r ? " now" : "")} data-drop={"line" + r} disabled={!sel} onClick={() => put(r)} aria-label={`第 ${r + 1} 行`}><Lines p={p} r={r} ghost={t && !t.why ? t.fit : 0} color={sel?.color} />{t && !t.why && <em className={"az-tag" + (t.over ? " bad" : t.need ? "" : " full")}>{t.over ? `碎 ${t.over}` : t.need ? `差 ${t.need}` : "放满"}</em>}</button>; })}</div>
        <Dome p={p} marks={marks} slots={!!pl} attempt={tryAt} onSlot={slot => pl && setPl(pl.slot === slot ? { ...pl, rot: (pl.rot + 1) % 4 } : { ...pl, slot })} row={lay ? p.row : undefined} cols={lay?.cols} onCol={col => act({ t: "lay", col })} />
        <div className="az-dfoot"><button type="button" className={"az-floor" + (sel ? " can" : "") + (over === "line6" ? " over" : "")} data-drop="line6" disabled={!sel} onClick={() => put(BREAK)} aria-label="直接放到碎砖区"><Foot p={p} risk={sel && over ? test(+over.slice(4))?.over ?? 0 : 0} /></button>
          {p.first && <span className="az-dfirst" data-k="first"><Tile t={duelTile(-1)} /></span>}<Chips p={p} />{v.round < 5 && <span className="az-tok" aria-label={`还能放 ${p.tokens} 块穹顶板`}>{range(2).map(i => <i key={i} className={i < p.tokens ? "" : "off"} />)}<small>穹顶板</small></span>}
          <button type="button" className="az-info" onClick={() => setInfo(true)}>计分板</button></div>
      </div></div>
    {info && <Sheet title="终局计分板" onClose={() => setInfo(false)}><Tablets v={v} names={names} /></Sheet>}</div>;
}
function art(v: DuelView, seat: number): Art {
  const p = v.players[seat], xy = (r: number, c: number) => ({ x: c + .5 + Math.floor(c / 2) * .06, y: r + .5 + Math.floor(r / 2) * .06 });
  return { w: 6.12, h: 6.16, beds: range(9).flatMap(s => { const pl = p.plates[s], r0 = Math.floor(s / 3) * 2, c0 = s % 3 * 2, mid = { x: xy(r0, c0).x + .5, y: xy(r0, c0).y + .5 };
      return pl ? [{ ...mid, size: 2, fill: "#fbf3e0", line: "#c99b4e", flat: true }, ...plateCells(pl.id, pl.rot).map((kind, i) => ({ ...xy(r0 + (i >> 1), c0 + (i & 1)), size: .96, r: .44, fill: kind === DS ? "#f0cd7c" : "#d9c8a2", ...(kind < 5 ? { img: "duel-print" as const, i: kind } : {}) }))] : [{ ...mid, size: 1.96, fill: "#cbb48a" }]; }),
    tiles: p.dome.flatMap((row, r) => row.flatMap((t, c) => t === null ? [] : [{ t: duelTile(t), ...xy(r, c) }])) };
}
export const Duel: Edition<DuelView> = {
  Main, Mini, Aside, Board, art, script, material: "disc",
  did: (e: any) => e.k === "take" ? { ts: [[duelTile(e.color), e.num]] } : e.k === "plate" ? { text: "放穹顶板" } : e.k === "chip" ? { text: "拿筹码" } : e.k === "lay" ? { ts: [[duelTile(e.color), 1]], text: "+" + e.pts } : null,
  note: (v, i) => { const p = v.players[i]; return v.step === "lay" ? (p.done ? "贴完了" : "正在贴") : p.broken.length ? `碎 ${p.broken.length}` : `筹码 ${p.chips.length}`; },
  log: (e: any, name) => {
    const w = name(e.seat);
    switch (e.k) {
      case "deal": return `第 ${e.round} 轮，${name(e.first)}先手`;
      case "take": return `${w}从${e.sun ? (e.from[0] === 4 ? "大工厂日面" : "小工厂日面") : "月面"}拿了 ${e.num} 块${NAME[e.color]}砖，${e.line === BREAK ? "放进碎砖区" : `放到第 ${e.line + 1} 行`}${e.dropped && e.line !== BREAK ? `，碎了 ${e.dropped} 块` : ""}${e.first ? "，拿走先手标记" : ""}`;
      case "plate": return `${w}放了一块穹顶板`;
      case "draw": return `${w}付 1 分摸穹顶板`;
      case "chip": return `${w}拿了一枚筹码`;
      case "lay": return `${w}在第 ${e.row + 1} 行贴了${NAME[e.color]}砖，得 ${e.pts} 分${e.chips.length ? `（用了 ${e.chips.length} 枚筹码）` : ""}`;
      case "special": return `${w}围出一块特殊砖，得 ${e.pts} 分`;
      case "drop": return `${w}第 ${e.row + 1} 行贴不上，碎了 ${e.num} 块`;
      case "floor": return `${w}扣 ${-e.pts} 分`;
      default: return null;
    }
  },
  intro: ["轮到你时做一件事：拿同色砖、放一块穹顶板，或拿一枚筹码。", "日面拿走一种颜色后，剩下的叠起来变成月面。拿月面时，桌上所有露在最上面的同色砖一起拿走。", "砖要贴进穹顶上印着同色的格子，所以先把穹顶板铺好。每轮能放 2 块。"],
};
