// 道具、神仙、命运、新闻、机遇、魔法屋、公司、小游戏的名称和数值。所有金额都压在开局 10000 元的两成以内。
export type CardId = "remote" | "car" | "turtle" | "swap" | "block" | "mine" | "bomb" | "free" | "buy" | "build" | "wreck" | "monster" | "trade" | "raise" | "seal"
  | "rob" | "tax" | "even" | "frame" | "shield" | "send" | "invite" | "red" | "black";
export type Target = "none" | "player" | "steps" | "own" | "foe" | "near" | "street" | "company" | "land";
export interface CardDef { id: CardId; name: string; cost: number; target: Target; text: string; hostile?: boolean }
export const CARDS: CardDef[] = [
  { id: "remote", name: "遥控骰子", cost: 45, target: "steps", text: "这回合不掷骰，自己定走 1 到 6 步" },
  { id: "car", name: "汽车", cost: 70, target: "none", text: "接下来 5 回合最多可以掷 3 颗骰子" },
  { id: "turtle", name: "乌龟卡", cost: 35, target: "player", hostile: true, text: "让一名对手下回合只能走 1 步" },
  { id: "swap", name: "换位卡", cost: 45, target: "player", hostile: true, text: "和一名玩家交换位置" },
  { id: "block", name: "路障", cost: 20, target: "near", text: "放在前方 10 格以内，下一个经过的人必须停下" },
  { id: "mine", name: "地雷", cost: 35, target: "near", text: "放在前方 10 格以内，下一个经过的人停一回合" },
  { id: "bomb", name: "定时炸弹", cost: 40, target: "player", hostile: true, text: "塞给一名对手，走满 15 步爆炸；碰到别人就传给他" },
  { id: "free", name: "免租卡", cost: 40, target: "none", text: "付租时使用，这次不用付" },
  { id: "buy", name: "购地卡", cost: 80, target: "none", text: "踩到别人的地时使用，按现值强行买下" },
  { id: "build", name: "建屋卡", cost: 75, target: "own", text: "自己任意一块地免费加盖一层" },
  { id: "wreck", name: "拆屋卡", cost: 50, target: "foe", hostile: true, text: "拆掉别人一块地的一层楼" },
  { id: "monster", name: "怪兽卡", cost: 85, target: "foe", hostile: true, text: "踩掉别人一块地的两层楼" },
  { id: "trade", name: "换地卡", cost: 65, target: "land", hostile: true, text: "用自己一块地换别人一块地，地价最多差 500，楼一起换" },
  { id: "raise", name: "涨价卡", cost: 40, target: "street", text: "一条街的租金加五成，持续 3 轮" },
  { id: "seal", name: "查封卡", cost: 40, target: "street", hostile: true, text: "一条街不能收租，持续 2 轮" },
  { id: "rob", name: "抢夺卡", cost: 40, target: "player", hostile: true, text: "随机抢走一名对手的一张道具" },
  { id: "tax", name: "查税卡", cost: 45, target: "player", hostile: true, text: "一名对手交出一成五现金，最多 1200，进奖金池" },
  { id: "even", name: "均富卡", cost: 80, target: "player", hostile: true, text: "和一名现金更多的对手平分现金，最多拿 1000" },
  { id: "frame", name: "陷害卡", cost: 60, target: "player", hostile: true, text: "让一名对手停一回合" },
  { id: "shield", name: "护身符", cost: 40, target: "none", text: "留在手里，自动挡下一次针对你的道具" },
  { id: "send", name: "送神卡", cost: 35, target: "player", hostile: true, text: "把自己身上的坏神仙或炸弹转给别人" },
  { id: "invite", name: "请神卡", cost: 40, target: "none", text: "随机请来一位好神仙" },
  { id: "red", name: "红卡", cost: 30, target: "company", text: "一家公司股价涨 12%" },
  { id: "black", name: "黑卡", cost: 30, target: "company", text: "一家公司股价跌 12%" },
];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c])) as Record<CardId, CardDef>;

export type GodId = "cai" | "fu" | "xi" | "tu" | "qiong" | "shuai" | "mei" | "lan";
export const GODS: { id: GodId; name: string; good: boolean; text: string }[] = [
  { id: "cai", name: "财神", good: true, text: "付租只付一半" },
  { id: "fu", name: "福神", good: true, text: "加盖楼房半价" },
  { id: "xi", name: "喜神", good: true, text: "每回合多拿 15 点券" },
  { id: "tu", name: "土地公", good: true, text: "踩到别人二层以下的地，可以按现值买下" },
  { id: "qiong", name: "穷神", good: false, text: "付租多付三成" },
  { id: "shuai", name: "衰神", good: false, text: "不能买地和加盖" },
  { id: "mei", name: "霉神", good: false, text: "每回合掉 200 元进奖金池" },
  { id: "lan", name: "懒神", good: false, text: "只能掷一颗骰子" },
];
export const GOD = Object.fromEntries(GODS.map((g) => [g.id, g])) as Record<GodId, (typeof GODS)[number]>;

/** 效果是小积木，命运、机遇、魔法屋共用。 */
export interface Fx { cash?: number; pt?: number; card?: number; god?: "good" | "bad"; stuck?: number; build?: number; wreck?: number; perLot?: number; perLevel?: number; fromEach?: number; toEach?: number; toBank?: boolean; loseCard?: number; stock?: number; dep?: number }
export const FATES: { text: string; fx: Fx }[] = [
  { text: "捡到一个没人认领的钱包", fx: { cash: 500 } }, { text: "旧书里夹着一张存单", fx: { cash: 700 } }, { text: "街头采访拿到红包", fx: { cash: 300 } },
  { text: "今天生日，每人送你 150 元", fx: { fromEach: 150 } }, { text: "帮人找回小狗，得到谢礼", fx: { cash: 400 } }, { text: "商场抽奖中了点券", fx: { pt: 30 } },
  { text: "整理抽屉翻出一张道具", fx: { card: 1 } }, { text: "施工队欠你人情，免费加盖一层", fx: { build: 1 } }, { text: "路边算命的说你有好运", fx: { god: "good" } },
  { text: "房客集体续租，每块地收 80 元", fx: { perLot: 80 } }, { text: "搭上顺风车，直接到银行", fx: { toBank: true } }, { text: "集齐优惠券，换到 40 点券", fx: { pt: 40 } },
  { text: "手机掉进下水道", fx: { cash: -400 } }, { text: "闯红灯被罚款", fx: { cash: -300 } }, { text: "请大家喝奶茶，每人 100 元", fx: { toEach: 100 } },
  { text: "水管爆了，每层楼修理费 60 元", fx: { perLevel: -60 } }, { text: "吃坏肚子，休息一回合", fx: { stuck: 1 } }, { text: "出门踩到香蕉皮，被坏神仙缠上", fx: { god: "bad" } },
  { text: "道具忘在出租车上", fx: { loseCard: 1 } }, { text: "台风吹掉一层楼", fx: { wreck: 1 } }, { text: "报名健身房又没去", fx: { cash: -500 } },
  { text: "网购上头，花掉 600 元", fx: { cash: -600 } }, { text: "违章停车，车位费 200 元", fx: { cash: -200 } }, { text: "旧点券过期了", fx: { pt: -20 } },
];
export const CHANCES: { text: string; options: { text: string; fx: Fx }[] }[] = [
  { text: "一位老伯想找人合伙摆摊", options: [{ text: "出摊，稳赚 400 元", fx: { cash: 400 } }, { text: "要点券，拿 30 点券", fx: { pt: 30 } }] },
  { text: "工头有多余的材料", options: [{ text: "付 300 元，加盖一层", fx: { cash: -300, build: 1 } }, { text: "转卖材料，拿 350 元", fx: { cash: 350 } }] },
  { text: "道具店老板清仓", options: [{ text: "随机拿两张道具，付 400 元", fx: { card: 2, cash: -400 } }, { text: "只拿一张，不花钱", fx: { card: 1 } }] },
  { text: "庙会开门了", options: [{ text: "捐 300 元，请一位好神仙", fx: { cash: -300, god: "good" } }, { text: "逛一圈，捡到 20 点券", fx: { pt: 20 } }] },
  { text: "朋友推荐理财", options: [{ text: "存进银行，多得 500 存款", fx: { dep: 500 } }, { text: "直接拿 350 元现金", fx: { cash: 350 } }] },
  { text: "街坊想借你的店面拍戏", options: [{ text: "按地收费，每块地 90 元", fx: { perLot: 90 } }, { text: "一口价 400 元", fx: { cash: 400 } }] },
  { text: "巷口有人摆棋局", options: [{ text: "拿 40 点券，但下回合休息", fx: { pt: 40, stuck: 1 } }, { text: "看一眼就走，拿 15 点券", fx: { pt: 15 } }] },
  { text: "搬家公司要顺路带你", options: [{ text: "直接去银行领工资", fx: { toBank: true } }, { text: "留下来，拿一张道具", fx: { card: 1 } }] },
  { text: "证券行送体验股", options: [{ text: "随机拿 3 股", fx: { stock: 3 } }, { text: "折成 250 元现金", fx: { cash: 250 } }] },
  { text: "邻居请你帮忙看店", options: [{ text: "收每人 100 元感谢费", fx: { fromEach: 100 } }, { text: "换一张道具", fx: { card: 1 } }] },
  { text: "你发现一间旧仓库", options: [{ text: "付 200 元翻找，拿一张道具和 20 点券", fx: { cash: -200, card: 1, pt: 20 } }, { text: "上报，奖励 300 元", fx: { cash: 300 } }] },
  { text: "电台邀请你上节目", options: [{ text: "上节目，拿 35 点券", fx: { pt: 35 } }, { text: "接广告，拿 450 元", fx: { cash: 450 } }] },
];
export type NewsId = "boom" | "slump" | "gift" | "wealthTax" | "typhoon" | "festival" | "roadwork" | "subsidy" | "sale" | "gods" | "auction" | "coins" | "rentUp" | "rentDown" | "interest" | "race";
export const NEWS: { id: NewsId; title: string; text: string }[] = [
  { id: "boom", title: "股市大涨", text: "所有公司股价涨 8%" }, { id: "slump", title: "股市回落", text: "所有公司股价跌 8%" },
  { id: "gift", title: "全城发红包", text: "每人拿 400 元" }, { id: "wealthTax", title: "富人多交税", text: "总资产最高的人交 800 元进奖金池" },
  { id: "typhoon", title: "台风过境", text: "随机一条街每块地少一层楼" }, { id: "festival", title: "美食节", text: "随机一条街租金加五成，持续 3 轮" },
  { id: "roadwork", title: "道路施工", text: "随机一条街 2 轮不能收租" }, { id: "subsidy", title: "创业补助", text: "总资产最少的人拿 800 元" },
  { id: "sale", title: "百货打折", text: "接下来 3 轮道具七折" }, { id: "gods", title: "神仙下凡", text: "路上多出两位神仙" },
  { id: "auction", title: "土地拍卖", text: "一块无主地暗标拍卖，出价最高的人买下" }, { id: "coins", title: "点券雨", text: "路上撒满点券" },
  { id: "rentUp", title: "旅游旺季", text: "全城租金加两成，持续 2 轮" }, { id: "rentDown", title: "租金优惠", text: "全城租金减两成，持续 2 轮" },
  { id: "interest", title: "银行加息", text: "每人的存款马上多一成，最多 500" }, { id: "race", title: "临时加赛", text: "马上来一场全员赛" },
];
export const MAGICS: { id: string; text: string; bad: boolean }[] = [
  { id: "pay", text: "交 500 元进奖金池", bad: true }, { id: "bad", text: "被坏神仙附身", bad: true }, { id: "lose", text: "丢掉一张道具", bad: true },
  { id: "treat", text: "请其他人每人 150 元", bad: true }, { id: "pt", text: "失去 30 点券", bad: true }, { id: "cash", text: "得到 500 元", bad: false },
  { id: "good", text: "好神仙附身", bad: false }, { id: "card", text: "得到一张道具", bad: false }, { id: "home", text: "直接去银行领工资", bad: false },
];
export const COMPANIES = ["街坊商会", "海港航运", "青年文娱", "湖山旅游", "金座地产"];
export type BigType = "mall" | "hotel" | "gas" | "lab" | "park";
export const BIGS: { id: BigType; name: string; text: string }[] = [
  { id: "mall", name: "商场", text: "路过也要付，每层 60 元；停下付七成租" },
  { id: "hotel", name: "酒店", text: "停下付全额租，租金最高" },
  { id: "gas", name: "加油站", text: "按对手这回合走的步数收，每步每层 45 元" },
  { id: "lab", name: "研究所", text: "你每次经过银行，每两层拿一张道具；停下付三成租" },
  { id: "park", name: "公园", text: "不收租，你其他地的租金每层加 4%" },
];
export const BIG = Object.fromEntries(BIGS.map((b) => [b.id, b])) as Record<BigType, (typeof BIGS)[number]>;
export type MiniId = "color" | "draw" | "clock" | "odd" | "order" | "count" | "lights" | "stack" | "stopgo" | "unique" | "boxes" | "tomb";
export const MINIS: { id: MiniId; name: string; text: string; mind?: boolean; duel: boolean }[] = [
  { id: "color", name: "红色警报", text: "只有出现红色圆形才点，点错加时间", duel: true },
  { id: "draw", name: "西部决斗", text: "听到开枪信号才点，抢跑算输", duel: true },
  { id: "clock", name: "掐表", text: "数字会消失，心里数到 5 秒按停", duel: true },
  { id: "odd", name: "找不同", text: "从一堆图案里找出不一样的那个", duel: true },
  { id: "order", name: "数字猎人", text: "按 1 到 9 的顺序点完", duel: true },
  { id: "count", name: "数金币", text: "金币闪一下，猜有几枚", duel: true },
  { id: "lights", name: "记灯", text: "记住灯亮的顺序，再点一遍", duel: true },
  { id: "stack", name: "叠叠高", text: "方块左右移动，点一下放下，叠得越高越好", duel: true },
  { id: "stopgo", name: "红灯停", text: "绿灯连点前进，红灯还点就后退", duel: true },
  { id: "unique", name: "独一无二", text: "选 1 到 8，没人重复的最小数字赢", mind: true, duel: false },
  { id: "boxes", name: "抢宝箱", text: "箱子越大，抢的人越多分得越少", mind: true, duel: false },
  { id: "tomb", name: "古墓撤退", text: "越往里金币越多，塌方前没跑就什么都没有", mind: true, duel: false },
];
