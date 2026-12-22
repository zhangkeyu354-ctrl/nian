/** 五张牌桌共用的零件：量尺寸、围圈摆盘、拖砖、叠砖、提示行、弹层。 */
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
export interface Edition<V extends AzView = any> {
  Main: React.FC<MainProps<V>>; Mini: React.FC<{ v: V; seat: number }>; Board: React.FC<{ v: V; seat: number; size: number }>;
  script: Script<V>; log: (e: AzEvent, name: (seat: number) => string) => string | null; material: Parameters<typeof setMaterial>[0];
  /** 对手条上分数旁边的小字 */
  note?: (v: V, seat: number) => string;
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
export function ring(n: number, w: number, h: number, max: number, core: (p: number) => [number, number]) {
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
export function Hint({ children, tone }: { children: React.ReactNode; tone?: "warn" | "go" }) { return <div className={"az-hint" + (tone ? " " + tone : "")} role="status">{children}</div>; }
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
