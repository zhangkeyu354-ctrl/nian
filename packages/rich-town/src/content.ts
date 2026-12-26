// 道具、神仙、命运、新闻、机遇、魔法屋、公司、小游戏的名称和数值。所有金额都压在开局 10000 元的两成以内。
export type CardId = "remote" | "moto" | "car" | "turtle" | "swap" | "block" | "mine" | "bomb" | "free" | "buy" | "build" | "wreck" | "monster" | "trade" | "raise" | "seal"
  | "rob" | "tax" | "even" | "frame" | "shield" | "send" | "invite" | "red" | "black"
  | "turn" | "stay" | "angel" | "devil" | "missile" | "doll" | "warp" | "blame" | "mirror" | "ally" | "remodel" | "pardon" | "hammer" | "bounty" | "sleep" | "house" | "copy" | "undo" | "trap" | "guest" | "gift" | "coupon" | "truck" | "revenge" | "halve" | "skim" | "toss";
export type Target = "none" | "player" | "steps" | "own" | "foe" | "near" | "street" | "company" | "land" | "anyone" | "warp" | /** 自己现在站着的这块地 */ "here";
export interface CardDef { id: CardId; name: string; cost: number; target: Target; text: string; hostile?: boolean; /** 匿名：不公布是谁用的，被害人可以猜 */ anon?: boolean; /** 留在手里，到时候会自动用或弹出来问 */ keep?: boolean; /** 不卖，只有自己的研究所能造 */ lab?: boolean }
export const CARDS: CardDef[] = [
  { id: "remote", name: "遥控骰子", cost: 30, target: "steps", text: "这回合不掷骰，自己定走 1 到 6 步" },
  { id: "moto", name: "机车", cost: 80, target: "none", text: "骑上以后每回合可以掷 1 到 2 颗骰子，进医院时会报废" },
  { id: "car", name: "汽车", cost: 150, target: "none", text: "开上以后每回合可以掷 1 到 3 颗骰子，进医院时会报废" },
  { id: "turtle", name: "乌龟卡", cost: 70, target: "player", hostile: true, text: "让一名对手接下来 3 回合都只能走 1 步" },
  { id: "swap", name: "换位卡", cost: 45, target: "player", hostile: true, text: "和一名玩家交换位置" },
  { id: "block", name: "路障", cost: 30, target: "near", text: "放在前后 10 格以内，下一个经过的人必须停下" },
  { id: "mine", name: "地雷", cost: 25, target: "near", text: "放在前后 10 格以内，下一个经过的人送医院，停 2 回合" },
  { id: "bomb", name: "定时炸弹", cost: 25, target: "player", hostile: true, text: "塞给一名对手，走满 15 步爆炸，住院 2 回合；碰到别人就传给他" },
  { id: "free", name: "免租卡", cost: 25, target: "none", keep: true, text: "付租时使用，这次不用付" },
  { id: "buy", name: "购地卡", cost: 35, target: "none", keep: true, text: "踩到别人的地时使用，按现值强行买下" },
  { id: "build", name: "机器工人", cost: 75, lab: true, target: "own", text: "自己任意一块地马上免费加盖一层" },
  { id: "wreck", name: "拆屋卡", cost: 15, target: "foe", hostile: true, text: "拆掉别人一块地的一层楼" },
  { id: "monster", name: "怪兽卡", cost: 60, target: "foe", hostile: true, text: "踩掉别人一块地的两层楼" },
  { id: "trade", name: "换地卡", cost: 25, target: "land", hostile: true, text: "用自己一块地换别人一块地，地价最多差 500，楼一起换" },
  { id: "raise", name: "涨价卡", cost: 35, target: "street", text: "一条街的租金加五成，持续 3 轮" },
  { id: "seal", name: "查封卡", cost: 35, target: "street", hostile: true, text: "一条街不能收租，持续 2 轮" },
  { id: "rob", name: "抢夺卡", cost: 25, target: "player", hostile: true, text: "随机抢走一名对手的一张道具" },
  { id: "tax", name: "查税卡", cost: 35, target: "player", hostile: true, text: "一名对手交出两成现金，归你" },
  { id: "even", name: "均富卡", cost: 200, target: "none", text: "所有人的现金加在一起，每人平分" },
  { id: "frame", name: "陷害卡", cost: 20, target: "player", hostile: true, anon: true, text: "把一名对手送进监狱，停 2 回合。不公布是谁干的" },
  { id: "shield", name: "护身符", cost: 40, target: "none", keep: true, text: "别人对你用道具时，可以拿出来挡掉" },
  { id: "send", name: "送神卡", cost: 10, target: "player", hostile: true, text: "把自己身上的坏神仙或炸弹转给别人" },
  { id: "invite", name: "请神卡", cost: 15, target: "none", text: "把路上离你最近的神仙请来附身，好的坏的都可能" },
  { id: "red", name: "红卡", cost: 50, target: "company", text: "一家公司连着三轮涨停，这期间谁也买不进" },
  { id: "black", name: "黑卡", cost: 50, target: "company", text: "一家公司连着三轮跌停，这期间谁也卖不掉" },
  { id: "turn", name: "转向卡", cost: 20, target: "anyone", hostile: true, text: "自己或对手下一次倒着走" },
  { id: "stay", name: "停留卡", cost: 20, target: "anyone", hostile: true, text: "任选一人，多远都行。选对手：他下回合不能走，在原地再停一次，停在别人地上要再付一次租。选自己：马上在原地再停一次，不用掷骰子" },
  { id: "angel", name: "天使卡", cost: 160, target: "street", text: "一条街上每块地都加盖一层，别人的也会加" },
  { id: "devil", name: "恶魔卡", cost: 80, target: "street", text: "一条街上每块地都少一层，自己的也会少" },
  { id: "missile", name: "飞弹", cost: 100, target: "near", text: "炸前后 10 格以内的一格和它两边各一格：楼少一层，人送医院停 2 回合" },
  { id: "doll", name: "机器娃娃", cost: 15, target: "none", text: "清掉前方 10 格的路障、地雷、怪人和神仙，拆掉自己身上的炸弹；已经附身的神仙清不掉" },
  { id: "warp", name: "传送机", cost: 70, lab: true, target: "warp", hostile: true, text: "把自己或对手送到指定的格子，不触发那一格" },
  { id: "blame", name: "嫁祸卡", cost: 40, target: "none", keep: true, text: "别人对你用道具时，转给另一个人承受" },
  { id: "mirror", name: "反弹镜", cost: 55, target: "none", keep: true, text: "别人对你用道具时，弹回他自己身上" },
  { id: "ally", name: "同盟卡", cost: 40, target: "player", text: "和一名对手结盟 3 轮，互相不收租" },
  { id: "remodel", name: "改建卡", cost: 15, target: "here", hostile: true, text: "用在脚下这块地。自己的楼改成连锁店，连锁店改回一层楼，大建筑换一种；别人的商场和酒店改成不收钱的公园" },
  { id: "pardon", name: "免罪卡", cost: 25, target: "none", keep: true, text: "要被送进医院或监狱时，自动抵消一次" },
  { id: "hammer", name: "拍卖卡", cost: 20, target: "here", hostile: true, text: "站在别人有楼的地上时使用，把这块地拍卖掉，钱归你；没人买就变成无主的地" },
  { id: "bounty", name: "悬赏令", cost: 25, target: "player", text: "自己出 500 元悬赏一名对手。别人先用道具坑到他，或收到他的租，就拿走赏金" },
  { id: "sleep", name: "梦游卡", cost: 60, target: "player", hostile: true, text: "对手接下来 2 回合自动乱走，不能买地和加盖，也收不了租" },
  { id: "house", name: "换屋卡", cost: 20, target: "land", hostile: true, text: "自己一块地和别人一块地的楼互换，地不换，层数最多差 2" },
  { id: "copy", name: "复制卡", cost: 30, target: "player", text: "随机复制一名对手手里的一张道具" },
  { id: "undo", name: "后悔药", cost: 45, target: "none", text: "取消自己最近一件坏事：罚款、付租、被查税最多退 1200 元，或补回被拆的一层楼" },
  { id: "trap", name: "过路费陷阱", cost: 40, target: "none", text: "你下一次收租多收五成" },
  { id: "guest", name: "房东体验卡", cost: 55, target: "foe", hostile: true, text: "别人一块有楼的地，2 轮内租金归你" },
  { id: "gift", name: "全民发钱", cost: 30, target: "none", text: "每人拿 300 元，你拿 600 元" },
  { id: "coupon", name: "折扣卡", cost: 35, target: "none", text: "下一次买地或加盖打七折" },
  { id: "truck", name: "工程车", cost: 85, lab: true, target: "none", text: "3 回合内，路过别人的地就拆一层，每回合最多拆 2 块" },
  { id: "revenge", name: "复仇卡", cost: 20, target: "none", keep: true, text: "对手用道具害你坐牢、住院或梦游时自动生效，让他一起受同样的罚" },
  { id: "halve", name: "均贫卡", cost: 200, target: "player", hostile: true, text: "和一名对手把两人的现金加在一起平分" },
  { id: "skim", name: "还贷卡", cost: 40, target: "player", hostile: true, text: "拿走一名对手四分之一的银行存款" },
  { id: "toss", name: "传送卡", cost: 30, target: "player", hostile: true, text: "把一名对手随机送到地图上一格，他下回合不能走，在那里停一次" },
];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c])) as Record<CardId, CardDef>;

/** 路上礼物箱里的东西，照《大富翁4》：都是能放、能骑的道具，不会开出卡片。 */
export const TOOLS: CardId[] = ["remote", "moto", "car", "block", "mine", "bomb", "doll", "missile"];
/** 百货摆出来卖的。 */
export const SALE = CARDS.filter((c) => !c.lab);
/** 随机白送的：不会白送车。 */
export const FREE = SALE.filter((c) => c.id !== "car" && c.id !== "moto");
/** 黑市半价，连研究所的东西都有，就是没有车。 */
export const BLACK = CARDS.filter((c) => c.id !== "car" && c.id !== "moto");
export const LAB: CardId[] = CARDS.filter((c) => c.lab).map((c) => c.id);

export type GodId = "cai" | "cai2" | "fu" | "fu2" | "tian" | "tu" | "mo" | "qiong" | "qiong2" | "shuai" | "shuai2";
/** 照《大富翁4》：跟 7 天，走的时候变成 turn 那一位，落在路上别的地方。 */
export const GODS: { id: GodId; name: string; good: boolean; turn?: GodId; text: string }[] = [
  { id: "cai", name: "小财神", good: true, turn: "cai2", text: "来时向每人收一点钱，付租和公司收费只付一半" },
  { id: "cai2", name: "大财神", good: true, turn: "cai", text: "来时送一笔钱，付租和公司收费全免" },
  { id: "fu", name: "小福神", good: true, turn: "fu2", text: "来时送一张道具，买地只付一半，盖楼时免费多盖一层" },
  { id: "fu2", name: "大福神", good: true, turn: "fu", text: "来时送两张道具，买地不用钱，盖楼时免费多盖一层" },
  { id: "tian", name: "天使", good: true, turn: "mo", text: "停在谁的地上，那里就免费加盖一层，别人的也会加" },
  { id: "tu", name: "土地公", good: true, text: "停在别人的地上，那块地直接归你，不用付钱" },
  { id: "mo", name: "恶魔", good: false, turn: "tian", text: "停在谁的地上，那里就少一层，自己的也会少" },
  { id: "qiong", name: "小穷神", good: false, turn: "qiong2", text: "来时要给每人一点钱，付租多付五成" },
  { id: "qiong2", name: "大穷神", good: false, turn: "qiong", text: "来时丢一笔钱，付租要付两倍" },
  { id: "shuai", name: "小衰神", good: false, turn: "shuai2", text: "来时丢一张道具，不能买地和加盖" },
  { id: "shuai2", name: "大衰神", good: false, turn: "shuai", text: "来时丢一半道具，不能买地和加盖" },
];
export const GOD = Object.fromEntries(GODS.map((g) => [g.id, g])) as Record<GodId, (typeof GODS)[number]>;

/** 随从：跟着人走，同时只能带一只。 */
export type PetId = "dog" | "cat" | "rat" | "ghost" | "slime";
export const PETS: { id: PetId; name: string; text: string }[] = [
  { id: "dog", name: "守护犬", text: "自动挡一次别人的道具，然后离开" },
  { id: "cat", name: "招财猫", text: "每回合给你 100 元，被人路过就跟别人走" },
  { id: "rat", name: "小偷跟班", text: "路过别人时顺走 10 点券" },
  { id: "ghost", name: "小幽灵", text: "付租时有两成机会不用付" },
  { id: "slime", name: "金钱史莱姆", text: "每回合长大 80 元，到银行换成现金，最多 1200；被人路过就抢走" },
];
export const PET = Object.fromEntries(PETS.map((g) => [g.id, g])) as Record<PetId, (typeof PETS)[number]>;
/** 路上的怪人，每轮自己走几步。 */
export type NpcId = "beggar" | "thief" | "alien";
export const NPCS: { id: NpcId; name: string; text: string }[] = [
  { id: "beggar", name: "乞丐", text: "碰到就给他 100 元，他还你 10 点券" },
  { id: "thief", name: "扒手", text: "碰到就被偷一张道具，没道具就偷 200 元" },
  { id: "alien", name: "外星人", text: "碰到就被带到随便一格放下" },
];
/** 四大恶人，照《大富翁4》：路过医院或监狱时花点券保出来，替你走一圈，再回到原来的地方。home 是关在哪儿。 */
export type CrookId = "sneak" | "robber" | "thug" | "spy";
export const CROOKS: { id: CrookId; name: string; home: "jail" | "hosp"; text: string }[] = [
  { id: "sneak", name: "小偷", home: "jail", text: "碰到对手就偷走他一半点券，路上的点券、宝箱、礼物、路障和地雷都捡回来给你" },
  { id: "robber", name: "强盗", home: "jail", text: "经过银行时，把每个对手的存款抢走三成给你；碰到对手就抢一张道具" },
  { id: "thug", name: "流氓", home: "hosp", text: "停在对手的地上，就让地主损失一半地价，这笔钱你拿不到" },
  { id: "spy", name: "间谍", home: "hosp", text: "停在对手的地上，把那块地收过的租金拿给你；停在公司，把还没分的利润拿给你" },
];
export const CROOK = Object.fromEntries(CROOKS.map((g) => [g.id, g])) as Record<CrookId, (typeof CROOKS)[number]>;
export const NPC = Object.fromEntries(NPCS.map((g) => [g.id, g])) as Record<NpcId, (typeof NPCS)[number]>;
/** 任务板：接一个，几回合内做完拿奖。key 对应玩家统计。 */
export const TASKS: { id: string; text: string; key: string; n: number; turns: number; cash: number; pt: number }[] = [
  { id: "buy", text: "买下 2 块地", key: "bought", n: 2, turns: 10, cash: 600, pt: 20 }, { id: "build", text: "加盖 1 层楼", key: "built", n: 1, turns: 10, cash: 500, pt: 20 },
  { id: "card", text: "用掉 3 张道具", key: "cards", n: 3, turns: 10, cash: 500, pt: 25 }, { id: "mini", text: "赢 1 场小游戏", key: "miniWin", n: 1, turns: 12, cash: 500, pt: 20 },
  { id: "dest", text: "到达 1 次目的地", key: "destHit", n: 1, turns: 12, cash: 600, pt: 20 }, { id: "coin", text: "路上捡满 25 点券", key: "ptRoad", n: 25, turns: 10, cash: 600, pt: 0 },
  { id: "rent", text: "收到 2 次租", key: "rentGot", n: 2, turns: 10, cash: 700, pt: 20 }, { id: "bank", text: "回 1 次银行", key: "laps", n: 1, turns: 10, cash: 200, pt: 10 },
];
/** 开局发的秘密任务，结束时完成的人加 GOAL_CASH 元。 */
export const GOALS: { id: string; text: string }[] = [
  { id: "set", text: "独占至少一整条街" }, { id: "lots", text: "结束时至少有 9 块地" }, { id: "tall", text: "有 1 块盖到两层的地" }, { id: "big", text: "拥有 1 块大地块" },
  { id: "chain", text: "开出 1 间连锁店" }, { id: "mini", text: "赢过 5 场小游戏" }, { id: "stock", text: "一共持有 50 股以上" }, { id: "dest", text: "到过 3 次目的地" }, { id: "cards", text: "用掉 12 张道具" }, { id: "cash", text: "结束时现金加存款有 12000 元" },
];
/** 市长当选后从三条里挑一条。 */
export const POLICIES: { id: string; name: string; text: string }[] = [
  { id: "rent", name: "旅游推广", text: "全城租金加两成，2 轮" }, { id: "cheap", name: "建材补贴", text: "所有人加盖打七折，2 轮" }, { id: "gift", name: "发消费券", text: "每人 25 点券" },
  { id: "poor", name: "扶助落后", text: "总资产最少的两人各拿 600 元" }, { id: "rich", name: "富人税", text: "总资产最多的人交 600 元进奖金池" }, { id: "cut", name: "修新路", text: "开通一条近道，4 轮" }, { id: "sale", name: "百货节", text: "道具七折，3 轮" }, { id: "calm", name: "整顿治安", text: "清掉路上的路障、地雷和怪人" },
];
export type RoleId = "rent" | "old" | "vip" | "trick" | "kid" | "rich" | "ninja" | "wilful" | "cowboy" | "slugger" | "star" | "tinker";
/** 前八个技能取自《大富翁11》的角色天赋，后四个是道具专精，取自《大富翁10》和《大富翁11》（出处见 README），只留我们有对应神仙和道具的。text 前面的名字是原版天赋名。 */
export const ROLES: { id: RoleId; name: string; /** 原版是谁的 */ from: string; text: string }[] = [
  { id: "rent", name: "历练", from: "孙小美", text: "收租多两成" }, { id: "old", name: "居安思危", from: "阿土伯", text: "付租少两成，土地公多附身 3 回合" }, { id: "vip", name: "会员价", from: "糖糖", text: "百货和黑市的道具打八五折" }, { id: "trick", name: "心机", from: "沙隆巴斯", text: "离开百货时得到一张乌龟卡" },
  { id: "kid", name: "天真", from: "金贝贝", text: "财神和福神多附身 3 回合，别人不能对你用送神卡" }, { id: "rich", name: "传奇", from: "钱夫人", text: "碰到乞丐不用给钱；有神仙附身时，别人不能对你用抢夺卡和查税卡" }, { id: "ninja", name: "忍术", from: "忍太郎", text: "神仙附身时得到一件机器娃娃，天使和恶魔附身时间翻倍" }, { id: "wilful", name: "随心所欲", from: "莎拉公主", text: "穷神和衰神不会附身" },
  { id: "cowboy", name: "牛仔", from: "约翰乔", text: "路障能放到前后 20 格，每次用掉有一半机会拿回来" }, { id: "slugger", name: "本垒打", from: "小丹尼", text: "地雷和飞弹能打到前后 20 格，好神仙多附身 1 回合" },
  { id: "star", name: "机缘", from: "舞美拉", text: "开局多一个遥控骰子，捡礼物箱时多拿一件" }, { id: "tinker", name: "神奇", from: "科学怪人", text: "每次用机器娃娃，随机得到一件道具" },
];
/** 十二个人物，每人固定一个技能；编号就是 art.ts 里的画。 */
export const LOOKS: { name: string; role: RoleId }[] = [
  { name: "小条", role: "rent" }, { name: "紫薯", role: "rich" }, { name: "阿柴", role: "vip" }, { name: "闪电", role: "trick" }, { name: "圆子", role: "kid" }, { name: "豆包", role: "wilful" }, { name: "海带", role: "ninja" }, { name: "年糕", role: "old" },
  { name: "刺刺", role: "cowboy" }, { name: "板栗", role: "slugger" }, { name: "豆腐", role: "star" }, { name: "罐头", role: "tinker" },
];
export const ROLE = Object.fromEntries(ROLES.map((g) => [g.id, g])) as Record<RoleId, (typeof ROLES)[number]>;
/** 赛马：每局打乱顺序。chance 加起来是 100，pay 是押 1 赔几。 */
export const HORSES: { chance: number; pay: number }[] = [{ chance: 34, pay: 2.6 }, { chance: 25, pay: 3.5 }, { chance: 19, pay: 4.6 }, { chance: 13, pay: 6.6 }, { chance: 9, pay: 9 }];
export const HORSE_NAMES = ["闪电", "花卷", "黑炭", "大福", "雪球"];

/** 效果是小积木，命运、机遇、魔法屋共用。 */
export interface Fx { cash?: number; pt?: number; card?: number; god?: "good" | "bad"; stuck?: number; build?: number; wreck?: number; perLot?: number; perLevel?: number; fromEach?: number; toEach?: number; toBank?: boolean; loseCard?: number; stock?: number; dep?: number }
export const FATES: { text: string; fx: Fx }[] = [
  { text: "捡到一个没人认领的钱包", fx: { cash: 500 } }, { text: "旧书里夹着一张存单", fx: { cash: 700 } }, { text: "街头采访拿到红包", fx: { cash: 300 } },
  { text: "今天生日，每人送你 150 元", fx: { fromEach: 150 } }, { text: "帮人找回小狗，得到谢礼", fx: { cash: 400 } }, { text: "商场抽奖中了点券", fx: { pt: 30 } },
  { text: "整理抽屉翻出一张道具", fx: { card: 1 } }, { text: "施工队欠你人情，免费加盖一层", fx: { build: 1 } }, { text: "路边算命的说你有好运", fx: { god: "good" } },
  { text: "房客集体续租，每块地收 80 元", fx: { perLot: 80 } }, { text: "搭上顺风车，直接到银行", fx: { toBank: true } }, { text: "集齐优惠券，换到 40 点券", fx: { pt: 40 } },
  { text: "手机掉进下水道", fx: { cash: -400 } }, { text: "闯红灯被罚款", fx: { cash: -300 } }, { text: "请大家喝奶茶，每人 100 元", fx: { toEach: 100 } },
  { text: "水管爆了，每层楼修理费 60 元", fx: { perLevel: -60 } }, { text: "吃坏肚子，住院 2 回合", fx: { stuck: 2 } }, { text: "出门踩到香蕉皮，被坏神仙缠上", fx: { god: "bad" } },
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
export type NewsId = "boom" | "slump" | "gift" | "wealthTax" | "typhoon" | "festival" | "roadwork" | "subsidy" | "sale" | "gods" | "auction" | "coins" | "rentUp" | "rentDown" | "interest" | "race" | "ballotTax" | "ballotGift" | "fund" | "closed" | "newRoad" | "strangers" | "gala" | "demolish" | "eleven" | "tickets";
export const NEWS: { id: NewsId; title: string; text: string }[] = [
  { id: "boom", title: "股市大涨", text: "所有公司股价涨 12%，涨到涨停为止" }, { id: "slump", title: "股市回落", text: "所有公司股价跌 12%，跌到跌停为止" },
  { id: "gift", title: "全城发红包", text: "每人拿 400 元" }, { id: "wealthTax", title: "富人多交税", text: "总资产最高的人交 800 元进奖金池" },
  { id: "typhoon", title: "台风过境", text: "随机一条街每块地少一层楼" }, { id: "festival", title: "美食节", text: "随机一条街租金加五成，持续 3 轮" },
  { id: "roadwork", title: "道路施工", text: "随机一条街 2 轮不能收租" }, { id: "subsidy", title: "创业补助", text: "总资产最少的人拿 800 元" },
  { id: "sale", title: "百货打折", text: "接下来 3 轮道具七折" }, { id: "gods", title: "神仙下凡", text: "路上多出两位神仙" },
  { id: "auction", title: "土地拍卖", text: "一块无主地暗标拍卖，出价最高的人买下" }, { id: "coins", title: "点券雨", text: "路上撒满点券" },
  { id: "rentUp", title: "旅游旺季", text: "全城租金加两成，持续 2 轮" }, { id: "rentDown", title: "租金优惠", text: "全城租金减两成，持续 2 轮" },
  { id: "interest", title: "银行加息", text: "每人的存款马上多一成，最多 500" }, { id: "race", title: "临时加赛", text: "马上来一场全员赛" },
  { id: "ballotTax", title: "全民公投：谁来交税", text: "大家投票，得票最多的人交 600 元" }, { id: "ballotGift", title: "全民公投：谁该拿补助", text: "大家投票，得票最多的人拿 600 元" },
  { id: "fund", title: "集体投资", text: "每人决定出不出 500 元。过半的人出钱，出钱的人各拿回 900；不够就只退 250" }, { id: "closed", title: "修路封道", text: "一个路口有条路封 3 轮" },
  { id: "newRoad", title: "新路通车", text: "开通一条近道，4 轮" }, { id: "strangers", title: "怪人出没", text: "路上多出两个怪人" },
  { id: "gala", title: "慈善晚会", text: "每人秘密捐一笔钱，全给总资产最少的人。捐最多的人得一位好神仙和一张道具" }, { id: "demolish", title: "城市拆迁", text: "一块有主的地被收走，按现值的一倍半赔钱" },
  { id: "eleven", title: "双十一", text: "商场和连锁店租金翻倍，持续 3 轮" }, { id: "tickets", title: "全民彩票", text: "每人白送一个乐透号码，中了照样拿走奖金池" },
];
/** 每 5 轮一次的公共事件从这里抽，上一轮先预告。只要影响全场、提前知道有用的；一局里没轮完一遍不重复。 */
export const PUBLIC: NewsId[] = ["gala", "demolish", "eleven", "tickets", "typhoon", "festival", "roadwork", "rentUp", "rentDown", "sale", "boom", "slump", "wealthTax", "subsidy", "auction", "fund", "ballotTax", "closed", "newRoad"];
export const MAGICS: { id: string; text: string; bad: boolean }[] = [
  { id: "pay", text: "交 500 元进奖金池", bad: true }, { id: "bad", text: "被坏神仙附身", bad: true }, { id: "lose", text: "丢掉一张道具", bad: true },
  { id: "treat", text: "请其他人每人 150 元", bad: true }, { id: "pt", text: "失去 30 点券", bad: true }, { id: "cash", text: "得到 500 元", bad: false },
  { id: "good", text: "好神仙附身", bad: false }, { id: "card", text: "得到一张道具", bad: false }, { id: "home", text: "直接去银行领工资", bad: false },
];
/** 客人付钱时行情里怎么说，和 COMPANIES 一一对应 */
export const GUESTS = ["买道具的人多", "加油的人多", "盖楼的人多", "旅游的人多", "付电脑费的人多"];
export const COMPANIES = ["百货公司", "石油公司", "建设公司", "旅游公司", "电脑公司"];
/** 五家公司都在地图上有格子；股份最多的人是老板。kind 是格子种类。 */
export const FIRMS: { kind: string; text: string }[] = [
  { kind: "shop", text: "大家买道具，公司就赚钱；老板停在百货，白拿一件道具" },
  { kind: "oil", text: "骑机车或开汽车停在这里，按这回合走的步数付油钱" },
  { kind: "site", text: "停在这里可以付钱给自己任意一块地加盖一层，老板不用付钱" },
  { kind: "tour", text: "停在这里被带去旅游 1 到 3 回合，按天数付钱，这几回合不能收租" },
  { kind: "tech", text: "停在这里要付电脑费，越到后面越贵" },
];
export type BigType = "mall" | "hotel" | "gas" | "lab" | "park";
export const BIGS: { id: BigType; name: string; text: string }[] = [
  { id: "mall", name: "商场", text: "停下才付，半价租再转盘乘 1 到 3 倍" },
  { id: "hotel", name: "酒店", text: "停下要住 1 到 3 晚，每晚付半价租，住完才能走" },
  { id: "gas", name: "加油站", text: "按对手这回合走的步数收，每步每层 90 元" },
  { id: "lab", name: "研究所", text: "你每次经过银行，每两层造出一件机器工人、工程车或传送机；停下付三成租" },
  { id: "park", name: "公园", text: "谁来都不收钱，只有改建卡能改出来" },
];
export const BIG = Object.fromEntries(BIGS.map((b) => [b.id, b])) as Record<BigType, (typeof BIGS)[number]>;
export type MiniId = "color" | "draw" | "clock" | "odd" | "order" | "count" | "lights" | "stack" | "stopgo" | "unique" | "boxes" | "tomb"
  | "coins" | "mole" | "balloon" | "dodge" | "pairs" | "needle" | "gun" | "shade" | "wire" | "gone" | "code" | "betray" | "minor" | "pass" | "kick" | "rps" | "sealed" | "chest" | "liar" | "curl" | "tug";
/** mind：比选择，分数由大家的选择一起算。all / duel：能不能用在全员赛、决斗。 */
export interface MiniDef { id: MiniId; name: string; text: string; mind?: boolean; duel: boolean; all: boolean; /** 奖金档：1 几秒见分晓，2 一般，3 时间长、更看本事 */ size: 1 | 2 | 3 }
const SIZE: Partial<Record<MiniId, 1 | 3>> = { color: 1, draw: 1, clock: 1, odd: 1, unique: 1, boxes: 1, betray: 1, rps: 1, stack: 3, coins: 3, mole: 3, dodge: 3, pairs: 3, code: 3, pass: 3, liar: 3, chest: 3 };
const mini = (id: MiniId, name: string, text: string, o: { mind?: boolean; duel?: boolean; all?: boolean } = {}): MiniDef => ({ id, name, text, mind: o.mind, duel: o.duel ?? true, all: o.all ?? true, size: SIZE[id] ?? 2 });
export const MINIS: MiniDef[] = [
  mini("color", "红色警报", "只有出现红色圆形才点，点错加时间"), mini("draw", "西部决斗", "看到“开枪”才点，别的字是骗你的，抢跑算输"), mini("clock", "掐表", "数字会消失，心里数到 5 秒按停"),
  mini("odd", "找不同", "从一堆字里找出不一样的那个"), mini("order", "数字猎人", "按 1 到 12 的顺序点完，越快越好"), mini("count", "数金币", "金币闪一下，说出有几枚，一共三次，差得越少越好"),
  mini("lights", "记灯", "记住灯亮的顺序，再点一遍"), mini("stack", "叠叠高", "方块左右移动，点一下放下，对得正好就不会变窄"), mini("stopgo", "红灯停", "按住往前跑，黄灯快停下，红灯时还在动就退 12 步"),
  mini("unique", "独一无二", "选 1 到 8，没人重复的最小数字赢", { mind: true, duel: false }), mini("boxes", "抢宝箱", "箱子越大，抢的人越多分得越少", { mind: true, duel: false }), mini("tomb", "古墓撤退", "越往里金币越多，塌方前没跑就什么都没有", { mind: true, duel: false }),
  mini("coins", "天降金币", "左右拖动篮子，接金币，躲炸弹"), mini("mole", "疯狂打地鼠", "打棕色地鼠加分，打到戴红帽的扣分"), mini("balloon", "气球大冒险", "打三个气球，每个能撑 5 到 20 下，越大分越高，爆了那个算零分"),
  mini("dodge", "极限躲避", "拖动小人躲开掉下来的东西，撑得越久越好"), mini("pairs", "翻牌配对", "翻出六对一样的，越快越好"), mini("needle", "精准指针", "指针来回摆，停在正中间，一共三次"),
  mini("gun", "别开枪", "只点戴面罩的坏人，越快分越高；放跑坏人扣 1 分，点到平民扣 3 分"), mini("shade", "色差挑战", "找出颜色稍微不同的一块，越来越难"), mini("wire", "剪电线", "按提示剪对的那根，越来越快"),
  mini("gone", "谁消失了", "看一眼，再找出少了哪一样，越快分越高"),
  mini("betray", "合作还是背叛", "一共四轮。都合作各拿 7 点券；一个背叛，他拿 11，另一个拿 1；都背叛各拿 3", { mind: true, all: false }), mini("minor", "少数派胜利", "二选一，一共三轮，人少的一边得 2 分，一样多各得 1 分", { mind: true, duel: false }),
  mini("pass", "炸弹传递", "拿得越久分越多，在你手里炸了就归零", { mind: true, duel: false }), mini("kick", "点球大战", "轮流射门和扑救，各三次。每个人都有习惯的方向，看准了再选", { mind: true, all: false }), mini("rps", "石头剪刀布", "先赢两局。出手前会放话，看看他是老实人还是爱骗人", { mind: true, all: false }),
  mini("sealed", "秘密竞价", "同时出点券，出得最多的付钱拿走道具，其他人不花钱", { mind: true, duel: false }), mini("chest", "轮流开箱", "大家轮流开同一堆箱子，开到炸弹清零出局，轮到你时可以收手"), mini("liar", "吹牛骰子", "轮流报全场骰子数，被抓到吹牛就掉一颗", { mind: true, duel: false }),
  mini("curl", "桌面冰壶", "往前弹，三次里最靠近中心的那次算数"), mini("tug", "拔河", "箭头走进绿区时点一下。点偏了会退，别乱点", { all: false }),
];
/** 先收起来的小游戏，玩法代码都还在；想恢复就把这一行挪回 MINIS。“记密码”和“记灯”太像（2026-12-23）。 */
export const SHELVED: MiniDef[] = [mini("code", "记密码", "闪一串数字，再按出来，越来越长")];
