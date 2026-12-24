import type { TableState } from "./table-state.ts";

export interface TableSeen {
  /** 房间的唯一名字，如 un:ABCD */
  room: string;
  game: string;
  state: TableState;
  /** 现在连着几个人 */
  people: number;
}

/**
 * 数「完整打完几局」：每隔一两秒看一遍各张牌桌，亲眼看到「正在打」变成「打完」才记一局。
 * - 同一个房间连着打几局，每局都会记。
 * - 网站重启后，已经停在结算画面的不会再记一次（没看到它「正在打」）。
 */
export function createTableWatch(done: (game: string, solo: boolean) => void) {
  /** 正在打的牌桌 → 这一局最多同时有几个人 */
  const playing = new Map<string, number>();
  return (tables: TableSeen[]) => {
    const here = new Set<string>();
    for (const t of tables) {
      here.add(t.room);
      const most = playing.get(t.room);
      if (t.state === "play") playing.set(t.room, Math.max(most ?? 0, t.people));
      else if (most !== undefined) {
        playing.delete(t.room);
        const people = Math.max(most, t.people);
        if (t.state === "over" && people > 0) done(t.game, people === 1);
      }
    }
    for (const room of playing.keys()) if (!here.has(room)) playing.delete(room);
  };
}
