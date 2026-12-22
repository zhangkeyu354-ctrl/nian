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
  /** 复制件的宽度取起点还是终点（默认终点） */
  base?: "from" | "to";
  /** 登台：先举高放大，再重重拍下 */
  slam?: boolean;
};

/** 在 layer 里放一张牌面复制件，从 from 飞到 to，播完自动移除。返回复制件本身。 */
export function ghost(layer: HTMLElement | null, face: Node | null | undefined, from: Box, to: Box, o: GhostOptions) {
  if (!layer || !face || calm()) return null;
  const g = document.createElement("div");
  g.className = "mc-ghost";
  g.dataset.scoutFx = o.kind;
  const w = o.knock || o.base === "from" ? from.w : to.w;
  g.style.width = w + "px";
  g.appendChild(face);
  layer.appendChild(g);
  // 尺寸直接算，不在写入后回读布局：牌面固定 .715，其他小件是正方形
  const h = (face as Element).classList?.contains("mc-card") ? w / 0.715 : w;
  const [r0, r1] = o.rot ?? [0, 0];
  const k0 = o.from0 ?? 1, k1 = o.to1 ?? 1, arc = o.arc ?? 16;
  // 沿一条弧线取样，位置、转角、大小都连续变化，途中没有停顿和折角。
  const N = 20, lerp = (a: number, b: number, f: number) => a + (b - a) * f;
  const inOut = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
  const frames: Keyframe[] = Array.from({ length: N + 1 }, (_, i) => {
    const u = i / N;
    let f: number, up: number, k: number, r: number, alpha = 1, tilt = 0;
    if (o.slam) {
      // 登台：很快到位，悬在上方，再加速拍下
      f = 1 - (1 - Math.min(1, u / 0.82)) ** 3;
      const lift = Math.sin(Math.PI * Math.min(1, u ** 0.8)) ** 1.2;
      up = arc * lift; k = lerp(k0, k1, f) * (1 + 0.2 * lift); r = lerp(r0, r1, f); tilt = 38 * Math.sin(Math.PI * u);
      // 从座位里飞出的牌起步时才显形，没轮到的不会先堆在座位上
      if (k0 < 0.6) alpha = Math.min(1, u * 8);
    } else if (o.knock) {
      // 被压下：顶起，再打着旋加速飞走
      f = u ** 2.4; up = 30 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - f);
      k = lerp(1 + 0.08 * Math.sin(Math.PI * u), k1, f); r = lerp(r0 * Math.sin(Math.PI * u), r1, f);
      alpha = o.fadeOut ? 1 - 0.9 * f ** 3 : 1;
    } else {
      f = inOut(u); up = arc * Math.sin(Math.PI * u);
      k = lerp(k0, k1, f) * (1 + 0.1 * Math.sin(Math.PI * u)); r = r0 * Math.sin(Math.PI * u) + r1 * f;
      alpha = o.fadeOut ? 1 - 0.85 * f ** 4 : 1;
    }
    const x = lerp(from.x, to.x, f), y = lerp(from.y, to.y, f) - up;
    return { transform: `translate(${x - w / 2}px,${y - h / 2}px) perspective(640px) rotate(${r}deg) rotateX(${tilt}deg) scale(${k})`, opacity: alpha };
  });
  const a = g.animate(frames, { duration: o.dur, delay: o.delay ?? 0, fill: "both", easing: "linear" });
  const done = () => g.remove();
  a.onfinish = done;
  a.oncancel = done;
  return g;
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

const runningCues = new WeakMap<HTMLElement, Animation>();
/** 在真实元素上播一小段动作；同一元素上的旧动作会被打断。 */
export function cue(node: HTMLElement | null | undefined, kind: string, keyframes: Keyframe[], ms: number, delay = 0, easing = "cubic-bezier(.21,.68,.21,1)") {
  if (!node || calm()) return;
  runningCues.get(node)?.cancel();
  node.dataset.scoutFx = kind;
  runningCues.set(node, node.animate(keyframes, { duration: ms, delay, easing }));
}
