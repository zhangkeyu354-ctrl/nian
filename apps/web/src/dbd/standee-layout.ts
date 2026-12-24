import { boardVisuals } from "../../../../packages/game-engine/src/index.ts";
import type { GameState } from "../../../../packages/shared/src/types.ts";
import { BOARD_LAYOUT } from "../boardLayout.ts";

/** 立牌在房间里的站位（房间中心为原点），地图和移动动画共用，走到终点不会跳一下 */
export function standeeSpot(index: number, count: number) {
  const size = count > 4 ? 58 : 72, gap = count === 2 ? 90 : Math.min(count > 4 ? 46 : 58, 232 / Math.max(1, count));
  return { x: (index - (count - 1) / 2) * gap, y: 8, size, height: size / 2 + 58 };
}
/** 某个角色现在站在地图的哪里；躲起来或不在场时为 null */
export function standeeAt(s: GameState, id: string) {
  const a = boardVisuals(s).actors.find((v) => v.id === id), l = BOARD_LAYOUT[s.mapId];
  if (!a?.room || !l.rooms[a.room]) return null;
  const here = boardVisuals(s).actors.filter((v) => v.room === a.room), k = l.scale[a.room] ?? 1;
  const spot = standeeSpot(here.findIndex((v) => v.id === id), here.length);
  return { x: l.rooms[a.room][0] + spot.x * k, y: l.rooms[a.room][1] + spot.y * k, size: spot.size * k, height: spot.height * k, asset: a.asset };
}
