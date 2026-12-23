/**
 * 服务器一步到位的变化，在这里拆成「先演完，再换画面」：
 * 掷出停止 → 骰子落定、停笔，再翻画；猜错 / 猜中 → 先在画上打叉 / 画圈，再翻下一组或出结果。
 * 只影响本机显示；操作仍以服务器为准。页面在后台时不演，直接显示最新。
 */
import { useEffect, useRef, useState } from "react";
import type { DDView } from "../../../../packages/doodle-dash/src/index.ts";

export type Beat = { kind: "stop" | "timeout" | "miss" | "hit"; text: string; key: number } | null;
/** 各段演出的时长（毫秒）。人机猜之前的等待 BOT_GUESS_MS（dd-rooms.ts）要跟着看 */
export const SHOW = { stop: 1750, timeout: 1200, miss: 1500, hit: 1700 } as const;

const sameRound = (a: DDView, b: DDView) => a.round === b.round && a.restarts === b.restarts && a.swapped === b.swapped && b.phase !== "PICK";

/** 从画面上的 shown 走到服务器的 next，中间要不要停下来演一段 */
export function stepTo(shown: DDView, next: DDView): { view: DDView; beat: Beat } {
  const go = { view: next, beat: null };
  if (!sameRound(shown, next)) return go;
  if (shown.phase === "DRAW" && next.phase !== "DRAW") {
    const kind = next.stopReason === "timeout" ? "timeout" : "stop";
    return { view: { ...shown, stopped: true, stopReason: next.stopReason, rolls: next.rolls, finished: next.finished, token: next.token, die: next.die }, beat: { kind, text: "", key: next.version } };
  }
  if (shown.phase === "REVEAL" && next.guesses.length > shown.guesses.length) {
    const guess = next.guesses[shown.guesses.length];
    return { view: { ...shown, groupIndex: guess.group, revealed: next.revealed, guesses: next.guesses.slice(0, shown.guesses.length + 1), vote: null, violation: null }, beat: { kind: guess.correct ? "hit" : "miss", text: guess.text, key: next.version } };
  }
  return go;
}

export function useStaged(raw: DDView): { view: DDView; beat: Beat } {
  const [stage, setStage] = useState<{ view: DDView; beat: Beat }>({ view: raw, beat: null });
  const latest = useRef(raw),
    now = useRef(stage),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advance = () => {
    timer.current = null;
    const from = now.current,
      next = latest.current;
    // 停笔演完，从第一组翻起；其余情况接着画面上的往下走
    const shown = from.beat && from.view.phase === "DRAW" && sameRound(from.view, next) ? { ...next, phase: "REVEAL" as const, groupIndex: 0, guesses: [] } : from.view;
    const step = document.hidden ? { view: next, beat: null } : stepTo(shown, next);
    now.current = step;
    setStage(step);
    if (step.beat) timer.current = setTimeout(advance, SHOW[step.beat.kind]);
  };
  useEffect(() => {
    latest.current = raw;
    if (!timer.current) advance();
  }, [raw]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return stage;
}
