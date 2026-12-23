import type React from "react";

/** 底部面板跟手下拉：拉过一段或甩得够快就关，否则弹回去。内容还能往上滚时不抢手势。 */
export function sheetDrag(close: () => void) {
  const settle = (el: HTMLElement) => { el.style.transition = "transform .32s cubic-bezier(.2,1.3,.35,1)"; };
  return {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => { const el = e.currentTarget; let node = e.target as HTMLElement | null; let blocked = !!node?.closest("input,textarea,select"); while (!blocked && node && node !== el) { if (node.scrollHeight > node.clientHeight + 1 && node.scrollTop > 0) blocked = true; node = node.parentElement; } el.dataset.noDrag = blocked ? "1" : ""; el.dataset.touchY = String(e.touches[0].clientY); el.dataset.touchT = String(performance.now()); el.style.transition = "none"; },
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => { const el = e.currentTarget; if (el.dataset.noDrag) return; const dy = e.touches[0].clientY - Number(el.dataset.touchY); if (el.scrollTop <= 0 && dy > 0) el.style.transform = `translateY(${dy < 120 ? dy : 120 + (dy - 120) * .45}px)`; },
    onTouchEnd: (e: React.TouchEvent<HTMLElement>) => { const el = e.currentTarget; if (el.dataset.noDrag) { el.dataset.noDrag = ""; return; } const dy = e.changedTouches[0].clientY - Number(el.dataset.touchY); const speed = dy / Math.max(1, performance.now() - Number(el.dataset.touchT)); settle(el); if (el.scrollTop <= 0 && (dy > 110 || (dy > 36 && speed > .6))) { el.dataset.dragged = "1"; el.style.transform = "translateY(100%)"; window.setTimeout(close, 160); } else el.style.transform = ""; },
    onTouchCancel: (e: React.TouchEvent<HTMLElement>) => { const el = e.currentTarget; settle(el); el.style.transform = ""; },
  };
}

/** 手机上贴着底边的 <dialog>：下拉关闭，关完把位置还原，下次照常打开。 */
export function dialogDrag() {
  let panel: HTMLDialogElement | null = null;
  const drag = sheetDrag(() => { if (!panel) return; panel.close(); panel.style.transform = panel.style.transition = ""; delete panel.dataset.dragged; });
  const phone = () => matchMedia("(max-width: 600px)").matches;
  return {
    onTouchStart: (e: React.TouchEvent<HTMLDialogElement>) => { panel = e.currentTarget; if (phone()) drag.onTouchStart(e); else panel.dataset.noDrag = "1"; },
    onTouchMove: drag.onTouchMove, onTouchEnd: drag.onTouchEnd, onTouchCancel: drag.onTouchCancel,
  };
}
