import type { HmLog } from "../../../../packages/shared/src/hm/engine.ts";

/** 牌局记录最多留 80 条，满了以后长度不再变，所以要比内容而不是比长度。
 * 返回新增的记录；撤回、重连补进来一大段时返回 null，表示不该播动画。 */
export function newEntries(before: HmLog[], after: HmLog[]): HmLog[] | null {
  if (before === after) return [];
  const a = before.map(e => JSON.stringify(e)), b = after.map(e => JSON.stringify(e));
  const follows = (cut: number, added: number) => a.length - cut + added === b.length && a.slice(cut).every((e, k) => e === b[k]);
  if (follows(0, 0)) return [];
  if (follows(0, 1) || follows(1, 1)) return after.slice(-1);
  return null;
}
