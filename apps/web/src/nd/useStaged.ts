/** 服务器一翻牌就把结果发来，这里让画面一张一张演完：没演完之前，灯泡、阶段、后面的牌都停在演到的地方。 */
import { useEffect, useRef, useState } from "react";
import type { NDReveal } from "../../../../packages/naodong-scale/src/index.ts";
import type { NDSnapshot } from "../../../../packages/shared/src/nd-protocol.ts";
import { judgeAt, showMs } from "./Spot.tsx";

type View = NonNullable<NDSnapshot["view"]>;
export interface Staged { phase: View["phase"]; revealed: NDReveal[]; playing: NDReveal | null; prev?: NDReveal; judged: boolean; lit: number; relit: boolean; busy: boolean }
export function useStaged(v: View, fast: boolean): Staged {
  // 刚进来或刷新回来不重演
  const [st, setSt] = useState({ round: v.round, done: v.revealed.length, judged: false }), fastRef = useRef(fast); fastRef.current = fast;
  const cur = st.round === v.round && st.done <= v.revealed.length ? st : { round: v.round, done: 0, judged: false };
  const playing = v.revealed[cur.done] ?? null;
  useEffect(() => { if (cur !== st) setSt(cur); });
  useEffect(() => {
    if (!playing) return;
    const at = { round: v.round, done: cur.done };
    const a = setTimeout(() => setSt({ ...at, judged: true }), judgeAt(fast)), b = setTimeout(() => setSt({ round: v.round, done: at.done + 1, judged: false }), showMs(fast));
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [v.round, cur.done, !!playing, fast]);
  const recovered = [...v.history].reverse().find((e) => e.type === "TEAM_RECOVERY" && e.round === v.round)?.recovered ?? 0;
  const waiting = v.revealed.slice(cur.done + (cur.judged ? 1 : 0)), back = waiting.some((r) => r.seat === v.captain) ? recovered : 0;
  return {
    phase: !playing ? v.phase : v.options.expert ? (playing.seat === v.captain ? "CAPTAIN_GUESS" : "EXPERT") : v.options.naming ? "NAME" : "REVEAL",
    revealed: v.revealed.slice(0, cur.done), playing, prev: v.revealed[cur.done - 1], judged: cur.judged,
    lit: v.unicorns + waiting.reduce((n, r) => n + r.penalty, 0) - back, relit: !!playing && playing.seat === v.captain && recovered > 0, busy: !!playing,
  };
}
