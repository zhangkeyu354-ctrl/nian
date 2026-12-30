/** 夺心魔虫的 44 种生物。力量、关键词、张数、效果都逐张对过原版牌面；中文名和说明是自己译的（长颈鳄、狮猩猩用国内版的叫法）。 */
export type Kw = "hunter" | "sneaky" | "frenzy" | "poisonous" | "tough";
export type Pack = "FC" | "NS";
export const PACKS: Record<Pack, { name: string; note: string }> = { FC: { name: "初遇", note: "基础 48 张" }, NS: { name: "新仆从", note: "追加 24 张" } };
export const KW: Record<Kw, { name: string; text: string }> = {
  hunter: { name: "猎手", text: "攻击时，可以指定对方哪一只来挡。" },
  sneaky: { name: "潜行", text: "只有同样会潜行的生物才能挡它。" },
  frenzy: { name: "狂暴", text: "第一次攻击后还活着，可以马上再攻击一次。" },
  poisonous: { name: "剧毒", text: "跟它打的生物，力量再高也会阵亡。" },
  tough: { name: "坚韧", text: "第一次该阵亡时不死，只是受伤；再来一次才阵亡。" },
};
export type When = "play" | "attack" | "dead";
export const WHEN: Record<When, string> = { play: "登场", attack: "攻击", dead: "阵亡" };
export interface CardDef { id: number; name: string; en: string; pack: Pack; n: 1 | 2; power: number; kw: Kw[]; when?: When; /** 效果，不含时机两个字 */ text: string; /** 牌面小字：一眼看懂 */ tag: string }
const P: Record<string, Kw> = { h: "hunter", s: "sneaky", f: "frenzy", p: "poisonous", t: "tough" };
const c = (id: number, name: string, en: string, n: 1 | 2, power: number, kw: string, when: When | "", text: string, tag: string): CardDef => ({ id, name, en, pack: id > 32 ? "NS" : "FC", n, power, kw: [...kw].map(k => P[k]), ...(when ? { when } : {}), text, tag });
const LIST = [
  c(1, "蝾螈护士", "Axolotl Healer", 2, 4, "p", "play", "你回复 2 点生命。", "回 2 命"),
  c(2, "蜜蜂熊", "Bee Bear", 1, 8, "", "", "力量 6 或更低的生物不能挡它。", "弱者挡不住"),
  c(3, "夺脑蝇", "Brain Fly", 1, 4, "", "play", "控制一只力量 6 或更高的生物。", "抢走强者"),
  c(4, "变色龙狙击手", "Chameleon Sniper", 1, 1, "s", "attack", "对手失去 1 点生命。", "攻击扣 1 命"),
  c(5, "堆肥龙", "Compost Dragon", 2, 3, "h", "play", "从你的弃牌堆打出一张牌。", "捡回一张打出"),
  c(6, "织亡婆婆", "Deathweaver", 1, 2, "p", "", "对手的登场效果都不能发动。", "封住登场效果"),
  c(7, "章鱼象", "Elephantopus", 1, 7, "t", "", "对手不能派力量 4 或更低的生物来挡。", "弱者不能挡"),
  c(8, "炸弹蟾蜍", "Explosive Toad", 2, 5, "f", "dead", "击败一只生物。", "同归于尽"),
  c(9, "雪貂炸弹客", "Ferret Bomber", 2, 2, "s", "play", "对手弃掉 2 张手牌。", "对手弃 2 张"),
  c(10, "长颈鳄", "Giraffodile", 1, 7, "", "play", "把你的整个弃牌堆收回手里。", "收回弃牌堆"),
  c(11, "哥布林狼人", "Goblin Werewolf", 2, 2, "h", "", "在你的回合里，它的力量加 6。", "自己回合加 6"),
  c(12, "狮猩猩", "Gorillion", 1, 10, "", "", "", "就是力气大"),
  c(13, "盗墓者", "Grave Robber", 2, 7, "t", "play", "从对手的弃牌堆打出一张牌，归你。", "挖对手弃牌"),
  c(14, "鹰身母妖", "Harpy Mother", 1, 5, "", "dead", "控制最多 2 只力量 5 或更低的生物。", "抢走两只弱者"),
  c(15, "袋鼠暴龙", "Kangasaurus Rex", 2, 7, "", "play", "击败对手所有力量 4 或更低的生物。", "踩扁全部弱者"),
  c(16, "杀人蜂", "Killer Bee", 2, 5, "h", "play", "对手失去 1 点生命。", "扣 1 命"),
  c(17, "孤独雪人", "Lone Yeti", 1, 5, "t", "", "你场上只有它时，力量加 5，并且获得狂暴。", "独自时加 5"),
  c(18, "摔角牛魔", "Luchataur", 2, 9, "f", "", "", "连打两次"),
  c(19, "神秘人鱼", "Mysterious Mermaid", 1, 7, "", "play", "把你的生命变成跟对手一样多。", "生命拉平"),
  c(20, "铁甲蝎", "Plated Scorpion", 2, 2, "pt", "", "", "又毒又硬"),
  c(21, "犀牛龟", "Rhino Turtle", 2, 8, "ft", "", "", "又猛又硬"),
  c(22, "鲨鱼狗", "Shark Dog", 1, 4, "h", "attack", "击败一只力量 6 或更高的敌方生物。", "专咬强者"),
  c(23, "鲨蟹狗木乃伊章鱼", "Sharky Crab-Dog-Mummypus", 1, 5, "", "", "敌方生物有猎手，它就有猎手；潜行、狂暴、剧毒也一样。", "学敌人的本事"),
  c(24, "盾甲虫", "Shield Bugs", 2, 4, "t", "", "你的其他生物力量加 1。", "队友加 1"),
  c(25, "蜗牛九头蛇", "Snail Hydra", 2, 9, "", "attack", "如果你的生物比对手少，击败一只生物。", "以少打多"),
  c(26, "蜗牛投手", "Snail Thrower", 1, 1, "p", "", "你其他力量 4 或更低的生物，获得猎手和剧毒。", "弱者变毒猎手"),
  c(27, "蜘蛛猫头鹰", "Spider Owl", 2, 3, "sp", "", "", "暗中下毒"),
  c(28, "怪木桶", "Strange Barrel", 1, 6, "", "dead", "从对手手里随机偷 2 张牌。", "偷 2 张手牌"),
  c(29, "虎纹松鼠", "Tiger Squirrel", 2, 3, "s", "play", "击败一只力量 7 或更高的敌方生物。", "专杀强者"),
  c(30, "火箭虫", "Turbo Bug", 1, 4, "", "attack", "对手的生命只剩 1 点。", "打到只剩 1 命"),
  c(31, "獠牙勒索者", "Tusked Extorter", 2, 8, "", "attack", "对手弃掉 1 张手牌。", "对手弃 1 张"),
  c(32, "海胆投手", "Urchin Hurler", 1, 5, "h", "", "在你的回合里，你的其他生物力量加 2。", "队友加 2"),
  c(33, "狂战虫", "Bugserker", 2, 3, "t", "", "你只剩 1 点生命时，它的力量加 8。", "残血加 8"),
  c(34, "水蛭伯爵", "Count Draculeech", 2, 7, "", "attack", "你失去 1 点生命，然后击败一只生物。", "用血换命"),
  c(35, "深海怪影", "Creep From The Deep", 2, 4, "ph", "", "", "带毒的猎手"),
  c(36, "雪貂安抚师", "Ferret Pacifier", 2, 4, "", "", "敌方力量最高的生物不能挡。", "强者不能挡"),
  c(37, "蛙人煽动家", "Froblin Instigator", 2, 1, "h", "", "你每有一只其他生物，它的力量就加 2。", "人多势众"),
  c(38, "鹰猩头领", "Goreagle Alpha", 2, 6, "fht", "play", "你失去 1 点生命。", "自扣 1 命"),
  c(39, "仓鼠狮", "Hamster Lion", 2, 8, "f", "", "敌方力量最低的生物不能攻击。", "弱者不能攻"),
  c(40, "大胃仓鼠", "Hungry Hungry Hamster", 2, 2, "s", "play", "对手给你一张手牌，你打出它，或者收进手里。", "讨一张牌"),
  c(41, "浴火鬣狗", "Hyenix", 2, 7, "f", "", "你失去生命时，如果它在你的弃牌堆里，可以打出它。", "掉血就复活"),
  c(42, "威严蝎狮", "Majestic Manticore", 2, 6, "p", "attack", "击败场上力量最低的生物，一样低的全部击败。", "清掉最弱的"),
  c(43, "潜伏者", "The Lurker", 2, 4, "t", "attack", "如果你的生物比对手多，这回合它获得潜行。", "人多就潜行"),
  c(44, "冲浪客塔夫", "Turf The Surfer", 2, 8, "", "attack", "选一只生物，这回合它不能挡。", "让一只不能挡"),
];
/** 下标就是编号减一 */
export const CARDS: readonly CardDef[] = LIST;
/** 一局用的所有牌：每张写它是哪一种 */
export const build = (packs: Pack[]) => LIST.filter(d => packs.includes(d.pack)).flatMap(d => Array<number>(d.n).fill(d.id));
export const card = (id: number) => LIST[id - 1];
