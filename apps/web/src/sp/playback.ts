/** 演出队列：服务器每来一步，按记录一段一段放；画面停在「正在演的局面」，不提前露结果。 */
import { useEffect, useRef, useState } from "react";
import { type LogEntry, type SPView } from "../../../../packages/spots/src/index.ts";
import { BEAT, advance, freshLog } from "../../../../packages/spots/src/show.ts";
import { calm } from "./fx.ts";

export interface Scene { v: SPView; beat: LogEntry | null; id: number; busy: boolean }
/** before 在换画面之前叫一次，用来记住东西原来在哪 */
export function usePlayback(view: SPView, version: number, me: number, before: (e: LogEntry, now: SPView) => void) {
  const [scene, setScene] = useState<Scene>({ v: view, beat: null, id: 0, busy: false });
  const cue = useRef(before); cue.current = before;
  const q = useRef<{ v: SPView; version: number }[]>([]);
  const at = useRef({ v: view, version, seen: version, running: false, alive: true, id: 0, wake: null as null | (() => void) });
  useEffect(() => {
    const s = at.current;
    s.alive = true;
    return () => { s.alive = false; s.wake?.(); };
  }, []);
  useEffect(() => {
    const s = at.current;
    if (version === s.seen) return;
    s.seen = version; q.current.push({ v: view, version });
    if (s.running) { if (q.current.length > 2) s.wake?.(); return; }
    void (async () => {
      s.running = true;
      while (q.current.length && s.alive) {
        const next = q.current.shift()!;
        const behind = q.current.length;
        if (next.version === s.version + 1 && !document.hidden && behind < 3) {
          let w = s.v;
          for (const e of freshLog(s.v, next.v)) {
            if (!s.alive) { s.running = false; return; }
            cue.current(e, w);
            w = advance(w, e, next.v);
            s.id++; setScene({ v: w, beat: e, id: s.id, busy: true });
            // 自己放好的骰子已经在位置上了，不用再等一遍
            const ms = BEAT[e.type] * (e.type === "PLACE" && e.seat === me ? 0.45 : 1) * (behind ? 0.45 : 1) * (calm() ? 0.35 : 1);
            await new Promise<void>((r) => { const t = setTimeout(r, ms); s.wake = () => { clearTimeout(t); r(); }; });
            s.wake = null;
          }
        }
        s.v = next.v; s.version = next.version; s.id++;
        if (s.alive) setScene({ v: next.v, beat: null, id: s.id, busy: q.current.length > 0 });
      }
      s.running = false;
    })();
  }, [version, view]);
  return { scene, skip: () => at.current.wake?.() };
}
