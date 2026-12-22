// 大富翁第一张地图：70 格「目」字形。外圈 0–51 顺时针，横街 a1–a9（5→37）、b1–b9（11→31）。
export type TileId = string;
export type TileKind = "lot" | "big" | "bank" | "all" | "duel" | "fate" | "news" | "chance" | "shop" | "magic" | "lotto" | "casino";
export interface Street { id: number; name: string; price: number; tiles: TileId[]; company: number }
export interface Tile { id: TileId; kind: TileKind; name: string; price: number; street: number; next: TileId[]; x: number; y: number }

const lots: [string, number, number, [TileId, string][]][] = [
  ["老街", 800, 0, [["1", "豆浆铺"], ["2", "包子铺"], ["4", "杂货铺"]]],
  ["菜市街", 1000, 0, [["5", "鱼档"], ["7", "肉铺"], ["8", "花店"]]],
  ["渔港", 1000, 1, [["43", "码头"], ["44", "冰室"], ["46", "海鲜档"]]],
  ["车站街", 1200, 1, [["48", "旅社"], ["50", "网吧"], ["51", "快餐店"]]],
  ["夜市街", 1200, 0, [["a1", "烧烤摊"], ["a2", "糖水铺"], ["a4", "大排档"]]],
  ["电玩街", 1400, 2, [["a6", "台球厅"], ["a7", "歌厅"], ["a9", "电玩城"]]],
  ["学院路", 1500, 2, [["10", "书店"], ["11", "文具店"], ["13", "琴行"], ["15", "咖啡馆"]]],
  ["古玩街", 1500, 1, [["38", "茶馆"], ["39", "当铺"], ["41", "戏院"]]],
  ["温泉乡", 1800, 3, [["33", "汤屋"], ["35", "民宿"], ["36", "酒坊"]]],
  ["步行街", 1800, 2, [["b1", "服装店"], ["b3", "甜品店"], ["b4", "影楼"]]],
  ["美食城", 2000, 3, [["b6", "火锅店"], ["b8", "面馆"], ["b9", "烤鸭店"]]],
  ["湖滨", 2200, 3, [["27", "游艇会"], ["28", "画廊"], ["31", "餐厅"]]],
  ["商务区", 2500, 4, [["17", "写字楼"], ["19", "会展厅"], ["20", "电视台"]]],
  ["金融街", 2800, 4, [["22", "银楼"], ["23", "证券行"], ["25", "摩天楼"]]],
];
export const STREETS: Street[] = lots.map(([name, price, company, t], id) => ({ id, name, price, company, tiles: t.map((x) => x[0]) }));
const special: Record<string, [TileKind, string]> = {
  "0": ["bank", "银行"], "3": ["all", "全员赛"], "18": ["all", "全员赛"], "40": ["all", "全员赛"], b5: ["all", "全员赛"],
  "9": ["duel", "决斗"], "24": ["duel", "决斗"], "34": ["duel", "决斗"], "47": ["duel", "决斗"], a5: ["duel", "决斗"],
  "37": ["casino", "二十一点"], "6": ["fate", "命运"], "32": ["fate", "命运"], "45": ["fate", "命运"],
  "49": ["news", "新闻"], a8: ["news", "新闻"], "12": ["chance", "机遇"], "29": ["chance", "机遇"],
  "16": ["shop", "百货"], "42": ["shop", "百货"], b2: ["shop", "百货"], "26": ["magic", "魔法屋"], "21": ["lotto", "乐透"],
};
export const BIG_PRICE = 2400;
const big: Record<string, string> = { "14": "学院大地块", "30": "湖滨大地块", a3: "夜市大地块", b7: "美食大地块" };
export const RING: TileId[] = Array.from({ length: 52 }, (_, i) => String(i));
const A = Array.from({ length: 9 }, (_, i) => `a${i + 1}`), B = Array.from({ length: 9 }, (_, i) => `b${i + 1}`);
/** 平面示意坐标（0–100 宽，0–150 高），只给试玩版画图用。 */
const pos = (id: TileId): [number, number] => {
  const n = Number(id);
  const L = 6, R = 94, T = 6, Bm = 144;
  if (id[0] === "a") return [L + (R - L) * Number(id.slice(1)) / 10, 96];
  if (id[0] === "b") return [L + (R - L) * Number(id.slice(1)) / 10, 50];
  if (n <= 5) return [L, Bm - (Bm - 96) * n / 5];
  if (n <= 11) return [L, 96 - 46 * (n - 5) / 6];
  if (n <= 16) return [L, 50 - (50 - T) * (n - 11) / 5];
  if (n <= 26) return [L + (R - L) * (n - 16) / 10, T];
  if (n <= 31) return [R, T + (50 - T) * (n - 26) / 5];
  if (n <= 37) return [R, 50 + 46 * (n - 31) / 6];
  if (n <= 42) return [R, 96 + (Bm - 96) * (n - 37) / 5];
  return [R - (R - L) * (n - 42) / 10, Bm];
};
export const TILES: Record<TileId, Tile> = {};
for (const id of [...RING, ...A, ...B]) {
  const [x, y] = pos(id);
  const st = STREETS.find((s) => s.tiles.includes(id));
  const n = Number(id);
  const next = id[0] === "a" ? [id === "a9" ? "37" : `a${Number(id[1]) + 1}`] : id[0] === "b" ? [id === "b9" ? "31" : `b${Number(id[1]) + 1}`]
    : id === "5" ? ["6", "a1"] : id === "11" ? ["12", "b1"] : [String((n + 1) % 52)];
  const t = { id, street: st ? st.id : -1, next, x, y };
  if (st) TILES[id] = { ...t, kind: "lot", name: lots[st.id][3].find((q) => q[0] === id)![1], price: st.price };
  else if (big[id]) TILES[id] = { ...t, kind: "big", name: big[id], price: BIG_PRICE };
  else TILES[id] = { ...t, kind: special[id][0], name: special[id][1], price: 0 };
}
export const ALL_IDS = Object.keys(TILES);
export const PROPS = ALL_IDS.filter((i) => TILES[i].price > 0);
