import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LdSnapshot } from "../../../../packages/landmarks/src/protocol.ts";
import type { Step, View } from "../../../../packages/landmarks/src/engine.ts";
import { REVEAL_MS } from "../../../../packages/landmarks/src/show.ts";
import { cue, type Cue } from "./sfx.ts";

/** 翻开一格分四拍：木牌落下、树丛分开、东西出来、计数变化。 */
export type Beat = "drop" | "part" | "show" | "count";
export interface Act { step: Step; n: number; beat: Beat }
const BEATS: [Beat, number][] = [["drop", 0], ["part", 560], ["show", 1000], ["count", 2480]];
const pace = () => (globalThis as { __ldPace?: number }).__ldPace ?? (matchMedia("(prefers-reduced-motion: reduce)").matches ? .35 : 1);
const FOUND: Record<Step["kind"], Cue> = { start: "wood", empty: "empty", treasure: "chest", green: "chest", blue: "chest", water: "water", trap: "trap", curse: "curse", amulet: "amulet", exit: "sail" };

/** 同一局里宝藏一份比一份高：升几个半音 */
const CLIMB = [0, 2, 4, 7];
/** 这一步让护身符和诅咒抵掉了一对 */
export const eased = (v: View, s: Step) => { const g = v.got[s.to]; return (s.kind === "curse" || s.kind === "amulet") && g.curse > 0 && g.amulet > 0 && (s.kind === "curse" ? g.curse <= g.amulet : g.amulet <= g.curse) && !(v.mode !== "versus" && g.curse > 1); };

/** 服务器的新局面先压住：一边演一边把旧的计数留在台面上，演完再换。 */
export function useStage(net: LdSnapshot | null) {
  const [act, setAct] = useState<Act | null>(null), [snap, setSnap] = useState(net), [before, setBefore] = useState<View | null>(null);
  const done = useRef<{ match: number; n: number } | null>(null), last = useRef<LdSnapshot | null>(net), timers = useRef<number[]>([]), latest = useRef(net); latest.current = net;
  const began = useRef(0);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const finish = () => { stop(); setAct(null); setBefore(null); setSnap(latest.current); last.current = latest.current; };
  useEffect(() => {
    if (!net) return; const v = net.view, n = v?.steps.length ?? 0, old = done.current;
    done.current = { match: net.match, n };
    if (v && old && old.match === net.match && n > old.n && !document.hidden) {
      stop(); began.current = performance.now(); const step = v.steps[n - 1], k = pace(); setSnap(net); setBefore(last.current?.view ?? v);
      for (const [beat, at] of BEATS) timers.current.push(window.setTimeout(() => {
        setAct({ step, n, beat });
        if (beat === "drop") cue("wood", 330 * k); if (beat === "part") cue("rustle"); if (beat === "show") { cue(FOUND[step.kind], 0, FOUND[step.kind] === "chest" ? CLIMB[Math.min(v.got[step.to].gold, 4) - 1] : 0); navigator.vibrate?.(["trap", "curse"].includes(step.kind) ? [50, 40, 50] : step.kind === "empty" ? 0 : 25); } if (beat === "count") { if (step.water) cue(step.water > 0 ? "fill" : "spill"); if (FOUND[step.kind] === "chest") cue("coin"); if (["curse", "amulet"].includes(step.kind) && eased(v, step)) cue("lift"); }
      }, at * k));
      timers.current.push(window.setTimeout(finish, REVEAL_MS * k)); return;
    }
    if (!timers.current.length) { setSnap(net); last.current = net; }
    else if (!v || v.phase === "place") finish(); // 下一个词已经来了，不再等
  }, [net]);
  useEffect(() => stop, []);
  return { snap, act, before, playing: !!act || timers.current.length > 0, /** 「翻开」连点两下时，第二下不算跳过 */ skip: () => { if (performance.now() - began.current > 450) finish(); } };
}

/** 刚从准备页开局：树丛一圈圈长出来，出发点的木牌落下，再报身份。只是演出，不挡操作。中途进来、刷新的人不演。 */
export const INTRO_MS = 3600;
export function useIntro(net: LdSnapshot | null) {
  const [on, setOn] = useState(false), last = useRef<number | null>(null), playing = !!net?.view, match = net?.match ?? 0;
  useLayoutEffect(() => {
    if (!net) return; const fresh = last.current !== null && last.current < match && playing && !net.view!.steps.length; last.current = match;
    if (!playing) { setOn(false); return; } if (!fresh || document.hidden) return;
    const k = pace(); setOn(true); cue("grow"); for (const i of [0, 1, 2]) cue("wood", (1080 + i * 300) * k);
    const t = setTimeout(() => setOn(false), INTRO_MS * k); return () => { clearTimeout(t); setOn(false); };
  }, [!!net, match, playing]);
  return on;
}
