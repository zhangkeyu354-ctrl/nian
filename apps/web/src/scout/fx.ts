/**
 * 马戏星探演出：用真实牌面的复制件做飞行动画（出牌飞上台、旧牌被收走、挖来的牌飞进手牌），
 * 只读取已在画面上的公开内容；减少动态时一律跳过。
 */
export type Box = { x: number; y: number; w: number; h: number };
export const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 元素中心点与尺寸，相对 frame（通常是 .mc-layout） */
export function boxOf(el: Element, frame: DOMRect): Box {
  const a = el.getBoundingClientRect();
  return { x: a.left + a.width / 2 - frame.left, y: a.top + a.height / 2 - frame.top, w: a.width, h: a.height };
}

type GhostOptions = {
  kind: string;
  dur: number;
  delay?: number;
  /** 起点缩放（相对终点宽度） */
  from0?: number;
  /** 终点缩放 */
  to1?: number;
  rot?: [number, number];
  /** 途中抬起的高度 */
  arc?: number;
  fadeOut?: boolean;
  /** 收牌：先在原地被顶起一下再飞走 */
  knock?: boolean;
};

/** 在 layer 里放一张牌面复制件，从 from 飞到 to，播完自动移除。宽度取 to 的宽度。 */
export function ghost(layer: HTMLElement | null, face: Node | null | undefined, from: Box, to: Box, o: GhostOptions) {
  if (!layer || !face || calm()) return null;
  const g = document.createElement("div");
  g.className = "mc-ghost";
  g.dataset.scoutFx = o.kind;
  const w = o.knock ? from.w : to.w;
  g.style.width = w + "px";
  g.appendChild(face);
  layer.appendChild(g);
  const h = g.getBoundingClientRect().height || w * 1.4;
  const at = (b: { x: number; y: number }, k: number, r: number) => `translate(${b.x - w / 2}px,${b.y - h / 2}px) rotate(${r}deg) scale(${k})`;
  const [r0, r1] = o.rot ?? [0, 0];
  const k0 = o.from0 ?? 1, k1 = o.to1 ?? 1, arc = o.arc ?? 16;
  const frames: Keyframe[] = o.knock
    ? [
        { transform: at(from, 1, 0), opacity: 1 },
        { transform: at({ x: from.x, y: from.y - 9 }, 1.03, r0), opacity: 1, offset: 0.28, easing: "cubic-bezier(.4,0,.7,.4)" },
        { transform: at(to, k1, r1), opacity: o.fadeOut ? 0.1 : 1 },
      ]
    : [
        { transform: at(from, k0, r0), opacity: 0.9 },
        { transform: at({ x: from.x + (to.x - from.x) * 0.82, y: from.y + (to.y - from.y) * 0.82 - arc }, k1 * 1.07, r1 * 0.4), opacity: 1, offset: 0.7 },
        { transform: at(to, k1, r1), opacity: o.fadeOut ? 0 : 1 },
      ];
  const a = g.animate(frames, { duration: o.dur, delay: o.delay ?? 0, fill: "both", easing: o.knock ? "linear" : "cubic-bezier(.22,.7,.3,1)" });
  const done = () => g.remove();
  a.onfinish = done;
  a.oncancel = done;
  return a;
}

/** 在座位上冒出一个小字（+2、−1券），往上飘走 */
export function floatText(layer: HTMLElement | null, at: Box | null | undefined, text: string, tone: "gain" | "spend" = "gain", delay = 0) {
  if (!layer || !at || calm()) return;
  const s = document.createElement("span");
  s.className = "mc-float";
  s.dataset.tone = tone;
  s.textContent = text;
  s.style.left = at.x + "px";
  s.style.top = at.y - at.h / 2 + "px";
  layer.appendChild(s);
  const a = s.animate(
    [
      { transform: "translate(-50%,4px) scale(.7)", opacity: 0 },
      { transform: "translate(-50%,-10px) scale(1.1)", opacity: 1, offset: 0.25 },
      { transform: "translate(-50%,-16px) scale(1)", opacity: 1, offset: 0.7 },
      { transform: "translate(-50%,-26px) scale(1)", opacity: 0 },
    ],
    { duration: 950, delay, fill: "both", easing: "ease-out" },
  );
  a.onfinish = a.oncancel = () => s.remove();
}

/** 真实元素在复制件飞行期间先藏起来，落地时出现 */
export function hideUntil(el: Element | null | undefined, ms: number) {
  if (!el || calm() || ms <= 0) return;
  (el as HTMLElement).animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms });
}

/** FLIP：元素从旧位置滑到新位置 */
export function slideFrom(el: HTMLElement | null | undefined, dx: number, dy: number, ms = 260, delay = 0) {
  if (!el || calm() || Math.abs(dx) + Math.abs(dy) < 2) return;
  el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: ms, delay, fill: "backwards", easing: "cubic-bezier(.25,.8,.3,1)" });
}
