/** 《森森不息》的物种表。数字是规则，说明文字是本站自己写的；出处见 docs/woodland/规则.md。 */
export const TREES = ["linden", "oak", "fir", "birch", "beech", "maple", "douglas", "chestnut"] as const;
/** 叶子颜色：基础 8 种，高山两种，珍稀牌再加棕榈；竹子只是个印记，不是树种 */
export type TreeId = (typeof TREES)[number] | "larch" | "stonepine" | "palm" | "bamboo";
export type Pack = "alpine" | "edge" | "rare";
export const PACKS: Record<Pack, { name: string; from: string; count: number }> = { alpine: { name: "高山", from: "阿尔卑斯扩展", count: 36 }, edge: { name: "林缘", from: "林缘扩展", count: 36 }, rare: { name: "珍稀", from: "森林探索", count: 15 } };
export type Slot = "top" | "bottom" | "left" | "right";
export const SLOTS: Slot[] = ["top", "left", "right", "bottom"];
export type Side = "tree" | "shrub" | "top" | "bottom" | "side";
export type Icon = "tree" | "paw" | "bird" | "bat" | "insect" | "butterfly" | "hoof" | "deer" | "plant" | "fungus" | "amphibian" | "shrub" | "alpine" | "edge";
export const ICONS: Record<Icon, string> = { tree: "树", paw: "爪印", bird: "鸟", bat: "蝙蝠", insect: "昆虫", butterfly: "蝴蝶", hoof: "蹄", deer: "鹿", plant: "花草", fungus: "蘑菇", amphibian: "两栖", shrub: "灌木", alpine: "高山", edge: "林缘" };
/** 当场生效的事。free 是免费放一张带这种图标的牌（only 限定哪一种）。pick 从空地拿 1 张；stash 空地最多 2 张进山洞；bees 空地的花草、灌木、树进山洞；
 *  bats 空地的蝙蝠全拿到手里；sow 整块空地移出这一局；vole 手牌随便种几棵树苗；later 下一回合开头摸 1 张；panda 洗移出的牌、取 10 张放回牌堆顶；troll 别家各随机抽 1 张进空地；mistletoe 把宿主翻成树苗。 */
export type Act = { k: "draw"; n: number } | { k: "drawPer"; per: "hare" | "deer" | "shrub" } | { k: "again"; /** 林里有这种才算 */ need?: Icon } | { k: "free"; icon: Icon; only?: string } | { k: "gnat" | "bear" | "raccoon" | "mole" | "pick" | "stash" | "bees" | "bats" | "sow" | "vole" | "later" | "panda" | "troll" | "mistletoe" };
export interface Species { name: string; side: Side; count: number; cost: number; icons: Icon[]; /** 怎么算分 */ points: string; /** 出自哪一盒扩展，不写就是基础版 */ pack?: Pack; /** 算作哪种树，不写就是它自己 */ kin?: TreeId; act?: Act; bonus?: Act[]; /** 一直有效的本事 */ keep?: string; note?: string }
const bat = (name: string, pack?: "alpine" | "edge"): Species => ({ name, side: "side", count: 3, cost: 1, icons: pack ? ["bat", pack] : ["bat"], ...(pack ? { pack } : {}), points: "林里凑够 3 种蝙蝠，每只 5 分" });
const fly = (name: string, pack?: Pack): Species => ({ name, side: "top", count: pack === "rare" ? 1 : 4, cost: 0, icons: pack && pack !== "rare" ? ["insect", "butterfly", pack] : ["insect", "butterfly"], points: "不同蝴蝶凑一套：1 到 8 种得 0、3、6、12、20、35、55、80 分", ...(pack ? { pack } : {}) });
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
  /* 高山 */
  larch: { name: "落叶松", side: "tree", count: 7, cost: 1, icons: ["tree", "alpine"], pack: "alpine", points: "3 分", bonus: [{ k: "free", icon: "alpine" }] },
  stonepine: { name: "瑞士石松", side: "tree", count: 7, cost: 2, icons: ["tree", "alpine"], pack: "alpine", points: "每张高山牌 1 分，算上自己", act: { k: "draw", n: 1 }, bonus: [{ k: "draw", n: 1 }] },
  eagle: { name: "金雕", side: "top", count: 3, cost: 1, icons: ["bird", "alpine"], pack: "alpine", points: "每张爪印牌、每只两栖动物 1 分" },
  raven: { name: "渡鸦", side: "top", count: 2, cost: 1, icons: ["bird", "alpine"], pack: "alpine", points: "5 分", act: { k: "draw", n: 1 } },
  vulture: { name: "胡兀鹫", side: "top", count: 3, cost: 1, icons: ["bird", "alpine"], pack: "alpine", points: "你山洞里每张牌 1 分", act: { k: "stash" } },
  apollo: fly("阿波罗绢蝶", "alpine"),
  trumpet: { name: "黑喇叭菌", side: "bottom", count: 2, cost: 2, icons: ["fungus", "alpine"], pack: "alpine", points: "不计分", keep: "这以后每放一张高山牌，摸 1 张" },
  gentian: { name: "龙胆", side: "bottom", count: 3, cost: 0, icons: ["plant", "alpine"], pack: "alpine", points: "每只蝴蝶 3 分", act: { k: "free", icon: "butterfly" } },
  newt: { name: "高山螈", side: "bottom", count: 3, cost: 1, icons: ["amphibian", "alpine"], pack: "alpine", points: "每只昆虫 2 分", bonus: [{ k: "free", icon: "alpine" }, { k: "free", icon: "insect" }] },
  edelweiss: { name: "火绒草", side: "bottom", count: 2, cost: 1, icons: ["plant", "alpine"], pack: "alpine", points: "3 分", act: { k: "draw", n: 1 }, bonus: [{ k: "draw", n: 1 }] },
  blueberry: { name: "越橘", side: "bottom", count: 2, cost: 1, icons: ["plant", "alpine"], pack: "alpine", points: "每种不同的鸟 2 分", act: { k: "free", icon: "amphibian" } },
  steinbock: { name: "羱羊", side: "side", count: 3, cost: 3, icons: ["hoof", "alpine"], pack: "alpine", points: "10 分", act: { k: "again" } },
  savi: bat("萨氏伏翼", "alpine"),
  snowhare: { name: "雪兔", side: "side", count: 3, cost: 0, icons: ["paw", "alpine"], pack: "alpine", points: "林里每只兔子 1 分，野兔也算", note: "算作野兔，但不和别的兔子挤一个位置" },
  marmot: { name: "旱獭", side: "side", count: 4, cost: 1, icons: ["paw", "alpine"], pack: "alpine", points: "每种不同的花草 3 分" },
  chamois: { name: "臆羚", side: "side", count: 3, cost: 1, icons: ["hoof", "alpine"], pack: "alpine", points: "每张和它同色的牌 3 分，算上自己" },
  capercaillie: { name: "松鸡", side: "side", count: 4, cost: 1, icons: ["bird", "alpine"], pack: "alpine", points: "每株花草 1 分", act: { k: "free", icon: "plant" } },
  /* 林缘 */
  elder: { name: "接骨木", side: "shrub", count: 4, cost: 2, icons: ["shrub", "edge"], pack: "edge", points: "不计分", keep: "每放一株花草，摸 1 张", note: "灌木四面能住，但不算树", bonus: [{ k: "free", icon: "plant" }] },
  hazel: { name: "榛树丛", side: "shrub", count: 4, cost: 2, icons: ["shrub", "edge"], pack: "edge", points: "不计分", keep: "每放一只蝙蝠，摸 1 张", note: "灌木四面能住，但不算树", bonus: [{ k: "free", icon: "bat" }] },
  blackthorn: { name: "黑刺李", side: "shrub", count: 4, cost: 2, icons: ["shrub", "edge"], pack: "edge", points: "不计分", keep: "每放一只蝴蝶，摸 1 张", note: "灌木四面能住，但不算树", bonus: [{ k: "free", icon: "butterfly" }] },
  barnowl: { name: "仓鸮", side: "top", count: 2, cost: 2, icons: ["bird", "edge"], pack: "edge", points: "每只蝙蝠 3 分", act: { k: "again", need: "bat" } },
  magpie: { name: "喜鹊", side: "top", count: 3, cost: 1, icons: ["bird", "edge"], pack: "edge", points: "3 分", act: { k: "pick" }, bonus: [{ k: "stash" }] },
  nightingale: { name: "夜莺", side: "top", count: 3, cost: 1, icons: ["bird", "edge"], pack: "edge", points: "停在灌木上 5 分", bonus: [{ k: "again" }] },
  mapfly: fly("地图蝶", "edge"),
  digitalis: { name: "毛地黄", side: "bottom", count: 4, cost: 0, icons: ["plant", "edge"], pack: "edge", points: "林里有 1 到 5 种花草，得 1、3、6、10、15 分" },
  cricket: { name: "绿螽斯", side: "bottom", count: 3, cost: 1, icons: ["insect", "edge"], pack: "edge", points: "每只昆虫 1 分，算上自己", act: { k: "free", icon: "bird" } },
  nettle: { name: "荨麻", side: "bottom", count: 3, cost: 0, icons: ["plant", "edge"], pack: "edge", points: "每只蝴蝶 2 分", keep: "它上面的树顶能停任意多只蝴蝶" },
  vole: { name: "水田鼠", side: "bottom", count: 2, cost: 2, icons: ["paw", "edge"], pack: "edge", points: "不计分", act: { k: "vole" }, bonus: [{ k: "again" }] },
  bees: { name: "蜂群", side: "side", count: 3, cost: 1, icons: ["insect", "edge"], pack: "edge", points: "每株花草 1 分", act: { k: "bees" } },
  pipistrelle: bat("普通伏翼", "edge"),
  cranefly: { name: "大蚊", side: "side", count: 3, cost: 1, icons: ["insect", "edge"], pack: "edge", points: "每只蝙蝠 1 分", act: { k: "gnat" }, bonus: [{ k: "bats" }] },
  bison: { name: "欧洲野牛", side: "side", count: 3, cost: 3, icons: ["hoof", "edge"], pack: "edge", points: "每张橡树色或山毛榉色的牌 2 分，算上自己", act: { k: "again" } },
  polecat: { name: "艾鼬", side: "side", count: 3, cost: 2, icons: ["paw", "edge"], pack: "edge", points: "独自住一棵树或灌木得 10 分", bonus: [{ k: "again" }] },
  wildcat: { name: "野猫", side: "side", count: 3, cost: 1, icons: ["paw", "edge"], pack: "edge", points: "每张林缘牌 1 分，算上自己", act: { k: "pick" } },
  sow: { name: "母野猪", side: "side", count: 3, cost: 2, icons: ["hoof", "edge"], pack: "edge", points: "每只小野猪 10 分", act: { k: "sow" }, bonus: [{ k: "free", icon: "hoof", only: "squeaker" }] },
  /* 珍稀，来自《森林探索》 */
  moorbirch: { name: "沼桦", side: "tree", count: 1, cost: 0, icons: ["tree"], pack: "rare", kin: "birch", points: "1 分", act: { k: "draw", n: 1 }, note: "算作白桦" },
  palm: { name: "棕榈", side: "tree", count: 1, cost: 1, icons: ["tree"], pack: "rare", points: "每只鸟 1 分", bonus: [{ k: "free", icon: "bird" }] },
  turkeyoak: { name: "土耳其栎", side: "tree", count: 1, cost: 1, icons: ["tree"], pack: "rare", kin: "oak", points: "每张带蹄的牌 1 分", note: "算作橡树" },
  xmasfir: { name: "圣诞冷杉", side: "tree", count: 1, cost: 2, icons: ["tree"], pack: "rare", kin: "fir", points: "住在这棵树上的牌，每张 2 分", keep: "第三场雪落下时，能把那张冬天洗回牌堆，只有一次", note: "算作银冷杉", bonus: [{ k: "free", icon: "paw" }] },
  whinchat: { name: "石即鸟", side: "top", count: 1, cost: 1, icons: ["bird"], pack: "rare", points: "每株花草 1 分", act: { k: "draw", n: 1 } },
  robin: { name: "知更鸟", side: "top", count: 1, cost: 1, icons: ["bird"], pack: "rare", points: "每只昆虫 1 分", act: { k: "draw", n: 1 } },
  cardinal: { name: "红雀", side: "top", count: 1, cost: 1, icons: ["bird", "edge"], pack: "rare", points: "5 分", act: { k: "drawPer", per: "shrub" } },
  cuckoo: { name: "杜鹃", side: "top", count: 1, cost: 1, icons: ["bird"], pack: "rare", points: "7 分", note: "只能和另一只鸟挤在同一个树顶" },
  mistletoe: { name: "槲寄生", side: "top", count: 1, cost: 1, icons: ["plant"], pack: "rare", points: "每株花草 1 分", act: { k: "mistletoe" } },
  brimstone: fly("钩粉蝶", "rare"),
  sayfirefly: { name: "北美萤火虫", side: "bottom", count: 1, cost: 0, icons: ["insect", "edge"], pack: "rare", points: "和萤火虫一起算，2、3、4 群一共得 10、15、20 分" },
  tulip: { name: "野郁金香", side: "bottom", count: 1, cost: 0, icons: ["plant"], pack: "rare", points: "3 分" },
  cinquefoil: { name: "沼委陵菜", side: "bottom", count: 1, cost: 1, icons: ["plant"], pack: "rare", points: "林里 5 棵树以内得 15 分，10 棵以内 7 分，再多 3 分" },
  redpanda: { name: "小熊猫", side: "side", count: 1, cost: 1, icons: ["paw"], pack: "rare", points: "2 分", act: { k: "panda" } },
  stork: { name: "白鹳", side: "side", count: 1, cost: 1, icons: ["bird"], pack: "rare", points: "每只昆虫、每只两栖动物 1 分", act: { k: "again" } },
  genet: { name: "小斑獛", side: "side", count: 1, cost: 1, icons: ["paw"], pack: "rare", points: "5 分", act: { k: "draw", n: 1 } },
  elk: { name: "驼鹿", side: "side", count: 1, cost: 3, icons: ["hoof", "deer"], pack: "rare", points: "每棵树苗、每张花旗松色或白桦色的牌 2 分，算上自己", bonus: [{ k: "again" }, { k: "later" }] },
  troll: { name: "巨魔", side: "side", count: 1, cost: 1, icons: ["paw"], pack: "rare", points: "林里每棵树 1 分", act: { k: "troll" } },
  arcticfox: { name: "北极狐", side: "side", count: 1, cost: 2, icons: ["paw"], pack: "rare", points: "每只兔子 2 分", act: { k: "drawPer", per: "hare" } },
  sable: { name: "紫貂", side: "side", count: 1, cost: 1, icons: ["paw"], pack: "rare", points: "每张爪印牌 3 分，算上自己" },
} satisfies Record<string, Species>;
export type Sp = keyof typeof SPECIES;
export const sp = (id: Sp): Species => SPECIES[id];
export const has = (id: Sp, icon: Icon) => sp(id).icons.includes(icon);
export const BATS = (Object.keys(SPECIES) as Sp[]).filter(x => has(x, "bat"));
export const BUTTERFLIES = (Object.keys(SPECIES) as Sp[]).filter(x => has(x, "butterfly"));

export interface Face { sp: Sp; sym: TreeId; slot: Slot | null }
/** 一张牌：树只有一面；对半牌有两面，打出时选一面。 */
export type Card = { id: number; kind: "tree" | "shrub"; faces: [Face] } | { id: number; kind: "lr" | "tb"; faces: [Face, Face] } | { id: number; kind: "winter"; faces: [] };
export const packOf = (card: number): Pack | null => card < 161 ? null : card < 197 ? "alpine" : card < 233 ? "edge" : "rare";
export const WINTERS = [158, 159, 160];

/** 原版每张实体牌印的是哪两种、各带什么颜色的叶子，逐张照牌表抄下来（出处见 docs/woodland/规则.md），不要改成随机搭配。
 *  写法：种类.颜色；对半牌用 + 连接，前一半在左边或上边。顺序就是牌号，存档认牌号，不能调换。 */
const DECK: ["one" | "lr" | "tb" | "winter", string][] = [
  /* 基础版 */
  ["one", `
    linden.linden linden.linden linden.linden linden.linden linden.linden linden.linden linden.linden linden.linden linden.linden oak.oak oak.oak oak.oak
    oak.oak oak.oak oak.oak oak.oak fir.fir fir.fir fir.fir fir.fir fir.fir fir.fir birch.birch birch.birch birch.birch birch.birch birch.birch birch.birch
    birch.birch birch.birch birch.birch birch.birch beech.beech beech.beech beech.beech beech.beech beech.beech beech.beech beech.beech beech.beech
    beech.beech beech.beech maple.maple maple.maple maple.maple maple.maple maple.maple maple.maple douglas.douglas douglas.douglas douglas.douglas
    douglas.douglas douglas.douglas douglas.douglas douglas.douglas chestnut.chestnut chestnut.chestnut chestnut.chestnut chestnut.chestnut
    chestnut.chestnut chestnut.chestnut chestnut.chestnut chestnut.chestnut chestnut.chestnut chestnut.chestnut chestnut.chestnut`],
  ["lr", `
    hare.linden+badger.douglas hare.oak+horseshoe.linden hare.fir+fox.oak raccoon.douglas+hare.maple boar.maple+hare.fir longeared.maple+hare.linden
    raccoon.fir+roe.beech longeared.maple+badger.douglas barbastelle.chestnut+boar.oak bear.linden+raccoon.fir marten.maple+bear.chestnut
    reddeer.linden+bear.beech barbastelle.fir+marten.chestnut lynx.douglas+hare.birch boar.birch+marten.oak badger.chestnut+gnat.oak
    fox.linden+carpenterbee.douglas boar.maple+roe.chestnut fallow.linden+boar.douglas fallow.linden+roe.birch reddeer.fir+fallow.maple
    carpenterbee.douglas+lynx.beech dormouse.beech+barbastelle.oak horseshoe.beech+dormouse.douglas fox.linden+wolf.fir dormouse.fir+longeared.beech
    bechstein.beech+dormouse.oak gnat.birch+carpenterbee.douglas wolf.douglas+gnat.chestnut roe.linden+squeaker.maple bechstein.oak+wolf.fir
    roe.fir+lynx.linden marten.beech+bechstein.birch hare.beech+reddeer.chestnut wolf.maple+horseshoe.linden squeaker.chestnut+reddeer.oak
    fox.beech+squeaker.oak lynx.douglas+raccoon.birch squeaker.oak+lynx.fir hare.birch+marten.chestnut lynx.chestnut+fox.douglas
    hare.birch+reddeer.chestnut carpenterbee.fir+hare.maple badger.chestnut+fallow.birch`],
  ["tb", `
    goshawk.douglas+moss.linden woodpecker.linden+ant.birch chaffinch.birch+ant.beech owl.beech+stagbeetle.maple fritillary.oak+salamander.chestnut
    emperor.chestnut+turtle.maple camberwell.maple+turtle.birch tortoiseshell.fir+salamander.douglas bullfinch.douglas+frog.linden
    chaffinch.maple+stagbeetle.birch goshawk.fir+ant.beech woodpecker.linden+toad.oak jay.birch+fern.chestnut owl.beech+strawberry.maple
    fritillary.oak+blackberry.fir emperor.chestnut+moss.douglas camberwell.maple+fireflies.linden tortoiseshell.fir+blackberry.birch
    bullfinch.douglas+hedgehog.beech peacock.fir+hedgehog.oak squirrel.douglas+toad.chestnut squirrel.chestnut+fireflies.maple chaffinch.beech+toad.fir
    jay.birch+fireflies.douglas fritillary.beech+moss.linden peacock.oak+chanterelle.fir peacock.chestnut+fireflies.beech tortoiseshell.maple+mole.oak
    goshawk.fir+hedgehog.chestnut woodpecker.douglas+strawberry.maple jay.maple+flyagaric.fir owl.birch+pennybun.douglas squirrel.beech+salamander.linden
    emperor.birch+frog.oak peacock.linden+toad.beech camberwell.birch+frog.oak bullfinch.douglas+parasol.chestnut goshawk.oak+toad.maple
    jay.chestnut+fern.fir owl.maple+toad.douglas bullfinch.fir+fern.linden squirrel.oak+strawberry.birch fritillary.oak+blackberry.beech
    emperor.linden+flyagaric.oak camberwell.chestnut+chanterelle.birch tortoiseshell.beech+mole.maple chaffinch.maple+parasol.fir
    woodpecker.linden+pennybun.douglas`],
  ["winter", "- - -"],
  /* 高山 */
  ["one", `
    larch.larch larch.larch larch.larch larch.larch larch.larch larch.larch larch.larch stonepine.stonepine stonepine.stonepine stonepine.stonepine
    stonepine.stonepine stonepine.stonepine stonepine.stonepine stonepine.stonepine`],
  ["tb", `
    apollo.stonepine+trumpet.larch apollo.douglas+edelweiss.stonepine apollo.larch+blueberry.birch apollo.fir+newt.stonepine eagle.beech+trumpet.stonepine
    vulture.fir+gentian.larch eagle.larch+newt.douglas raven.larch+gentian.beech raven.douglas+blueberry.stonepine vulture.larch+newt.fir
    vulture.stonepine+edelweiss.larch eagle.fir+gentian.stonepine`],
  ["lr", `
    marmot.beech+chamois.stonepine marmot.larch+capercaillie.douglas snowhare.fir+marmot.stonepine steinbock.larch+marmot.birch
    chamois.larch+capercaillie.beech snowhare.larch+chamois.douglas savi.fir+steinbock.stonepine capercaillie.larch+savi.stonepine
    capercaillie.stonepine+steinbock.douglas savi.larch+snowhare.stonepine`],
  /* 林缘 */
  ["one", `
    elder.linden elder.maple elder.birch elder.oak hazel.chestnut hazel.oak hazel.beech hazel.birch blackthorn.douglas blackthorn.birch blackthorn.fir
    blackthorn.maple`],
  ["tb", `
    mapfly.linden+digitalis.douglas mapfly.maple+nettle.birch mapfly.oak+cricket.fir mapfly.fir+vole.maple magpie.beech+digitalis.birch
    magpie.fir+nettle.chestnut magpie.birch+cricket.beech nightingale.beech+digitalis.maple nightingale.oak+nettle.maple nightingale.chestnut+vole.beech
    barnowl.birch+digitalis.oak barnowl.maple+cricket.oak`],
  ["lr", `
    sow.birch+bees.maple bison.oak+sow.maple sow.fir+wildcat.chestnut pipistrelle.linden+squeaker.fir squeaker.chestnut+cranefly.beech
    polecat.fir+squeaker.douglas bees.beech+pipistrelle.maple wildcat.oak+bees.birch pipistrelle.birch+bison.beech bison.beech+polecat.maple
    cranefly.birch+polecat.oak wildcat.maple+cranefly.oak`],
  /* 珍稀 */
  ["one", `
    moorbirch.birch palm.palm turkeyoak.oak xmasfir.fir`],
  ["tb", `
    whinchat.chestnut+salamander.beech robin.birch+vole.linden cardinal.maple+sayfirefly.linden cuckoo.birch+chanterelle.douglas
    mistletoe.linden+tulip.chestnut brimstone.douglas+cinquefoil.fir`],
  ["lr", `
    gnat.oak+redpanda.bamboo bison.beech+stork.oak genet.oak+badger.beech elk.birch+troll.douglas arcticfox.oak+sable.fir`],
];
function build(): Card[] {
  const cards: Card[] = [];
  for (const [kind, text] of DECK) for (const word of text.trim().split(/\s+/)) {
    const id = cards.length; if (kind === "winter") { cards.push({ id, kind, faces: [] }); continue; }
    const [a, b] = word.split("+").map(x => { const [s, sym] = x.split("."); return { sp: s as Sp, sym: sym as TreeId }; });
    if (kind === "one") cards.push({ id, kind: sp(a.sp).side as "tree" | "shrub", faces: [{ ...a, slot: null }] });
    else cards.push({ id, kind, faces: kind === "lr" ? [{ ...a, slot: "left" }, { ...b, slot: "right" }] : [{ ...a, slot: "top" }, { ...b, slot: "bottom" }] });
  }
  return cards;
}
export const CARDS = build();
export const face = (card: number, half: number): Face => { const f = CARDS[card]?.faces[half]; if (!f) throw Error("没有这一面"); return f; };
/** 这张牌的任意一半带这种颜色 */
export const shows = (card: number, sym: TreeId) => CARDS[card].faces.some(f => f.sym === sym);
/** 这一局用到的非冬季牌 */
export const cardsOf = (packs: Pack[]) => CARDS.filter(c => c.kind !== "winter" && (packOf(c.id) === null || packs.includes(packOf(c.id)!))).map(c => c.id);
/** 种在地上、四面能住的：树和灌木 */
export const isBase = (card: number) => CARDS[card].kind === "tree" || CARDS[card].kind === "shrub";

/** 《森林探索》的五个特殊山洞 */
export type Den = "collector" | "bat" | "lonely" | "supply" | "smuggler";
export const DENS: Record<Den, { name: string; text: string }> = {
  collector: { name: "收藏家洞", text: "洞里每张牌 2 分" }, bat: { name: "蝙蝠洞", text: "洞里每张牌 1 分；林里每只蝙蝠另加 3 分，不用凑种类" }, lonely: { name: "孤洞", text: "洞里每张牌 1 分；结束时一张也没有，得 5 分" },
  supply: { name: "补给洞", text: "洞里每张牌 1 分；每回合头一次有牌进洞，摸 1 张" }, smuggler: { name: "走私洞", text: "洞里每张牌 1 分；每次拿到奖励，从付的牌里挑 1 张放进洞" },
};
