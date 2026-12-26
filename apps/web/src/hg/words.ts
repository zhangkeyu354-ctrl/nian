import { FRUIT_NAME, FRUITS, type Mode } from "../../../../packages/halli-galli/src/data.ts";
import type { Verdict } from "../../../../packages/halli-galli/src/judge.ts";

export const COLOR = ["红色", "橙色", "黄色", "绿色", "青色", "蓝色", "紫色", "粉色"] as const;
export const HUE = { red: "红色", yellow: "黄色", green: "绿色" } as const;
export const PLAYS = { guitar: "吉他", saxophone: "萨克斯", drums: "鼓" } as const;
export const ANIMAL = { elephant: "大象", monkey: "猴子", pig: "猪" } as const;
const SHARE = { fruit: "水果", hue: "颜色", instrument: "乐器" } as const;

export const MODE_TEXT: Record<Mode, { rule: string; /** 牌桌顶上那一行，要短 */ hint: string; when: string; ending: string }> = {
  classic: { rule: "同一种水果正好 5 个，就抢铃", hint: "正好 5 个就抢", when: "桌上每堆只看最上面那张。哪种水果加起来正好 5 个，马上按铃。4 个、6 个都不行，不同水果不能加在一起。", ending: "只剩两个人时，再按一次铃就结束，牌多的赢" },
  junior: { rule: "两张同色的笑脸，就抢铃", hint: "两张同色笑脸就抢", when: "看到两张颜色一样的笑脸小丑，马上按铃。哭脸不算，但也不碍事。", ending: "有人出局后，下一次有人按对就结束，牌多的赢" },
  extreme: { rule: "一样的牌、猪、动物爱吃的，就抢铃", hint: "一样、猪、爱吃的", when: "三种情况能按：猪来了；两张牌的水果完全一样；大象或猴子遇到爱吃的。大象讨厌草莓，猴子讨厌青柠，讨厌的在桌上时，什么都不能按。", ending: "只剩两个人时，再按一次铃就结束，牌多的赢" },
  party: { rule: "两张牌有两样相同，就抢铃", hint: "两样相同就抢", when: "每张牌有水果、颜色、乐器三样。任意两张牌有两样或三样相同，马上按铃。唱歌的李子一出来也按。", ending: "只剩两个人时，再按一次铃就结束，牌多的赢" },
};
/** 为什么对、为什么错。按完以后才说 */
export function reason(mode: Mode, { ok, why, seats }: Verdict): string {
  switch (why.code) {
    case "five": return `${FRUIT_NAME[why.fruit]}正好 5 个`;
    case "counts": { const list = FRUITS.filter(f => why.counts[f]).map(f => `${FRUIT_NAME[f]}\u00a0${why.counts[f]}`); return list.length ? list.join("，") : "桌上还没有牌"; }
    case "smiles": return `${seats.length} 张${COLOR[why.color]}笑脸`;
    case "pig": return "猪来了";
    case "same": return `${seats.length} 张牌的水果完全一样`;
    case "singer": return "李子唱歌了";
    case "likes": return why.animal === "elephant" ? "大象有水果吃，桌上没有草莓" : "猴子有水果吃，桌上没有青柠";
    case "hates": return why.animal === "elephant" ? "有大象又有草莓，不能按" : "有猴子又有青柠，不能按";
    case "match": return why.share.map(k => SHARE[k]).join("、") + (why.share.length > 2 ? "全都相同" : "都相同");
    case "none": return ok ? "" : mode === "junior" ? "没有两张同色的笑脸" : mode === "extreme" ? "没有猪，没有一样的牌，也没有动物爱吃的" : "没有哪两张牌有两样相同";
  }
}
export const seconds = (ms: number) => (ms / 1000).toFixed(2) + " 秒";
export const short = (name: string) => name.replace(/^电脑·/, "");
