/** 传情画意的零件：头像、本子页、会自己画出来的画、手写字、贴纸、倒计时、抽屉。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { COLORS, INKS, type Drawing, type Player } from "../../../../packages/drawing-party/src/index.ts";
import { paint, paintTail } from "../drawing/render.ts";
import { Portrait } from "../drawing/StudioArt.tsx";
import type { Album, Page } from "./tp-net.ts";
import { cue, scratch } from "./sfx.ts";

export const stage = (n: string) => `/assets/tale/stage/${n}.webp`;
export const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
export const seat = (i: number) => ({ "--seat": COLORS[Math.max(0, i) % COLORS.length] }) as CSSProperties;
export const Face = ({ i }: { i: number }) => <span className="tp-face" style={seat(i)}><Portrait index={Math.max(0, i)} tale /></span>;
export type Mood = "lamp" | "hush" | "gold";
export function Scene({ mood }: { mood: Mood }) {
  return <div className="tp-scene" data-mood={mood} aria-hidden="true"><i className="lit lamp" /><i className="lit hush" /><i className="lit gold" /></div>;
}
/** 字越多字号越小：返回 0 到 4 */
export const len = (t: string) => { const n = [...t].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0); return n <= 5 ? 0 : n <= 9 ? 1 : n <= 16 ? 2 : n <= 26 ? 3 : 4; };

/** 一页活页本；ratio 是宽高比，照着格子里放得下的最大尺寸来 */
export function Leaf({ ratio, lined, className = "", children }: { ratio: number; lined?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className="tp-slot" style={{ "--ratio": ratio } as CSSProperties}>
      <div className={"tp-leaf " + (lined ? "lined " : "") + className}><i className="tp-rings" aria-hidden="true" /><div className="tp-paper">{children}</div></div>
    </div>
  );
}

/** 一幅画。play 时按当初的笔顺重新画一遍，铅笔跟着走 */
export function Art({ d, play, delay = 0, onDone, className = "" }: { d?: Drawing; play?: boolean; delay?: number; onDone?: () => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), pen = useRef<HTMLImageElement>(null), done = useRef(onDone), busy = useRef(false); done.current = onDone;
  useLayoutEffect(() => {
    const c = ref.current; if (!c || !d) return;
    const size = () => { const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (!w || (c.width === w && c.height === h && c.dataset.ok)) return; c.width = w; c.height = h; c.dataset.ok = "1"; if (!busy.current) paint(c, d); };
    delete c.dataset.ok; busy.current = !!play && !calm(); size();
    const ro = new ResizeObserver(size); ro.observe(c);
    let raf = 0;
    if (play && calm()) done.current?.();
    if (busy.current) {
      paint(c, { ...d, strokes: [] });
      const total = d.strokes.reduce((n, s) => n + s.points.length, 0), ms = total ? Math.min(2600, 700 + total * 3.2) : 0, t0 = performance.now() + delay;
      let si = 0, pi = 0, used = 0;
      const step = () => {
        const t = Math.min(1, Math.max(0, (performance.now() - t0) / Math.max(1, ms))), goal = Math.floor(total * t);
        while (used < goal && si < d.strokes.length) {
          const s = d.strokes[si];
          if (pi === 0) { scratch(); if (pen.current) pen.current.src = stage(s.color < 12 ? "pencil-" + s.color : "eraser"); if (s.points.length === 1) { const g = c.getContext("2d")!; g.fillStyle = INKS[s.color]; g.setTransform(c.width / 1024, 0, 0, c.width / 1024, 0, 0); g.beginPath(); g.arc(s.points[0][0], (s.points[0][1] * c.height) / c.width, s.width / 2, 0, 7); g.fill(); } }
          pi++; used++; paintTail(c, s, pi);
          if (pi >= s.points.length) { si++; pi = 0; }
        }
        const s = d.strokes[Math.min(si, d.strokes.length - 1)], p = s?.points[Math.max(0, pi - 1)];
        if (pen.current && p) pen.current.style.cssText = `opacity:${t > 0 && t < 1 ? 1 : 0};left:${p[0] / 10.24}%;top:${p[1] / 10.24}%`;
        if (t < 1) raf = requestAnimationFrame(step); else { busy.current = false; paint(c, d); done.current?.(); }
      };
      raf = requestAnimationFrame(step);
    }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [d, play]);
  return <span className={"tp-art " + className}><canvas ref={ref} role="img" aria-label="画" />{play && <img ref={pen} className="tp-pen" alt="" src={stage("pencil-0")} style={{ opacity: 0 }} />}</span>;
}
/** 一个字一个字写出来 */
export function Words({ text, play, delay = 0, onDone }: { text: string; play?: boolean; delay?: number; onDone?: () => void }) {
  const cs = [...text], step = Math.min(90, 1300 / Math.max(1, cs.length)), done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    if (!play) return; if (calm()) { done.current?.(); return; }
    const t = cs.map((_, i) => setTimeout(() => { if (i % 2 === 0) cue("write"); }, delay + i * step)); t.push(setTimeout(() => done.current?.(), delay + cs.length * step + 350));
    return () => t.forEach(clearTimeout);
  }, [text, play]);
  return <q className={"tp-words l" + len(text)}>{cs.map((c, i) => <span key={i} style={play ? { animation: "tp-ink .3s both", animationDelay: delay + i * step + "ms" } : undefined}>{c}</span>)}</q>;
}
/** 本子里的一页，文字或者画 */
export function Content({ e, art, play, delay, onDone }: { e: Page; art?: Drawing; play?: boolean; delay?: number; onDone?: () => void }) {
  if (e.kind === "drawing") {
    const d = art ?? e.drawing; // 缓存里的那份不会随每次广播换新，画到一半才不会从头再来
    if (e.missing && !d?.strokes.length) return <Words text="（这页没来得及画）" play={play} delay={delay} onDone={onDone} />;
    return d ? <Art d={d} play={play} delay={delay} onDone={onDone} /> : <span className="tp-loading">画正在送来</span>;
  }
  return <Words text={e.missing ? (e.text === "未出题" ? "（没来得及出题）" : "（没来得及猜）") : e.text ?? ""} play={play} delay={delay} onDone={onDone} />;
}
/** 小图：结算、投票、回看用 */
export const Mini = ({ e, art }: { e: Page; art?: Drawing }) => <span className={"tp-mini " + e.kind}><Content e={e} art={art} /></span>;
export const pageKind = (k: number) => (k === 0 ? "出的题" : k % 2 ? "画的" : "猜的");
export const who = (ps: Player[], id?: string) => ps.findIndex((p) => p.id === id);

/** 倒计时圈，left 是秒 */
export function Clock({ left, total }: { left: number; total: number }) {
  const C = 2 * Math.PI * 19;
  return <span className={"tp-clock" + (left <= 10 ? " low" : "")} role="timer" aria-label={`剩余 ${left} 秒`}><svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="19" /><circle className="fg" cx="23" cy="23" r="19" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, left / total))} /></svg><b>{left}</b></span>;
}
/** 服务器给的截止时间还剩几毫秒，每 200 毫秒看一次 */
export function useLeft(deadline: number, offset: { current: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!deadline) return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, [deadline]);
  return deadline ? Math.max(0, deadline - now - offset.current) : null;
}
/** 从下面升上来的一张纸 */
export function Drawer({ title, wide, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const y0 = useRef<number | null>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  return (
    <div className="tp-drawer-wrap" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className={"tp-drawer" + (wide ? " wide" : "")} role="dialog" aria-modal="true" aria-label={title}>
        <header onPointerDown={(e) => { y0.current = e.clientY; }} onPointerUp={(e) => { if (y0.current !== null && e.clientY - y0.current > 45) onClose(); y0.current = null; }}><h2>{title}</h2><button type="button" className="tp-chip" onClick={onClose}>关闭</button></header>
        <div className="tp-drawer-body">{children}</div>
      </section>
    </div>
  );
}
/** 能扔到画上的贴纸，序号和服务器约好的一致 */
export const STICKERS = ["笑翻了", "绝了", "爱心", "看不懂", "番茄"];
export function Sticker({ kind }: { kind: number }) {
  const ink = { fill: "none", stroke: "#3a2347", strokeWidth: 3.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg className="tp-sticker" viewBox="0 0 64 64" aria-hidden="true">
      {kind === 0 && <><circle cx="32" cy="32" r="25" fill="#ffd34f" /><path {...ink} d="M15 27q5-6 10 0M39 27q5-6 10 0" /><path d="M17 35h30q-2 17-15 17T17 35Z" fill="#7a2140" /><path d="M24 47q8-6 16 0-8 7-16 0Z" fill="#ff8f9f" /><path d="M9 30q-6 8 0 11 6-2 0-11ZM55 30q-6 8 0 11 6-2 0-11Z" fill="#6cc5ff" /></>}
      {kind === 1 && <><path d="M18 31 29 10q9 0 7 9l-2 8h15q6 1 5 7l-4 17q-2 5-7 5H18Z" fill="#ffb74d" /><rect x="7" y="29" width="12" height="28" rx="4" fill="#5b7cf0" /><path {...ink} strokeWidth="2.6" d="M42 36h10M41 43h9M39 50h9" /></>}
      {kind === 2 && <><path d="M32 56C9 40 6 29 9 20c4-10 18-10 23 1 5-11 19-11 23-1 3 9 0 20-23 36Z" fill="#f4506e" /><path d="M16 23q2-6 8-6" fill="none" stroke="#ffd0d8" strokeWidth="4.5" strokeLinecap="round" /></>}
      {kind === 3 && <><circle cx="32" cy="32" r="25" fill="#a98bf5" /><path d="M22 24q1-10 11-10 11 1 10 10-1 6-7 9-4 2-4 7" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" /><circle cx="32" cy="50" r="4" fill="#fff" /></>}
      {kind === 4 && <><path d="M8 37c-2-14 9-22 24-21s26 8 24 22-12 19-25 19S10 51 8 37Z" fill="#ee4a38" /><path d="M32 19q-7-7-14-3 5 1 6 6-7 1-9 7 8-4 13-2 1 5 5 7 2-6 4-8 7-1 13 3-2-8-10-9 3-4 8-4-8-6-16 3Z" fill="#4aa65a" /><path d="M16 38q1-6 5-8" fill="none" stroke="#ffb3a6" strokeWidth="4" strokeLinecap="round" /></>}
    </svg>
  );
}
/** 奖杯图 */
export const Cup = ({ kind }: { kind: "mvp" | "dud" }) => <img className={"tp-cup " + kind} src={stage(kind)} alt="" draggable={false} />;
export const outcome = (o?: string) => (o === "success" ? "传到了" : o === "offtrack" ? "跑偏了" : "一半一半");
export function Seal({ kind, small }: { kind?: string; small?: boolean }) {
  return <span className={`tp-seal ${kind ?? "mixed"}${small ? " small" : ""}`}><b>{outcome(kind)}</b></span>;
}
/** 一本里每一页连着看 */
export function Strip({ a, arts, players, now, total, onPick }: { a: Album; arts: Record<string, Drawing>; players: Player[]; now: number; total: number; onPick?: (k: number) => void }) {
  const box = useRef<HTMLOListElement>(null);
  useEffect(() => { const el = box.current?.children[now] as HTMLElement | undefined; if (el && box.current) box.current.scrollTo({ left: el.offsetLeft - box.current.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" }); }, [now, a.entries.length]);
  return (
    <ol className="tp-strip" ref={box} style={{ "--n": total } as CSSProperties}>{Array.from({ length: total }, (_, k) => { const e = a.entries[k]; return (
      <li key={k} className={(k === now ? "now " : "") + (e ? "" : "shut")} style={seat(who(players, e?.author))}>
        {e ? <button type="button" onClick={() => { cue("paper"); onPick?.(k); }} aria-pressed={k === now} aria-label={`第 ${k + 1} 页，${players[who(players, e.author)]?.name ?? ""}${pageKind(k)}`}><Mini e={e} art={arts[e.drawingId ?? ""]} /><Face i={who(players, e.author)} /></button> : <span className="tp-shut">{k + 1}</span>}
      </li>); })}</ol>
  );
}

/** 派对房的顶栏和规则条会占掉高度，媒体查询看不见，所以直接量牌桌：竖着又不到 600 高就换紧凑排法 */
export function useLow() {
  const ref = useRef<HTMLElement>(null), [low, setLow] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const check = () => setLow(el.clientHeight < 600 && innerHeight > innerWidth), ro = new ResizeObserver(check);
    check(); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, low ? " low" : ""] as const;
}
