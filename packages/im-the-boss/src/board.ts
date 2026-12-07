/** 中文零售棋盘：用户 2026-12-07 第一批照片 1、2；按照片 2 从上边左端顺时针编号。 */
export type Family = "C" | "D" | "G" | "L" | "S" | "W";
export interface Requirement { count: number; families: Family[] }
export interface Space {
  id: number;
  investors: number;
  dividends: number;
  groups: Requirement[];
  source_level: "A";
  source_ref: string;
  status: "CONFIRMED";
}
const ref = "用户第一批实物照片 1-照片-1.jpg、2-照片-2.jpg；2026-12-07 接受";
const row = (id: number, investors: number, dividends: number, groups: Requirement[]): Space => ({ id, investors, dividends, groups, source_level: "A", source_ref: ref, status: "CONFIRMED" });
/** 顺时针：上边五格、右边三格、下边五格、左边三格。 */
export const BOARD: readonly Space[] = [
  row(0, 5, 6, [{ count: 1, families: ["C"] }, { count: 1, families: ["S"] }, { count: 3, families: ["D", "L", "G", "W"] }]),
  row(1, 4, 5, [{ count: 4, families: ["C", "D", "G", "L", "S", "W"] }]),
  row(2, 3, 4, [{ count: 1, families: ["C"] }, { count: 1, families: ["G"] }, { count: 1, families: ["S"] }]),
  row(3, 4, 5, [{ count: 2, families: ["C", "L", "S"] }, { count: 2, families: ["D", "G", "W"] }]),
  row(4, 5, 6, [{ count: 1, families: ["D"] }, { count: 1, families: ["L"] }, { count: 3, families: ["C", "G", "S", "W"] }]),
  row(5, 3, 4, [{ count: 1, families: ["D"] }, { count: 1, families: ["L"] }, { count: 1, families: ["W", "S"] }]),
  row(6, 3, 4, [{ count: 1, families: ["G", "L"] }, { count: 1, families: ["C", "D"] }, { count: 1, families: ["S", "W"] }]),
  row(7, 2, 3, [{ count: 1, families: ["L"] }, { count: 1, families: ["W"] }]),
  row(8, 5, 6, [{ count: 1, families: ["S"] }, { count: 4, families: ["D", "C", "L", "G", "W"] }]),
  row(9, 2, 3, [{ count: 1, families: ["C"] }, { count: 1, families: ["G"] }]),
  row(10, 4, 5, [{ count: 4, families: ["L", "C", "D", "G", "W"] }]),
  row(11, 3, 4, [{ count: 2, families: ["S", "W", "G"] }, { count: 1, families: ["D", "L"] }]),
  row(12, 5, 6, [{ count: 1, families: ["C"] }, { count: 1, families: ["S"] }, { count: 1, families: ["W"] }, { count: 2, families: ["D", "L", "G"] }]),
  row(13, 3, 4, [{ count: 3, families: ["D", "C", "G", "W"] }]),
  row(14, 2, 3, [{ count: 1, families: ["D"] }, { count: 1, families: ["G"] }]),
  row(15, 3, 4, [{ count: 1, families: ["W"] }, { count: 1, families: ["D", "L"] }, { count: 1, families: ["C", "S"] }]),
];
export const FAMILIES: readonly Family[] = ["C", "D", "G", "L", "S", "W"];
export const FAMILY_NAMES: Record<Family, string> = { C: "凯许曼", D: "道尔堤", G: "高德曼", L: "利格德", S: "萨克斯", W: "瓦兹渥斯" };
export const SHARE_VALUE = (deal: number): number => deal <= 3 ? 2 : deal <= 6 ? 3 : deal <= 9 ? 4 : 5;
