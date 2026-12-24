import { useState, type ReactNode } from "react";
import type { GameState, Card, Actor } from "../../../../packages/shared/src/types.ts";
import { actorName, roomName, previewRoutes, cardNames } from "../../../../packages/game-engine/src/index.ts";
import { TapButton } from "../TapButton.tsx";

export const cardShort = (c: Card) => cardNames[c].split("（")[0];
export const shortName = (id: string) => actorName(id).split("·")[0];

/** 一屏放不下的选项翻页，不滚动 */
export function Pages<T>({ items, render, size = 4 }: { items: T[]; render: (item: T, index: number) => ReactNode; size?: number }) {
  const [page, setPage] = useState(0);
  const total = Math.ceil(items.length / size), at = Math.min(page, Math.max(0, total - 1));
  return (
    <div className="dt-pages">
      <div className="dock-grid" data-count={Math.min(size, items.length)}>
        {items.slice(at * size, (at + 1) * size).map((item, i) => render(item, at * size + i))}
      </div>
      {total > 1 && (
        <div className="dock-pagination">
          <TapButton aria-label="上一页操作" disabled={!at} onClick={() => setPage(at - 1)}>
            ‹
          </TapButton>
          <span>
            {at + 1}/{total}
          </span>
          <TapButton aria-label="下一页操作" disabled={at + 1 >= total} onClick={() => setPage(at + 1)}>
            ›
          </TapButton>
        </div>
      )}
    </div>
  );
}

/** 角色此刻的状态，一句话 */
export function statusText(a: Actor) {
  if (a.hookId) return "挂在钩子上";
  if (a.lockerId) return "躲在储物柜里";
  if (a.side === "killer") return "杀手";
  return (a.health === "healthy" ? "健康" : "受伤") + (a.madness ? " · 神经紊乱" : "");
}

/** 这张牌打出去能走到哪；from 用来算杀手第二张牌（从第一张的终点出发） */
export function cardReach(s: GameState, id: string, card: Card, from?: string | null) {
  const a = s.actors[id], room = from ?? a.room;
  if (card === "wait") return { rooms: room ? [room] : [], text: "留在原地", dead: false };
  if (!room) return { rooms: [], text: "", dead: false };
  const state = room === a.room ? s : { ...s, actors: { ...s.actors, [id]: { ...a, room } } };
  const rooms = [...new Set(previewRoutes(state, id, card).map((r) => r.to))];
  const names = rooms.map((r) => roomName(s, r));
  return { rooms, text: names.length > 2 ? `${names[0]}等 ${names.length} 处` : names.join("、") || "走不了", dead: !rooms.length };
}

/** 目的地里有谁：移动前最想知道的事 */
export function whoIsThere(s: GameState, room: string, me: string | null) {
  const there = Object.values(s.actors).filter((a) => a.room === room && a.id !== me && !a.lockerId);
  if (there.some((a) => a.side === "killer")) return { text: "杀手在这里", danger: true };
  return { text: there.length ? there.map((a) => shortName(a.id)).join("、") + (there.length > 2 ? "" : "在这里") : "没有人", danger: false };
}
