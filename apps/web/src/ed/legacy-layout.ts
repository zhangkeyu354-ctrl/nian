import { useLayoutEffect, type RefObject } from "react";
import { ED_QUERIES, ED_HAS } from "./legacy-layout-data.ts";

/** Fallback container-query conditions are based on the game surface, not the
 * full viewport; a party room may have a header or narrower split panel. */
export function edLegacyQueries(width: number, height: number): string {
  const tokens = ["base"];
  ED_QUERIES.forEach((query, index) => {
    const conditions = [...query.matchAll(/\((min|max)-(width|height|aspect-ratio):\s*([\d.]+)(?:px)?\)/g)];
    const match = conditions.every(([, side, kind, threshold]) => {
      const value = kind === "width" ? width : kind === "height" ? height : width / Math.max(1, height);
      return side === "min" ? value >= Number(threshold) : value <= Number(threshold);
    });
    if (conditions.length && match) tokens.push("q" + index);
  });
  return tokens.join(" ");
}

function putStyle(el: HTMLElement, prop: string, val: string) {
  if (el.style.getPropertyValue(prop) !== val) el.style.setProperty(prop, val);
}

/** Only installed on a browser without container units. Modern engines run
 * their existing CSS unchanged. No game state, sockets, or storage are touched. */
export function installEdLegacyLayout(root: HTMLElement): () => void {
  root.dataset.edLegacy = "base";
  let scheduled = 0, stopped = false;
  const cards = new Set<HTMLElement>();
  const rules = new Map<string, { child: string; token: string }[]>();
  ED_HAS.forEach(({ parent, child }, i) => {
    const list = rules.get(parent) ?? []; list.push({ child, token: "h" + i }); rules.set(parent, list);
  });
  const sizeCard = (card: HTMLElement) => {
    const w = card.getBoundingClientRect().width;
    if (w > 0) putStyle(card, "--ed-card-cqw", (w / 100) + "px");
  };
  const measure = () => {
    const { width, height } = root.getBoundingClientRect();
    if (width <= 0 || height <= 0) return;
    putStyle(root, "--ed-cqw", (width / 100) + "px");
    putStyle(root, "--ed-cqh", (height / 100) + "px");
    const q = edLegacyQueries(width, height);
    if (root.dataset.edLegacy !== q) root.dataset.edLegacy = q;
  };
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(entries => {
    if (stopped) return;
    for (const { target } of entries) {
      if (target === root) measure(); else sizeCard(target as HTMLElement);
    }
  }) : null;
  const refresh = () => {
    scheduled = 0;
    if (stopped) return;
    measure();
    for (const [parent, checks] of rules) for (const el of root.querySelectorAll<HTMLElement>(parent)) {
      const tokens = checks.filter(({ child }) => el.querySelector(child.startsWith(">") ? ":scope " + child : child)).map(x => x.token).join(" ");
      if ((el.getAttribute("data-ed-has") ?? "") !== tokens) {
        if (tokens) el.setAttribute("data-ed-has", tokens); else el.removeAttribute("data-ed-has");
      }
    }
    for (const el of cards) if (!root.contains(el)) { observer?.unobserve(el); cards.delete(el); }
    for (const el of root.querySelectorAll<HTMLElement>(".ed-card")) {
      if (!cards.has(el)) { cards.add(el); observer?.observe(el); sizeCard(el); }
      else if (!observer) sizeCard(el);
    }
  };
  const queue = () => { if (!scheduled && !stopped) scheduled = requestAnimationFrame(refresh); };
  const mutation = new MutationObserver(queue);
  mutation.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "data-k", "data-can", "data-on", "data-ok", "data-stage", "hidden"] });
  observer?.observe(root);
  window.addEventListener("resize", queue);
  window.visualViewport?.addEventListener("resize", queue);
  refresh();
  return () => {
    stopped = true; mutation.disconnect(); observer?.disconnect(); if (scheduled) cancelAnimationFrame(scheduled);
    window.removeEventListener("resize", queue); window.visualViewport?.removeEventListener("resize", queue);
    root.removeAttribute("data-ed-legacy");
    root.style.removeProperty("--ed-cqw"); root.style.removeProperty("--ed-cqh");
  };
}
export function useEdLegacyLayout(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (typeof CSS !== "undefined" && CSS.supports("width", "1cqw") && CSS.supports("container-type", "size")) return;
    if (ref.current) return installEdLegacyLayout(ref.current);
  }, [ref]);
}
