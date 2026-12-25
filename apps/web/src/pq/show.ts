import { useEffect, useRef, useState } from "react";
import type { PqSnapshot } from "../../../../packages/petiquette/src/protocol.ts";
import { dealMs, REVEAL } from "../../../../packages/petiquette/src/show.ts";
import type { View } from "../../../../packages/petiquette/src/engine.ts";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";

/** 对上的分成几组，人多的在前 */
export function groupsOf(v: View) {
  const r = v.log.at(-1), m = new Map<number, number[]>(); if (!r || v.mode === "coop") return [];
  r.picks.forEach((c, i) => { if (c !== null && r.gains[i]) m.set(c, [...(m.get(c) ?? []), i]); }); return [...m.values()].sort((a, b) => b.length - a.length);
}
export interface Stage { /** 正在发牌翻牌 */ dealing: boolean; /** 0 盖着排好，1 翻开，2 起一组一组连，final 发花结，之后 done */ step: number; groups: number; done: boolean }
/** 按服务器说的「还要演多久」对时间，中途刷新进来的从半截接着演，不重头来。 */
export function useStage(snap: PqSnapshot, v: View): Stage {
  const groups = v.phase === "show" ? groupsOf(v) : [], G = Math.max(1, groups.length), key = `${snap.match}:${v.round}:${v.phase}:${v.lead}`, hold = useRef(0), [dealing, setDealing] = useState(false), [step, setStep] = useState(v.phase === "show" ? 0 : -1);
  hold.current = snap.clock?.hold ?? 0;
  useEffect(() => {
    const timers: number[] = [], at = (ms: number, f: () => void) => { timers.push(window.setTimeout(f, Math.max(0, ms))); }, left = calm() ? 0 : hold.current;
    if (v.phase === "think" || v.phase === "lead") {
      setStep(-1); const fresh = left > dealMs * .55; setDealing(fresh);
      if (fresh) { for (let i = 0; i < 6; i++) { at(120 + i * 170, () => cue("deal")); at(1500 + i * 150, () => cue("flip")); } at(left, () => { setDealing(false); }); }
    } else if (v.phase === "show") {
      setDealing(false); const marks = [REVEAL.gather, REVEAL.gather + REVEAL.flip + REVEAL.look, ...Array.from({ length: G }, (_, k) => REVEAL.gather + REVEAL.flip + REVEAL.look + (k + 1) * REVEAL.group)], total = marks.at(-1)! + REVEAL.coins, gone = total - left, hit = v.log.at(-1)?.hit;
      marks.push(total); setStep(marks.filter(m => m <= gone + 60).length);
      if (gone < 500) cue("roll");
      marks.forEach((m, i) => { if (m > gone + 60) at(m - gone, () => { setStep(i + 1); if (i === 0) { cue("open"); if (!document.hidden) navigator.vibrate?.(15); } else if (i <= G) cue(hit ? "match" : "miss"); else if (i === G + 1 && hit) for (let k = 0; k < 3; k++) cue("ribbon", k * 90); }); });
    } else { setDealing(false); setStep(-1); }
    return () => timers.forEach(clearTimeout);
  }, [key]);
  return { dealing, step, groups: G, done: v.phase !== "show" || step >= G + 3 };
}
