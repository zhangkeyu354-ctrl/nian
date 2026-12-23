/** 夏日行宫与琉璃亭牌桌 */
import React, { useEffect, useMemo, useState } from "react";
import { PAV_GOALS, bestKeep, builtOf, cellBlock, goalMet, numberDone, numberPoints, pavCost, pavFixed, setPoints, starPoints, structures, wildOf, wildOrder, wildRange, type PavAction, type PavBoard, type PavView, type Stars, type StructKind } from "../../../../packages/shared/src/az/pavilion.ts";
import { numberLeft, pavPreview } from "../../../../packages/shared/src/az/preview.ts";
import { Hint, Pile, Pools, Sheet, range, sourceKeys, sum, tally, useBox, useDrag, type Edition, type MainProps, type PoolSel } from "./kit.tsx";
import { Tile, baseTile, pavTile } from "./Tile.tsx";
import type { Fx } from "./fx.ts";
import type { Art } from "./Mosaic.tsx";
import type { Move, Script } from "./stage.ts";

const NAME = ["紫", "绿", "橙", "黄", "蓝", "红"], INK = ["#a4349b", "#6bb02b", "#ee6a22", "#ecc01c", "#2f7fe0", "#d6282b"];
const BUILD: Record<StructKind, string> = { pillar: "柱子", statue: "雕像", window: "窗", fountain: "喷泉" };
/* 坐标单位是砖的边长，原点在板心，y 向下 */
const dir = (deg: number, r: number): [number, number] => [Math.sin(deg * Math.PI / 180) * r, -Math.cos(deg * Math.PI / 180) * r];
const STAR = [...range(6).map(i => dir(-30 + 60 * i, 3)), [0, 0] as [number, number]];
const cellAt = (star: number, cell: number): [number, number] => { const [x, y] = dir(cell * 60, .866); return [STAR[star][0] + x, STAR[star][1] + y]; };
const poly = (star: number, cell: number) => { const [ox, oy] = STAR[star]; return [[0, 0], dir(cell * 60 - 30, 1), dir(cell * 60, 1.732), dir(cell * 60 + 30, 1)].map(([x, y]) => `${(ox + x).toFixed(3)},${(oy + y).toFixed(3)}`).join(" "); };
const placeOf = (k: StructKind, i: number) => { const d = -30 + 60 * i; return k === "pillar" ? dir(d, 1.5) : k === "statue" ? dir(d + 30, 2.6) : k === "window" ? [STAR[i][0] + dir(d, 1.42)[0], STAR[i][1] + dir(d, 1.42)[1]] : dir(d + 30, 3.95); };
const SHAPE: Record<StructKind, string> = { pillar: "M-.3-.42H.3V-.28H.22V.28H.3V.42H-.3V.28H-.22V-.28H-.3Z", statue: "M0-.44A.17.17 0 01.12-.15C.3-.1.34.1.34.42H-.34C-.34.1-.3-.1-.12-.15A.17.17 0 010-.44Z", window: "M-.3.42V-.1A.3.32 0 01.3-.1V.42Z", fountain: "M0-.46C.2-.2.34 0 .34.14A.34.3 0 01-.34.14C-.34 0-.2-.2 0-.46Z" };
const W = 9.3, H = 8.96;

export function StarBoard({ b, stars, u, pre = "", hot, pick, sel, ghost }: { b: PavBoard; stars: Stars; u: number; pre?: string; hot?: Set<string>; pick?: (star: number, cell: number) => void; sel?: string; ghost?: number }) {
  const built = useMemo(() => new Set(builtOf(b, stars).map(x => x.kind + x.i)), [b, stars]);
  return <div className="az-stars" style={{ width: W * u, height: H * u, fontSize: u }}>
    <svg viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} aria-hidden={!pick}>
      {range(7).map(s => <circle key={s} cx={STAR[s][0]} cy={STAR[s][1]} r="1.74" fill={s === 6 ? "#e3c98b" : pavFixed(b, s, 0) === null ? "#cdd8dc" : INK[pavFixed(b, s, 0)!]} opacity=".13" />)}
      {structures(b).map(x => { const [cx, cy] = placeOf(x.kind, x.i), on = built.has(x.kind + x.i); return <g key={x.kind + x.i} transform={`translate(${cx} ${cy})`} data-k={`${pre}b${x.kind}${x.i}`} className={"az-st" + (on ? " on" : "")}><path d={SHAPE[x.kind]} /><text y={x.kind === "pillar" ? .13 : .3}>+{x.gain}</text></g>; })}
      {range(42).map(k => { const s = Math.floor(k / 6), c = k % 6, f = pavFixed(b, s, c), id = s + "-" + c, open = hot?.has(id), [tx, ty] = cellAt(s, c); return stars[s][c] !== null ? null : <g key={k} className={"az-pc" + (open ? " open" : hot ? " shut" : "") + (sel === id ? " sel" : "")} onClick={open ? () => pick!(s, c) : undefined} {...(open ? { role: "button", tabIndex: 0, "aria-label": `第 ${s + 1} 颗星，要 ${pavCost(b, s, c)} 块`, onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && pick!(s, c) } : {})}>
        <polygon points={poly(s, c)} style={{ "--k": f === null ? "#b9ab8b" : INK[f] } as React.CSSProperties} data-k={`${pre}q${id}`} /><text x={tx} y={ty + .21}>{pavCost(b, s, c)}</text></g>; })}
    </svg>
    {range(42).map(k => { const s = Math.floor(k / 6), c = k % 6, t = stars[s][c], g = sel === s + "-" + c && ghost !== undefined; if (t === null && !g) return null; const [x, y] = cellAt(s, c); return <Tile key={k} t={pavTile(t ?? ghost!, c)} k={`${pre}c${s}-${c}`} cls={t === null ? "soon" : ""} style={{ position: "absolute", left: (x + W / 2 - .5) + "em", top: (y + H / 2 - .5) + "em" }} />; })}
  </div>;
}
const clone = <T,>(x: T): T => structuredClone(x);
export const script: Script<PavView> = (v, e: any, next, me) => {
  if (e.k === "deal") return { view: next, deal: true, wait: 900, toast: `这一轮${NAME[e.wild]}砖是百搭` };
  if (e.k === "end") return { view: next, wait: 700 };
  if (e.k === "placing") { const w = clone(v); w.step = "place"; w.turn = w.nextFirst; return { view: w, toast: "砖拿完了，轮流贴砖", wait: 600 }; }
  const w = clone(v), p = w.players[e.seat], mine = e.seat === me, to = (k: string) => mine ? k : `o${e.seat}`;
  const after = () => { if (!w.picks && w.step === "place" && !w.players.every(x => x.passed)) do w.turn = (w.turn + 1) % w.ids.length; while (w.players[w.turn].passed); };
  if (e.k === "take") {
    const src = sourceKeys(e.from < 0 ? w.center : w.factories[e.from], e.from), moves: Move[] = [];
    (e.got as number[]).forEach((c, i) => { p.hand[c]++; moves.push({ tile: pavTile(c), from: src(c), to: to("h" + c), delay: i * 65 }); });
    (e.rest as number[]).forEach((c, i) => moves.push({ tile: pavTile(c), from: src(c), to: "m" + c, delay: 110 + i * 40, quiet: i > 1 }));
    if (e.from < 0) for (const c of e.got) w.center.splice(w.center.indexOf(c), 1); else { w.factories[e.from] = []; w.center.push(...e.rest); }
    if (e.first) { w.centerFirst = false; w.nextFirst = e.seat; p.score -= e.lost; moves.push({ tile: baseTile(-1), from: "m-1", to: to("score"), delay: 60 }); }
    w.turn = (w.turn + 1) % w.ids.length;
    return { view: w, moves, ...(e.lost ? { gain: [{ at: to("score"), text: "−" + e.lost, bad: true }] } : {}) };
  }
  if (e.k === "place") {
    const wild = wildOf(w), old = p.score; p.hand[e.color] -= e.paid[0]; p.hand[wild] -= e.paid[1]; p.stars[e.star][e.cell] = e.color; p.score = old + e.pts; p.goals.push(...e.goals); w.goals = w.goals.filter(g => !e.goals.includes(g));
    const bonus = sum(e.built.map((x: any) => x[2])) + e.goals.length; w.picks = Math.min(bonus, w.supply.filter(t => t !== null).length); after();
    const pre = mine ? "" : `o${e.seat}-`, what = [...e.built.map((x: any) => "围满" + BUILD[x[0] as StructKind]), ...e.goals.map((g: number) => PAV_GOALS[g])];
    const fx: Fx[] = [], b = w.config.board, num = pavCost(b, e.star, e.cell), sp = starPoints(b), star = p.stars[e.star], near = (k: StructKind, i: number) => { const [x, y] = placeOf(k, i); return range(42).filter(j => { const [a, c] = cellAt(Math.floor(j / 6), j % 6); return p.stars[Math.floor(j / 6)][j % 6] !== null && Math.hypot(a - x, c - y) < 1.75; }).map(j => `c${Math.floor(j / 6)}-${j % 6}`); };
    if (mine) {
      e.built.forEach(([k, i, gain]: [StructKind, number, number]) => fx.push({ kind: k === "fountain" ? "ripple" : "bloom", keys: near(k, i), from: `b${k}${i}`, colors: k === "fountain" ? ["#a8e2ff"] : ["#ffd27a", "#fff1cd"], text: `围满${BUILD[k]}，拿 ${gain} 块` }));
      if (e.run.length === 6) { const one = star.every(t => t === star[0]), all = new Set(star).size === 6; fx.push({ kind: "star", keys: range(6).map(c => `c${e.star}-${c}`), colors: [INK[e.color]], text: one ? `${NAME[star[0]!]}星拼满，终局 +${sp.colors[star[0]!]}` : all ? `六色星拼满，终局 +${sp.multi}` : "一颗星拼满" }); }
      if (numberDone(b, p.stars, num)) fx.push({ kind: "bloom", keys: range(42).filter(j => pavCost(b, Math.floor(j / 6), j % 6) === num).map(j => `c${Math.floor(j / 6)}-${j % 6}`), from: "c6-0", colors: ["#ffd27a", "#fff1cd"], text: `数字 ${num} 全盖满，终局 +${numberPoints(b)[num - 1]}` });
    }
    return { view: w, fx, moves: mine ? [{ tile: pavTile(e.color, e.cell), from: "h" + e.color, to: `c${e.star}-${e.cell}`, ms: 520 }] : [], shine: e.run.map((c: number) => `${pre}c${e.star}-${c}`), gain: [{ at: mine ? `c${e.star}-${e.cell}` : `o${e.seat}`, text: "+" + e.pts }], sound: bonus || e.run.length === 6 ? "big" : "score", wait: 420, ...(bonus ? { toast: `${what.join("、")}，可拿 ${w.picks} 块补给砖` } : {}) };
  }
  if (e.k === "pick") { w.supply[e.i] = null; p.hand[e.tile]++; w.picks--; after(); return { view: w, moves: [{ tile: pavTile(e.tile), from: "s" + e.i, to: to("h" + e.tile) }] }; }
  if (e.k === "pass") { p.hand = [...e.keep]; p.passed = true; p.score -= e.lost; after(); return { view: w, wait: 300, ...(e.lost ? { gain: [{ at: to("score"), text: "−" + e.lost, bad: true }], sound: "bad" as const } : {}) }; }
  return null;
};

function Mini({ v, seat }: { v: PavView; seat: number }) {
  return <svg className="az-mini-star" viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} aria-hidden="true">{range(42).map(k => { const s = Math.floor(k / 6), c = k % 6, t = v.players[seat].stars[s][c], f = pavFixed(v.config.board, s, c); return <polygon key={k} data-k={`o${seat}-c${s}-${c}`} points={poly(s, c)} fill={t !== null ? INK[t] : f === null ? "#b9ab8b" : INK[f]} opacity={t !== null ? 1 : .3} stroke="#fffdf6" strokeWidth=".1" />; })}</svg>;
}
const Aside = ({ v, seat }: { v: PavView; seat: number }) => <span className="az-aside pav">{range(6).map(c => <i key={c} className={v.players[seat].hand[c] ? "" : "none"}><Tile t={pavTile(c)} /><b>{v.players[seat].hand[c] || ""}</b></i>)}</span>;
const Hand = ({ hand, wild }: { hand: number[]; wild: number }) => <div className="az-hand still">{range(6).map(c => <span key={c} className={"az-hp" + (hand[c] ? "" : " none") + (c === wild ? " wild" : "")}>{hand[c] ? <Pile t={pavTile(c)} n={hand[c]} /> : <Tile t={pavTile(c)} cls="ghost" />}</span>)}</div>;
function Board({ v, seat, size }: { v: PavView; seat: number; size: number }) {
  const p = v.players[seat];
  return <div className="az-me az-pav-me still" style={{ width: size }}><div className="az-pav-head"><b>{p.score}</b><small>分</small><Hand hand={p.hand} wild={wildOf(v)} /></div><StarBoard b={v.config.board} stars={p.stars} u={(size - 22) / W} pre="x" /></div>;
}
function Bonus({ v, seat, names }: { v: PavView; seat: number; names: string[] }) {
  const b = v.config.board, p = v.players[seat], sp = starPoints(b), np = numberPoints(b), starLeft = (c: number) => Math.min(...range(7).filter(s => (s < 6 || pavFixed(b, 0, 0) === null) && range(6).every(i => p.stars[s][i] === c || (p.stars[s][i] === null && (pavFixed(b, s, i) ?? c) === c))).map(s => p.stars[s].filter(t => t === null).length));
  return <div className="az-bonus"><h3>百搭顺序</h3><div className="az-order">{wildOrder(v.config).map((c, i) => <span key={i} className={i + 1 === v.round ? "now" : i + 1 < v.round ? "past" : ""}><Tile t={pavTile(c)} /><b>第{i + 1}轮</b></span>)}</div>
    <h3>终局：拼满一颗星</h3><div className="az-chips">{range(6).map(c => <span key={c} className={p.stars.some(s => s.every(t => t === c)) ? "ok" : ""}><i style={{ background: INK[c] }} />{NAME[c]}星 <b>{sp.colors[c]}</b>{starLeft(c) > 0 && starLeft(c) < 7 && <small>差 {starLeft(c)}</small>}</span>)}<span>六色星 <b>{sp.multi}</b></span></div>
    <h3>终局：盖满所有同一个数字</h3><div className="az-chips">{np.map((x, i) => <span key={i} className={numberDone(b, p.stars, i + 1) ? "ok" : ""}>数字 {i + 1} <b>{x}</b>{numberLeft(b, p.stars, i + 1) > 0 && <small>差 {numberLeft(b, p.stars, i + 1)}</small>}</span>)}{setPoints(b) > 0 && <span>柱、像、窗、泉各一座 <b>{setPoints(b)}</b></span>}</div>
    {v.config.goals && <><h3>目标：先完成的人多拿 1 块补给砖</h3><ul>{PAV_GOALS.map((t, g) => { const who = v.players.findIndex(x => x.goals.includes(g)); return <li key={g} className={who >= 0 ? "past" : ""}>{t}{who >= 0 ? `　${names[who]}` : goalMet(b, p, g) ? "　已达成" : ""}</li>; })}</ul></>}</div>;
}

type Opt = { color: number; wild: number };
function Main({ v, seat, names, can, play, idle, dealing }: MainProps<PavView>) {
  const [ref, box] = useBox<HTMLDivElement>(), [area, field] = useBox<HTMLDivElement>(), p = v.players[seat], b = v.config.board, wild = wildOf(v), last = v.round >= 6;
  const [sel, setSel] = useState<PoolSel | null>(null), [cell, setCell] = useState<[number, number] | null>(null), [only, setOnly] = useState<number | null>(null), [keep, setKeep] = useState<number[] | null>(null), [info, setInfo] = useState(false);
  useEffect(() => { setSel(null); setCell(null); setKeep(null); setOnly(null); }, [v.stage, can]);
  const taking = can && v.step === "take", placing = can && v.step === "place" && !v.picks, picking = can && v.picks > 0, isPlace = v.step === "place";
  const poolOf = (from: number) => from < 0 ? v.center : v.factories[from], lone = (from: number) => poolOf(from).every(t => t === wild);
  const options = (s: number, c: number): Opt[] => range(6).filter(k => p.hand[k] > 0 && !cellBlock(b, p.stars, s, c, k)).flatMap(color => { const r = wildRange(v, p.hand, color, pavCost(b, s, c)); return r ? range(r[1] - r[0] + 1).map(i => ({ color, wild: r[0] + i })) : []; });
  const hot = useMemo(() => { const set = new Set<string>(); if (placing && !keep) for (const s of range(7)) for (const c of range(6)) if (options(s, c).some(o => only === null || o.color === only)) set.add(s + "-" + c); return set; }, [v, placing, only, keep]);
  const take = (s: PoolSel) => { play({ t: "take", ...s } satisfies PavAction); setSel(null); };
  const { grab, over } = useDrag(k => { if (k === "hand" && sel) take(sel); });
  const count = sel ? (lone(sel.from) ? 1 : poolOf(sel.from).filter(t => t === sel.color).length) : 0, extra = !!sel && sel.color !== wild && poolOf(sel.from).includes(wild), cost = sel && sel.from < 0 && v.centerFirst ? Math.min(p.score - 1, count + (extra ? 1 : 0)) : 0;
  const opts = cell ? options(...cell).filter(o => only === null || o.color === only) : [], kept = keep ? sum(keep) : 0, total = sum(p.hand);
  const stop = () => { if (last || total <= 4) return setKeep(last ? Array(6).fill(0) : [...p.hand]); setKeep(bestKeep(v, p)); };
  const side = box.w > box.h * 1.12, chrome = 122, u = side ? Math.min((box.w * .56 - 22) / W, (box.h - chrome - 8) / H, 78) : Math.min((box.w - 20) / W, (isPlace ? box.h - chrome - 118 : box.h * (v.factories.length > 7 ? .42 : .45)) / H, 62);
  const big = Math.min(box.w, box.h) > 600, m = Math.min(big ? 50 : side ? 42 : 33, field.w * .083, field.h * .1);
  let hint: React.ReactNode = idle, tone: "go" | "warn" | undefined = can ? "go" : undefined;
  if (keep) { tone = "warn"; hint = <><span>{last ? (total ? `剩下 ${total} 块，扣 ${Math.min(p.score - 1, total)} 分` : "贴完了") : total <= 4 ? (total ? `手里 ${total} 块都留到下一轮` : "手里没有砖了") : `点手牌选要留的砖（${kept}/4），其余扣 ${Math.min(p.score - 1, total - kept)} 分`}</span><button type="button" className="az-btn sm main" onClick={() => { play({ t: "pass", keep } satisfies PavAction); setKeep(null); }}>停手</button><button type="button" className="az-btn sm" onClick={() => setKeep(null)}>再想想</button></>; }
  else if (picking) hint = `从补给里选 ${v.picks} 块砖`;
  else if (sel) hint = <><span>{NAME[sel.color]} ×{count}{extra ? "，带 1 块百搭" : ""}{cost > 0 ? `，扣 ${cost} 分并先手` : ""}</span><button type="button" className="az-btn sm main" onClick={() => take(sel)}>拿走</button></>;
  else if (cell && opts.length) { const xs = opts.map(o => pavPreview(v, p, cell[0], cell[1], o.color)), x = xs[0], same = xs.every(y => y.end === x.end), many = opts.length > 2, worth = <span>得 {x.pts} 分{x.picks > 0 && `，补 ${x.picks} 块`}{same && x.end > 0 && `，终局 +${x.end}`}{many && "，选一种付法"}</span>; hint = <>{!many && worth}<span className={"az-pay" + (many ? " many" : "")}>{many && worth}{opts.map((o, i) => { const n = pavCost(b, ...cell) - o.wild; return <button type="button" key={i} className={"az-btn sm" + (i ? "" : " main")} aria-label={`用 ${n} 块${NAME[o.color]}砖${o.wild ? `和 ${o.wild} 块百搭` : ""}贴上`} onClick={() => { play({ t: "place", star: cell[0], cell: cell[1], ...o } satisfies PavAction); setCell(null); }}><Tile t={pavTile(o.color)} />{n}{o.wild > 0 && <><Tile t={pavTile(wild)} />{o.wild}</>}{!same && xs[i].end > 0 && <small>终局 +{xs[i].end}</small>}{opts.length === 1 && "　贴上"}</button>; })}{many && <button type="button" className="az-btn sm" onClick={() => setCell(null)}>换一格</button>}</span></>; }
  else if (taking) hint = "轮到你，拿一种颜色的砖";
  else if (placing) hint = <><span>{hot.size ? "点亮着的格子贴砖" : "没有能贴的格子了"}</span><button type="button" className={"az-btn sm" + (hot.size ? "" : " main")} onClick={stop}>停手</button></>;
  const supply = <div className={"az-supply" + (picking ? " open" : "")} style={{ fontSize: Math.min(big ? 92 : 62, field.w / 7.9, (field.h - 26) / 4.1) }}><small>补给</small>{v.supply.map((t, i) => <button type="button" key={i} disabled={!picking || t === null} aria-label={t === null ? "空" : `拿补给里的${NAME[t]}砖`} onClick={() => play({ t: "pick", i } satisfies PavAction)} data-k={"s" + i}>{t !== null && <Tile t={pavTile(t)} />}</button>)}</div>;
  return <div className={"az-main az-pav" + (side ? " side" : "")} ref={ref} style={{ "--u": u + "px" } as React.CSSProperties} onClick={e => { if ((sel || cell) && !(e.target as Element).closest("button,[data-drop],.az-pc.open,.az-hint,.az-sheet-bg")) { setSel(null); setCell(null); } }}>
    <div className={"az-field" + (isPlace ? " supply" : "")} ref={area}>{field.w > 0 && (isPlace ? supply : <Pools box={field} plates={v.factories} center={v.center} first={v.centerFirst} firstTile={baseTile(-1)} sprite={pavTile} unit={.282} band={m * 2.5} max={Math.min(field.w * .37, field.h * .38, big ? 250 : side ? 215 : 150)} m={m} core={[m * 5.6, m * 4.2]} kind={2} round={v.round} dealing={dealing} can={taking} name={t => NAME[t] + "砖"}
      arrange={j => { const c = [5, 1, 4, 2][j % 4], [x, y] = dir(c * 60, .92); return { x, y, turn: c }; }}
      state={(from, t) => !sel ? "" : sel.from === from && (t === sel.color || t === wild) ? " up" : " dim"}
      grab={(e, from, color) => { const c = color === wild && !lone(from) ? null : color; if (c === null) return; const now = { from, color: c }; if (e) grab(e, { sprite: pavTile(c), n: poolOf(from).filter(t => t === c).length, size: 34 }, () => setSel(now)); else setSel(now); }} />)}</div>
    <div className="az-low"><Hint tone={tone}>{hint}</Hint>
      <div className={"az-me az-pav-me" + (can ? " live" : "")}>
        <div className={"az-pav-head" + (over === "hand" ? " over" : "")} data-drop="hand"><div data-k="score"><b>{p.score}</b><small>分</small></div>
          <div className="az-hand">{range(6).map(c => { const n = p.hand[c], k = keep?.[c]; return <button type="button" key={c} data-k={"h" + c} disabled={!(placing && n)} aria-pressed={only === c} className={"az-hp" + (n ? "" : " none") + (c === wild ? " wild" : "") + (only === c ? " up" : only !== null ? " off" : "")} aria-label={`手里 ${n} 块${NAME[c]}砖${c === wild ? "，本轮百搭" : ""}`} onClick={() => { if (keep && total > 4 && !last) { const x = [...keep]; x[c] = x[c] < n && kept < 4 ? x[c] + 1 : 0; setKeep(x); } else if (!keep) { setCell(null); setOnly(only === c ? null : c); } }}>{n ? <Pile t={pavTile(c)} n={n} /> : <Tile t={pavTile(c)} cls="ghost" />}{keep && n > 0 && <em>留{k}</em>}</button>; })}</div>
          <button type="button" className="az-info" onClick={() => setInfo(true)} aria-label="百搭顺序和终局奖励">奖励</button></div>
        <StarBoard b={b} stars={p.stars} u={u} hot={placing && !keep ? hot : undefined} pick={(s, c) => setCell([s, c])} sel={cell?.join("-")} ghost={opts[0]?.color} />
      </div></div>
    {info && <Sheet title="百搭与奖励" onClose={() => setInfo(false)}><Bonus v={v} seat={seat} names={names} /></Sheet>}</div>;
}
function art(v: PavView, seat: number): Art {
  const b = v.config.board, { stars } = v.players[seat], built = new Set(builtOf(b, stars).map(x => x.kind + x.i)), at = ([x, y]: [number, number]) => ({ x: x + W / 2, y: y + H / 2 });
  return { w: W, h: H, beds: [...structures(b).map(x => { const on = built.has(x.kind + x.i); return { ...at(placeOf(x.kind, x.i) as [number, number]), path: SHAPE[x.kind], fill: on ? "#d9a03e" : "#cdb88c", line: on ? "#8b5a1a" : undefined, flat: on }; }),
      ...range(42).map(k => { const s = Math.floor(k / 6), c = k % 6, f = pavFixed(b, s, c), [x, y] = cellAt(s, c); return { ...at([x, y]), pts: poly(s, c).split(" ").map(q => { const [a, d] = q.split(",").map(Number); return [a + W / 2, d + H / 2] as [number, number]; }), fill: f === null ? "#c9b68e" : INK[f], alpha: f === null ? .8 : .3 }; })],
    tiles: range(42).flatMap(k => { const s = Math.floor(k / 6), c = k % 6, t = stars[s][c]; return t === null ? [] : [{ t: pavTile(t, c), ...at(cellAt(s, c)) }]; }) };
}
export const Pavilion: Edition<PavView> = {
  did: (e: any) => e.k === "take" ? { ts: tally(e.got, pavTile) } : e.k === "place" ? { ts: [[pavTile(e.color), 1]], text: "+" + e.pts } : e.k === "pass" ? { text: "停手" } : null,
  Main, Mini, Aside, Board, art, script, material: "tile",
  note: (v, i) => { const p = v.players[i]; return p.passed && v.step === "place" ? "已停手" : `手里 ${sum(p.hand)}`; },
  log: (e: any, name) => {
    const w = name(e.seat);
    switch (e.k) {
      case "deal": return `第 ${e.round} 轮，${NAME[e.wild]}砖是百搭，${name(e.first)}先手`;
      case "take": return `${w}拿了 ${e.got.map((c: number) => NAME[c]).join("、")}${e.first ? `，拿走先手，扣 ${e.lost} 分` : ""}`;
      case "place": return `${w}贴了一块${NAME[e.color]}砖，得 ${e.pts} 分${e.built.length ? "，" + e.built.map((x: any) => "围满" + BUILD[x[0] as StructKind]).join("、") : ""}${e.goals.length ? "，完成目标：" + e.goals.map((g: number) => PAV_GOALS[g]).join("、") : ""}`;
      case "pick": return `${w}从补给拿了一块${NAME[e.tile]}砖`;
      case "pass": return `${w}停手，留 ${sum(e.keep)} 块${e.lost ? `，扣 ${e.lost} 分` : ""}`;
      default: return null;
    }
  },
  intro: ["每轮有一种颜色是百搭。拿砖时拿走同色的全部；盘里有百搭，要顺带拿走一块。", "砖拿完后轮流贴：格子上的数字是要付几块，其中一块贴上去。同一颗星里相连越多，分越高。", "围满柱子、雕像或窗，马上能从补给里多拿砖。手里最多留 4 块到下一轮。"],
};
