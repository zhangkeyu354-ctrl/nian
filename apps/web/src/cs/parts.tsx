/** 犯罪现场的零件：证物牌、按住确认的按钮、倒计时圈、看大图、飞牌和点按拖动。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import clues from "../../../../data/crime-scene/clues.json" with { type: "json" };
import means from "../../../../data/crime-scene/means.json" with { type: "json" };
import cardArt from "./card-art.json" with { type: "json" };
import MeansIcon from "./MeansIcon.tsx";
import { buzz, cue } from "./sfx.ts";
import { KIND, type Kind } from "./types.ts";

const IDS: Record<Kind, Map<string, string>> = { clue: new Map(clues.map((c) => [c.name, c.id])), means: new Map(means.map((c) => [c.name, c.id])) };
const HAS_ART = new Set<string>(cardArt);
export const stage = (n: string) => `/assets/crime-scene/stage/${n}.webp`;
export const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 座位颜色，头像、气泡、描边都用它 */
const INKS = ["#d96a4e", "#5b9bd0", "#d9a33a", "#55a878", "#a583d6", "#e08a45", "#45a9b5", "#d3709d", "#9aa94a", "#8088dd", "#b98357", "#4fb29b"];
export const pc = (seat: number) => ({ "--pc": INKS[seat % INKS.length] }) as CSSProperties;
export function Face({ seat, name }: { seat: number; name: string }) { return <span className="cs-face" style={pc(seat)} aria-hidden="true">{[...name][0] ?? "?"}</span>; }

/** 牌面：名字加图，没有位图的六张手段用剪影 */
export function CardArt({ name, kind }: { name: string; kind: Kind }) {
  const [ok, setOk] = useState(false), id = IDS[kind].get(name) ?? "";
  return <>
    {HAS_ART.has(id) ? <img className={ok ? "ok" : ""} src={`/assets/crime-scene/cards/${id}-512.webp`} alt="" draggable={false} onLoad={() => setOk(true)} ref={(el) => { if (el?.complete && el.naturalWidth) setOk(true); }} /> : <MeansIcon id={id} />}
    <span className={"cs-card-name n" + Math.min(5, [...name].length)}>{name}</span>
  </>;
}
export interface CardProps { name: string; kind: Kind; owner?: number; className?: string; picked?: boolean; tip?: boolean; key_?: boolean; out?: boolean; crossed?: boolean; label?: string; hand?: ReturnType<ReturnType<typeof useCardHand>>; children?: ReactNode }
/** picked 选中、tip 帮凶推荐、key_ 真相、out 被事件排除、crossed 自己用红笔划掉 */
export function Card({ name, kind, owner, className = "", picked, tip, key_, out, crossed, hand, children }: CardProps) {
  const cls = ["cs-card", kind, className, picked && "picked", tip && "tip", key_ && "key", out && "out", crossed && "crossed"].filter(Boolean).join(" ");
  const inner = <><CardArt name={name} kind={kind} />
    {crossed && <svg className="cs-cross" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M9 13C36 35 62 63 92 90" /><path d="M90 11C67 33 35 66 11 89" /></svg>}
    {out && <b className="cs-out">已排除</b>}{(picked || tip) && <span className="cs-card-tags">{picked && <i>已选</i>}{tip && <i className="tip">推荐</i>}</span>}{children}</>;
  const aria = `${KIND[kind]}：${name}${picked ? "，已选" : ""}${tip ? "，帮凶推荐" : ""}${crossed ? "，已划掉" : ""}${out ? "，已排除" : ""}`;
  return hand ? <button type="button" className={cls} data-card={name} data-owner={owner} aria-label={aria} aria-pressed={!!picked} {...hand}>{inner}</button> : <div className={cls} data-card={name} data-owner={owner} aria-label={aria}>{inner}</div>;
}

/** 按住才算数：圈走满就执行，中途松手就算了。键盘按住回车或空格也行 */
export function HoldButton({ label, sub, disabled, onDone, className = "", ms = 700 }: { label: string; sub?: string; disabled?: boolean; onDone: () => void; className?: string; ms?: number }) {
  const [on, setOn] = useState(false), [hint, setHint] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>[]>([]), done = useRef(onDone); done.current = onDone;
  const clear = () => { t.current.forEach(clearTimeout); t.current = []; };
  useEffect(() => clear, []);
  useEffect(() => { if (disabled) { clear(); setOn(false); } }, [disabled]);
  const start = () => {
    if (disabled || on) return;
    clear(); setOn(true); setHint(false);
    for (let i = 0; i < 5; i++) t.current.push(setTimeout(() => { cue("hold", i); buzz(8); }, i * ms / 5));
    t.current.push(setTimeout(() => { setOn(false); buzz([20, 40, 60]); done.current(); }, ms));
  };
  const stop = () => { if (!on) return; clear(); setOn(false); setHint(true); t.current.push(setTimeout(() => setHint(false), 1600)); };
  return <button type="button" className={`cs-hold ${className}${on ? " on" : ""}${hint ? " hint" : ""}`} disabled={disabled} style={{ "--hold": ms + "ms" } as CSSProperties}
    onPointerDown={(e) => { if (!e.button) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 没有抓住也能用 */ } start(); } }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
    onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); start(); } }} onKeyUp={stop} onBlur={stop}>
    <i aria-hidden="true" /><b>{hint ? "按住别松手" : label}</b>{sub && <small>{sub}</small>}
  </button>;
}

/** 倒计时圈。deadline 是服务器的时间，offset 是钟差；paused 时停住 */
export function useLeft(deadline: number | undefined, offset: { current: number }, paused?: boolean) {
  const [now, setNow] = useState(() => Date.now() + offset.current);
  useEffect(() => { if (paused || !deadline) return; const read = () => setNow(Date.now() + offset.current); read(); const t = setInterval(read, 250); return () => clearInterval(t); }, [deadline, paused, offset]);
  return deadline ? Math.max(0, (deadline - now) / 1000) : 0;
}
export function Ring({ left, total, urgent = 10, beep }: { left: number; total: number; urgent?: number; beep?: boolean }) {
  const s = Math.ceil(left), C = 2 * Math.PI * 16;
  useEffect(() => { if (beep && s > 0 && s <= 5) cue("tick"); }, [s, beep]);
  return <span className={"cs-ring" + (s <= urgent ? " low" : "")} role="timer" aria-label={`剩余 ${s} 秒`}>
    <svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="16" /><circle className="fg" cx="19" cy="19" r="16" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, left / total))} /></svg>
    <b>{s > 99 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s}</b>
  </span>;
}

export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null), [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}
/** 让 el 从 from 飞到自己现在的位置 */
export function flyIn(el: Element | null | undefined, from: DOMRect | undefined | null, o: { ms?: number; delay?: number; turn?: number; lift?: number } = {}) {
  if (!el || !from?.width || calm()) return;
  const to = el.getBoundingClientRect(); if (!to.width) return;
  const x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top + from.height / 2 - to.top - to.height / 2, k = Math.min(3, from.width / to.width), r = o.turn ?? 0;
  el.animate([{ transform: `translate(${x}px,${y}px) scale(${k}) rotate(${r}deg)`, zIndex: 30 }, { transform: `translate(${x * 0.36}px,${y * 0.36 - (o.lift ?? 26)}px) scale(${(k + 1) / 2 + 0.06}) rotate(${r * -0.3}deg)`, zIndex: 30, offset: 0.6 }, { transform: "none", zIndex: 30 }],
    { duration: o.ms ?? 420, delay: o.delay ?? 0, easing: "cubic-bezier(.3,.6,.3,1)", fill: "backwards" });
}
export const rectOf = (sel: string) => document.querySelector(sel)?.getBoundingClientRect();
export const cardRect = (owner: number, name: string) => Array.from(document.querySelectorAll<HTMLElement>(".cs-table [data-card]")).find((e) => e.dataset.card === name && e.dataset.owner === String(owner))?.getBoundingClientRect();

export type Grip = { owner: number; kind: Kind; name: string };
/** 牌上的手势：点、长按看大图、拖到下面的格子。scroll 为真时这块要能上下滑，就不接管竖着的拖动 */
export function useCardHand(o: { onTap: (g: Grip) => void; onHold: (g: Grip) => void; onDrop?: (g: Grip) => void; canDrag?: (g: Grip) => boolean; onDrag?: (on: boolean) => void; onSwipe?: (d: number) => void }) {
  const now = useRef(o); now.current = o;
  const s = useRef<{ g: Grip; el: HTMLElement; x: number; y: number; id: number; drag: boolean; held: boolean; t: ReturnType<typeof setTimeout>; ghost?: HTMLElement } | null>(null), skip = useRef(false);
  const end = () => { const c = s.current; s.current = null; if (!c) return null; clearTimeout(c.t); if (c.drag) now.current.onDrag?.(false); c.el.classList.remove("lifted"); return c; };
  useEffect(() => () => { end()?.ghost?.remove(); }, []);
  const over = (x: number, y: number) => !!document.elementFromPoint(x, y)?.closest(".cs-dock");
  return (g: Grip) => ({
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button || s.current) return;
      skip.current = false; const el = e.currentTarget;
      if (e.pointerType === "mouse") try { el.setPointerCapture(e.pointerId); } catch { /* 抓不住就按普通点击 */ }
      s.current = { g, el, x: e.clientX, y: e.clientY, id: e.pointerId, drag: false, held: false, t: setTimeout(() => { const c = s.current; if (c && !c.drag) { c.held = true; skip.current = true; buzz(12); now.current.onHold(g); } }, 430) };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const c = s.current; if (!c || c.id !== e.pointerId || c.held) return;
      const x = e.clientX - c.x, y = e.clientY - c.y;
      if (!c.drag) {
        if (Math.hypot(x, y) < 9) return;
        clearTimeout(c.t); skip.current = true;
        if (now.current.onSwipe && Math.abs(x) > Math.abs(y)) { c.held = true; now.current.onSwipe(x > 0 ? -1 : 1); return; }
        if (!now.current.onDrop || now.current.canDrag?.(g) === false) return;
        c.drag = true; try { c.el.setPointerCapture(c.id); } catch { /* 同上 */ }
        // 拖的是一张替身，原来的牌留在桌上变淡，排版不会跟着动
        const r = c.el.getBoundingClientRect(), app = c.el.closest(".cs-app")!, gh = document.createElement("div");
        gh.className = c.el.className + " cs-ghost"; gh.innerHTML = c.el.innerHTML; const w = Math.max(r.width, 84);
        gh.style.cssText = `left:${c.x - w / 2}px;top:${c.y - w * 0.72}px;width:${w}px;height:${w * 1.4}px`; app.append(gh);
        c.ghost = gh; c.el.classList.add("lifted"); now.current.onDrag?.(true); cue("pick");
      }
      c.ghost!.style.transform = `translate(${x}px,${y - 16}px) rotate(${Math.max(-10, Math.min(10, e.movementX * 1.4))}deg)`;
      document.querySelector(".cs-dock")?.classList.toggle("over", over(e.clientX, e.clientY));
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      if (s.current?.id !== e.pointerId) return;
      const c = end()!; document.querySelector(".cs-dock")?.classList.remove("over");
      if (!c.drag) return;
      const hit = over(e.clientX, e.clientY); c.ghost?.remove();
      if (hit) now.current.onDrop!(c.g); else { cue("back"); }
    },
    onPointerCancel: () => { end()?.ghost?.remove(); document.querySelector(".cs-dock")?.classList.remove("over"); },
    onClick: () => { if (skip.current) { skip.current = false; return; } now.current.onTap(g); },
  });
}

/** 看大图：左右换同一个人的牌，往下拉或点空白关掉 */
export function Preview({ list, start, onClose, tools, who }: { list: Grip[]; start: number; onClose: () => void; tools: (g: Grip) => { label: string; run: () => void; tone?: string; off?: boolean }[]; who: string }) {
  const [i, setI] = useState(start), g = list[i], card = useRef<HTMLDivElement>(null), p = useRef<{ x: number; y: number } | null>(null);
  const go = (d: number) => { if (list[i + d]) { cue("page"); setI(i + d); } };
  useLayoutEffect(() => { flyIn(card.current, cardRect(list[start].owner, list[start].name), { ms: 280, lift: 0 }); cue("page"); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  return <div className="cs-preview" role="dialog" aria-modal="true" aria-label="看大图" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    onPointerDown={(e) => { p.current = (e.target as Element).closest("button") ? null : { x: e.clientX, y: e.clientY }; }} onPointerCancel={() => { p.current = null; }}
    onPointerUp={(e) => { const s = p.current; p.current = null; if (!s) return; const x = e.clientX - s.x, y = e.clientY - s.y; if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y)) go(x > 0 ? -1 : 1); else if (y > 90) onClose(); }}>
    <p>{who} · {KIND[g.kind]}</p>
    <div className="cs-preview-row"><button type="button" className="cs-btn" disabled={!i} onClick={() => go(-1)}>‹ 上一张</button><div ref={card} className="cs-preview-card"><Card key={g.kind + g.name} name={g.name} kind={g.kind} /></div><button type="button" className="cs-btn" disabled={i === list.length - 1} onClick={() => go(1)}>下一张 ›</button></div>
    <div className="cs-preview-tools">{tools(g).map((t) => <button type="button" key={t.label} className={"cs-btn " + (t.tone ?? "")} disabled={t.off} onClick={() => { t.run(); onClose(); }}>{t.label}</button>)}<button type="button" className="cs-btn" onClick={onClose}>关闭</button></div>
  </div>;
}
/** 从下面升上来的一张纸。手机键盘弹出时跟着让开（--kb） */
export function Sheet({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null), y0 = useRef<number | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }, vv = window.visualViewport;
    const kb = () => root.current?.style.setProperty("--kb", Math.max(0, innerHeight - (vv?.height ?? innerHeight) - (vv?.offsetTop ?? 0)) + "px");
    kb(); addEventListener("keydown", k); vv?.addEventListener("resize", kb); vv?.addEventListener("scroll", kb);
    return () => { removeEventListener("keydown", k); vv?.removeEventListener("resize", kb); vv?.removeEventListener("scroll", kb); };
  });
  return <div className={"cs-sheet-wrap " + className} ref={root} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="cs-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <header onPointerDown={(e) => { y0.current = e.clientY; }} onPointerUp={(e) => { if (y0.current !== null && e.clientY - y0.current > 45) onClose(); y0.current = null; }}><i aria-hidden="true" /><h2>{title}</h2><button type="button" className="cs-btn" onClick={onClose}>关闭</button></header>
      <div className="cs-sheet-body">{children}</div>
    </section>
  </div>;
}
