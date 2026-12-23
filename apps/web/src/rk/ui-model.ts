import type { Meld } from "../../../../packages/rummikub/src/index.ts";
import type { RKAction } from "../../../../packages/shared/src/rk-protocol.ts";
export function settingsForPlayerCount(count: number): RKAction {
  if (!Number.isInteger(count) || count < 2 || count > 6)
    throw new RangeError("拉密人数必须为 2–6 人");
  return {
    type: "SET_SETTINGS",
    count,
    variant: count >= 5 ? "xp" : "classic",
  };
}
export type SortMode = "color" | "number";
const colors = ["R", "B", "O", "K", "J"];
export function sortRack(ids: string[], mode: SortMode) {
  return [...ids].sort((a, b) => {
    if (a[0] === "J" || b[0] === "J")
      return a[0] === b[0] ? a.localeCompare(b) : a[0] === "J" ? 1 : -1;
    const color = colors.indexOf(a[0]) - colors.indexOf(b[0]),
      value = Number(a.slice(1, 3)) - Number(b.slice(1, 3));
    return (
      (mode === "color" ? color || value : value || color) || a.localeCompare(b)
    );
  });
}
export const selectionAfterClick = (selected: string[], id: string) =>
  selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
export function newTableTiles(before: Meld[], after: Meld[]) {
  const old = new Set(before.flatMap((m) => m.tiles));
  return after.flatMap((m) => m.tiles).filter((id) => !old.has(id));
}

/** 自己排的顺序：还在手里的保持原位，新拿到的放最后。 */
export function keepOrder(order: string[], rack: string[]) {
  const have = new Set(rack), known = new Set(order);
  return [...order.filter((id) => have.has(id)), ...rack.filter((id) => !known.has(id))];
}
/** 把 ids 挪到 target 前面或后面（拖着手牌换位置）。 */
export function reorder(order: string[], ids: string[], target: string, after: boolean) {
  if (ids.includes(target)) return order;
  const moving = order.filter((id) => ids.includes(id));
  const rest = order.filter((id) => !ids.includes(id));
  const at = rest.indexOf(target);
  if (at < 0) return order;
  rest.splice(at + (after ? 1 : 0), 0, ...moving);
  return rest;
}
/** 双击一张手牌：手里能和它凑成的最长一组（不动用百搭）。凑不成返回空。 */
export function wholeMeld(rack: string[], id: string): string[] {
  if (id[0] === "J") return [];
  const color = id[0], value = Number(id.slice(1, 3));
  const find = (c: string, n: number) => (c === color && n === value ? id : rack.find((x) => x[0] === c && Number(x.slice(1, 3)) === n));
  const group = ["R", "B", "O", "K"].map((c) => find(c, value)).filter((x): x is string => !!x);
  const run = [id];
  for (let n = value - 1, x; (x = find(color, n)); n--) run.unshift(x);
  for (let n = value + 1, x; (x = find(color, n)); n++) run.push(x);
  const best = run.length >= group.length ? run : group;
  return best.length >= 3 ? best : [];
}
/**
 * 牌桌自动缩放：所有组合都放得下的最大倍数。放不下就用 min 上下滑动；
 * 如果再小一点（floor）能并排摆开、少滑三成以上，就用 floor。height 是排好后的总高。
 */
export function fitZoom(sizes: number[], width: number, height: number, tile: number, min: number, max: number, floor = min) {
  if (!width || !height) return { zoom: min, height: 0 };
  const tall = (z: number) => {
    const { rows, wide } = tableRows(sizes, width, tile * z);
    return { wide, h: rows * tile * z * (1.37 + MELD.pad * 2) + (rows + 1) * tile * z * MELD.gap };
  };
  for (let z = max; z > min; z -= 0.05) {
    const r = tall(z);
    if (!r.wide && r.h <= height) return { zoom: Math.round(z * 100) / 100, height: r.h };
  }
  const at = tall(min), low = tall(floor);
  return low.h < at.h * 0.7 ? { zoom: floor, height: low.h } : { zoom: min, height: at.h };
}
/** 牌桌尺寸，都按牌宽的比例；rk.css 里的 .rk-meld 用同一组数 */
export const MELD = { pad: 0.2, gap: 0.3, tile: 0.09 };
function tableRows(sizes: number[], width: number, tw: number) {
  let rows = 1, x = 0, wide = false;
  const room = width - 2 * tw * MELD.gap;
  for (const n of sizes) {
    const w = n * tw + (n - 1) * tw * MELD.tile + 2 * tw * MELD.pad + 2;
    if (w > room) wide = true;
    if (x && x + tw * MELD.gap + w > room) { rows++; x = w; } else x += (x ? tw * MELD.gap : 0) + w;
  }
  return { rows, wide };
}
/** 手牌在给定范围里能排到的最大牌宽。lip 是每层牌架横条占牌宽的比例 */
export function fitRack(n: number, width: number, height: number, cap: number, lip = 0.2) {
  let best = { w: 24, rows: 1, cols: Math.max(1, n) };
  for (let rows = 1; rows <= 6; rows++) {
    const cols = Math.max(1, Math.ceil(n / rows));
    const w = Math.floor(Math.min((width - 4 * (cols - 1)) / cols, height / rows / (1.37 + lip), cap));
    if (w > best.w) best = { w, rows, cols };
  }
  return best;
}
