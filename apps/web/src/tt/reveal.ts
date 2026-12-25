import { useEffect, useRef, useState } from "react";
import type { TtSnapshot } from "../../../../packages/take-time/src/protocol.ts";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";

/** 揭晓演到哪了。k 是翻开了几个时段；works 是正在演的那段钟 */
export interface Reveal { on: boolean; k: number; sweep: number; moved: boolean; works: "open" | "jam" | null; still: boolean; done: boolean }
const OFF: Reveal = { on: false, k: 0, sweep: 0, moved: false, works: null, still: false, done: false };
export function useReveal(snap: TtSnapshot) {
  const v = snap.view!, over = v.step === "over", r = v.result, [rv, set] = useState<Reveal>(() => over && (snap.ended ?? 1e9) > 6000 ? { ...OFF, on: true, k: 6, moved: true, works: r!.pass ? "open" : null, still: true, done: true } : OFF), seen = useRef(over ? snap.match : -1), stop = useRef<() => void>(() => {});
  const end = () => { stop.current(); set(x => x.done ? x : { on: true, k: 6, sweep: 6, moved: true, works: r?.pass ? "open" : null, still: x.works !== "open", done: true }); };
  useEffect(() => {
    if (!over || !r) { seen.current = -1; stop.current(); set(OFF); return; }
    if (rv.done && seen.current === snap.match) return; seen.current = snap.match;
    if (calm()) { set({ on: true, k: 6, sweep: 0, moved: true, works: r.pass ? "open" : null, still: true, done: true }); return; }
    const timers: number[] = []; let at = v.placed.some(p => p.n) ? 1250 : 300; const later = (ms: number, f: (x: Reveal) => Reveal, sound?: () => void) => { at += ms; timers.push(window.setTimeout(() => { sound?.(); set(f); }, at)); };
    stop.current = () => { timers.forEach(clearTimeout); timers.length = 0; };
    set({ ...OFF, on: true }); const beat = r.early ? 230 : 720;
    const first = r.from ?? r.start, badAt = (i: number) => !r.pass && r.checks.some(c => !c.ok && c.at.includes((first + i) % 6));
    for (let i = 0; i < 6; i++) later(i ? beat : 0, x => ({ ...x, k: i + 1, sweep: i }), () => { cue("tick"); cue("flip", 60); cue(badAt(i) ? "no" : "count", 300); });
    later(beat, x => ({ ...x, sweep: 6 }), () => cue("tick"));
    if (r.from !== undefined) later(650, x => ({ ...x, moved: true }), () => cue("spin")); else later(0, x => ({ ...x, moved: true }));
    later(r.from !== undefined ? 1150 : 500, x => ({ ...x, works: r.pass ? "open" : "jam" }));
    return () => stop.current();
  }, [over, snap.match]);
  /** 钟那段演完了 */
  const played = () => { if (!r?.pass) cue("lose"); set(x => ({ ...x, done: true, works: r?.pass ? "open" : null })); };
  // 下一局刚发下来、上一局的演出还没收，这一帧不能再画上一局的钟
  return { rv: over ? rv : OFF, end, played };
}
