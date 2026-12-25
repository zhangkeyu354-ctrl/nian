export type Level = "basic" | "adv" | "pro" | "master";
export type Flow = "texas" | "omaha" | "stud" | "banana" | "vote" | "dealer1" | "dealer2" | "dealer3";
/** 退出筹码：auto 是规则书给这个人数的数量；fewer 少一枚；one 只放一枚（10 人）；easy 是 5、6 人加一枚 */
export type Exits = "auto" | "fewer" | "one" | "easy";
export interface Opts { level: Level; flow: Flow; exits: Exits; jokers: boolean; vaults: boolean; tools: boolean }
export const BASE_OPTS: Opts = { level: "basic", flow: "texas", exits: "auto", jokers: false, vaults: false, tools: false };
export const MIN = 3, MAX = 10;

export const LEVELS: Record<Level, { name: string; text: string }> = {
  basic: { name: "基础", text: "只有牌和筹码，第一次玩从这里开始" },
  adv: { name: "进阶", text: "上一场得手，下一场就多一张挑战；失手了，就来一位专家帮忙" },
  pro: { name: "专业", text: "和进阶一样，另外有一张挑战从头跟到尾" },
  master: { name: "神偷", text: "每场都有两张挑战，没有专家，警报响两次就输" },
};
export const FLOWS: Record<Flow, { name: string; text: string }> = {
  texas: { name: "德州扑克", text: "每人 2 张手牌，桌上 5 张公共牌，7 张里挑最好的 5 张。原版玩法" },
  omaha: { name: "奥马哈", text: "每人 4 张手牌，最后必须正好用 2 张手牌加 3 张公共牌" },
  stud: { name: "七张梭哈", text: "没有公共牌。每人 3 张手牌，每一轮再给自己面前发 1 张明牌" },
  banana: { name: "香蕉船", text: "没有公共牌。相邻两人中间每轮放 1 张明牌，只能用自己左右两边的" },
  vote: { name: "换牌投票", text: "5 张公共牌一开始就全亮，后面每一轮大家同时投票换掉一张" },
  dealer1: { name: "荷官：自己出公共牌", text: "荷官拿 7 张手牌，公共牌都从荷官手里挑出来放。每场换一位荷官" },
  dealer2: { name: "荷官：每轮换人挑", text: "荷官多抽一张，偷看以后扔掉一张，剩下的当公共牌。每一轮换下一位" },
  dealer3: { name: "荷官：一人挑整场", text: "和上一种一样挑公共牌，但整场都是同一位荷官" },
};
export type ChallengeId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
/** 挑战牌。名字是本站的译名 */
export const CHALLENGES: Record<ChallengeId, { name: string; text: string; tag: string }> = {
  1: { name: "快速潜入", tag: "没有第一轮", text: "这一场不发白筹码，发完手牌直接翻开前三张公共牌。" },
  2: { name: "噪声传感器", tag: "1 星拿了不能换", text: "白、黄、橙三轮的 1 星筹码是暗的：第一次被人拿走以后，就不能再换人，也不能放回来。红色那轮照常。" },
  3: { name: "动作探测器", tag: "翻出人头换最弱的人", text: "前三张公共牌里只要有 J、Q、K，拿着白色 1 星的人就要扔掉全部手牌，重新抽一样多张。" },
  4: { name: "视网膜扫描", tag: "猜最强的人有什么点数", text: "拿最高红筹码的人亮牌以前，其他人要一起猜一个点数，猜这个人手牌里有。猜错，这一场就算失手。" },
  5: { name: "仓促撤离", tag: "没有第三轮", text: "这一场不发橙筹码。翻开第四张公共牌以后，马上翻第五张，直接拿红筹码。" },
  6: { name: "通风井", tag: "最高星拿了不能换", text: "白、黄、橙三轮里星数最高的筹码是暗的：第一次被人拿走以后，就不能再换人，也不能放回来。红色那轮照常。" },
  7: { name: "激光绊线", tag: "没翻出人头换最强的人", text: "前三张公共牌里没有 J、Q、K，拿着白色最高星的人就要扔掉全部手牌，重新抽一样多张。" },
  8: { name: "停电", tag: "看不到上一轮筹码", text: "每一轮开始时，上一轮的筹码全部收走，要靠自己记住谁拿过几星。" },
  9: { name: "指纹扫描", tag: "猜最强的人是什么牌型", text: "拿最高红筹码的人亮牌以前，其他人要一起猜这个人最后是什么牌型。猜错，这一场就算失手。" },
  10: { name: "监控摄像头", tag: "三张手牌", text: "每人发 3 张手牌，不是 2 张。最后从 3 张手牌和 5 张公共牌里挑最好的 5 张。" },
};
export type SpecialistId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
/** 专家牌。now 是一发完牌就自动进行的，其余的由大家商量什么时候用、谁来用 */
export const SPECIALISTS: Record<SpecialistId, { name: string; text: string; now?: true }> = {
  1: { name: "线人", text: "挑一个人，把自己的一张手牌悄悄给另一个人看。看到的人不能说出来。" },
  2: { name: "接应司机", text: "挑一个人，告诉大家自己现在是什么牌型，不说点数。" },
  3: { name: "投资人", now: true, text: "发完手牌，每个人都报出自己有几张 J、Q、K。" },
  4: { name: "策划者", text: "挑一个人和一个点数，这个人告诉大家手牌里有几张这个点数。" },
  5: { name: "黑客", text: "挑一个人，从牌堆多抽一张手牌，再扔掉一张。可以扔刚抽到的。" },
  6: { name: "协调人", now: true, text: "发完手牌，每个人挑一张，同时传给左手边的人。" },
  7: { name: "多出来的 J", text: "挑一个人，把这张牌当 J 收进手里，再扔掉一张别的手牌。它没有花色，凑不了同花。" },
  8: { name: "心算高手", now: true, text: "发完手牌，每个人都报出手牌的点数和。J、Q、K 算 10，A 算 11。" },
  9: { name: "骗术师", now: true, text: "每个人看过手牌以后，把大家的手牌混在一起洗一洗，再照原来的张数发回去。" },
  10: { name: "打手", text: "挑一个人。亮牌的时候，这个人压过所有和自己同一种牌型的人。" },
};
export type ToolId = "night" | "smoke" | "pick" | "phone" | "bar" | "jam";
export const TOOL_IDS: ToolId[] = ["night", "smoke", "pick", "phone", "bar", "jam"];
/** 工具每人开局暗发一件，全场只能用一次 */
export const TOOLS: Record<ToolId, { name: string; when: string; text: string }> = {
  night: { name: "夜视镜", when: "亮牌以前随时", text: "把自己一张手牌翻开给所有人看，它还是你的手牌。" },
  smoke: { name: "烟雾弹", when: "轮到你亮牌时", text: "把自己一张或两张手牌改成同一种花色。" },
  pick: { name: "开锁器", when: "轮到你亮牌时", text: "把自己一张手牌的点数加 1 或减 1，A 和 2 可以互换。不能凑出五张一样的。" },
  phone: { name: "一次性电话", when: "拿到就亮出来", text: "悄悄抽两张专家牌，整局里挑一场用其中一张，另一张作废。" },
  bar: { name: "撬棍", when: "亮牌以前", text: "这一场得手，一次开两座金库。要是响了警报，下一场多一张挑战。" },
  jam: { name: "干扰器", when: "亮牌以前", text: "这一场失手，不响警报。" },
};
/** 四轮筹码的颜色 */
export const ROUNDS = ["", "白", "黄", "橙", "红"] as const;

/** 这么多人用哪些星数的筹码 */
export const starsFor = (n: number) => n === 9 ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : n === 10 ? [0, 0, 1, 2, 3, 4, 5, 6, 7, 8] : Array.from({ length: n }, (_, i) => i + 1);
export function exitsFor(n: number, o: Opts) {
  if (n < 5) return 0; if (n < 7) return o.exits === "easy" ? 1 : 0;
  const full = n === 7 ? 1 : n === 10 ? 3 : 2; if (n === 10 && o.exits === "one") return 1;
  return o.exits === "fewer" || o.level === "master" ? full - 1 : full;
}
/** 选项之间互相冲突的，自动退回能玩的那一种。返回改好的选项和一句说明 */
export function fixOpts(raw: Opts, n: number): Opts {
  const o = { ...raw };
  // 挑战和专家的文字都是照德州写的，别的牌局只开基础难度
  if (!specialsFit(o.flow)) { o.level = "basic"; o.tools = false; }
  if (o.level === "adv" || o.level === "pro" || n > 6) o.tools = false;
  if (o.exits === "easy" && n !== 5 && n !== 6 || o.exits === "fewer" && n < 7 || o.exits === "one" && n !== 10) o.exits = "auto";
  return o;
}
export const specialsFit = (f: Flow) => f === "texas" || f.startsWith("dealer");
/** 七张梭哈 8 个人要 56 张牌，一副牌不够 */
export const whyNotFlow = (f: Flow, n: number) => f === "stud" && n > 7 ? "一副牌只够 7 个人玩七张梭哈" : "";
