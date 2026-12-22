/** 卡波牌桌动效：只改显示。按 data-tid 跟踪每张牌：位置变了就滑过去，点数从看不到变成看得到就翻面。尊重「减少动态效果」。 */

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface Box { x: number; y: number; w: number; h: number }
interface Seen { box: Box; v: string | undefined; zone: string }
export interface TableShot { cards: Map<string, Seen>; deck: Box | null; round: string | undefined }
export interface Landing { zone: string; x: number; y: number; w: number; mine: boolean }

const EASE = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
const artUrl = (v: string | undefined) => `url(/assets/cb/${v === undefined ? "back" : "face-" + v}.webp)`;
/** 拖着松手的牌：从手指松开的地方接着飞，不跳回原位 */
const released = new Map<string, Box>();
/** 正在飞的牌：中途又变了位置，就从半路接着飞 */
const flying = new WeakMap<Element, Animation>();

/** 牌的落位（相对牌桌、屏幕像素），不受选中抬起、正在播放的动画影响 */
function layoutBox(el: HTMLElement, root: HTMLElement): Box {
  let x = 0, y = 0;
  for (let e: HTMLElement | null = el; e && e !== root; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; if (!root.contains(e.offsetParent)) break; }
  return { x: x + el.offsetWidth / 2, y: y + el.offsetHeight / 2, w: el.offsetWidth, h: el.offsetHeight };
}
function liveBox(el: HTMLElement, root: HTMLElement): Box {
  const a = el.getBoundingClientRect(), r = root.getBoundingClientRect();
  return { x: a.left + a.width / 2 - r.left, y: a.top + a.height / 2 - r.top, w: el.offsetWidth * (a.height / Math.max(1, el.offsetHeight)), h: a.height };
}
const zoneOf = (el: Element) => el.closest<HTMLElement>("[data-zone]")?.dataset.zone ?? "";

export function rememberRelease(el: HTMLElement, root: HTMLElement) { if (el.dataset.tid) released.set(el.dataset.tid, liveBox(el, root)); }

export function snapshotTable(root: HTMLElement): TableShot {
  const cards = new Map<string, Seen>();
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid]"))) cards.set(el.dataset.tid!, { box: layoutBox(el, root), v: el.dataset.v, zone: zoneOf(el) });
  const deck = root.querySelector<HTMLElement>("[data-deck] .cb-card");
  return { cards, deck: deck ? layoutBox(deck, root) : null, round: root.dataset.round };
}

/** 半路换面：前半程盖着旧牌面，转到侧面时揭掉 */
function oldFace(el: HTMLElement, v: string | undefined, dur: number, delay: number) {
  const o = document.createElement("span");
  o.className = "cb-art cb-old";
  o.style.backgroundImage = artUrl(v);
  o.dataset.up = v === undefined ? "" : "1";
  el.appendChild(o);
  const a = o.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: dur, delay, fill: "both" });
  const off = () => o.remove();
  a.onfinish = off; a.oncancel = off;
}

interface Fly { dur: number; delay?: number; arc: number; bend?: number; flip?: boolean; spin?: number }
/** 沿弧线飞：抬起、放大、微微转身；要换面就在空中翻过去 */
function flight(from: Box, to: Box, o: Fly): Keyframe[] {
  const dx = from.x - to.x, dy = from.y - to.y, k = from.w / to.w, len = Math.hypot(dx, dy) || 1, N = 18;
  const at = (u: number, half: 0 | 1): Keyframe => {
    const e = EASE(u), up = Math.sin(Math.PI * u), side = (o.bend ?? 0) * up;
    const x = dx * (1 - e) + (-dy / len) * side, y = dy * (1 - e) - o.arc * up + (dx / len) * side;
    const s = (k + (1 - k) * e) * (1 + 0.12 * up), r = (o.spin ?? 0) * Math.sin(Math.PI * u);
    const ry = o.flip ? (half ? 180 * u - 180 : 180 * u) : 0;
    return { offset: u, zIndex: 30, transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(3)}) perspective(900px) rotateY(${ry.toFixed(1)}deg) rotate(${r.toFixed(1)}deg)` };
  };
  const out: Keyframe[] = [];
  for (let i = 0; i <= N; i++) { const u = i / N; if (o.flip && u === 0.5) out.push(at(u, 0), at(u, 1)); else out.push(at(u, u > 0.5 ? 1 : 0)); }
  return out;
}

/**
 * 每次牌桌变化后调用：和上一次比，牌换了地方就飞过去，点数变了就翻面，新一局就从牌堆发下来。
 * refit 表示这次牌的尺寸整体变过，同一处的牌不算移动。返回这次动画的总时长。
 */
export function animateTable(root: HTMLElement, before: TableShot | null, refit: boolean, hooks: { land?: (l: Landing) => void; deal?: (i: number, delay: number) => void }) {
  if (reducedMotion()) { released.clear(); return; }
  const r = root.getBoundingClientRect();
  const deckEl = root.querySelector<HTMLElement>("[data-deck] .cb-card");
  const deck = deckEl ? layoutBox(deckEl, root) : before?.deck ?? null;
  const deal = !before || before.round !== root.dataset.round;
  if (deal && root.dataset.deal !== "1") { released.clear(); return; }
  let n = 0;
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid]"))) {
    const id = el.dataset.tid!, zone = zoneOf(el), to = layoutBox(el, root);
    if (!to.w) continue;
    if (deal) {
      if (!deck || !zone.startsWith("seat")) continue;
      // 一人一张轮着发
      const order = Number(el.dataset.i ?? 0) * Number(root.dataset.seats ?? 2) + Number(zone.slice(5));
      const delay = 260 + order * 70;
      n++;
      hooks.deal?.(order, delay);
      const a = el.animate(flight(deck, to, { dur: 0, arc: 26, spin: 10, bend: 14 }), { duration: 430, delay, fill: "backwards" });
      flying.set(el, a);
      continue;
    }
    const was = before!.cards.get(id);
    const moved = !was || was.zone !== zone;
    const drop = moved ? released.get(id) : undefined, running = flying.get(el);
    const from = drop ?? (running?.playState === "running" ? liveBox(el, root) : was?.box) ?? (zone === "drawn" || zone.startsWith("seat") ? before!.deck : null);
    if (!from) continue;
    const flip = was ? was.v !== el.dataset.v : false;
    if (drop) released.delete(id);
    const shift = !refit && running?.playState !== "running" && !!was && Math.hypot(was.box.x - to.x, was.box.y - to.y) > 3;
    if (moved) {
      // 换牌时旧牌先走，新牌随后补进空位
      const into = zone.startsWith("seat"), delay = into && was?.zone === "drawn" ? 110 : 0;
      const far = Math.min(1, Math.hypot(from.x - to.x, from.y - to.y) / 420), dur = drop ? 260 : 400 + 160 * far;
      const swap = !!was && into && was.zone.startsWith("seat");
      const o: Fly = { dur, arc: drop ? 6 : 22 + 26 * far, bend: swap ? 58 : 12, flip, spin: into ? -5 : 6 };
      running?.cancel();
      const a = el.animate(flight(from, to, o), { duration: swap ? 720 : dur, delay, fill: "backwards" });
      if (flip) oldFace(el, was!.v, swap ? 720 : dur, delay);
      flying.set(el, a);
      a.onfinish = () => hooks.land?.({ zone, x: r.left + to.x, y: r.top + to.y, w: to.w, mine: zone === root.dataset.me });
    } else if (flip) {
      const dur = 420;
      running?.cancel();
      const a = el.animate(flight(to, to, { dur, arc: 16, flip: true }), { duration: dur });
      oldFace(el, was!.v, dur, 0);
      flying.set(el, a);
    } else if (shift) {
      running?.cancel();
      flying.set(el, el.animate(flight(from, to, { dur: 0, arc: 0 }), { duration: 300 }));
    }
  }
}

/** 放一张牌的影子牌飞过去，播完自动消失（一次弃好几张时，压在下面的那几张） */
export function ghostCard(root: HTMLElement, v: number, from: Box, to: Box, delay: number) {
  if (reducedMotion()) return;
  const g = document.createElement("span");
  g.className = "cb-card md art face cb-ghost";
  g.style.cssText = `position:absolute;left:${to.x - to.w / 2}px;top:${to.y - to.h / 2}px;width:${to.w}px;--w:${to.w}px`;
  const i = document.createElement("span");
  i.className = "cb-art"; i.style.backgroundImage = artUrl(String(v)); g.appendChild(i);
  root.appendChild(g);
  const a = g.animate(flight(from, to, { dur: 0, arc: 34, spin: 9, bend: 20 }), { duration: 520, delay, fill: "both" });
  a.onfinish = () => g.remove(); a.oncancel = () => g.remove();
}

/* ---------- 拖牌 ---------- */

export interface DropRules { /** 这张牌能放到哪些地方（data-drop 的值） */ targets: (src: string) => string[]; drop: (src: string, target: string) => Promise<unknown> | void; start?: () => void; hover?: () => void }

/** 整张牌桌的拖牌：按住带 data-drag 的牌拖到带 data-drop 的地方松手。没拖动就还是普通点击。 */
export function bindDrag(root: HTMLElement, rules: () => DropRules) {
  let el: HTMLElement | null = null, id = -1, x0 = 0, y0 = 0, on = false, lx = 0, tilt = 0, hot: HTMLElement | null = null, spots: { el: HTMLElement; r: DOMRect }[] = [], swallow = 0;
  const setHot = (h: HTMLElement | null) => { if (h === hot) return; hot?.removeAttribute("data-hot"); hot = h; if (h) { h.setAttribute("data-hot", ""); rules().hover?.(); } };
  const clear = () => { for (const s of spots) s.el.removeAttribute("data-open"); setHot(null); spots = []; root.removeAttribute("data-dragging"); };
  const back = (c: HTMLElement) => {
    const t = c.style.transform;
    c.style.transform = ""; c.style.zIndex = ""; c.style.transition = ""; c.removeAttribute("data-held");
    if (t && !reducedMotion()) c.animate([{ transform: t, zIndex: 30 }, { transform: "none", zIndex: 30 }], { duration: 260, easing: "cubic-bezier(.2,1.3,.4,1)" });
  };
  const down = (e: PointerEvent) => {
    if (el || e.button > 0) return;
    const c = (e.target as Element).closest<HTMLElement>("[data-drag]");
    if (!c) return;
    el = c; id = e.pointerId; x0 = lx = e.clientX; y0 = e.clientY; on = false; tilt = 0;
  };
  const move = (e: PointerEvent) => {
    if (!el || e.pointerId !== id) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!on) {
      if (Math.hypot(dx, dy) < 9) return;
      const names = new Set(rules().targets(el.dataset.drag!));
      if (!names.size) { el = null; return; }
      on = true;
      try { root.setPointerCapture(id); } catch { /* 指针已松开 */ }
      root.setAttribute("data-dragging", "");
      el.setAttribute("data-held", ""); el.style.transition = "none"; el.style.zIndex = "40";
      spots = Array.from(root.querySelectorAll<HTMLElement>("[data-drop]")).filter((t) => t !== el && names.has(t.dataset.drop!)).map((t) => { t.setAttribute("data-open", ""); return { el: t, r: t.getBoundingClientRect() }; });
      rules().start?.();
    }
    tilt += (Math.max(-14, Math.min(14, (e.clientX - lx) * 1.4)) - tilt) * 0.25; lx = e.clientX;
    el.style.transform = `translate(${dx}px, ${dy}px) scale(1.1) rotate(${tilt.toFixed(1)}deg)`;
    // 牌的中心离谁最近、够近就算对准
    const b = el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    let best: HTMLElement | null = null, bd = 1;
    for (const s of spots) { const d = Math.max(Math.abs(cx - (s.r.left + s.r.width / 2)) / (s.r.width * 0.5 + b.width * 0.3), Math.abs(cy - (s.r.top + s.r.height / 2)) / (s.r.height * 0.5 + b.height * 0.28)); if (d < bd) { bd = d; best = s.el; } }
    setHot(best);
  };
  const up = (e: PointerEvent) => {
    if (!el || e.pointerId !== id) return;
    const c = el, to = hot?.dataset.drop, was = on;
    el = null; on = false; clear();
    if (!was) return;
    swallow = Date.now() + 80;
    if (!to || e.type === "pointercancel") { back(c); return; }
    // 停在松手的地方等服务器回话，牌桌一更新就从这里飞进去
    rememberRelease(c, root);
    void Promise.resolve(rules().drop(c.dataset.drag!, to)).then((err) => {
      const rest = () => { if (c.isConnected && c.hasAttribute("data-held")) back(c); };
      if (err) { released.clear(); rest(); } else setTimeout(rest, 900);
    });
  };
  const click = (e: MouseEvent) => { if (Date.now() < swallow) { e.stopPropagation(); e.preventDefault(); } };
  root.addEventListener("pointerdown", down); root.addEventListener("pointermove", move);
  root.addEventListener("pointerup", up); root.addEventListener("pointercancel", up); root.addEventListener("click", click, true);
  return () => {
    root.removeEventListener("pointerdown", down); root.removeEventListener("pointermove", move);
    root.removeEventListener("pointerup", up); root.removeEventListener("pointercancel", up); root.removeEventListener("click", click, true);
  };
}

/** 牌还拿在手上就换了位置（比如自己的牌换到别人那里）：放下手里的样式，交给飞行动画 */
export function letGo(root: HTMLElement) {
  for (const c of Array.from(root.querySelectorAll<HTMLElement>("[data-held]"))) if (c.dataset.tid && !root.hasAttribute("data-dragging")) { c.style.transform = ""; c.style.zIndex = ""; c.style.transition = ""; c.removeAttribute("data-held"); }
}

/**
 * 把屏幕用满：按牌桌实际可用的宽和高，算出对手牌、牌堆、摸到的牌、自己牌能放多大。
 * 先按每一排的宽度算出上限，再统一按比例缩，直到整列内容刚好放进一屏（底栏另算）。
 * 只用于竖向排版（手机竖屏、电脑）；手机横屏是两栏网格，交给 CSS。
 */
const CAP = { opp: 118, pile: 150, drawn: 176, me: 170 };
let fitKey = "";
let fitOn = false;
let fitRoot: HTMLElement | null = null;
/** 返回 true 表示这次重新算了尺寸（牌会整体变大变小），调用方这一帧不要再做飞牌动画。 */
export function fitTable(root: HTMLElement, extraReserve = 0): boolean {
  const party = root.closest<HTMLElement>(".party-game");
  const H = (party ? party.clientHeight : innerHeight) - 2;
  const key = [innerWidth, H, extraReserve, root.className.replace(/\s*(fit|pick-\w+)\b/g, ""), ...Array.from(root.querySelectorAll(".cb-row")).map((r) => r.childElementCount)].join("|");
  // 尺寸条件没变就沿用上次结果。React 改 className（比如进入/退出选牌）会把 fit 类冲掉，这里补回即可，
  // 不能因此重算——重算会让对手牌整体缩放抽搐（2026-12-20 反馈 #3396）。
  if (key === fitKey && root === fitRoot) { if (fitOn) root.classList.add("fit"); return false; }
  fitKey = key;
  fitRoot = root;
  fitOn = false;
  const cs = getComputedStyle(root);
  // 手机横屏是两栏网格，尺寸交给 CSS
  if (matchMedia("(orientation: landscape) and (max-height: 520px)").matches || (cs.display !== "flex" && cs.display !== "grid")) { root.classList.remove("fit"); return true; }
  const inner = (el: Element | null) => {
    if (!el) return 0;
    const s = getComputedStyle(el);
    return (el as HTMLElement).clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  };
  const gapOf = (el: Element | null) => (el ? parseFloat(getComputedStyle(el).columnGap) || 0 : 0);
  // 每排宽度给出的上限
  const oppRows = Array.from(root.querySelectorAll(".cb-opp .cb-row.small"));
  const oppN = Math.max(4, ...oppRows.map((r) => r.querySelectorAll(".cb-card").length));
  // 取最窄的那一排（4–5 人时第二排对手是半宽）
  // 牌间距 = 牌宽的 10%（CSS 里同样这么算），所以 N 张牌要 N + 0.1(N-1) 个牌宽，再留 2px 余量防换行
  const per = (W: number, n: number, minGap: number) => Math.min((W - 2 - minGap * (n - 1)) / n, (W - 2) / (n + 0.1 * (n - 1)));
  const maxOpp = oppRows.length ? Math.min(...oppRows.map((r) => per(inner(r), oppN, 4))) : CAP.opp;
  const mineRow = root.querySelector(".cb-row.mine");
  const mineN = Math.max(1, mineRow?.querySelectorAll(".cb-card").length ?? 4);
  const ms = mineRow ? getComputedStyle(mineRow) : null;
  const cols = ms && ms.display === "grid" ? ms.gridTemplateColumns.split(" ").length : mineN;
  const maxMe = mineRow ? per(inner(mineRow), cols, 8) - 4 : CAP.me;
  const tbl = root.querySelector(".cb-table");
  const tw = inner(tbl) - gapOf(tbl) * 2 - 12;
  const maxPile = tw / 3.5, maxDrawn = maxPile * 1.3;
  const lim = {
    opp: Math.min(CAP.opp, maxOpp), pile: Math.min(CAP.pile, maxPile), drawn: Math.min(CAP.drawn, maxDrawn), me: Math.min(CAP.me, maxMe),
  };
  // 牌之间保持层次：自己的牌最大，摸到的牌和它差不多，牌堆、对手依次小一点
  lim.opp = Math.min(lim.opp, lim.me * 0.9);
  lim.pile = Math.min(lim.pile, lim.me * 0.9);
  lim.drawn = Math.min(lim.drawn, lim.me * 1.05);
  const apply = (so: number, sm = 1) => {
    root.style.setProperty("--fit-opp", (lim.opp * so).toFixed(1) + "px");
    root.style.setProperty("--fit-pile", (lim.pile * so).toFixed(1) + "px");
    root.style.setProperty("--fit-drawn", (lim.drawn * so).toFixed(1) + "px");
    root.style.setProperty("--fit-me", (lim.me * sm).toFixed(1) + "px");
  };
  // 内容实际要多高：临时去掉「至少一屏高」，量自然高度（自动留白的 margin 会归零）
  const used = () => {
    const old = root.style.minHeight;
    root.style.minHeight = "0px";
    const h = root.scrollHeight;
    root.style.minHeight = old;
    return h + extraReserve;
  };
  root.classList.add("fit");
  fitOn = true;
  apply(1);
  if (used() <= H) {
    // 屏幕还有富余（2–3 人竖屏常见）：放宽层次，对手牌、牌堆、摸到的牌再放大，尽量把空白用掉
    const roomy = {
      opp: Math.min(CAP.opp, maxOpp, lim.me), pile: Math.min(CAP.pile, tw / 3.1, lim.me), drawn: Math.min(CAP.drawn, tw / 2.5, lim.me * 1.3), me: lim.me,
    };
    const tight = { ...lim };
    Object.assign(lim, roomy);
    apply(1);
    if (used() <= H) return true;
    // 放不下就在原尺寸和放大尺寸之间找最大的
    let a = 0, b = 1;
    const mix = (t: number) => { for (const k of ["opp", "pile", "drawn"] as const) lim[k] = tight[k] + (roomy[k] - tight[k]) * t; apply(1); };
    for (let i = 0; i < 7; i++) { const m = (a + b) / 2; mix(m); if (used() <= H) a = m; else b = m; }
    mix(a);
    return true;
  }
  // 放不下：全桌一起缩，自己的牌缩得慢一些，对手的牌也不会小到看不清
  let lo = 0.2, hi = 1;
  const both = (t: number) => apply(t, t ** 0.7);
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; both(m); if (used() <= H) lo = m; else hi = m; }
  both(lo);
  return true;
}
