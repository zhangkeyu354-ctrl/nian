/** 五张牌桌共用的零件：量尺寸、围圈摆盘、拖砖、叠砖、提示行、弹层。 */
import type { Art } from "./Mosaic.tsx";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AzEvent, AzMove } from "../../../../packages/shared/src/az/index.ts";
import type { AzView } from "../../../../packages/shared/src/az-protocol.ts";
import { Tile, spriteStyle, type Sprite } from "./Tile.tsx";
import type { Script } from "./stage.ts";
import { lift, type setMaterial } from "./sfx.ts";

export interface MainProps<V> {
  v: V; seat: number; names: string[]; dealing: boolean;
  /** 现在能不能操作（轮到自己、演出已结束） */
  can: boolean; play: (m: AzMove) => void; say: (text: string) => void;
  /** 没轮到自己时的那句话，带剩余时间 */
  idle: string;
}
/** 对手刚做的事：ts 是拿了哪几种砖、各几块（颜色不同要分开写），text 是补充的字 */
export interface Did { ts?: [Sprite, number][]; text?: string }
/** 把一把砖按种类数清楚 */
export const tally = (list: number[], sprite: (t: number) => Sprite): [Sprite, number][] => [...new Set(list)].map(t => [sprite(t), list.filter(x => x === t).length]);
export interface Edition<V extends AzView = any> {
  Main: React.FC<MainProps<V>>; Mini: React.FC<{ v: V; seat: number }>; Board: React.FC<{ v: V; seat: number; size: number }>;
  /** 只有一个对手时，信息条右边放得下的：他手里和准备行上的砖 */
  Aside?: React.FC<{ v: V; seat: number }>;
  script: Script<V>; log: (e: AzEvent, name: (seat: number) => string) => string | null; material: Parameters<typeof setMaterial>[0];
  /** 结算时那幅成品画 */
  art: (v: V, seat: number) => Art;
  /** 对手条上分数旁边的小字 */
  note?: (v: V, seat: number) => string;
  /** 他刚做了什么：挂在对手条上，直到他下一次动手 */
  did?: (e: any) => Did | null;
  /** 开局头三句话 */
  intro: [string, string, string];
}
export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null), [box, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!; const read = () => set(b => { const w = el.clientWidth, h = el.clientHeight; return b.w === w && b.h === h ? b : { w, h }; });
    read(); const o = new ResizeObserver(read); o.observe(el); return () => o.disconnect();
  }, []);
  return [ref, box] as const;
}
/** 把 n 个圆盘围成一圈，中间留给桌面中央；返回能放下的最大盘径 */
/** 圆盘排位：先试围成一圈，再试上下分成几排、中央横着留一条。哪种能让盘子更大就用哪种。
 *  返回每个盘的圆心（顺时针），以及中央那堆砖的位置和能用的宽度 */
const ROWS: Record<number, number[][][]> = { 4: [[[2], [2]]], 5: [[[2], [3]], [[3], [2]]], 6: [[[3], [3]]], 7: [[[3, 2], [2]], [[3], [2, 2]], [[3], [4]]], 8: [[[3, 2], [3]], [[4], [4]]], 9: [[[4], [5]], [[3, 2], [2, 2]], [[2, 3], [2, 2]], [[3, 3], [3]]] };
export function ring(n: number, w: number, h: number, max: number, core: (p: number) => [number, number], band = 0) {
  const a = circle(n, w, h, max, core); let best = { p: a.ring ? a.p * 1.05 : a.p, pts: a.pts, cy: a.ring ? h / 2 : h - band / 2, cw: a.ring ? 0 : w, ring: a.ring };
  if (band) for (const [up, low] of ROWS[n] ?? []) {
    const wide = Math.max(...up, ...low), rows = up.length + low.length;
    let p = Math.floor(Math.min(max, (w - 2) / wide / 1.015));
    // 相邻两排个数差一个时错开半格，可以挨得更近
    const gap = (x: number, y: number) => (Math.abs(x - y) === 1 ? .9 : 1.02), tall = (k: number) => k * (2 + up.slice(1).reduce((s, r, i) => s + gap(r, up[i]), 0) + low.slice(1).reduce((s, r, i) => s + gap(r, low[i]), 0)) + band;
    while (p > 40 && tall(p) > h - 4) p--;
    if (p <= best.p) continue;
    const air = Math.min(p * .34, (h - tall(p)) / (rows + 1)), pts: [number, number][] = [], line = (m: number, y: number) => { for (let i = 0; i < m; i++) pts.push([w / 2 + (i - (m - 1) / 2) * Math.min(p * 1.14, (w - p) / Math.max(1, wide - 1)), y]); };
    let y = (h - tall(p) - air * rows) / 2 + p / 2; up.forEach((m, i) => { if (i) y += p * gap(m, up[i - 1]) + air; line(m, y); }); const cy = y + p / 2 + air / 2 + band / 2; y += p + air + band; low.forEach((m, i) => { if (i) y += p * gap(m, low[i - 1]) + air; line(m, y); });
    pts.sort((q, r) => { const f = ([a, b]: [number, number]) => (Math.atan2(a - w / 2 + .01, cy - b) + 7) % 6.2832; return f(q) - f(r); }); best = { p, pts, cy, cw: w, ring: true };
  }
  return { ...best, p: best.cw ? best.p : a.p };
}
function circle(n: number, w: number, h: number, max: number, core: (p: number) => [number, number]) {
  const at = (p: number) => {
    const rx = w / 2 - p / 2 - 1, ry = h / 2 - p / 2 - 3, pts: [number, number][] = [], N = 240, e = 2 / 2.7;
    const curve = Array.from({ length: N + 1 }, (_, i) => { const a = -Math.PI / 2 + 2 * Math.PI * i / N, c = Math.cos(a), s = Math.sin(a); return [w / 2 + Math.sign(c) * Math.abs(c) ** e * rx, h / 2 + Math.sign(s) * Math.abs(s) ** e * ry] as [number, number]; });
    const len = [0]; for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
    for (let k = 0, i = 0; k < n; k++) { while (len[i] < len[N] * k / n) i++; pts.push(curve[i]); }
    return pts;
  };
  for (let p = Math.floor(max); p > 40; p--) {
    const pts = at(p), [cw, ch] = core(p);
    if (h / 2 - p / 2 < 4 || w / 2 - p / 2 < 4) continue;
    const apart = pts.every((a, i) => pts.every((b, j) => i >= j || Math.hypot(a[0] - b[0], a[1] - b[1]) >= p * 1.005));
    const clear = pts.every(([x, y]) => { const dx = Math.max(0, Math.abs(x - w / 2) - cw / 2), dy = Math.max(0, Math.abs(y - h / 2) - ch / 2); return Math.hypot(dx, dy) >= p / 2; });
    if (apart && clear) return { p, pts, ring: true };
  }
  // 太扁围不成圈：排成两行，中央放下面
  const top = Math.ceil(n / 2), p = Math.floor(Math.min(max, (w - 4) / top, (h - 46) / 2));
  return { p, ring: false, pts: Array.from({ length: n }, (_, i) => { const up = i < top, m = up ? top : n - top, k = up ? i : i - top; return [w / 2 + (k - (m - 1) / 2) * Math.min(p * 1.2, w / m), up ? p / 2 + 2 : p * 1.5 + 3] as [number, number]; }) };
}
/** 放砖前标在格子上的预告：实心是这一手就能放满，空心是以后放满才有；金色是还能拿到终局奖励 */
export const Points = ({ m }: { m: { pts: number; end: number; full: boolean } }) => <b className={"az-pts" + (m.full ? " full" : "") + (m.end ? " end" : "")}>+{m.pts}</b>;
/** 真的一块摞一块；数量另有数字 */
export function Pile({ t, n, k }: { t: Sprite; n: number; k?: string }) {
  const h = Math.min(3, n);
  return <span className="az-pile" data-k={k}>{Array.from({ length: h }, (_, i) => <Tile key={i} t={t} style={i < h - 1 ? { position: "absolute", left: 0, top: 0, transform: `translate(${(i % 2 ? .02 : -.03)}em,${(h - 1 - i) * .16}em)` } : undefined} />)}{n > 1 && <b className="az-n">{n}</b>}</span>;
}
export interface Held { sprite: Sprite; n: number; size: number }
/** 按住就能拖；轻点只算选中。松手时把落点的 data-drop 交出去 */
export function useDrag(drop: (target: string | null) => void) {
  const [over, setOver] = useState<string | null>(null), cb = useRef(drop); cb.current = drop;
  const stop = useRef<() => void>(() => {}); useEffect(() => () => stop.current(), []);
  const grab = (e: React.PointerEvent, held: Held, pick: () => void) => {
    if (e.button) return;
    const x0 = e.clientX, y0 = e.clientY; let ghost: HTMLElement | null = null, lx = x0, tilt = 0, now: string | null = null;
    pick(); lift();
    const move = (m: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(m.clientX - x0, m.clientY - y0) < 9) return;
        ghost = document.createElement("div"); ghost.className = "az-ghost"; ghost.style.fontSize = held.size + "px";
        for (let i = 0; i < Math.min(4, held.n); i++) { const t = document.createElement("i"); t.className = `az-t az-s-${held.sprite.s} up`; const st = spriteStyle(held.sprite) as Record<string, string>; for (const k in st) t.style.setProperty(k, st[k]); t.style.margin = i ? "0 0 0 .08em" : "0"; ghost.append(t); }
        document.body.append(ghost); document.documentElement.classList.add("az-dragging");
      }
      // 拖得越快砖越往后倾，松手感更沉
      tilt = tilt * .82 + Math.max(-14, Math.min(14, (m.clientX - lx) * .9)) * .18; lx = m.clientX;
      ghost.style.transform = `translate(${m.clientX}px,${m.clientY - held.size * 1.05}px) translate(-50%,-50%) rotate(${tilt}deg)`;
      const el = document.elementFromPoint(m.clientX, m.clientY - held.size * .55)?.closest<HTMLElement>("[data-drop]") ?? document.elementFromPoint(m.clientX, m.clientY)?.closest<HTMLElement>("[data-drop]");
      const key = el?.dataset.drop ?? null; if (key !== now) setOver(now = key);
    };
    const end = (m: PointerEvent | null) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel); stop.current = () => {};
      document.documentElement.classList.remove("az-dragging"); const dragged = !!ghost; ghost?.remove(); setOver(null);
      if (dragged) { const kill = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; window.addEventListener("click", kill, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", kill, true), 60); if (m) cb.current(now); }
    };
    const up = (m: PointerEvent) => end(m), cancel = () => end(null);
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel); stop.current = cancel;
  };
  return { grab, over };
}
/** 提示行的位置高度固定，字多按钮多也不推动牌桌；放不下时整条浮起来盖在旁边 */
export function Hint({ children, tone }: { children: React.ReactNode; tone?: "warn" | "go" }) {
  const slot = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = line.current!, fit = () => { el.classList.remove("over"); el.classList.toggle("over", el.offsetHeight > slot.current!.clientHeight + 1); };
    fit(); const o = new ResizeObserver(fit); o.observe(slot.current!); return () => o.disconnect();
  });
  return <div className={"az-hint" + (tone ? " " + tone : "")} role="status" ref={slot}><div className="az-hint-in" ref={line}>{children}</div></div>;
}
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return <div className="az-sheet-bg" onClick={onClose}><section className={"az-sheet" + (wide ? " wide" : "")} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
    <header><b>{title}</b><button type="button" className="az-btn sm" onClick={onClose}>关闭</button></header><div className="az-sheet-body">{children}</div></section></div>;
}
/** 圆盘 */
export const Plate = ({ kind, children, style, cls = "", ...rest }: { kind: number; children?: React.ReactNode; style?: React.CSSProperties; cls?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, "style">) =>
  <div className={"az-plate " + cls} style={{ ...style, "--plate": `url(/assets/az/plate${kind}.webp)` } as React.CSSProperties} {...rest}>{children}</div>;
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/* ———— 圆盘加中央：夏日行宫、彩绘玻璃共用 ———— */
export interface PoolSel { from: number; color: number }
export function Pools({ box, plates, center, first, sprite, arrange, unit, max, m, core, band = m * 1.75, kind, round, dealing, can, state, grab, name, firstTile, children }: {
  box: { w: number; h: number }; plates: number[][]; center: number[]; first: boolean; sprite: (t: number, seed: number) => Sprite; firstTile: Sprite;
  /** 盘上第 j 块放哪（单位是砖宽，原点在盘心），用哪个朝向 */
  arrange: (j: number, n: number) => { x: number; y: number; turn?: number };
  /** 砖宽占盘径的比例；中央砖宽；中央区要留多大 */
  unit: number; max: number; m: number; core: [number, number]; band?: number; kind: number; round: number; dealing: boolean; can: boolean;
  state: (from: number, color: number) => "" | " up" | " dim"; grab: (e: React.PointerEvent | null, from: number, color: number) => void; name: (t: number) => string; children?: React.ReactNode;
}) {
  const g = ring(plates.length, box.w, box.h, max, () => core, band), kinds = [...new Set(center)].sort((a, b) => a - b), n = (t: number) => center.filter(x => x === t).length;
  const key = (from: number, t: number) => (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") grab(null, from, t); };
  return <div className="az-pools" style={{ "--p": g.p + "px", "--m": m + "px" } as React.CSSProperties}>
    {plates.map((tiles, i) => <Plate key={round + "-" + i} kind={kind} cls={(dealing ? "deal " : "") + (tiles.length ? "" : "empty")} style={{ left: g.pts[i][0], top: g.pts[i][1], "--i": i } as React.CSSProperties}>
      <div className="az-set4" style={{ fontSize: g.p * unit, transform: `rotate(${[-4, 3, -3, 4, -2, 3, -4, 2, 0][i % 9]}deg)` }}>{tiles.map((t, j) => { const a = arrange(j, tiles.length); return <button type="button" key={j} className={"az-pick" + state(i, t)} style={{ left: `calc(50% + ${a.x}em)`, top: `calc(48% + ${a.y}em)`, "--j": j } as React.CSSProperties} disabled={!can} aria-label={`圆盘里的${name(t)}`} onPointerDown={e => can && grab(e, i, t)} onKeyDown={key(i, t)}><Tile t={sprite(t, a.turn ?? 0)} k={`f${i}-${j}`} /></button>; })}</div></Plate>)}
    <div className="az-center" style={{ top: g.cy, width: g.cw || Math.max(core[0], m * 3) }}>{first && <span className="az-first" data-k="m-1"><Tile t={firstTile} /></span>}
      {kinds.map(t => <button type="button" key={t} className={"az-pick" + state(-1, t)} disabled={!can} aria-label={`中央的${name(t)} ${n(t)} 块`} onPointerDown={e => can && grab(e, -1, t)} onKeyDown={key(-1, t)}><Pile t={sprite(t, 0)} n={n(t)} k={`m${t}`} /></button>)}</div>{children}</div>;
}
/** 事件里从某处拿走的每块砖，对应画面上哪一块 */
export function sourceKeys(pool: number[], from: number) { const used: Record<number, number> = {}; return (c: number) => { if (from < 0) return `m${c}`; let k = used[c] ?? -1; do k++; while (k < pool.length && pool[k] !== c); used[c] = k; return `f${from}-${k}`; }; }
