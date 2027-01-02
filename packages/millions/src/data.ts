/** 百万美金两版的人数配置、目标牌和开关。来源见 docs/bw/资料包。两版数值互不通用。 */
export type Role = "brute" | "driver" | "crook" | "snitch" | "mastermind" | "acrobat" | "mentalist" | "tech" | "brain";
export type Edition = "old" | "new";
export const ROLES: Record<Role, { name: string; old?: string; new?: string }> = {
  tech: { name: "技师", new: "点掉一种身份。只剩他一个就罚 5M" },
  acrobat: { name: "杂技师", new: "先从赃款里拿 5M" },
  brute: { name: "打手", old: "拿一张威吓卡。出局也能拿回入场金", new: "先从赃款里拿 2M，出局也拿" },
  mentalist: { name: "精神师", new: "从打手、技师、杂技师里挑一个偷 2M" },
  brain: { name: "军师", new: "赃款再加一份目标牌的面值" },
  driver: { name: "司机", old: "每个分到钱的身份付他 1M", new: "在场每个身份，他从赃款里拿 1M" },
  snitch: { name: "告密者", old: "点掉一种身份。只剩他一个就罚 3M" },
  crook: { name: "骗子", old: "从在场的打手那里拿 2M" },
  mastermind: { name: "策划", old: "战利品加 2M" },
};
export type Target = { id: string; name: string; face: number; ante: number; bonus: Partial<Record<Role, number>> };
const t = (id: string, name: string, face: number, ante: number, bonus: Target["bonus"] = {}): Target => ({ id, name, face, ante, bonus });
export const TARGETS: Record<Edition, Target[]> = {
  old: [
    t("first", "第一银行", 8, 1, { brute: 1 }), t("county", "县立银行", 8, 1, { crook: 1 }), t("city", "城市银行", 8, 1, { snitch: 1 }), t("rural", "乡村银行", 8, 1, { driver: 1 }),
    t("national", "国家银行", 9, 1, { crook: 1 }), t("interstate", "州际银行", 9, 1, { brute: 1 }), t("central", "中央银行", 9, 1, { driver: 1 }),
    t("royal", "皇家赌场", 10, 2, { snitch: 1 }), t("vegas", "拉斯维加斯赌场", 10, 2, { brute: 1 }), t("knox", "诺克斯堡", 12, 2),
  ],
  new: [
    t("violin", "斯特拉迪瓦里小提琴", 10, 2, { driver: 3, mentalist: 3 }), t("egg", "俄罗斯钟表彩蛋", 13, 2, { brute: 3, mentalist: 3 }), t("car", "黑色跑车", 13, 2, { driver: 5 }), t("crown", "王冠珠宝", 13, 2, { tech: 5 }),
    t("mint", "美国造币局", 15, 2, { brute: 3, acrobat: 3 }), t("venice", "威尼斯赌场", 15, 2, { tech: 3, acrobat: 3 }),
    t("bullion", "美国金库", 17, 2, { mentalist: 5 }), t("stardust", "星尘赌场", 17, 2, { tech: 3, driver: 3 }), t("standard", "标准银行", 17, 2, { brute: 5 }), t("watch", "玛丽·安托瓦内特怀表", 17, 2, { acrobat: 5 }),
  ],
};
export const ORDER: Record<Edition, Role[]> = { old: ["snitch", "brute", "driver", "crook", "mastermind"], new: ["tech", "acrobat", "brute", "mentalist", "brain", "driver"] };
export const EDITION = {
  old: { label: "2016 旧版", min: 3, max: 8, cash: 5, rounds: 8, goal: 20 },
  new: { label: "2024 新版", min: 3, max: 9, cash: 10, rounds: 5, goal: 50 },
} as const;
export const MIN = 3, MAX = 9, THREATS = 8;
/** 这个人数用哪些身份 */
export function crew(e: Edition, n: number): Role[] {
  const list: Role[] = e === "old"
    ? n === 4 ? ["brute", "driver", "crook"] : n === 5 || n === 6 ? ["brute", "driver", "crook", "snitch"] : ["brute", "driver", "crook", "snitch", "mastermind"]
    : n === 4 ? ["acrobat", "brute", "driver"] : n === 5 ? ["acrobat", "brute", "driver", "mentalist"] : n === 3 || n === 6 ? ["acrobat", "brute", "driver", "mentalist", "tech"] : ["acrobat", "brute", "driver", "mentalist", "tech", "brain"];
  return ORDER[e].filter(r => list.includes(r));
}
/** 每人暗选几个身份 */
export const hands = (n: number) => n === 3 ? 2 : 1;
export type Settings = {
  edition: Edition; /** 谈判几秒，0 是不限时 */ talk: 0 | 60 | 120 | 180;
  /** 旧版说明书印出的玩法：上一轮用过的身份这轮不能用，4 人起 */ fresh: boolean;
  /** 以下是说明书没写清的 */
  cover: "gap" | "full"; threats: "stop" | "reuse"; broke: "part" | "bank"; poorest: "clock" | "random"; near: "self" | "next"; votes: "all" | "stay"; empty: "bank" | "carry"; self: boolean;
};
export const DEFAULT: Settings = { edition: "new", talk: 120, fresh: false, cover: "gap", threats: "stop", broke: "part", poorest: "clock", near: "self", votes: "all", empty: "bank", self: false };
const CHOICES = { edition: ["old", "new"], talk: [0, 60, 120, 180], fresh: [true, false], cover: ["gap", "full"], threats: ["stop", "reuse"], broke: ["part", "bank"], poorest: ["clock", "random"], near: ["self", "next"], votes: ["all", "stay"], empty: ["bank", "carry"], self: [true, false] } as const;
/** 开房时“说明书没写清的”那一栏，按版本显示 */
export const UNCLEAR: { key: keyof Settings; on: Edition[]; ask: string; options: [unknown, string][] }[] = [
  { key: "cover", on: ["old"], ask: "入场金只差一部分", options: [["gap", "公款补差额"], ["full", "公款全付"]] },
  { key: "threats", on: ["old"], ask: "威吓卡发完了", options: [["stop", "不再发"], ["reuse", "用过的再发"]] },
  { key: "broke", on: ["new"], ask: "付不起 2M 入场费", options: [["part", "有多少付多少"], ["bank", "银行补足"]] },
  { key: "poorest", on: ["new"], ask: "几个人同样最穷，谁当领队", options: [["clock", "顺时针最近的"], ["random", "随机"]] },
  { key: "near", on: ["new"], ask: "最后同分，从谁开始数", options: [["self", "领队自己"], ["next", "领队下一位"]] },
  { key: "votes", on: ["new"], ask: "退出的人能不能投票", options: [["all", "能"], ["stay", "不能"]] },
  { key: "empty", on: ["new"], ask: "没人留下时的赃款", options: [["bank", "归银行"], ["carry", "留到下一轮"]] },
  { key: "self", on: ["old", "new"], ask: "告密者、技师能不能点自己的身份", options: [[false, "不能"], [true, "能"]] },
];
export function settings(raw: Partial<Settings> | undefined, old: Settings = DEFAULT): Settings {
  const s = { ...DEFAULT, ...old, ...raw } as Settings, out = {} as Record<string, unknown>;
  for (const k of Object.keys(CHOICES) as (keyof Settings)[]) { if (!(CHOICES[k] as readonly unknown[]).includes(s[k])) throw Error("玩法选项无效"); out[k] = s[k]; }
  return out as Settings;
}
export function problem(s: Settings, n: number): string {
  const e = EDITION[s.edition];
  if (n < e.min) return `还差 ${e.min - n} 个人，能加电脑`;
  if (n > e.max) return `${e.label}最多 ${e.max} 个人`;
  return "";
}
