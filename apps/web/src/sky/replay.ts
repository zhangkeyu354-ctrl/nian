import { useEffect, useRef, useState } from "react";
import type { Ev } from "../../../../packages/sky-team/src/engine.ts";
import type { SkySnapshot } from "../../../../packages/sky-team/src/protocol.ts";
import { beatOf } from "../../../../packages/sky-team/src/show.ts";
import type { Frame, View } from "../../../../packages/sky-team/src/view.ts";
import { cue } from "./sfx.ts";
import { SOUND } from "./words.ts";
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 服务器一次发来好几件事，这里一件一件演：演到哪件，仪表就停在哪件的样子，演完才轮到人操作 */
export function useFilm(snap: SkySnapshot): { v: View; e: Ev | null; skip: () => void } {
  const [cur, setCur] = useState<{ v: View; e: Ev | null }>({ v: snap.view!, e: null }), queue = useRef<Frame[]>([]), seen = useRef<number | null>(null), timer = useRef(0), at = useRef(snap.view!), last = useRef(snap); last.current = snap;
  const rest = () => { timer.current = 0; at.current = last.current.view!; setCur({ v: at.current, e: null }); };
  const step = () => { const f = queue.current.shift(); if (!f) { rest(); return; } at.current = { ...at.current, ...f.d }; setCur({ v: at.current, e: f.e }); const k = SOUND[f.e.t]; if (k) cue(k); timer.current = window.setTimeout(step, beatOf(f.e) * (queue.current.length > 12 ? .6 : 1)); };
  useEffect(() => {
    const seq = snap.view!.seq, film = snap.film ?? [], first = seen.current === null; if (first) seen.current = seq; const fresh = film.filter(f => f.e.n > seen.current!); seen.current = Math.max(seen.current!, seq);
    if (calm() || document.hidden) { queue.current = []; clearTimeout(timer.current); rest(); return; } queue.current.push(...fresh); if (!timer.current) { if (queue.current.length) step(); else rest(); }
  }, [snap]);
  useEffect(() => () => { clearTimeout(timer.current); timer.current = 0; queue.current = []; }, []);
  return { ...cur, skip: () => { queue.current = []; clearTimeout(timer.current); rest(); } };
}
