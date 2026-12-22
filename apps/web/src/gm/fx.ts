/**
 * 璀璨宝石动效：用 Web Animations API 让宝石、卡牌、贵族「飞」到该去的地方。
 * 做法：每次渲染后记下桌上每个元素的位置和外观（snapshotTable）；状态变了以后，
 * 按新事件从旧位置复制一份飞到新位置（飞完就删），React 自己的 DOM 不受影响。
 */
export interface Shot { rect: DOMRect; html: string }
export interface TableShot {
  cards: Map<string, Shot>;
  nobles: Map<string, Shot>;
  bank: Map<string, Shot>;
  seats: Map<string, DOMRect>;
  decks: Map<string, DOMRect>;
}
export const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 元素在排版里的位置。正在翻入的牌会被旋转压扁，量出来只有一条缝，所以有动画时按排版算 */
function restRect(el: HTMLElement): DOMRect {
  const p = el.offsetParent as HTMLElement | null;
  if (!p || !el.getAnimations?.().length) return el.getBoundingClientRect();
  const r = p.getBoundingClientRect();
  return new DOMRect(r.left + p.clientLeft + el.offsetLeft - p.scrollLeft, r.top + p.clientTop + el.offsetTop - p.scrollTop, el.offsetWidth, el.offsetHeight);
}
/** 以某处为中心、边长 size 的方框：从别人的信息条里飞出筹码时用，免得筹码被拉成一整条那么大 */
export const chipBox = (r: DOMRect, size = 32) => (Math.max(r.width, r.height) <= size * 1.5 && r.width > 14 ? r : new DOMRect(r.left + r.width / 2 - size / 2, r.top + r.height / 2 - size / 2, size, size));

export function snapshotTable(root: HTMLElement): TableShot {
  const grab = (sel: string, key: string) => {
    const m = new Map<string, Shot>();
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(sel))) {
      const k = el.dataset[key];
      if (k !== undefined && !m.has(k)) m.set(k, { rect: restRect(el), html: el.outerHTML });
    }
    return m;
  };
  const rects = (sel: string, key: string) => {
    const m = new Map<string, DOMRect>();
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(sel))) {
      const k = el.dataset[key];
      if (k !== undefined) m.set(k, el.getBoundingClientRect());
    }
    return m;
  };
  return {
    cards: grab("[data-card]", "card"),
    nobles: grab("[data-noble]", "noble"),
    bank: grab("[data-bank] .gm-chip", "x"),
    seats: rects("[data-seat]", "seat"),
    decks: rects("[data-deck]", "deck"),
  };
}
/** 银行里每种宝石的筹码（不带数字角标），单独记一份 */
export function snapshotBank(root: HTMLElement): Map<string, Shot> {
  const m = new Map<string, Shot>();
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-bank]"))) {
    const chip = el.querySelector<HTMLElement>(".gm-chip");
    if (chip) m.set(el.dataset.bank!, { rect: chip.getBoundingClientRect(), html: chip.outerHTML });
  }
  return m;
}

let layer: HTMLDivElement | null = null;
export function fxLayer() {
  if (!layer || !layer.isConnected) {
    layer = document.createElement("div");
    layer.className = "gm-fx-layer";
    document.body.appendChild(layer);
  }
  return layer;
}
export const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** 从 a 到 b 的弧线：沿二次曲线取样，途中 lift 是中段额外放大的倍数 */
function arcFrames(dx: number, dy: number, arc: number, s: number, spin: number, lift: number, endOpacity: number): Keyframe[] {
  const N = 12;
  return Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    const up = 4 * t * (1 - t);
    const k = (1 + (s - 1) * t) * (1 + (lift - 1) * up);
    return {
      transform: `translate(${(dx * t).toFixed(1)}px, ${(dy * t - arc * up).toFixed(1)}px) scale(${k.toFixed(3)}) rotate(${(spin * t).toFixed(1)}deg)`,
      opacity: t < 0.8 ? 1 : 1 - (1 - endOpacity) * ((t - 0.8) / 0.2),
      offset: t,
    };
  });
}

export interface FlyOpts {
  delay?: number; ms?: number; arc?: number; scaleTo?: number; spin?: number; fade?: boolean;
  /** 拖尾：后面跟两个淡影 */
  trail?: boolean;
  /** 中段放大倍数（拿起来的感觉） */
  lift?: number;
  onLand?: () => void;
}
/** 把一份外观从 from 飞到 to；arc=弧线高度；scaleTo=落地时缩放 */
export function fly(html: string, from: DOMRect, to: DOMRect, opts: FlyOpts = {}) {
  if (reduced() || !from.width || !to.width) { opts.onLand?.(); return; }
  const a = center(from), b = center(to);
  const dx = b.x - a.x, dy = b.y - a.y;
  const s = opts.scaleTo ?? Math.max(0.25, Math.min(1.2, to.width / from.width));
  const frames = arcFrames(dx, dy, opts.arc ?? Math.min(110, Math.hypot(dx, dy) * 0.25), s, opts.spin ?? 0, opts.lift ?? 1.12, opts.fade === false ? 1 : 0.15);
  const make = (ghost: number) => {
    const box = document.createElement("div");
    box.className = "gm-fly" + (ghost ? " ghost" : "");
    box.innerHTML = html;
    const el = box.firstElementChild as HTMLElement | null;
    if (!el) return null;
    Object.assign(box.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px" });
    el.style.width = "100%";
    el.style.height = "100%";
    el.classList.remove("flash", "dim", "tap", "can");
    if (ghost) el.style.opacity = String(0.36 / ghost);
    fxLayer().appendChild(box);
    return box.animate(frames, { duration: opts.ms ?? 560, delay: (opts.delay ?? 0) + ghost * 34, easing: "cubic-bezier(.45,.05,.3,1)", fill: "both" });
  };
  const drop = (anim: Animation | null, done?: () => void) => {
    if (!anim) { done?.(); return; }
    const box = (anim.effect as KeyframeEffect).target as HTMLElement;
    anim.onfinish = anim.oncancel = () => { box.remove(); done?.(); };
  };
  if (opts.trail) { drop(make(2)); drop(make(1)); }
  drop(make(0), opts.onLand);
}

/**
 * 买下一张牌：先从桌上拿起、放大到桌子中间，一道光扫过牌面，再落进自己的区域。
 * 返回整段时长，给后面的动画排队用。
 */
export function flyCard(html: string, from: DOMRect, to: DOMRect, opts: { delay?: number; hero?: boolean; scaleTo?: number; onLand?: () => void } = {}): number {
  const hero = !!opts.hero;
  const ms = hero ? 1150 : 900;
  if (reduced() || !from.width || !to.width) { opts.onLand?.(); return 0; }
  const box = document.createElement("div");
  box.className = "gm-fly gm-hero";
  // 直接按放大后的尺寸画，再缩小起飞，放大时牌面才不糊
  const big = Math.max(1, Math.min(hero ? 2 : 1.5, (Math.min(innerWidth * 0.46, innerHeight * 0.3, 230)) / from.width));
  const w = from.width * big, h = from.height * big;
  const a = center(from), b = center(to);
  box.innerHTML = `<div class="gm-hero-in">${html}<i class="gm-hero-shine"></i></div>`;
  const el = box.querySelector<HTMLElement>(".gm-hero-in > *");
  if (!el) return 0;
  el.classList.remove("flash", "dim", "tap", "can", "fort-target");
  el.style.width = "100%";
  el.style.height = "100%";
  Object.assign(box.style, { left: a.x - w / 2 + "px", top: a.y - h / 2 + "px", width: w + "px", height: h + "px" });
  fxLayer().appendChild(box);
  // 停留点：往屏幕中间靠，但不离开原来的位置太远
  const mx = (innerWidth / 2 - a.x) * (hero ? 0.6 : 0.3), my = (innerHeight * 0.42 - a.y) * (hero ? 0.6 : 0.3);
  const s0 = 1 / big, s1 = opts.scaleTo ?? Math.max(0.12, (to.width / w) * 0.9);
  const delay = opts.delay ?? 0;
  const anim = box.animate([
    { transform: `translate(0,0) scale(${s0})`, opacity: 1, offset: 0, easing: "cubic-bezier(.2,.9,.3,1.1)" },
    { transform: `translate(${mx}px,${my}px) scale(1) rotate(-1.5deg)`, opacity: 1, offset: 0.34, easing: "linear" },
    { transform: `translate(${mx}px,${my - 5}px) scale(1.02) rotate(.5deg)`, opacity: 1, offset: 0.6, easing: "cubic-bezier(.6,0,.75,.3)" },
    { transform: `translate(${b.x - a.x}px,${b.y - a.y}px) scale(${s1}) rotate(4deg)`, opacity: 0.35, offset: 1 },
  ], { duration: ms, delay, fill: "both" });
  box.querySelector(".gm-hero-shine")!.animate(
    [{ transform: "translateX(-130%) skewX(-18deg)" }, { transform: "translateX(230%) skewX(-18deg)" }],
    { duration: 460, delay: delay + ms * 0.28, easing: "ease-in-out", fill: "both" },
  );
  anim.onfinish = anim.oncancel = () => { box.remove(); opts.onLand?.(); };
  return ms;
}

/** 落点处冒出「+3」这样的数字 */
export function popText(text: string, at: DOMRect, kind: "pts" | "noble" = "pts", delay = 0) {
  if (reduced() || !at.width) return;
  const el = document.createElement("div");
  el.className = "gm-pop " + kind;
  el.textContent = text;
  const c = center(at);
  Object.assign(el.style, { left: c.x + "px", top: c.y + "px" });
  fxLayer().appendChild(el);
  const a = el.animate(
    [
      { transform: "translate(-50%,-30%) scale(.6)", opacity: 0 },
      { transform: "translate(-50%,-80%) scale(1.15)", opacity: 1, offset: 0.25 },
      { transform: "translate(-50%,-140%) scale(1)", opacity: 0 },
    ],
    { duration: 1300, delay, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" },
  );
  a.onfinish = () => el.remove();
}

/** 落点轻轻一弹，告诉大家「东西到了这里」 */
export function bump(el: Element | null, delay = 0) {
  if (!el || reduced()) return;
  (el as HTMLElement).animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }],
    { duration: 320, delay, easing: "ease-out" },
  );
}

/** 新补上桌的牌：从牌堆位置翻面滑进来 */
export function dealIn(el: HTMLElement, deck: DOMRect | undefined, delay = 0) {
  if (reduced()) return;
  const r = el.getBoundingClientRect();
  if (!deck || !r.width) {
    el.animate([{ opacity: 0, transform: "scale(.85)" }, { opacity: 1, transform: "none" }], { duration: 320, delay, fill: "backwards" });
    return;
  }
  const dx = deck.left + deck.width / 2 - (r.left + r.width / 2);
  const dy = deck.top + deck.height / 2 - (r.top + r.height / 2);
  el.animate(
    [
      { transform: `perspective(700px) translate(${dx}px, ${dy}px) rotateY(90deg) scale(.8)`, filter: "brightness(.6)", opacity: 0 },
      { opacity: 1, offset: 0.06 },
      { transform: `perspective(700px) translate(${dx * 0.35}px, ${dy * 0.35 - 10}px) rotateY(55deg) scale(1.04)`, filter: "brightness(.85)", offset: 0.45 },
      { transform: "perspective(700px) translate(0,-2px) rotateY(-6deg) scale(1.02)", filter: "brightness(1.12)", offset: 0.82 },
      { transform: "perspective(700px) rotateY(0deg)", filter: "none" },
    ],
    { duration: 600, delay, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
  );
}

/** 落下：贵族、筹码开局入场 */
export function dropIn(el: HTMLElement, delay = 0, from = -40) {
  if (reduced()) return;
  el.animate(
    [{ transform: `translateY(${from}px) scale(.7)`, opacity: 0 }, { transform: "translateY(4px) scale(1.04)", opacity: 1, offset: 0.7 }, { transform: "none", opacity: 1 }],
    { duration: 460, delay, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
  );
}

/** 结束时的筹码雨 */
export function gemRain(htmls: string[], count = 28) {
  if (reduced() || !htmls.length) return;
  const L = fxLayer();
  for (let i = 0; i < count; i++) {
    const box = document.createElement("div");
    box.className = "gm-fly gm-rain";
    box.innerHTML = htmls[i % htmls.length];
    const size = 26 + Math.random() * 22;
    const x = Math.random() * innerWidth;
    Object.assign(box.style, { left: x - size / 2 + "px", top: -60 + "px", width: size + "px", height: size + "px" });
    const inner = box.firstElementChild as HTMLElement | null;
    if (inner) { inner.style.width = "100%"; inner.style.height = "100%"; }
    L.appendChild(box);
    const drift = (Math.random() - 0.5) * 120;
    const a = box.animate(
      [{ transform: "translate(0,0) rotate(0deg)", opacity: 1 }, { transform: `translate(${drift}px, ${innerHeight + 120}px) rotate(${(Math.random() - 0.5) * 720}deg)`, opacity: 0.9 }],
      { duration: 1800 + Math.random() * 1300, delay: Math.random() * 900, easing: "cubic-bezier(.3,.0,.7,1)", fill: "both" },
    );
    a.onfinish = () => box.remove();
    a.oncancel = () => box.remove();
  }
}
