/** 第一类接触：词、星文、物品、需求图、语言表和开房选项。来源和取舍见 docs/first-contact/规则.md */
export const WORDS = ["活的", "大的", "食物", "危险", "圆的", "固体", "液体", "尖的", "人类", "植物", "工具", "武器", "金属", "美丽", "衣物", "长的", "重的", "明亮", "会飞", "珍贵", "温暖", "防御", "知识", "快的", "力量"] as const;
export const CELLS = 25, MAX_ALIENS = 3, MAX_HUMANS = 4;
export type Color = "r" | "b" | "g";
export const COLORS: readonly Color[] = ["r", "b", "g"];
export const COLOR_NAME: Record<Color, string> = { r: "红星人", b: "蓝星人", g: "绿星人" };

/** 需求图：实物照片里读出来的，R 红 B 蓝 G 绿 K 没人要。A 面 4/5/6，B 面 6/7/8 */
export const GOALS: Record<"A" | "B", readonly string[]> = {
  A: ["KGGGGGBKBRKKKBKRBRKKKGKBR", "GKKRGKGKKBRRKBKGRGGKKBBBK", "GGKKGGBKRBKKRKBKGRBGBKKRK", "GRGGBKKRKGGKKKRBRKBKGKBBK", "KKBKBBGRKGKGBKKBGKRRGKKRG", "RGBKRGKKKKKGBRGKKBGRKGBKB", "BRKGKGRRKKKGKGBBKGKKBRBKG", "KKGKKKBRBKRBGKBGGKGRRGBKK", "KGKGRKKGBBRKKBGRBRKKGKBGK", "BGBRBKGGKGKRGKKGKKBRKBRKK", "KBGKGBGRKBRKGRKKKBKKGRGKB", "KKKBKBRKGGGKGKBKGBRRGKKRB"],
  B: ["BKRBGRKGBBGGKBRRRGRGBGKBG", "GRRBBGGBKRBKRBGGRGGKGRBKB", "BRKRGBGGBBRKGBRKGGBGBRKGR", "BRGGKRGGRRBKBBGKGBKBGBGRR", "RGBRBBGKRRGKGBBGRRGKKBGBG", "GBRBBGKRKGGRBGBRGKRBKRGBG", "RRGBBRRBBRBKGGGGBBGRGKKGK", "BRGRBBGBKGBKGKGBGRRRKGGRB", "RRGGRRBKGRBBGKBKGKBBGRGGB", "BRRBKGGBGGBRRBRGKGKGBRGKB"],
};
/** 东西和它大致算得上的词。只给电脑玩家猜用，真人怎么想都行，服务器不判对错 */
const L = (name: string, words: string) => ({ name, words: words.split(" ").map(w => WORDS.indexOf(w as never)) });
export const ITEMS = [
  L("石棺", "大的 固体 重的 人类 珍贵 长的 美丽"), L("长颈鹿", "活的 大的 长的 快的 重的"), L("锤子", "工具 金属 重的 固体 武器 力量"), L("帆船", "大的 工具 长的 重的 快的"), L("斧头", "工具 武器 金属 尖的 危险 固体"),
  L("黄金", "金属 珍贵 重的 明亮 固体 美丽"), L("方尖碑", "大的 长的 尖的 固体 重的 知识"), L("河马", "活的 大的 重的 危险 圆的 力量"), L("镰刀", "工具 武器 金属 尖的 危险"), L("圣甲虫", "活的 圆的 会飞 美丽 珍贵"),
  L("猫", "活的 快的 美丽 温暖 尖的"), L("棕榈树", "活的 大的 植物 长的"), L("金字塔", "大的 固体 重的 尖的 知识 力量"), L("葡萄", "食物 植物 圆的 活的 液体"), L("椅子", "工具 固体 美丽"),
  L("戒指", "圆的 金属 珍贵 美丽 明亮 衣物"), L("蛇", "活的 长的 危险 快的"), L("蝴蝶", "活的 会飞 美丽 快的"), L("头骨", "人类 固体 危险 圆的"), L("盾牌", "防御 武器 固体 重的 圆的"),
  L("水罐", "液体 圆的 工具 固体"), L("弓箭", "武器 危险 尖的 快的 长的 工具"), L("篝火", "温暖 明亮 危险"), L("面包", "食物 温暖 圆的"), L("凉鞋", "衣物 工具"),
  L("大象", "活的 大的 重的 力量 长的"), L("狮子", "活的 危险 大的 力量 快的 尖的"), L("狗", "活的 快的 温暖 防御"), L("公牛", "活的 大的 重的 力量 危险 食物 尖的"), L("骆驼", "活的 大的 重的 长的"), L("鳄鱼", "活的 危险 长的 尖的 大的 力量"),
  L("鹦鹉", "活的 会飞 美丽 尖的"), L("鱼", "活的 食物 快的"), L("乌龟", "活的 防御 圆的 固体"), L("蜜蜂", "活的 会飞 危险 尖的 快的"), L("绵羊", "活的 温暖 食物 衣物"), L("马", "活的 快的 大的 力量 重的"),
  L("猪", "活的 食物 重的 圆的"), L("兔子", "活的 快的 食物 温暖"), L("老鼠", "活的 快的"), L("熊猫", "活的 大的 珍贵 圆的 重的"), L("鸵鸟", "活的 快的 大的 长的"), L("苹果", "食物 圆的 植物"),
  L("西瓜", "食物 圆的 植物 液体 重的"), L("香蕉", "食物 植物 长的"), L("奶酪", "食物 固体 珍贵"), L("烤肉", "食物 温暖 力量"), L("寿司", "食物 美丽"), L("饺子", "食物 温暖"),
  L("椰子", "食物 圆的 植物 液体 固体"), L("豌豆", "食物 圆的 植物"), L("麦子", "植物 食物 尖的 长的"), L("仙人掌", "植物 尖的 危险 活的 防御"), L("花", "植物 美丽 活的"), L("原木", "植物 固体 重的 圆的 长的"),
  L("竹子", "植物 长的 活的 固体"), L("铲子", "工具 金属 尖的 固体 长的"), L("钥匙", "工具 金属 防御 珍贵"), L("针线", "工具 金属 尖的 衣物 长的"), L("梳子", "工具 美丽 尖的"), L("油灯", "工具 明亮 温暖 金属 液体"),
  L("蜡烛", "明亮 温暖 工具"), L("绳子", "工具 长的"), L("鱼钩", "工具 金属 尖的 危险"), L("日晷", "工具 知识 圆的 固体"), L("毛笔", "工具 知识 长的 美丽"), L("羊皮卷", "知识 珍贵 长的"),
  L("油纸伞", "工具 防御 美丽 圆的"), L("扇子", "工具 美丽 圆的"), L("十字镐", "工具 金属 尖的 重的 危险 力量"), L("碗筷", "工具 食物 圆的 长的"), L("短剑", "武器 金属 尖的 危险 防御"), L("长矛", "武器 尖的 长的 危险 金属"),
  L("战车", "武器 快的 大的 圆的 力量 重的"), L("王冠", "珍贵 金属 美丽 明亮 衣物 力量 圆的"), L("珍珠", "珍贵 圆的 美丽 明亮"), L("宝石", "珍贵 美丽 明亮 固体 尖的"), L("钱币", "珍贵 金属 圆的"), L("项链", "珍贵 美丽 衣物 圆的 明亮"),
  L("权杖", "珍贵 长的 金属 力量"), L("木乃伊", "人类 危险 珍贵"), L("法老", "人类 力量 珍贵 知识"), L("武士", "人类 武器 危险 防御 力量"), L("忍者", "人类 快的 危险 武器"), L("眼睛", "人类 圆的 知识 美丽"),
  L("牙齿", "人类 尖的 固体"), L("骨头", "固体 人类 长的"), L("房子", "大的 防御 温暖 固体 重的"), L("神庙", "大的 重的 固体 知识 珍贵"), L("门", "大的 固体 防御 重的"), L("狮身人面像", "大的 重的 固体 人类 知识"),
  L("喷泉", "液体 美丽 大的"), L("手套", "衣物 温暖 防御"), L("衬衫", "衣物 温暖"), L("岩石", "固体 重的 圆的"), L("砖块", "固体 重的 工具"), L("烟花", "明亮 美丽 危险 会飞 快的"),
  L("鼓", "圆的 工具 固体"), L("小号", "金属 长的 工具 明亮"), L("皮球", "圆的 会飞 快的"), L("咖啡", "液体 温暖 食物"), L("布娃娃", "人类 美丽 衣物"),
] as const;

export type Settings = {
  /** 外星人几个，0 是按人数自动 */ aliens: 0 | 1 | 2 | 3;
  /** 4–7 人：收齐 3 件还是 5 件 */ hard: boolean;
  /** 2–3 人：九轮找齐 8 件，还是早期版的十轮找 5 件 */ coop: "eight" | "five";
  /** 正式开始前每个地球人先当面问一个词 */ zero: boolean;
  /** 每一步最多想多久，0 是不限时 */ clock: 0 | 60 | 90 | 150;
  span: "1-5" | "2-4"; reuse: boolean; teachNot: boolean;
  black: "cell" | "once" | "vote"; pay: "start" | "end"; second: "miss" | "always"; lock: boolean; clash: "fail" | "win";
  tie: "notes" | "share"; tidy: "erase" | "edit";
};
export const DEFAULT: Settings = { aliens: 0, hard: false, coop: "eight", zero: true, clock: 90, span: "1-5", reuse: true, teachNot: false, black: "cell", pay: "start", second: "miss", lock: true, clash: "fail", tie: "notes", tidy: "erase" };
type Ask = { key: keyof Settings; ask: string; on: "vs" | "coop" | "all"; options: readonly (readonly [Settings[keyof Settings], string])[] };
/** 各国说明书不一样，或者都没写清的。第一个是本站默认 */
export const UNCLEAR: readonly Ask[] = [
  { key: "span", on: "all", ask: "地球人一次指几件东西", options: [["1-5", "1 到 5 件"], ["2-4", "2 到 4 件（德国版困难局）"]] },
  { key: "reuse", on: "all", ask: "送出去的东西，还能拿来提问吗", options: [[true, "能"], [false, "不能"]] },
  { key: "teachNot", on: "all", ask: "外星人回答提问时能用“不是”吗", options: [[false, "只有要礼物时能用"], [true, "随时能用"]] },
  { key: "tie", on: "all", ask: "地球人最高分一样时", options: [["notes", "比谁的笔记对得多"], ["share", "一起赢"]] },
  { key: "tidy", on: "all", ask: "比笔记前的一分钟能做什么", options: [["erase", "只能划掉"], ["edit", "也能新写"]] },
  { key: "second", on: "coop", ask: "两人局：第一次送对了，还能再送吗", options: [["miss", "不能，送错才能再送"], ["always", "能"]] },
  { key: "lock", on: "coop", ask: "两人局：两次之间外星人能改口吗", options: [[true, "不能"], [false, "能"]] },
  { key: "black", on: "coop", ask: "送了没人要的东西，多扣几次机会", options: [["cell", "每件不同的扣 1 次"], ["once", "一轮最多扣 1 次"], ["vote", "送一次扣 1 次"]] },
  { key: "pay", on: "coop", ask: "每轮的那次机会什么时候扣", options: [["start", "外星人开口前"], ["end", "一轮结束时"]] },
  { key: "clash", on: "coop", ask: "刚好集齐，机会却不够扣", options: [["fail", "算失败"], ["win", "算成功"]] },
];
export function settings(raw: unknown, old: Settings): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, s = { ...old } as Record<string, unknown>;
  const allow: Record<keyof Settings, readonly unknown[]> = { aliens: [0, 1, 2, 3], hard: [true, false], coop: ["eight", "five"], zero: [true, false], clock: [0, 60, 90, 150], span: ["1-5", "2-4"], reuse: [true, false], teachNot: [true, false], black: ["cell", "once", "vote"], pay: ["start", "end"], second: ["miss", "always"], lock: [true, false], clash: ["fail", "win"], tie: ["notes", "share"], tidy: ["erase", "edit"] };
  for (const k of Object.keys(allow)) if (k in r && allow[k as keyof Settings].includes(r[k])) s[k] = r[k];
  return s as unknown as Settings;
}
export const MIN = 2, MAX = 7;
/** 这桌几个外星人 */
export const alienCount = (s: Settings, n: number) => n <= 3 ? 1 : Math.max(n - MAX_HUMANS, Math.min(MAX_ALIENS, n - 1, s.aliens || (n <= 5 ? 2 : 3)));
export const problem = (_: Settings, n: number) => n < MIN ? `还差 ${MIN - n} 个人` : n > MAX ? `最多 ${MAX} 个人` : "";
