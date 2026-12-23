/** 双胞胎的零件：照片、头像、毛线、手势、排版。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { assetRetryUrl } from "../asset-fallback.ts";
import { IMAGES, PAIRS, SLOTS, type Pair, type TWImage } from "../../../../packages/twins/src/index.ts";
import type { TWSnapshot } from "../../../../packages/shared/src/tw-protocol.ts";
import type { useTWRoom } from "./tw-net.ts";

export type View = NonNullable<TWSnapshot["view"]>;
export type Room = ReturnType<typeof useTWRoom>;
export type Answer = View["myAnswers"][number];
export const BY_ID = new Map(IMAGES.map((x) => [x.id, x]));
/** 五对的毛线颜色，和 scripts/tw-stage 里的五个毛线球一样 */
export const YARN = ["#d9503a", "#2f78cf", "#2f9d68", "#9358c9", "#e39a24"];
const SEAT = ["#d9503a", "#2f78cf", "#2f9d68", "#9358c9", "#d98a12", "#cf4a82", "#1b8fa3", "#75822a"];
export const art = (n: string) => `/assets/twins/stage/${n}.webp`;
export const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
export const css = (o: Record<`--${string}`, string | number | undefined>) => o as CSSProperties;

export function Face({ i, name, small }: { i: number; name: string; small?: boolean }) {
  return <span className={"tw-face" + (small ? " sm" : "")} style={css({ "--c": SEAT[i % 8] })}>{[...name][0] ?? "?"}</span>;
}

/** 一张照片：加载时有占位，失败自动再试两次，还不行就显示图案 */
export function Pic({ id, eager, onSettled }: { id: string; eager?: boolean; onSettled?: (id: string) => void }) {
  const img = BY_ID.get(id) as (TWImage & { art?: boolean }) | undefined;
  const url = img?.art ? `/assets/twins/${id}.webp` : "";
  const [stage, setStage] = useState(url ? 0 : 3), [loaded, setLoaded] = useState(false);
  const settled = useRef(false);
  const settle = () => { if (!settled.current) { settled.current = true; onSettled?.(id); } };
  useEffect(() => { if (!url) settle(); }, []);
  if (stage > 2) return <span className="tw-pic"><span className="tw-emoji" role="img" aria-label={img?.name}>{img?.emoji ?? "?"}</span></span>;
  return (
    <span className={"tw-pic" + (loaded ? "" : " loading")}>
      <img src={stage === 0 ? url : stage === 1 ? assetRetryUrl(url, 0) ?? `${url}?retry=1` : `${url}?retry=2`} alt={img?.name ?? ""} draggable={false} decoding="async"
        loading={eager ? "eager" : undefined} fetchPriority={eager ? "high" : undefined}
        ref={(el) => { if (el?.complete && el.naturalWidth) { if (!loaded) setLoaded(true); settle(); } }}
        onLoad={() => { setLoaded(true); settle(); }} onError={() => { setStage(stage + 1); if (stage === 2) settle(); }} />
    </span>
  );
}
/** 系在一起的两张小照片 */
export function Duo({ ids, color, className = "" }: { ids: string[]; color?: string; className?: string }) {
  return <span className={"tw-duo " + className} style={css({ "--pc": color })}>{ids.map((x) => <Pic key={x} id={x} />)}</span>;
}

/** 元素的内框大小，跟着窗口变 */
export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null), [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}
/** n 个宽高比 ratio 的格子放进 W×H，取让格子最大的列数 */
export function pack(n: number, W: number, H: number, gap: number, ratio = 1, max = 400) {
  let best = { cols: 1, w: 0 };
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c), w = Math.min((W - (c - 1) * gap) / c, ((H - (rows - 1) * gap) / rows) * ratio, max);
    if (w > best.w + 0.5) best = { cols: c, w };
  }
  return { cols: best.cols, w: Math.max(20, Math.floor(best.w)) };
}

/** 两点之间一根松松垂着的毛线 */
export function yarnPath(ax: number, ay: number, bx: number, by: number, sag = 0.16) {
  const d = Math.hypot(bx - ax, by - ay), s = Math.min(46, d * sag);
  return `M${ax} ${ay}C${ax + (bx - ax) * 0.3} ${ay + (by - ay) * 0.3 + s} ${ax + (bx - ax) * 0.7} ${ay + (by - ay) * 0.7 + s} ${bx} ${by}`;
}
/** 毛线画三层：影子、线、拧股的浅色斜纹 */
export function Yarn({ d, color, className = "" }: { d: string; color: string; className?: string }) {
  return <g className={"tw-yarn " + className} style={css({ "--pc": color })}><path className="sh" d={d} pathLength={100} /><path className="ln" d={d} pathLength={100} /><path className="tw" d={d} /></g>;
}

/* ---------- 配对：先在本机生效，再排队告诉服务器 ---------- */
export type Op = { n: number; type: "PAIR"; a: number; b: number } | { n: number; type: "UNPAIR"; slot: number };
/** 没回来的操作叠在服务器那份上面；重复生效也没关系 */
export function applyOps(draft: Pair[], ops: Op[]) {
  let d = draft;
  for (const o of ops) {
    if (o.type === "UNPAIR") d = d.filter((p) => !p.includes(o.slot));
    else if (d.length < PAIRS && !d.some((p) => p.includes(o.a) || p.includes(o.b))) d = [...d, [o.a, o.b]];
  }
  return d;
}
/** 把 a 和 b 系在一起要做哪些操作：谁原来系着别人，先拆开 */
export function tieOps(draft: Pair[], a: number, b: number) {
  const out: ({ type: "PAIR"; a: number; b: number } | { type: "UNPAIR"; slot: number })[] = [];
  const pa = draft.find((p) => p.includes(a)), pb = draft.find((p) => p.includes(b));
  if (a === b || (pa && pa === pb)) return out;
  if (pa) out.push({ type: "UNPAIR", slot: a });
  if (pb) out.push({ type: "UNPAIR", slot: b });
  if (draft.length - out.length < PAIRS) out.push({ type: "PAIR", a, b });
  return out;
}
/** 每对的颜色固定下来：拆掉一对，别的对不变色 */
export function useYarnColors(draft: Pair[]) {
  const mem = useRef(new Map<string, number>());
  const now = new Map<string, number>(), key = (p: Pair) => Math.min(...p) + ":" + Math.max(...p);
  for (const p of draft) { const c = mem.current.get(key(p)); if (c !== undefined && ![...now.values()].includes(c)) now.set(key(p), c); }
  for (const p of draft) if (!now.has(key(p))) now.set(key(p), YARN.findIndex((_, i) => ![...now.values()].includes(i)));
  mem.current = now;
  const of = (slot: number) => { const p = draft.find((x) => x.includes(slot)); return p ? now.get(key(p)) : undefined; };
  return { of, next: Math.max(0, YARN.findIndex((_, i) => ![...now.values()].includes(i))), pairAt: (c: number) => draft.find((p) => now.get(key(p)) === c) };
}
export const slotList = Array.from({ length: SLOTS }, (_, i) => i);

/** 照片上的手势：点、长按看大图、按住拉出一根毛线 */
export function useTileGesture(o: { onTap: (i: number) => void; onHold: (i: number) => void; onPull: (i: number, x: number, y: number, over: number | null) => void; onDrop: (i: number, over: number | null) => void; canPull: () => boolean }) {
  const now = useRef(o); now.current = o;
  const g = useRef<{ i: number; id: number; x: number; y: number; pull: boolean; held: boolean; t: ReturnType<typeof setTimeout> } | null>(null), skip = useRef(false);
  useEffect(() => () => { if (g.current) clearTimeout(g.current.t); }, []);
  const over = (e: React.PointerEvent) => { const s = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-slot]")?.dataset.slot; return s === undefined ? null : Number(s); };
  return (i: number) => ({
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button || g.current) return;
      skip.current = false;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
      g.current = { i, id: e.pointerId, x: e.clientX, y: e.clientY, pull: false, held: false, t: setTimeout(() => { const s = g.current; if (s && !s.pull) { s.held = skip.current = true; now.current.onHold(i); } }, 430) };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = g.current;
      if (!s || s.id !== e.pointerId || s.held) return;
      if (!s.pull) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10) return;
        clearTimeout(s.t);
        if (!now.current.canPull()) return;
        s.pull = skip.current = true;
      }
      now.current.onPull(s.i, e.clientX, e.clientY, over(e));
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => { const s = g.current; if (!s || s.id !== e.pointerId) return; g.current = null; clearTimeout(s.t); if (s.pull) now.current.onDrop(s.i, over(e)); },
    onPointerCancel: () => { const s = g.current; g.current = null; if (s) { clearTimeout(s.t); if (s.pull) now.current.onDrop(s.i, null); } },
    onClick: () => { if (skip.current) { skip.current = false; return; } now.current.onTap(i); },
  });
}

/** 看大图：左右换，点空白关掉 */
export function Zoom({ ids, at, onAt, onClose }: { ids: string[]; at: number; onAt: (i: number) => void; onClose: () => void }) {
  const start = useRef<number | null>(null), swiped = useRef(false);
  const go = (d: number) => onAt((at + d + ids.length) % ids.length);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  return (
    <div className="tw-zoom" role="dialog" aria-label="看大图" onClick={() => { if (swiped.current) swiped.current = false; else onClose(); }}
      onPointerDown={(e) => { start.current = e.clientX; swiped.current = false; }} onPointerUp={(e) => { const d = start.current === null ? 0 : e.clientX - start.current; start.current = null; if (Math.abs(d) > 45) { swiped.current = true; go(d > 0 ? -1 : 1); } }}>
      <div className="tw-zoom-card" key={ids[at]}><Pic id={ids[at]} eager /><b className="tw-num">{at + 1}</b></div>
      <div className="tw-zoom-bar" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="tw-ghost" onClick={() => go(-1)}>‹ 上一张</button>
        <button type="button" className="tw-secondary" onClick={onClose}>关闭大图</button>
        <button type="button" className="tw-ghost" onClick={() => go(1)}>下一张 ›</button>
      </div>
    </div>
  );
}
