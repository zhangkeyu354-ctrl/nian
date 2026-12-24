import { useEffect, useRef, useState } from "react";
import type { GameState } from "../../../../packages/shared/src/types.ts";
import { actorName } from "../../../../packages/game-engine/src/index.ts";
import { fxFrom } from "../BoardFx.tsx";
import { itemInfo } from "../labels.ts";
import { useSettings } from "../Settings.tsx";
import { Standee } from "./Standee.tsx";

/**
 * 播报：地图上方同一时间只出现一条，按发生的先后排队。
 * band 换阶段和轮到谁，big 受伤、挂钩、修好这类大事，line 其余动作。
 */
interface Note {
  id: string;
  size: "band" | "big" | "line";
  tone: string;
  title: string;
  sub?: string;
  who?: string;
  asset?: string;
  card?: string;
  color?: string;
}
const MS = { band: 1250, big: 1500, line: 1100 };
const BIG = new Set(["WOUNDED", "HOOKED", "GENERATOR_COMPLETED", "ESCAPED", "AFTER_SACRIFICE", "RESCUED", "CARRIED"]);

export function notesFrom(before: GameState, after: GameState, mine: string[]): Note[] {
  const fresh = after.events.slice(before.events.length);
  const notes: Array<Note & { seq: number }> = [];
  for (const e of fresh) {
    const id = "band-" + e.seq, who = String(e.data.actorId ?? "");
    if (e.type === "PLANNING_START")
      notes.push({ seq: e.seq, id, size: "band", tone: "plan", title: `第 ${e.round} 轮`, sub: "每人秘密选一张移动牌，杀手选两张" });
    else if (e.type === "TURN_START" && mine.includes(who))
      notes.push({ seq: e.seq, id, size: "band", tone: "you", title: "轮到你了", sub: `${actorName(who)}：先移动，再做一件事`, who });
    else if (e.type === "TURN_START" && who === after.killerId && Number(e.data.index) === 0)
      notes.push({ seq: e.seq, id, size: "band", tone: "killer", title: "杀手行动", sub: actorName(who), who });
    else if (e.type === "ITEM_USED") {
      const item = itemInfo(String(e.data.item));
      notes.push({ seq: e.seq, id, size: "big", tone: "good", title: item?.name_zh ?? "物品", sub: `${actorName(who)}打出物品`, card: item?.id });
    }
  }
  for (const c of fxFrom(before, after, fresh).calls) {
    if (c.type === "ITEM_USED" || (c.type === "MOVED" && c.who && mine.includes(c.who))) continue;
    notes.push({
      seq: c.seq,
      id: c.id,
      size: BIG.has(c.type) ? "big" : "line",
      tone: c.tone,
      title: c.text,
      who: c.asset ? undefined : c.who,
      asset: c.asset,
      color: c.color,
    });
  }
  return notes.sort((a, b) => a.seq - b.seq);
}

export function Announcer({ state, mine, hold }: { state: GameState; mine: string[]; hold: boolean }) {
  const { effectiveAnimations } = useSettings();
  const prev = useRef(state);
  const [queue, setQueue] = useState<Note[]>([]);
  useEffect(() => {
    const old = prev.current;
    prev.current = state;
    if (old === state || state.events.length < old.events.length || state.winner) return;
    // 断线重连一下子跳很远：只看现在，不补播
    if (state.events.length - old.events.length > 60) return setQueue([]);
    const notes = notesFrom(old, state, mine);
    if (!notes.length) return;
    // 积压时先丢掉普通动作，大事和轮到谁一定播
    setQueue((q) => {
      const newBand = notes.some((n) => n.size === "band");
      // 新的“轮到谁”来了，还没播的旧的就作废
      const all = [...q.filter((n, i) => i === 0 || !newBand || n.size !== "band"), ...notes];
      return all.length > 3 ? all.filter((n, i) => i === 0 || n.size !== "line" || i >= all.length - 1) : all;
    });
  }, [state]);
  const now = hold ? undefined : queue[0];
  useEffect(() => {
    if (!now) return;
    const t = setTimeout(() => setQueue((q) => q.filter((n) => n !== now)), MS[now.size] * (queue.length > 3 ? 0.6 : 1));
    return () => clearTimeout(t);
  }, [now]);
  if (!now) return null;
  return (
    <div className="dt-notes" aria-live="polite" data-testid="action-callouts">
      <div
        key={now.id}
        className={`dt-note is-${now.size} tone-${now.tone}` + (effectiveAnimations ? "" : " is-still")}
        data-testid={now.card ? "item-used-feedback" : undefined}
        style={now.color ? { ["--c" as string]: now.color } : undefined}
      >
        {now.card ? (
          <img className="dt-note-card" src={`/assets/cards/items/${now.card}.webp`} alt="" />
        ) : now.who ? (
          <Standee id={now.who} head={now.size === "line"} />
        ) : now.asset ? (
          <img className="dt-note-art" src={`/assets/mobile/${now.asset}.webp`} alt="" />
        ) : null}
        <div>
          <strong>{now.title}</strong>
          {now.sub && <span>{now.sub}</span>}
        </div>
      </div>
    </div>
  );
}
