/** 效果和员工的中文说明。数值都来自 cards.ts / boards.ts，这里只负责说人话。 */
import type { Fx } from "./cards.ts";
import { ITEM_NAME, ITEMS, staff } from "./engine.ts";

const off = (n: number) => n >= 99 ? "免费" : n ? `便宜 ${n} 克朗` : "照价";
/** 完整的一句话。 */
export function fxText(f: Fx): string {
  const [k, a, b, c, d] = f.split(":"), n = Number(a);
  switch (k) {
    case "m": return `得 ${n} 克朗`;
    case "e": return `皇帝前进 ${n} 格`;
    case "v": return n < 0 ? `扣 ${-n} 分` : `得 ${n} 分`;
    case "draw": return `抽 ${n} 张员工牌`;
    case "item": return "得 " + [...a.matchAll(/([SCWKH])(\d)/g)].map(m => `${m[2]} 份${ITEM_NAME[m[1] as "S"]}`).join("、");
    case "any": return `任选 ${n} 份餐饮`;
    case "one": return `${[...a].map(x => ITEM_NAME[x as "S"]).join("或")} 1 份`;
    case "room": { const max = Number(c ?? 4); return `${off(Number(b))}准备 ${n} 间房${max < 4 ? `（只限 1–${max} 楼）` : ""}${d === "occ" ? "，直接住满" : ""}`; }
    case "occ": { const max = Number(b ?? 4); return `把 ${n} 间空房变成住客房${max < 4 ? `（只限 1–${max} 楼）` : ""}`; }
    case "hire": return `${off(Number(b))}雇 ${n} 名员工`;
    case "draw3": return `抽 3 名员工，${off(Number(a))}雇 1 名`;
    case "guest": return `免费接 ${n} 位客人`;
    case "guestfill": return "免费接 1 位客人，点单直接上齐";
    case "dance": return `送 ${n} 名舞者去舞厅，${Number(b) ? `每名少付 ${b} 瓶香槟` : "照付香槟"}`;
    case "act": return "免费用一次骰子行动，不拿走骰子";
    case "fill": return `${n} 位客人的点单直接上齐`;
    case "perStaff": return `每名已雇员工得 ${n} 分`;
    case "perDancer": return `每名舞者得 ${n} 分`;
    case "perGoal": return `每个已完成的公共目标得 ${n} 分`;
  }
  return f;
}
export const fxLine = (list: Fx[]) => list.map(fxText).join("；") || "没有奖励，只得分";

export type Chip = { icon: "S" | "C" | "W" | "K" | "H" | "any" | "coin" | "emperor" | "vp" | "card" | "hire" | "room" | "occ" | "guest" | "dance" | "die" | "fill"; n: string };
/** 卡面上的小图标。 */
export function fxChips(list: Fx[]): Chip[] {
  return list.flatMap((f): Chip[] => {
    const [k, a, b, c, d] = f.split(":"), cut = (x: number) => x >= 99 ? "免" : x ? "−" + x : "";
    switch (k) {
      case "m": return [{ icon: "coin", n: "+" + a }];
      case "e": return [{ icon: "emperor", n: "+" + a }];
      case "v": return [{ icon: "vp", n: "+" + a }];
      case "draw": return [{ icon: "card", n: "+" + a }];
      case "item": return [...a.matchAll(/([SCWKH])(\d)/g)].map(m => ({ icon: m[1] as "S", n: "+" + m[2] }));
      case "any": return [{ icon: "any", n: "+" + a }];
      case "one": return [{ icon: a[0] as "S", n: "/" }, { icon: a[1] as "S", n: "" }];
      case "room": return [{ icon: d === "occ" ? "occ" : "room", n: (Number(a) > 1 ? a + "间" : "") + cut(Number(b)) + (Number(c ?? 4) < 4 ? "≤" + c + "楼" : "") }];
      case "occ": return [{ icon: "occ", n: (Number(a) > 1 ? "×" + a : "") + (Number(b ?? 4) < 4 ? "≤" + b + "楼" : "") }];
      case "hire": return [{ icon: "hire", n: (Number(a) > 1 ? a + "人" : "") + cut(Number(b)) }];
      case "draw3": return [{ icon: "card", n: "3选1" }, { icon: "hire", n: cut(Number(a)) }];
      case "guest": return [{ icon: "guest", n: "+" + a }];
      case "dance": return [{ icon: "dance", n: (Number(a) > 1 ? "×" + a : "") + cut(Number(b)) }];
      case "act": return [{ icon: "die", n: "再用" }];
      case "fill": return [{ icon: "fill", n: a }];
    }
    return [];
  });
}

const STAFF_TEXT: Record<number, string> = {
  1: "得 1 份苹果馅饼", 2: "得 1 份蛋糕", 3: "得 1 份红酒", 4: "得 1 份咖啡",
  5: "每送走 1 位红色客人，得 2 克朗", 6: "每送走 1 位蓝色客人，皇帝前进 1 格", 7: "每送走 1 位黄色客人，得 1 克朗", 8: "每送走 1 位绿色客人，得 2 分",
  9: "准备蓝色房间不花钱", 10: "准备红色房间不花钱", 11: "准备黄色房间不花钱",
  12: "拿 3 点或 4 点骰子时，得 2 分", 13: "拿 1 点或 2 点骰子时，多拿 1 份", 14: "拿 1 点或 2 点骰子时，可再照价准备 1 间房",
  15: "拿 4 点骰子时，克朗和皇帝两样都拿满", 16: "拿 4 点骰子时，得 4 分", 17: "拿 6 点骰子时不用多付克朗，而且强度加 1", 18: "拿 5 点骰子雇人时，再便宜 2 克朗",
  19: "拿 3 点骰子时，得 5 分", 20: "拿 5 点骰子时，皇帝前进 2 格", 22: "拿 3 点骰子时，可照价雇 1 名员工", 23: "每住进 1 间房，得 1 克朗",
  24: "从厨房端餐不花钱，也不限份数", 25: "接客不花钱", 26: "皇帝要罚你时，付 1 克朗就能免掉",
  27: "每间住客的红色房间得 3 分", 28: "每间住客的蓝色房间得 3 分", 29: "照抄对手的 1 名终局员工来算分，自动挑最划算的", 30: "每间住客的黄色房间得 3 分",
  31: "每间住客的房间得 1 分", 32: "每名已雇员工得 2 分", 33: "每送走 1 位点了 4 份的客人，得 4 分", 34: "每间准备好或住客的房间得 1 分", 37: "每组住满的房间得 2 分",
  40: "每个完成的公共目标得 5 分", 41: "皇帝轨道每格得 2 分", 42: "每次拿到皇帝奖励时，再得 5 分", 46: "每层住满得 5 分", 47: "每列住满得 5 分", 48: "每凑齐红、蓝、黄住客房各 1 间，得 4 分",
  119: "拿 3 点骰子时，得 1 克朗，并可照付香槟送 1 名舞者", 121: "拿 1 点骰子时，得 1 分和 1 瓶香槟", 122: "交 1 瓶香槟，得 5 分", 123: "付 2 克朗，得 3 分和 1 瓶香槟",
  124: "拿 4 点骰子时，得 1 克朗和 1 瓶香槟", 125: "拿 5 点骰子时，可少付 1 瓶香槟送 1 名舞者", 126: "每名舞者得 2 分", 128: "交 1 份餐饮，少付 1 瓶香槟送 1 名舞者", 129: "得 1 瓶香槟",
  130: "每送 1 名舞者，得 1 克朗并抽 1 张员工牌", 131: "拿 2 点骰子时，得 1 瓶香槟并抽 1 张员工牌", 132: "每完成 1 个公共目标，得 2 瓶香槟", 133: "雇员工时，可少付 1 瓶香槟送 1 名舞者",
  166: "一次行动皇帝前进 3 格以上时：免费准备 2 间房并直接住满", 167: "送走点 3 份以上的蓝色客人时：得 3 份馅饼和 3 份蛋糕", 168: "送走点 3 份以上的红色客人时：得 3 份红酒和 3 份咖啡",
  169: "送走点 3 份以上的黄色客人时：得 6 克朗", 170: "交 1 份咖啡，免费接 1 位客人并得 3 分", 171: "交 1 份蛋糕，便宜 2 克朗准备 1 间房", 172: "一次行动拿到 3 份以上饮品时：皇帝前进 5 格",
  173: "交 2 份苹果馅饼，得 2 分和 2 克朗", 174: "一次行动拿到 3 份以上甜点时：免费接 1 位客人，点单直接上齐", 175: "交 2 份餐饮，换 2 份别的餐饮并得 2 分", 176: "交 2 份红酒，得 2 分，皇帝前进 2 格",
  177: "皇帝退 2 格，便宜 3 克朗雇 1 名员工", 178: "住满一组 3 间以上的房间时：免费雇 2 名员工", 179: "完成公共目标时：2 位客人的点单直接上齐",
};
export const WHEN: Record<string, string> = { round: "每轮一次", perm: "一直有效", now: "雇下时", end: "终局", bell: "整局一次" };
export function staffText(id: number) { const c = staff(id); return STAFF_TEXT[id] ?? fxLine(c.fx ?? []); }
export const itemsText = (i: Partial<Record<"S" | "C" | "W" | "K" | "H", number>>) => ITEMS.filter(k => i[k]).map(k => `${ITEM_NAME[k]}×${i[k]}`).join(" ");
