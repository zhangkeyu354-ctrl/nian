/** 卡波牌桌动效：只改显示。按 data-tid 跟踪每张牌：位置变了就滑过去，点数从看不到变成看得到就翻面。尊重「减少动态效果」。 */

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface TableShot { rects: Map<string, DOMRect>; vals: Map<string, string | undefined>; deck: DOMRect | null }

export function snapshotTable(root: HTMLElement): TableShot {
  const rects = new Map<string, DOMRect>();
  const vals = new Map<string, string | undefined>();
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid]"))) {
    rects.set(el.dataset.tid!, el.getBoundingClientRect());
    vals.set(el.dataset.tid!, el.dataset.v);
  }
  return { rects, vals, deck: root.querySelector("[data-deck] .cb-card")?.getBoundingClientRect() ?? null };
}

export function animateTable(root: HTMLElement, before: TableShot) {
  if (reducedMotion()) return;
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid]"))) {
    const id = el.dataset.tid!;
    const to = el.getBoundingClientRect();
    if (!to.width) continue;
    const from = before.rects.get(id) ?? (el.closest(".cb-drawn") ? before.deck : null);
    const flipped = before.vals.has(id) && before.vals.get(id) === undefined && el.dataset.v !== undefined;
    const frames: Keyframe[] = [];
    // 选中/取消选中只是上下抬几像素（CSS 过渡自己处理），不算移动
    const moved = !!from && !!from.width && (Math.abs(from.left - to.left) > 3 || Math.abs(from.width - to.width) > 3 || Math.abs(from.top - to.top) > 12);
    if (from && moved) {
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      const k = from.width / to.width;
      frames.push(
        { transform: `translate(${dx}px, ${dy}px) scale(${k})`, zIndex: 20 },
        { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 14}px) scale(${(k + 1) / 2 + 0.05}) rotate(-3deg)`, offset: 0.55, zIndex: 20 },
        { transform: "none", zIndex: 20 },
      );
      el.animate(frames, { duration: 420, easing: "cubic-bezier(.3,.7,.2,1)" });
    } else if (flipped) {
      el.animate([{ transform: "rotateY(90deg)" }, { transform: "rotateY(0)" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
}
