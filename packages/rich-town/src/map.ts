// 大富翁地图。每张地图是一条外圈加两条横街；所有地图的格子放在同一张表里，用编号前缀区分，规则按 state.map 取用。
export type TileId = string;
export type TileKind = "lot" | "big" | "bank" | "all" | "duel" | "fate" | "news" | "chance" | "shop" | "magic" | "lotto" | "casino"
  | "hosp" | "jail" | "metro" | "task" | "pool" | "black" | "oil" | "site" | "tour" | "tech";
/** co 是这条街归哪家公司管（COMPANIES 的编号）：街上盖楼拆楼，那家的股价跟着动。 */
export interface Street { id: number; map: number; name: string; price: number; co: number; tiles: TileId[] }
/** col、row 是示意图上的格子位置（row 0 在最下面），只给画图用。 */
export interface Tile { id: TileId; map: number; kind: TileKind; name: string; price: number; street: number; next: TileId[]; prev: TileId[]; col: number; row: number }
export interface GameMap {
  id: number; name: string; text: string; start: TileId; hosp: TileId; jail: TileId; tiles: TileId[]; props: TileId[]; streets: number[];
  /** 三种走法到银行时营业额打几折。 */ loop: { big: number; mid: number; small: number };
  /** 拐进这格就算走小圈或中圈。 */ via: Record<TileId, "small" | "mid">;
  /** 可能临时开通的近道：从哪格到哪格。 */ cuts: [TileId, TileId][];
  /** 离上次领工资至少走这么多步才会再发。 */ minLap: number;
}
export const BIG_PRICE = 2400;
const SPECIAL: Partial<Record<TileKind, string>> = {
  bank: "银行", all: "全员赛", duel: "决斗", fate: "命运", news: "新闻", chance: "机遇", shop: "百货", magic: "魔法屋", lotto: "乐透", casino: "娱乐城",
  hosp: "医院", jail: "监狱", metro: "地铁站", task: "任务板", pool: "奖金池", black: "黑市", oil: "石油公司", site: "建设公司", tour: "旅游公司", tech: "电脑公司",
};
interface Def {
  name: string; text: string; /** 街名、地价、归哪家公司管 */ streets: [string, number, number][];
  /** 每段路从左到右：「街序号:店名」、「*大地块名」或特殊格种类。 */ ring: string; a: string; b: string;
  ringAt: [number, number][]; fork: { a: [number, number]; b: [number, number] }; loop: GameMap["loop"]; cuts: [number, number][]; minLap: number;
}
/** 沿着拐点走一圈，返回每一格的位置。 */
const walk = (...pts: [number, number][]) => { const out: [number, number][] = [pts[0]]; for (let i = 1; i < pts.length; i++) { let [c, r] = pts[i - 1]; const [c2, r2] = pts[i]; while (c !== c2 || r !== r2) { c += Math.sign(c2 - c); r += Math.sign(r2 - r); out.push([c, r]); } } return out; };
const DEFS: Def[] = [
  {
    name: "老城环线", text: "四平八稳的老城，三种圈子随便选",
    streets: [["老街", 800, 2], ["菜市街", 1000, 0], ["渔港", 1000, 1], ["车站街", 1200, 1], ["夜市街", 1200, 0], ["电玩街", 1400, 4], ["学院路", 1500, 4], ["古玩街", 1500, 2], ["温泉乡", 1800, 3], ["步行街", 1800, 0], ["美食城", 2000, 3], ["湖滨", 2200, 3], ["商务区", 2500, 4], ["金融街", 2800, 2]],
    ring: "bank 0:豆浆铺 0:包子铺 all 0:杂货铺 metro 1:鱼档 fate 1:肉铺 1:花店 oil 6:书店 6:文具店 chance 6:琴行 *学院大地块 shop 6:咖啡馆 hosp 12:写字楼 tech 12:会展厅 12:电视台 lotto 13:银楼 metro 13:证券行 *金融大地块 13:摩天楼 magic 11:游艇会 11:画廊 chance *湖滨大地块 pool 11:餐厅 *温泉大地块 8:汤屋 site 8:民宿 8:酒坊 casino 7:茶馆 shop 7:当铺 all 7:戏院 jail 2:码头 metro 2:冰室 tour 2:海鲜档 duel 3:旅社 task 3:网吧 3:快餐店",
    a: "4:烧烤摊 4:糖水铺 duel *夜市大地块 4:大排档 *电玩大地块 5:台球厅 5:歌厅 news 5:电玩城",
    b: "9:服装店 shop 9:甜品店 9:影楼 all 10:火锅店 *美食大地块 black 10:面馆 10:烤鸭店",
    ringAt: walk([0, 0], [0, 18], [11, 18], [11, 0], [1, 0]), fork: { a: [6, 41], b: [12, 35] }, loop: { big: 1, mid: 0.95, small: 0.66 }, cuts: [[15, 32], [9, 38], [3, 44]], minLap: 20,
  },
  {
    name: "海岛曲线", text: "外圈绕着海湾走，又长又肥；近路很短，工资少",
    streets: [["沙滩", 800, 3], ["椰林", 1000, 1], ["珊瑚湾", 1200, 4], ["灯塔路", 1400, 4], ["水族街", 1800, 3], ["星光大道", 2500, 4], ["酒店区", 2200, 3], ["潜水湾", 1500, 2], ["免税街", 2000, 0], ["帆船港", 2800, 1], ["鱼市", 1000, 0], ["冲浪街", 1200, 0], ["村口", 800, 2], ["岛中街", 1500, 2], ["渡口", 1800, 1]],
    ring: "bank 0:冷饮摊 0:泳具店 0:沙雕馆 *椰林大地块 1:椰子铺 oil 1:草编店 1:果园 metro 2:贝壳店 all 2:浮潜屋 2:玻璃船 chance 3:灯塔 3:望海楼 duel 3:海图店 hosp 4:海龟馆 4:水母馆 shop 4:海豚湾 lotto 5:剧场 5:影城 tech 5:蜡像馆 *星光大地块 6:海景楼 *湾顶大地块 6:树屋 metro 6:水上屋 *潜水大地块 7:潜水店 magic 7:沉船馆 7:气瓶站 tour 8:香水店 pool 8:表行 all 8:皮具店 casino 9:游艇码头 *港口大地块 9:帆船会 jail 9:海事楼 10:鱼摊 metro 10:冰厂 10:晒场 shop 11:浪板店 11:沙滩吧 site 11:花衬衫 *沙滩大地块 task 12:小卖部 12:茶摊 12:渔家乐",
    a: "chance 13:面包房 shop 13:理发店 duel 13:照相馆 fate *岛心大地块 news 13:修车铺", b: "14:船票亭 black 14:缆车站",
    ringAt: walk([0, 0], [0, 15], [11, 15], [11, 11], [4, 11], [4, 7], [11, 7], [11, 0], [1, 0]), fork: { a: [3, 52], b: [9, 39] }, loop: { big: 1.1, mid: 0.75, small: 0.52 }, cuts: [[13, 36], [20, 32], [6, 50]], minLap: 17,
  },
];
export const TILES: Record<TileId, Tile> = {}; export const STREETS: Street[] = []; export const MAPS: GameMap[] = [];
DEFS.forEach((D, m) => {
  const pre = m ? "h" : "", base = STREETS.length, ring = D.ring.split(" ").length; const at = (i: number) => `${pre}${i % ring}`;
  D.streets.forEach(([name, price, co], i) => STREETS.push({ id: base + i, map: m, name, price, co, tiles: [] }));
  const add = (id: TileId, w: string, next: TileId[], [col, row]: [number, number]) => {
    const t = { id, map: m, next, prev: [] as TileId[], col, row };
    if (w[0] === "*") TILES[id] = { ...t, kind: "big", name: w.slice(1), price: BIG_PRICE, street: -1 };
    else if (w.includes(":")) { const [k, name] = w.split(":"), S = STREETS[base + +k]; S.tiles.push(id); TILES[id] = { ...t, kind: "lot", name, price: S.price, street: S.id }; }
    else TILES[id] = { ...t, kind: w as TileKind, name: SPECIAL[w as TileKind]!, price: 0, street: -1 };
  };
  const ids: TileId[] = []; const via: GameMap["via"] = {};
  D.ring.split(" ").forEach((w, i) => { const nx = [at(i + 1)]; if (i === D.fork.a[0]) nx.push(`${pre}a1`); if (i === D.fork.b[0]) nx.push(`${pre}b1`); add(at(i), w, nx, D.ringAt[i]); ids.push(at(i)); });
  for (const k of ["a", "b"] as const) { const l = D[k].split(" "), [f, g] = D.fork[k], [c, r] = D.ringAt[f]; via[`${pre}${k}1`] = k === "a" ? "small" : "mid"; l.forEach((w, i) => { const id = `${pre}${k}${i + 1}`; add(id, w, [i + 1 < l.length ? `${pre}${k}${i + 2}` : at(g)], [c + i + 1, r]); ids.push(id); }); }
  for (const id of ids) for (const n of TILES[id].next) TILES[n].prev.push(id);
  const one = (k: TileKind) => ids.find((t) => TILES[t].kind === k)!;
  MAPS.push({ id: m, name: D.name, text: D.text, start: at(0), hosp: one("hosp"), jail: one("jail"), tiles: ids, props: ids.filter((t) => TILES[t].price > 0), streets: STREETS.filter((S) => S.map === m).map((S) => S.id), loop: D.loop, via, cuts: D.cuts.map(([a, b]) => [at(a), at(b)]), minLap: D.minLap });
});
