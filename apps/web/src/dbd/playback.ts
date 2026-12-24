import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { GameState } from "../../../../packages/shared/src/types.ts";
import { verdictsFrom, type VerdictInfo } from "./verdict.ts";

/**
 * 按顺序演出：服务器发来的每一步排队，前一步演完才换下一步。
 * 掷骰时先停在掷骰前的局面，骰子落定才把结果放到棋盘上，不会提前看到结局。
 */
export interface RollShow {
  seq: number;
  actorId: string;
  kind: string;
  spawn: boolean;
  danger: boolean;
  faces: number[];
  room: string | null;
}
export interface TrayShow {
  roll: RollShow | null;
  landed: boolean;
  verdict: VerdictInfo | null;
  /** 后面还有几次掷骰 */
  more: number;
}
interface Item {
  state: GameState;
  version: number;
}
export const DICE_MS = 1050;
export const DICE_GAP = 220;
/** 每种事件演完要多久；没列出的不占时间 */
const BEAT: Record<string, number> = {
  MOVED: 650,
  TELEPORTED: 800,
  PROP_REVEALED: 600,
  WOUNDED: 900,
  HOOKED: 1100,
  CARRIED: 900,
  GENERATOR_COMPLETED: 900,
  ITEM_USED: 1200,
  PALLET_PLACED: 600,
  PALLET_DESTROYED: 600,
  WALL_DESTROYED: 600,
};

export function rollsFrom(events: GameState["events"]): RollShow[] {
  return events
    .filter((e) => e.type === "DICE_ROLLED" || e.type === "SPAWNED")
    .map((e) => ({
      seq: e.seq,
      actorId: String(e.data.actorId),
      kind: String(e.data.kind ?? ""),
      spawn: e.type === "SPAWNED",
      danger: e.data.die === "danger",
      faces: (e.data.faces ?? [e.data.face]) as number[],
      room: e.type === "SPAWNED" ? String(e.data.room) : null,
    }));
}

export function usePlayback(view: GameState | null, version: number, animate: boolean) {
  const [shown, setShown] = useState<Item | null>(view ? { state: view, version } : null);
  const [tray, setTray] = useState<TrayShow | null>(null);
  const at = useRef<Item | null>(shown);
  const queue = useRef<Item[]>([]);
  const timer = useRef(0);
  /** 正在演的这一步：调用它就直接跳到结果 */
  const finish = useRef<(() => void) | null>(null);
  const motion = useRef(animate);
  motion.current = animate;

  const put = (item: Item | null) => {
    at.current = item;
    setShown(item);
  };
  const next = () => {
    finish.current = null;
    setTray(null);
    const to = queue.current.shift();
    if (to) play(to);
  };
  const play = (to: Item) => {
    const from = at.current!;
    const fresh = to.state.events.slice(from.state.events.length);
    const rolls = rollsFrom(fresh);
    // 一下子落后很多（断线重连、刚切回页面）：不补演，直接换到新局面
    if (rolls.length > 4 || fresh.length > 60) {
      put(to);
      return next();
    }
    const verdict = verdictsFrom(to.state, fresh).at(-1) ?? null;
    // 落后太多就加快，免得自己的回合已经到了还在看别人
    const pace = queue.current.length >= 4 ? 0.35 : queue.current.length >= 2 ? 0.65 : 1;
    const steps: Array<[() => void, number]> = [];
    rolls.forEach((roll, i) => {
      const last = i === rolls.length - 1, more = rolls.length - 1 - i;
      if (motion.current)
        steps.push([() => setTray({ roll, landed: false, verdict: null, more }), DICE_MS + (roll.faces.length - 1) * DICE_GAP + 200]);
      steps.push([
        () => {
          if (last) put(to);
          setTray({ roll, landed: true, verdict: last ? verdict : null, more });
        },
        (last ? (verdict ? 2100 : 1500) : 900) * pace,
      ]);
    });
    if (!rolls.length)
      steps.push([
        () => {
          put(to);
          setTray(verdict ? { roll: rollsFrom(to.state.events).at(-1) ?? null, landed: true, verdict, more: 0 } : null);
        },
        verdict ? 1900 * pace : motion.current ? Math.max(0, ...fresh.map((e) => BEAT[e.type] ?? 0)) * pace : 0,
      ]);
    finish.current = () => {
      clearTimeout(timer.current);
      if (at.current !== to) put(to);
      next();
    };
    const run = () => {
      const step = steps.shift();
      if (!step) return next();
      step[0]();
      if (step[1]) timer.current = window.setTimeout(run, step[1]);
      else run();
    };
    run();
  };

  useLayoutEffect(() => {
    const now = at.current;
    const item = view && { state: view, version };
    if (item && now?.state === view) return;
    // 新开一局、重新连上、页面在后台：不补演，直接到最新
    if (!item || !now || view.events.length < now.state.events.length || document.hidden) {
      clearTimeout(timer.current);
      queue.current = [];
      finish.current = null;
      setTray(null);
      return put(item);
    }
    queue.current.push(item);
    if (!finish.current) next();
  }, [view, version]);
  useLayoutEffect(() => () => clearTimeout(timer.current), []);

  const skip = useCallback(() => finish.current?.(), []);
  const state = view ? (shown?.state ?? view) : null;
  return {
    state,
    version: shown?.version ?? version,
    tray,
    skip,
    /** 画面已经跟上最新局面，可以操作 */
    ready: state === view && (!tray || tray.landed),
  };
}
