import React, { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

const tabbable = "a[href],button,input,select,textarea,summary,[tabindex],[contenteditable=true]";
function focusableWithin(node: HTMLElement) {
  return Array.from(node.querySelectorAll<HTMLElement>(tabbable)).filter(el =>
    el.tabIndex >= 0 && !el.matches(":disabled") && !el.closest("[inert]") && el.getClientRects().length > 0);
}

/** A real modal keeps the shared site's background inert without unmounting the live canvas. */
export function DiDialog({ label, close, children, returnTo, alert = false }: {
  label: string; close: () => void; children: React.ReactNode; returnTo?: HTMLElement | null; alert?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const previous = returnTo ?? document.activeElement;
    node.showModal();
    (node.querySelector<HTMLElement>("[data-di-autofocus]") ?? focusableWithin(node)[0] ?? node).focus({ preventScroll: true });
    return () => {
      if (node.open) node.close();
      if (previous instanceof HTMLElement && !node.contains(previous) && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);
  return createPortal(<dialog ref={ref} className="di-app di-modal-root" role={alert ? "alertdialog" : "dialog"}
    aria-modal="true" aria-label={label} onCancel={e => { e.preventDefault(); close(); }}
    onKeyDown={e => {
      if (e.key === "Escape" && !e.nativeEvent.isComposing) {
        e.preventDefault(); e.stopPropagation(); close();
      }
      if (e.key !== "Tab") return;
      const list = focusableWithin(e.currentTarget), first = list[0], last = list.at(-1), active = document.activeElement;
      if (!first || !last) { e.preventDefault(); return; }
      if (e.shiftKey && (active === first || !list.includes(active as HTMLElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || !list.includes(active as HTMLElement))) { e.preventDefault(); first.focus(); }
    }}>
    {children}
  </dialog>, document.body);
}
