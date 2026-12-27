/** 化妆舞会 2021 版的面具、官方配置和选牌限制。来源见 docs/mq/资料包/roles.csv、setups.json。 */
export type Role = "trickster" | "empress" | "judge" | "guru" | "beggar" | "patron" | "cheater" | "king" | "fool" | "widow" | "spy" | "puppeteer" | "princess" | "sorceress" | "peasant" | "thief" | "gamer";
export type Card = { name: string; copies: number; /** 至少几个人才能放进自选 */ min: number; /** 从银行拿钱的 */ star: boolean; text: string };
export const CARDS: Record<Role, Card> = {
  judge: { name: "法官", copies: 1, min: 4, star: false, text: "拿走法院里所有的钱" },
  empress: { name: "女皇", copies: 1, min: 4, star: true, text: "从银行拿 3 枚" },
  king: { name: "国王", copies: 1, min: 4, star: true, text: "从银行拿 2 枚" },
  widow: { name: "寡妇", copies: 1, min: 4, star: true, text: "不到 10 枚就补到 10 枚" },
  trickster: { name: "魔术师", copies: 1, min: 4, star: false, text: "从别人里最有钱的那位拿 2 枚" },
  thief: { name: "小偷", copies: 1, min: 4, star: false, text: "左右两边各拿 1 枚" },
  cheater: { name: "骗徒", copies: 1, min: 4, star: false, text: "有 10 枚或更多就直接赢" },
  sorceress: { name: "女巫", copies: 1, min: 4, star: false, text: "可以和一个人对换全部的钱" },
  beggar: { name: "乞丐", copies: 1, min: 4, star: false, text: "从左邻开始问一圈，比他有钱的给他 1 枚" },
  fool: { name: "弄臣", copies: 1, min: 4, star: true, text: "拿 1 枚，再把另外两人的面具换一下，或假装换" },
  spy: { name: "间谍", copies: 1, min: 6, star: false, text: "看自己和另一人的面具，再决定换不换" },
  patron: { name: "资助者", copies: 1, min: 6, star: true, text: "从银行拿 3 枚，左右邻居各拿 1 枚" },
  princess: { name: "公主", copies: 1, min: 6, star: true, text: "拿 2 枚，再选一人，除了他自己，大家都看到他的面具" },
  puppeteer: { name: "操偶师", copies: 1, min: 6, star: false, text: "向两个人各收 1 枚，再让他们换座位，面具和钱留在原位" },
  guru: { name: "宗师", copies: 1, min: 8, star: false, text: "让一个人猜自己是谁，猜错付 4 枚" },
  peasant: { name: "农民", copies: 2, min: 8, star: true, text: "拿 1 枚。被质疑时两个农民都亮出来，就各拿 2 枚" },
  gamer: { name: "玩家", copies: 1, min: 4, star: true, text: "从银行拿 3 枚，藏 1 到 3 枚让一个人猜。猜中归他，猜错归自己" },
};
export const ROLES = Object.keys(CARDS) as Role[];
export const MIN = 4, MAX = 12, START = 6, GOAL = 13, TOTAL = 200;
type Sets = Record<number, { A: Role[]; B: Role[] }>;
/** 官方 18 套 */
export const SETS: Sets = {
  4: { A: ["cheater","king","empress","thief","judge","trickster"], B: ["beggar","judge","empress","sorceress","fool","widow"] },
  5: { A: ["cheater","king","empress","thief","judge","trickster"], B: ["beggar","judge","empress","sorceress","fool","widow"] },
  6: { A: ["cheater","princess","judge","sorceress","patron","trickster"], B: ["beggar","king","empress","thief","judge","widow"] },
  7: { A: ["empress","fool","sorceress","judge","thief","patron","trickster"], B: ["beggar","cheater","princess","judge","trickster","king","widow"] },
  8: { A: ["cheater","sorceress","judge","spy","king","thief","princess","trickster"], B: ["beggar","judge","puppeteer","peasant","peasant","trickster","princess","widow"] },
  9: { A: ["cheater","empress","sorceress","judge","spy","patron","thief","princess","trickster"], B: ["beggar","peasant","peasant","guru","princess","judge","puppeteer","patron","widow"] },
  10: { A: ["cheater","sorceress","empress","spy","judge","thief","patron","trickster","princess","widow"], B: ["beggar","guru","princess","judge","sorceress","patron","trickster","peasant","peasant","widow"] },
  11: { A: ["empress","princess","fool","puppeteer","judge","sorceress","patron","thief","peasant","peasant","trickster"], B: ["cheater","princess","guru","puppeteer","judge","sorceress","patron","spy","peasant","peasant","trickster"] },
  12: { A: ["beggar","cheater","peasant","peasant","fool","princess","guru","sorceress","judge","trickster","patron","widow"], B: ["cheater","empress","princess","guru","puppeteer","judge","sorceress","patron","spy","peasant","peasant","trickster"] },
}
export type Settings = { set: "A" | "B" | "custom"; custom: Role[]; /** 限不限时 */ limit: boolean; /** 公开记录写不写亮过的面具 */ note: boolean };
export const DEFAULT: Settings = { set: "A", custom: ["judge", "empress", "king", "widow", "thief", "cheater"], limit: true, note: false };
export function settings(raw: Partial<Settings> | undefined, old: Settings = DEFAULT): Settings {
  const s = { ...old, ...raw };
  const custom = Array.isArray(s.custom) ? ROLES.filter(r => (s.custom as unknown[]).includes(r)) : null;
  if (!["A", "B", "custom"].includes(s.set) || !custom || typeof s.limit !== "boolean" || typeof s.note !== "boolean") throw Error("玩法选项无效");
  return { set: s.set, custom, limit: s.limit, note: s.note };
}
/** 这一局有哪些面具，一张一项 */
export function deck(s: Settings, n: number): Role[] {
  if (s.set !== "custom") return [...(SETS[n]?.[s.set] ?? [])];
  return s.custom.flatMap(r => Array<Role>(CARDS[r].copies).fill(r));
}
/** 开不了局的原因，能开就是空字符串 */
export function problem(s: Settings, n: number): string {
  if (n < MIN) return `还差 ${MIN - n} 个人，能加电脑`;
  if (n > MAX) return `最多 ${MAX} 个人`;
  if (s.set !== "custom") return "";
  const d = deck(s, n), low = Math.max(6, n), high = n < 6 ? 6 : n + 2;
  if (!d.includes("judge")) return "自选一定要有法官";
  const early = s.custom.find(r => CARDS[r].min > n);
  if (early) return `${CARDS[early].name}要 ${CARDS[early].min} 个人以上才能用`;
  if (d.length < low) return `还差 ${low - d.length} 张面具`;
  if (d.length > high) return `多了 ${d.length - high} 张面具`;
  const stars = d.filter(r => CARDS[r].star).length, need = Math.ceil(d.length / 3);
  return stars < need ? `带星的面具至少要 ${need} 张，现在 ${stars} 张` : "";
}
