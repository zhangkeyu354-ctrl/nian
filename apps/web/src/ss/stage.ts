/** 服务器一次发来结果，这里先把刚发生的事一段段演完，再换成新局面。 */
import { useCallback, useEffect, useRef, useState } from "react";
import { beatMs, beatsOf, type Beat } from "../../../../packages/soda-smugglers/src/show.ts";
import type { SSSnapshot } from "../../../../packages/shared/src/ss-protocol.ts";

export type View = NonNullable<SSSnapshot["view"]>;
export const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 把演完的一段记进还没更新的画面：瓶盖、打开的箱子、已过关 */
export function applyBeat(v: View, beat: Beat): View {
  const n = structuredClone(v);
  for (const a of beat.actions) {
    const guard = n.players[a.seat], p = n.players[a.target ?? a.seat], amount = a.amount ?? 0;
    n.history.push(a);
    if (a.type === "ACCEPT") {
      p.caps -= amount; guard.caps += amount;
      if (a.useEvent) n.eventUsed = true; else n.budget.bribe = Math.max(0, n.budget.bribe - 1);
    } else if (a.type === "INSPECT" || a.type === "DOG_REVEAL") {
      const j = a.index ?? 0;
      p.luggage[j] = { ...p.luggage[j], index: j, bottles: a.bottles?.[0] ?? 0 };
      if (!p.revealed.includes(j)) p.revealed.push(j);
      if (a.useEvent) n.eventUsed = true; else n.budget.inspect--;
    } else {
      if (a.type === "CONFISCATE") guard.caps += amount;
      else { p.caps += amount + (a.penalty ?? 0); guard.caps -= a.penalty ?? 0; }
      if (a.type !== "RELEASE") { if (a.useEvent) n.eventUsed = true; else n.budget.arrest--; }
      n.bank -= amount;
      p.settled = true;
      p.revealed = (a.bottles ?? []).map((_, j) => j);
      p.luggage = (a.bottles ?? []).map((bottles, index) => ({ ...p.luggage[index], index, bottles }));
    }
  }
  return n;
}

export function useStaged(latest: View) {
  const [v, setV] = useState(latest), [beat, setBeat] = useState<Beat | null>(null);
  const held = useRef(latest), target = useRef(latest), queue = useRef<Beat[]>([]), seen = useRef(latest.history.length);
  const timer = useRef(0), playing = useRef<Beat | null>(null);
  const next = useCallback(() => {
    window.clearTimeout(timer.current);
    if (playing.current) held.current = applyBeat(held.current, playing.current);
    playing.current = queue.current.shift() ?? null;
    if (!playing.current) held.current = target.current;
    setV(held.current);
    setBeat(playing.current);
    if (playing.current) timer.current = window.setTimeout(next, beatMs(playing.current));
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (latest === target.current) return;
    target.current = latest;
    const cut = latest.round !== held.current.round || latest.history.length < seen.current || document.hidden || calm();
    const fresh = cut ? [] : beatsOf(latest.history.slice(seen.current));
    seen.current = latest.history.length;
    if (cut) { queue.current = []; playing.current = null; next(); return; }
    queue.current.push(...fresh);
    if (!playing.current) next();
  }, [latest, next]);
  return { v, beat, skip: next, live: !beat && v === latest };
}

/** 拖一样东西过去。没挪动就当成点了一下。放手时找最近的 data-drop。 */
export function useDrag(onDrop: (what: string, where: HTMLElement) => void, onTap: (what: string) => void) {
  const over = useRef<Element | null>(null), end = useRef<() => void>(undefined);
  useEffect(() => () => end.current?.(), []);
  return (what: string, enabled = true) => ({
    onClick: (e: React.MouseEvent) => { if (e.detail === 0 && enabled) onTap(what); },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || e.button !== 0 || end.current) return;
      const el = e.currentTarget, x = e.clientX, y = e.clientY, id = e.pointerId;
      let ghost: HTMLElement | null = null;
      const mark = (t: Element | null) => { if (t === over.current) return; over.current?.classList.remove("is-over"); t?.classList.add("is-over"); over.current = t; };
      const find = (ev: PointerEvent) => document.elementsFromPoint(ev.clientX, ev.clientY).map((n) => n.closest<HTMLElement>("[data-drop]")).find(Boolean) ?? null;
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return;
        if (!ghost) {
          if (Math.hypot(ev.clientX - x, ev.clientY - y) < 9) return;
          const r = el.getBoundingClientRect();
          ghost = document.createElement("div");
          ghost.className = "ss-ghost";
          ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
          ghost.append(el.cloneNode(true));
          document.querySelector(".ss-world")!.append(ghost);
          el.classList.add("is-lifted");
        }
        ghost.style.transform = `translate(${ev.clientX - x}px,${ev.clientY - y}px) rotate(-4deg) scale(1.08)`;
        mark(find(ev));
      };
      const stop = () => {
        window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", stop);
        ghost?.remove(); el.classList.remove("is-lifted"); mark(null); end.current = undefined;
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return;
        const moved = !!ghost, to = moved ? find(ev) : null;
        stop();
        if (!moved) onTap(what); else if (to) onDrop(what, to);
      };
      end.current = stop;
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", stop);
    },
  });
}

/** 几枚瓶盖从一处飞到另一处 */
export function flyCaps(from: Element | null, to: Element | null, n: number, delay = 0) {
  if (!from || !to || n <= 0 || calm()) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), root = document.querySelector(".ss-world");
  if (!a.width || !b.width || !root) return;
  for (let i = 0; i < Math.min(8, n); i++) {
    const g = document.createElement("img");
    g.src = "/assets/soda-smugglers/cap-1.webp"; g.className = "ss-fly"; g.alt = "";
    g.style.left = `${a.left + a.width / 2 - 13}px`; g.style.top = `${a.top + a.height / 2 - 13}px`;
    root.append(g);
    const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2, side = (i % 2 ? 1 : -1) * (14 + i * 5);
    const m = g.animate([
      { transform: "scale(.4)", opacity: 0 },
      { transform: `translate(${side}px,${-26 - i * 4}px) scale(1.150) rotate(120deg)`, opacity: 1, offset: .25 },
      { transform: `translate(${x}px,${y}px) scale(.7) rotate(540deg)`, opacity: 1 },
    ], { duration: 720, delay: delay + i * 65, easing: "cubic-bezier(.45,.05,.4,1)", fill: "both" });
    const over = () => g.remove();
    m.onfinish = over; m.oncancel = over;
  }
}
