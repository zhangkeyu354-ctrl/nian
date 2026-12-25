/** 《万木成林》的物种表。数字是规则，说明文字是本站自己写的；出处见 docs/woodland/规则.md。 */
export const TREES = ["linden", "oak", "fir", "birch", "beech", "maple", "douglas", "chestnut"] as const;
export type TreeId = (typeof TREES)[number];
export type Slot = "top" | "bottom" | "left" | "right";
export const SLOTS: Slot[] = ["top", "left", "right", "bottom"];
export type Side = "tree" | "top" | "bottom" | "side";
export type Icon = "tree" | "paw" | "bird" | "bat" | "insect" | "butterfly" | "hoof" | "deer" | "plant" | "fungus" | "amphibian";
export const ICONS: Record<Icon, string> = { tree: "树", paw: "爪印", bird: "鸟", bat: "蝙蝠", insect: "昆虫", butterfly: "蝴蝶", hoof: "蹄", deer: "鹿", plant: "花草", fungus: "蘑菇", amphibian: "两栖" };
/** 当场生效的事。free 是免费放一张带这种图标的牌。 */
export type Act = { k: "draw"; n: number } | { k: "drawPer"; per: "hare" | "deer" } | { k: "again" } | { k: "free"; icon: Icon } | { k: "gnat" } | { k: "bear" } | { k: "raccoon" } | { k: "mole" };
export interface Species { name: string; side: Side; count: number; cost: number; icons: Icon[]; /** 怎么算分 */ points: string; act?: Act; bonus?: Act[]; /** 一直有效的本事 */ keep?: string; note?: string }
const bat = (name: string): Species => ({ name, side: "side", count: 3, cost: 1, icons: ["bat"], points: "林里凑够 3 种蝙蝠，每只 5 分" });
const fly = (name: string): Species => ({ name, side: "top", count: 4, cost: 0, icons: ["insect", "butterfly"], points: "不同蝴蝶凑一套：1 到 5 种得 0、3、6、12、20 分" });
export const SPECIES = {
  linden: { name: "椴树", side: "tree", count: 9, cost: 1, icons: ["tree"], points: "每棵 1 分；椴树全桌最多（并列也算）时每棵 3 分" },
  oak: { name: "橡树", side: "tree", count: 7, cost: 2, icons: ["tree"], points: "8 种树都种齐，每棵 10 分", bonus: [{ k: "again" }] },
  fir: { name: "银冷杉", side: "tree", count: 6, cost: 2, icons: ["tree"], points: "住在这棵树上的牌，每张 2 分", bonus: [{ k: "free", icon: "paw" }] },
  birch: { name: "白桦", side: "tree", count: 10, cost: 0, icons: ["tree"], points: "1 分", act: { k: "draw", n: 1 } },
  beech: { name: "山毛榉", side: "tree", count: 10, cost: 1, icons: ["tree"], points: "种够 4 棵，每棵 5 分", act: { k: "draw", n: 1 } },
  maple: { name: "欧亚槭", side: "tree", count: 6, cost: 2, icons: ["tree"], points: "林里每棵树 1 分" },
  douglas: { name: "花旗松", side: "tree", count: 7, cost: 2, icons: ["tree"], points: "5 分", bonus: [{ k: "again" }] },
  chestnut: { name: "七叶树", side: "tree", count: 11, cost: 1, icons: ["tree"], points: "棵数乘棵数，7 棵封顶 49 分" },
  bullfinch: { name: "红腹灰雀", side: "top", count: 4, cost: 1, icons: ["bird"], points: "每只昆虫 2 分" },
  chaffinch: { name: "苍头燕雀", side: "top", count: 4, cost: 1, icons: ["bird"], points: "停在山毛榉上 5 分" },
  jay: { name: "松鸦", side: "top", count: 4, cost: 1, icons: ["bird"], points: "3 分", act: { k: "again" } },
  goshawk: { name: "苍鹰", side: "top", count: 4, cost: 2, icons: ["bird"], points: "每只鸟 3 分，算上自己" },
  woodpecker: { name: "大斑啄木鸟", side: "top", count: 4, cost: 1, icons: ["bird"], points: "树全桌最多（并列也算）得 10 分", act: { k: "draw", n: 1 } },
  owl: { name: "灰林鸮", side: "top", count: 4, cost: 2, icons: ["bird"], points: "5 分", act: { k: "draw", n: 1 }, bonus: [{ k: "draw", n: 2 }] },
  squirrel: { name: "红松鼠", side: "top", count: 4, cost: 0, icons: ["paw"], points: "住在橡树上 5 分" },
  camberwell: fly("黄缘蛱蝶"), tortoiseshell: fly("朱蛱蝶"), peacock: fly("孔雀蛱蝶"), emperor: fly("紫闪蛱蝶"), fritillary: fly("绿豹蛱蝶"),
  blackberry: { name: "黑莓", side: "bottom", count: 3, cost: 0, icons: ["plant"], points: "每株花草 2 分，算上自己" },
  strawberry: { name: "野草莓", side: "bottom", count: 3, cost: 0, icons: ["plant"], points: "8 种树都种齐得 10 分" },
  moss: { name: "苔藓", side: "bottom", count: 3, cost: 0, icons: ["plant"], points: "种够 10 棵树得 10 分" },
  fern: { name: "树蕨", side: "bottom", count: 3, cost: 1, icons: ["plant"], points: "每只两栖动物 6 分", act: { k: "draw", n: 1 } },
  chanterelle: { name: "鸡油菌", side: "bottom", count: 2, cost: 2, icons: ["fungus"], points: "不计分", keep: "以后每种一棵树，摸 1 张" },
  flyagaric: { name: "毒蝇伞", side: "bottom", count: 2, cost: 2, icons: ["fungus"], points: "不计分", keep: "以后每放一张爪印牌，摸 1 张" },
  parasol: { name: "高环柄菇", side: "bottom", count: 2, cost: 2, icons: ["fungus"], points: "不计分", keep: "以后每在树根放一张牌，摸 1 张" },
  pennybun: { name: "牛肝菌", side: "bottom", count: 2, cost: 2, icons: ["fungus"], points: "不计分", keep: "以后每在树顶放一张牌，摸 1 张" },
  toad: { name: "大蟾蜍", side: "bottom", count: 6, cost: 0, icons: ["amphibian"], points: "两只同住一个树根，每只 5 分", note: "一个树根能住两只大蟾蜍" },
  salamander: { name: "火蝾螈", side: "bottom", count: 3, cost: 1, icons: ["amphibian"], points: "1、2、3 只一共得 5、15、25 分", bonus: [{ k: "free", icon: "paw" }] },
  turtle: { name: "泽龟", side: "bottom", count: 2, cost: 2, icons: ["amphibian"], points: "5 分", act: { k: "draw", n: 1 } },
  frog: { name: "树蛙", side: "bottom", count: 3, cost: 0, icons: ["amphibian"], points: "每只蚊蚋 5 分" },
  fireflies: { name: "萤火虫", side: "bottom", count: 4, cost: 0, icons: ["insect"], points: "2、3、4 群一共得 10、15、20 分" },
  ant: { name: "红林蚁", side: "bottom", count: 3, cost: 1, icons: ["insect"], points: "每张树根的牌 2 分，算上自己" },
  stagbeetle: { name: "锹甲", side: "bottom", count: 2, cost: 2, icons: ["insect"], points: "每张爪印牌 1 分", bonus: [{ k: "free", icon: "bird" }] },
  hedgehog: { name: "刺猬", side: "bottom", count: 3, cost: 1, icons: ["paw"], points: "每只蝴蝶 2 分", bonus: [{ k: "draw", n: 1 }] },
  mole: { name: "鼹鼠", side: "bottom", count: 2, cost: 2, icons: ["paw"], points: "不计分", act: { k: "mole" } },
  barbastelle: bat("宽耳蝠"), bechstein: bat("长耳鼠耳蝠"), longeared: bat("褐长耳蝠"), horseshoe: bat("大菊头蝠"),
  marten: { name: "石貂", side: "side", count: 5, cost: 1, icons: ["paw"], points: "每棵四面住满的树 5 分", act: { k: "draw", n: 1 } },
  bear: { name: "棕熊", side: "side", count: 3, cost: 3, icons: ["paw"], points: "不计分，山洞里每张牌 1 分", act: { k: "bear" }, bonus: [{ k: "draw", n: 1 }, { k: "again" }] },
  badger: { name: "狗獾", side: "side", count: 4, cost: 1, icons: ["paw"], points: "2 分", bonus: [{ k: "free", icon: "paw" }] },
  dormouse: { name: "睡鼠", side: "side", count: 4, cost: 1, icons: ["paw"], points: "同一棵树上有蝙蝠得 15 分" },
  hare: { name: "野兔", side: "side", count: 11, cost: 0, icons: ["paw"], points: "林里每只野兔 1 分", note: "同一个位置能住任意多只野兔" },
  lynx: { name: "猞猁", side: "side", count: 6, cost: 1, icons: ["paw"], points: "林里有狍子得 10 分" },
  raccoon: { name: "浣熊", side: "side", count: 4, cost: 1, icons: ["paw"], points: "不计分，山洞里每张牌 1 分", act: { k: "raccoon" } },
  fox: { name: "赤狐", side: "side", count: 5, cost: 2, icons: ["paw"], points: "每只野兔 2 分", act: { k: "drawPer", per: "hare" } },
  wolf: { name: "狼", side: "side", count: 4, cost: 3, icons: ["paw"], points: "每头鹿 5 分", act: { k: "drawPer", per: "deer" }, bonus: [{ k: "again" }] },
  fallow: { name: "黇鹿", side: "side", count: 4, cost: 2, icons: ["hoof", "deer"], points: "每张带蹄的牌 3 分，算上自己", bonus: [{ k: "draw", n: 2 }] },
  reddeer: { name: "马鹿", side: "side", count: 5, cost: 2, icons: ["hoof", "deer"], points: "每棵树、每株花草 1 分", bonus: [{ k: "free", icon: "deer" }] },
  roe: { name: "狍子", side: "side", count: 5, cost: 2, icons: ["hoof", "deer"], points: "每张和它同色的牌 3 分，算上自己", bonus: [{ k: "draw", n: 1 }] },
  squeaker: { name: "小野猪", side: "side", count: 4, cost: 0, icons: ["hoof"], points: "1 分" },
  boar: { name: "野猪", side: "side", count: 5, cost: 2, icons: ["hoof"], points: "林里有小野猪得 10 分" },
  gnat: { name: "蚊蚋", side: "side", count: 3, cost: 0, icons: ["insect"], points: "每只蝙蝠 1 分", act: { k: "gnat" } },
  carpenterbee: { name: "紫木蜂", side: "side", count: 4, cost: 1, icons: ["insect"], points: "不计分", keep: "数树的时候，它住的那棵树当两棵" },
} satisfies Record<string, Species>;
export type Sp = keyof typeof SPECIES;
export const sp = (id: Sp): Species => SPECIES[id];
export const has = (id: Sp, icon: Icon) => sp(id).icons.includes(icon);
export const BATS = (Object.keys(SPECIES) as Sp[]).filter(x => has(x, "bat"));
export const BUTTERFLIES = (Object.keys(SPECIES) as Sp[]).filter(x => has(x, "butterfly"));

export interface Face { sp: Sp; sym: TreeId; slot: Slot | null }
/** 一张牌：树只有一面；对半牌有两面，打出时选一面。 */
export type Card = { id: number; kind: "tree"; faces: [Face] } | { id: number; kind: "lr" | "tb"; faces: [Face, Face] } | { id: number; kind: "winter"; faces: [] };
export const WINTERS = [158, 159, 160];

/** 哪两种印在一张牌上、各是什么颜色，由这里自己配：固定种子，每次启动都一样，存档里的牌号才对得上。 */
function build(): Card[] {
  let seed = 20261225; const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
  const mix = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const all = (side: Side) => (Object.keys(SPECIES) as Sp[]).filter(x => sp(x).side === side).flatMap(x => Array.from({ length: sp(x).count }, () => x));
  /** 同一种动物的几张尽量颜色都不同 */
  const paint = (list: Sp[]) => { const start = new Map<Sp, number>(), used = new Map<TreeId, number>(TREES.map(t => [t, 0])), mine = new Map<Sp, Set<TreeId>>(); return list.map(x => { start.set(x, 1); const had = mine.get(x) ?? new Set(); mine.set(x, had); const free = TREES.filter(t => !had.has(t)), from = free.length ? free : [...TREES], low = Math.min(...from.map(t => used.get(t)!)), best = from.filter(t => used.get(t) === low), pick = best[rnd(best.length)]; had.add(pick); used.set(pick, used.get(pick)! + 1); return { sp: x, sym: pick }; }); };
  const pair = (a: { sp: Sp; sym: TreeId }[], b: { sp: Sp; sym: TreeId }[]) => { for (let round = 0; round < 50; round++) { let bad = false; a.forEach((x, i) => { const y = b[i]; if (x.sp === y.sp || x.sym === y.sym) { bad = true; const j = rnd(b.length); [b[i], b[j]] = [b[j], b[i]]; } }); if (!bad) break; } };
  const cards: Card[] = [];
  for (const t of TREES) for (let i = 0; i < sp(t).count; i++) cards.push({ id: cards.length, kind: "tree", faces: [{ sp: t, sym: t, slot: null }] });
  const sides = mix(paint(all("side"))), l = sides.slice(0, 44), r = sides.slice(44); pair(l, r);
  l.forEach((x, i) => cards.push({ id: cards.length, kind: "lr", faces: [{ ...x, slot: "left" }, { ...r[i], slot: "right" }] }));
  const top = mix(paint(all("top"))), bottom = mix(paint(all("bottom"))); pair(top, bottom);
  top.forEach((x, i) => cards.push({ id: cards.length, kind: "tb", faces: [{ ...x, slot: "top" }, { ...bottom[i], slot: "bottom" }] }));
  for (let i = 0; i < 3; i++) cards.push({ id: cards.length, kind: "winter", faces: [] });
  return cards;
}
export const CARDS = build();
export const face = (card: number, half: number): Face => { const f = CARDS[card]?.faces[half]; if (!f) throw Error("没有这一面"); return f; };
/** 这张牌的任意一半带这种颜色 */
export const shows = (card: number, sym: TreeId) => CARDS[card].faces.some(f => f.sym === sym);
