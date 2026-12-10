/** 文字麻将的界面动效：只改显示，不影响规则结果。尊重系统「减少动态效果」设置。 */

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 牌从 from 飞到 target 元素的位置：复制 target，从 from 的位置和大小出发，落到 target 上。
 * 飞行期间 target 先隐藏，落地后再显示，看起来就是那张牌移过去了。
 */
export function flyTo(from: DOMRect, target: HTMLElement, ms = 380) {
  if (reducedMotion()) return;
  const to = target.getBoundingClientRect();
  if (!to.width || !from.width) return;
  const ghost = target.cloneNode(true) as HTMLElement;
  ghost.classList.remove("fresh", "sel", "land");
  ghost.classList.add("wm-ghost");
  ghost.removeAttribute("data-tid");
  Object.assign(ghost.style, { position: "fixed", left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, margin: "0", zIndex: "70", pointerEvents: "none" });
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const k = from.width / to.width;
  target.style.visibility = "hidden";
  (target.closest(".wm-world") ?? document.body).appendChild(ghost);
  const anim = ghost.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${k})` },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 18}px) scale(${(k + 1) / 2 + 0.06}) rotate(-3deg)`, offset: 0.55 },
      { transform: "translate(0, 0) scale(1)" },
    ],
    { duration: ms, easing: "cubic-bezier(.3,.7,.2,1)" },
  );
  const done = () => { ghost.remove(); target.style.visibility = ""; target.classList.add("land"); setTimeout(() => target.classList.remove("land"), 400); };
  anim.onfinish = done;
  anim.oncancel = done;
}

/** 记录一组带 data-tid 的牌的位置，用来在下一次画面更新时算飞行起点 */
export function measureTiles(root: ParentNode) {
  const out = new Map<string, DOMRect>();
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid]"))) out.set(el.dataset.tid!, el.getBoundingClientRect());
  return out;
}
