import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { UNRoomSnapshot } from "../../../../packages/shared/src/un-protocol.ts";

/** 演出者：before 在换画面之前（牌飞过去），after 在换画面之后（落地效果）。after 不挡玩家操作。 */
export interface Actor {
  ready(): boolean;
  rush(on: boolean): void;
  deal(next: UNRoomSnapshot): Promise<void>;
  before(old: UNRoomSnapshot, next: UNRoomSnapshot): Promise<void>;
  after(old: UNRoomSnapshot, next: UNRoomSnapshot): Promise<void>;
  reset(): void;
}
const seqOf = (s: UNRoomSnapshot) => s.view?.log.at(-1)?.seq ?? 0;
/** 积压超过这么多步就不再逐步演，直接跳到最新 */
const MAX_LAG = 4;

/** 服务器发来的每一步排队演出：返回当前该显示的快照。没有新事件的更新（上线、投票）立刻生效。 */
export function useStaged(latest: UNRoomSnapshot, actor: React.RefObject<Actor | null>) {
  const [shown, setShown] = useState(latest);
  const cur = useRef(latest);
  const queue = useRef<UNRoomSnapshot[]>([]);
  const running = useRef(false);
  const alive = useRef(true);
  const painted = useRef<(() => void) | null>(null);
  const [tick, setTick] = useState(0);
  useLayoutEffect(() => { painted.current?.(); painted.current = null; }, [shown, tick]);
  const commit = useCallback((s: UNRoomSnapshot) => new Promise<void>((ok) => {
    cur.current = s;
    painted.current = ok;
    setShown(s);
    setTick((x) => x + 1);
  }), []);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    while (alive.current && queue.current.length) {
      const a = actor.current;
      if (!a?.ready() || queue.current.length > MAX_LAG) {
        a?.reset();
        const last = queue.current.at(-1)!;
        queue.current = [];
        await commit(last);
        continue;
      }
      const next = queue.current.shift()!, old = cur.current;
      a.rush(queue.current.length > 1);
      const fresh = next.view?.round !== old.view?.round;
      try { if (!fresh) await a.before(old, next); } catch { a.reset(); }
      if (!alive.current) return;
      await commit(next);
      try { await (fresh ? a.deal(next) : a.after(old, next)); } catch { a.reset(); }
    }
    running.current = false;
  }, [actor, commit]);

  useEffect(() => {
    alive.current = true;
    const a = actor.current, v = cur.current.view;
    // 刚坐到牌桌前：先发牌
    if (a?.ready() && v?.phase === "PLAY" && v.log.length === 1 && v.log[0]!.t === "round") {
      running.current = true;
      void a.deal(cur.current).catch(() => a.reset()).then(() => { running.current = false; if (alive.current) void run(); });
    }
    return () => { alive.current = false; running.current = false; queue.current = []; a?.reset(); };
  }, [actor, run]);

  useEffect(() => {
    const last = queue.current.at(-1) ?? cur.current;
    if (latest === last) return;
    if (seqOf(latest) === seqOf(last) && latest.view?.phase === last.view?.phase) {
      if (queue.current.length) queue.current[queue.current.length - 1] = latest;
      else { cur.current = latest; setShown(latest); }
      return;
    }
    queue.current.push(latest);
    void run();
  }, [latest, run]);
  return shown;
}
