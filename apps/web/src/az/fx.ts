/** 完成时的特效：连满一行、拼满一颗星、装满花窗、围住喷泉……
 *  都落在完成的那几块砖上：四周先暗下来，这几块依次抬起再落实，同时按这款游戏的主题给一道光、一圈水纹或一片透过玻璃的色光。 */
import { clack, cue } from "./sfx.ts";
import { spriteStyle, type Sprite } from "./Tile.tsx";
export interface Fx {
  /** band 晨光扫过一排；star 星形绽开；shaft 阳光穿过花窗；ripple 水纹；bloom 花瓣散开 */
  kind: "band" | "star" | "shaft" | "ripple" | "bloom";
  /** 完成的那几块（data-k），按抬起的先后排 */
  keys: string[]; text: string; colors?: string[];
  /** 砖已经不在原位时（花窗装满会清空），给出原来是哪几块 */
  tiles?: Sprite[];
  /** 光从哪里发出来；不写就是这几块的正中 */
  from?: string;
}
type Box = { x: number; y: number; w: number; h: number };
const SVG = "http://www.w3.org/2000/svg";
const layer = (cls: string, b: Box) => { const d = document.createElement("i"); d.className = "az-fx " + cls; d.setAttribute("aria-hidden", "true"); Object.assign(d.style, { left: b.x + "px", top: b.y + "px", width: b.w + "px", height: b.h + "px" }); document.body.append(d); return d; };
const go = (el: Element, frames: Keyframe[], duration: number, delay = 0, easing = "ease-out") => el.animate(frames, { duration, delay, easing, fill: "both" });
const bound = (list: HTMLElement[]): Box => { const r = list.map(e => e.getBoundingClientRect()), x = Math.min(...r.map(a => a.left)), y = Math.min(...r.map(a => a.top)); return { x, y, w: Math.max(...r.map(a => a.right)) - x, h: Math.max(...r.map(a => a.bottom)) - y }; };

/** 返回这段特效要多久（毫秒），牌桌等它演完再走下一步 */
export function playFx(root: HTMLElement | null, fx: Fx): number {
  const look = (k: string) => root?.querySelector<HTMLElement>(`[data-k="${k}"]`) ?? null, els = fx.keys.map(look).filter((e): e is HTMLElement => !!e && e.getBoundingClientRect().width > 0);
  if (!els.length) return 0;
  const b = bound(els), src = fx.from ? look(fx.from)?.getBoundingClientRect() : null, cx = src ? src.left + src.width / 2 : b.x + b.w / 2, cy = src ? src.top + src.height / 2 : b.y + b.h / 2, gone: Element[] = [];
  const lift = els.length * 62;
  const all = 1500 + lift, dim = layer("dim", { x: 0, y: 0, w: innerWidth, h: innerHeight }); dim.style.setProperty("--x", cx + "px"); dim.style.setProperty("--y", cy + "px"); go(dim, [{ opacity: 0 }, { opacity: 1, offset: .13 }, { opacity: 1, offset: .74 }, { opacity: 0 }], all); gone.push(dim);
  /** 在暗幕上面照原样再放一块，原来那块先藏起来 */
  const raise = (e: HTMLElement, sprite?: Sprite) => {
    const own = e.classList.contains("az-t") ? e : e.querySelector<HTMLElement>(".az-t, .az-gc"); if (!own && !sprite) return null;
    const d = own ? own.cloneNode(false) as HTMLElement : document.createElement("i"), r = (own ?? e).getBoundingClientRect(), s = own ? parseFloat(getComputedStyle(own).fontSize) : r.width - 1, wide = own?.classList.contains("az-gc") ? 1.3 * s : s;
    if (!own) { d.className = "az-t az-s-" + sprite!.s; const st = spriteStyle(sprite!) as Record<string, string>; for (const k in st) d.style.setProperty(k, st[k]); }
    d.removeAttribute("data-k"); d.classList.remove("shine", "soon"); d.classList.add("az-lifted"); Object.assign(d.style, { fontSize: s + "px", left: r.left + r.width / 2 - wide / 2 + "px", top: r.top + r.height / 2 - wide / 2 + "px" }); document.body.append(d);
    if (own) own.style.visibility = "hidden";
    setTimeout(() => { if (own) own.style.visibility = ""; d.remove(); }, all - 60); return d;
  };
  const heart = fx.from && !fx.keys.includes(fx.from) ? look(fx.from) : null; if (heart) raise(heart);
  els.forEach((e, i) => {
    const t = raise(e, fx.tiles?.[i]); if (!t) return;
    t.animate([{ transform: "none" }, { transform: "translateY(-.2em) scale(1.09)", offset: .38, easing: "cubic-bezier(.6,0,.9,.6)" }, { transform: "translateY(.015em) scale(.985)", offset: .82 }, { transform: "none" }], { duration: 430, delay: i * 62, easing: "cubic-bezier(.2,.8,.4,1)" });
    try { t.animate([{ transform: "none", opacity: 1 }, { transform: "translate(.07em,.26em) scale(.95)", opacity: .6, offset: .38 }, { transform: "none", opacity: 1, offset: .82 }, { transform: "none", opacity: 1 }], { duration: 430, delay: i * 62, pseudoElement: "::before" }); } catch { /* 老浏览器影子不动 */ }
    if (i % 2 === 0) setTimeout(() => clack(.55), i * 62 + 350);
  });
  setTimeout(() => cue(fx.kind === "shaft" ? "light" : "done"), Math.min(260, lift));
  if (fx.kind === "band") {
    const pad = 4, d = layer("band", { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }), tall = b.h > b.w * 1.3, u = document.createElement("u"); d.append(u); d.classList.toggle("tall", tall);
    go(d, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .7 }, { opacity: 0 }], 1150 + lift);
    go(u, tall ? [{ transform: "translateY(-130%)" }, { transform: "translateY(330%)" }] : [{ transform: "translateX(-130%) skewX(-18deg)" }, { transform: "translateX(330%) skewX(-18deg)" }], 620 + lift, 60, "cubic-bezier(.4,0,.5,1)"); gone.push(d);
  }
  if (fx.kind === "star") {
    const R = Math.max(b.w, b.h) * .98, d = layer("glow", { x: cx - R, y: cy - R, w: R * 2, h: R * 2 }), c = fx.colors?.[0] ?? "#ffd98a"; d.style.setProperty("--k", c);
    go(d, [{ opacity: 0, transform: "scale(.35)" }, { opacity: .95, offset: .35 }, { opacity: 0, transform: "scale(1.12)" }], 1250, 160); gone.push(d);
    const s = document.createElementNS(SVG, "svg"); s.setAttribute("viewBox", "-100 -100 200 200"); s.setAttribute("class", "az-fx"); Object.assign(s.style, { left: cx - R + "px", top: cy - R + "px", width: R * 2 + "px", height: R * 2 + "px" });
    for (let i = 0; i < 12; i++) { const l = document.createElementNS(SVG, "path"), long = i % 2 === 0; l.setAttribute("d", `M0-${long ? 50 : 40}L${long ? 3 : 2}-${long ? 64 : 55} 0-${long ? 98 : 76} -${long ? 3 : 2}-${long ? 66 : 56}Z`); l.setAttribute("transform", `rotate(${i * 30})`); l.setAttribute("fill", long ? "#fff0c4" : c); s.append(l); }
    document.body.append(s); go(s, [{ opacity: 0, transform: "scale(.45) rotate(-16deg)" }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .55 }, { opacity: 0, transform: "scale(1.06) rotate(6deg)" }], 1250, 180, "cubic-bezier(.2,.7,.3,1)"); gone.push(s);
  }
  if (fx.kind === "shaft") {   // 五块玻璃各投下一片自己的颜色，斜斜落在桌上
    els.forEach((e, i) => {
      const r = e.getBoundingClientRect(), d = layer("shaft", { x: r.left, y: r.top, w: r.width, h: r.height }), far = innerHeight * .34; d.style.setProperty("--k", fx.colors?.[i] ?? "#ffe3a6");
      const dir = r.left + r.width / 2 > innerWidth / 2 ? -1 : 1;
      go(d, [{ opacity: 0, transform: "none" }, { opacity: .9, transform: "none", offset: .16 }, { opacity: .8, transform: `translate(${dir * far * .42}px,${-far * .9 + i * r.height * .55}px) skewX(${dir * -24}deg) scale(1.9,1.55)`, offset: .62 }, { opacity: 0, transform: `translate(${dir * far * .5}px,${-far + i * r.height * .6}px) skewX(${dir * -26}deg) scale(2.1,1.7)` }], 1700, i * 55, "cubic-bezier(.3,.6,.3,1)"); gone.push(d);
    });
  }
  if (fx.kind === "ripple") for (let i = 0; i < 4; i++) {
    const R = Math.max(b.w, b.h) * .78, d = layer("ring", { x: cx - R, y: cy - R, w: R * 2, h: R * 2 }); d.style.setProperty("--k", fx.colors?.[0] ?? "#a8e2ff");
    go(d, [{ opacity: 0, transform: "scale(.12)" }, { opacity: .95, offset: .2 }, { opacity: 0, transform: "scale(1)" }], 1250, i * 190, "cubic-bezier(.2,.6,.4,1)"); gone.push(d);
  }
  if (fx.kind === "bloom") {
    const R = Math.max(b.w, b.h) * .7, g = layer("glow", { x: cx - R, y: cy - R, w: R * 2, h: R * 2 }); g.style.setProperty("--k", fx.colors?.[0] ?? "#ffd98a"); go(g, [{ opacity: 0, transform: "scale(.4)" }, { opacity: .8, offset: .35 }, { opacity: 0, transform: "scale(1.1)" }], 1200, 120); gone.push(g);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, s = 9 + i % 4 * 2.5, d = layer("petal", { x: cx - s / 2, y: cy - s / 2, w: s, h: s * 1.5 }), far = R * (.62 + i % 3 * .2), x = Math.cos(a) * far, y = Math.sin(a) * far * .8; d.style.background = fx.colors?.[i % fx.colors.length] ?? "#ffe9b8";
      go(d, [{ opacity: 0, transform: `rotate(${i * 50}deg) scale(.3)` }, { opacity: 1, transform: `translate(${x * .8}px,${y * .8 - 16}px) rotate(${i * 50 + 120}deg)`, offset: .4, easing: "ease-in-out" }, { opacity: 0, transform: `translate(${x * 1.15 + 8}px,${y + 46}px) rotate(${i * 50 + 260}deg)` }], 1500, 140 + i * 16, "cubic-bezier(.15,.8,.4,1)"); gone.push(d);
    }
  }
  const mark = document.createElement("b"); mark.className = "az-mark"; mark.textContent = fx.text; document.body.append(mark);
  const half = mark.offsetWidth / 2; const me = root?.querySelector(".az-me")?.getBoundingClientRect() ?? { left: b.x, width: b.w, top: b.y }, mid = me.left + me.width / 2; mark.style.left = Math.max(half + 8, Math.min(innerWidth - half - 8, mid)) + "px"; mark.style.top = Math.max(30, me.top - 30) + "px";   // 写在自己板子的上方，不挡砖
  go(mark, [{ opacity: 0, transform: "translate(-50%,10%) scale(.86)" }, { opacity: 1, transform: "translate(-50%,-50%) scale(1.03)", offset: .16 }, { opacity: 1, transform: "translate(-50%,-50%)", offset: .8 }, { opacity: 0, transform: "translate(-50%,-90%)" }], 1550, 120).finished.finally(() => mark.remove());
  setTimeout(() => gone.forEach(d => d.remove()), 2100 + lift);
  return all - 120;
}
