/** 六张官方记分纸。每行 6 个普通格加 1 个反复取用的末格；数字是爱心，s＝1 星，S＝3 星，r＝红骰标记，o＝重掷标记，x＝出厂就划掉。
 *  行序：两连、三连、三加二、四连、五色、五连。出处：出版社 MI_NotePad_Front.pdf 六页，逐格核对（见 docs/miams/规则.md）。 */
const RAW = [
  ["1s 2r 2 2r 2 2S | 3", "2s 3 3o 4 4s 5 | 6", "3 4s 5 6S 7 8 | 9", "4s 5 6r 7 9o 11 | 13", "5 6o 8 10 12S 15 | 18", "x6 7 9S 12 16 20S | 24"],
  ["1s 2s 2o 2 2s 2 | 3", "2 3s 3 4S 4 5 | 6", "3s 4 5r 6 7o 8 | 9", "4 5o 6 7 9S 11 | 13", "x5 6 8S 10 12 15S | 18", "6 7r 9 12r 16 20S | 24"],
  ["1s 2s 2 2S 2 2 | 3", "2s 3 3r 4 4o 5 | 6", "3 4o 5 6 7S 8 | 9", "x4 5 6S 7 9 11S | 13", "5 6r 8 10r 12 15S | 18", "6s 7 9o 12 16s 20 | 24"],
  ["1s 2s 2r 2 2o 2 | 3", "2 3o 3 4 4S 5 | 6", "x3 4 5S 6 7 8S | 9", "4 5r 6 7r 9 11S | 13", "5s 6 8o 10 12s 15 | 18", "6 7s 9 12S 16 20 | 24"],
  ["1s 2o 2 2 2S 2 | 3", "x2 3 3S 4 4 5S | 6", "3 4r 5 6r 7 8S | 9", "4s 5 6o 7 9s 11 | 13", "5 6s 8 10S 12 15 | 18", "6s 7 9r 12 16o 20 | 24"],
  ["x1 2s 2S 2 2 2S | 3", "2 3r 3 4r 4 5S | 6", "3s 4 5o 6 7s 8 | 9", "4 5s 6 7S 9 11 | 13", "5s 6 8r 10 12o 15 | 18", "6 7o 9 12S 16 20 | 24"],
];
export type Bonus = "s" | "S" | "r" | "o";
export interface Cell { hearts: number; bonus: Bonus | null; crossed: boolean }
export interface SheetRow { cells: Cell[]; repeat: number }
export const SHEETS: SheetRow[][] = RAW.map(sheet => sheet.map(line => {
  const [cells, repeat] = line.split(" | ");
  return { repeat: Number(repeat), cells: cells.split(" ").map(c => { const m = /^(x?)(\d+)([sSro]?)$/.exec(c)!; return { crossed: !!m[1], hearts: Number(m[2]), bonus: (m[3] || null) as Bonus | null }; }) };
}));
