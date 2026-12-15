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
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function snapshotTable(root: HTMLElement): TableShot {
  const grab = (sel: string, key: string) => {
    const m = new Map<string, Shot>();
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(sel))) {
      const k = el.dataset[key];
      if (k !== undefined && !m.has(k)) m.set(k, { rect: el.getBoundingClientRect(), html: el.outerHTML });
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
function fxLayer() {
  if (!layer || !layer.isConnected) {
    layer = document.createElement("div");
    layer.className = "gm-fx-layer";
    document.body.appendChild(layer);
  }
  return layer;
}
const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** 把一份外观从 from 飞到 to；arc=弧线高度；scaleTo=落地时缩放 */
export function fly(html: string, from: DOMRect, to: DOMRect, opts: { delay?: number; ms?: number; arc?: number; scaleTo?: number; spin?: number; fade?: boolean; onLand?: () => void } = {}) {
  if (reduced() || !from.width || !to.width) { opts.onLand?.(); return; }
  const box = document.createElement("div");
  box.className = "gm-fly";
  box.innerHTML = html;
  const el = box.firstElementChild as HTMLElement | null;
  if (!el) return;
  Object.assign(box.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px" });
  el.style.width = "100%";
  el.style.height = "100%";
  el.classList.remove("flash", "dim", "tap");
  fxLayer().appendChild(box);
  const a = center(from), b = center(to);
  const dx = b.x - a.x, dy = b.y - a.y;
  const s = opts.scaleTo ?? Math.max(0.25, Math.min(1.2, to.width / from.width));
  const arc = opts.arc ?? Math.min(90, Math.hypot(dx, dy) * 0.25);
  const spin = opts.spin ?? 0;
  const ms = opts.ms ?? 560;
  const anim = box.animate(
    [
      { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1, offset: 0 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - arc}px) scale(${(1 + s) / 2 * 1.08}) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(${spin}deg)`, opacity: opts.fade === false ? 1 : 0.15, offset: 1 },
    ],
    { duration: ms, delay: opts.delay ?? 0, easing: "cubic-bezier(.45,.05,.3,1)", fill: "both" },
  );
  anim.onfinish = () => { box.remove(); opts.onLand?.(); };
  anim.oncancel = () => { box.remove(); opts.onLand?.(); };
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
      { transform: `translate(${dx}px, ${dy}px) rotateY(90deg) scale(.8)`, filter: "brightness(.6)" },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35}px) rotateY(60deg) scale(.95)`, filter: "brightness(.8)", offset: 0.45 },
      { transform: "none", filter: "none" },
    ],
    { duration: 520, delay, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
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
