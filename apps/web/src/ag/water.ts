import type { AgView } from "../../../../packages/agricola/src/protocol.ts";
import type { CardMeta } from "./words.mjs";

/** 灌溉的文字：磨坊、两张大改良、流水。引擎的中文包里没有，本站按官方规则书写的。 */
type Text = [string, string, string];
const MILL: Record<string, { name: string; space: string; cost: Record<string, number>; extra: string; now: Text; fixed?: Record<string, number> }> = {
  Brine: { name: "盐水磨坊", space: "fishing", cost: { reed: 1, wood: 1 }, extra: "免费挖 1 段水渠", now: ["捕鱼", "＋1 段水渠", "拿走这里所有食物，还可以免费挖 1 段水渠。每轮补 1 食物"] },
  Grain: { name: "谷物磨坊", space: "grain-seeds", cost: { clay: 1, wood: 1 }, extra: "1 谷物", now: ["谷物种子", "播谷物", "拿 1 谷物，接着可以播种谷物"], fixed: { grain: 1 } },
  Common: { name: "公共磨坊", space: "day-laborer", cost: { reed: 1, wood: 1 }, extra: "1 谷物", now: ["打零工", "", "拿走这里所有食物。每轮补 2 食物"] },
  Pug: { name: "黏土磨坊", space: "clay-pit", cost: { clay: 1, wood: 1 }, extra: "1 黏土", now: ["黏土坑", "", "拿走这里所有黏土。每轮补 2 黏土"] },
  Wood: { name: "木材磨坊", space: "forest", cost: { stone: 1, clay: 2 }, extra: "1 野猪", now: ["森林", "＋1 野猪", "拿走这里所有木材，再拿 1 野猪。每轮补 3 木材，一个人玩时补 2 木材"] },
  Fiber: { name: "纤维磨坊", space: "reed-bank", cost: { reed: 1, clay: 1 }, extra: "1 芦苇", now: ["芦苇岸", "", "拿走这里所有木材和芦苇。每轮补 1 木材和 1 芦苇"] },
  Furrow: { name: "犁沟磨坊", space: "farmland", cost: { food: 2, wood: 1 }, extra: "1 蔬菜", now: ["农田", "犁 1 或 2 块", "免费犁 1 块田，或者付 2 食物犁 2 块田"] },
  Orchard: { name: "果园磨坊", space: "water-fruit", cost: { reed: 1, wood: 1 }, extra: "1 水果", now: ["利用水果", "种树 酿酒", "每 1 水果种 1 棵果树，或者酿 1 瓶苹果酒。酿酒要有炉灶"] },
  Cider: { name: "苹果酒磨坊", space: "water-seeds", cost: { reed: 1, wood: 1 }, extra: "1 苹果酒", now: ["水果种子", "", "拿 1 水果和 1 苹果酒"], fixed: { fruit: 1, cider: 1 } },
  Drainage: { name: "排水磨坊", space: "water-irrigation", cost: { reed: 1, wood: 2 }, extra: "免费挖 1 段水渠", now: ["灌溉", "挖 1 到 4 段", "挖 1 到 4 段水渠，每段 1 木材。再从黏土、石料、芦苇里拿 1 份"] },
};
const short = (id: string) => id.replace(/^Major_Mill_/, "");
export const millName = (id: string) => MILL[short(id)]?.name ?? "磨坊";
const BARE: Record<string, Text> = {
  "meeting-place": ["集会所", "先手", "拿到起始玩家标记，从下一轮起你先走。再拿走这里所有食物，每轮补 1 食物"],
  "major-improvement": ["主要改良", "建改良", "建 1 个主要改良"],
  "wish-children": ["想要孩子", "添人", "家里有空房才能用。添 1 口人"],
  "house-redevelopment": ["翻修房屋", "翻修 改良", "把整座房子翻修一级，之后可以建 1 个主要改良"],
  "improvement-6": ["改良", "改良", "第 5 轮起可以建 1 个主要改良"],
};
type Look = Pick<AgView, "bare" | "water"> | null | undefined;
/** 这个格子上建了谁的磨坊。 */
export const millOn = (v: Look, space: string) => v?.water?.mills.find(m => m.owner && MILL[short(m.id)]?.space === space);
/** 不发手牌、建了磨坊时，格子上的字换成什么。 */
export const dressed = (v: Look, id: string): Text | undefined => { const mill = millOn(v, id); return mill ? MILL[short(mill.id)].now : v?.bare ? BARE[id] : undefined; };
export const dressedGoods = (v: Look, id: string) => { const mill = millOn(v, id); return mill && MILL[short(mill.id)].fixed; };

export const WATER_CARDS: Record<string, CardMeta> = Object.fromEntries([
  { id: "Major_Water_FoodPress", name: "Food Press", deck: "major", number: 201, type: "major" as const, cost: { wood: 2, stone: 2 }, vp: 2 }, { id: "Major_Water_FermentationVat", name: "Fermentation Vat", deck: "major", number: 202, type: "major" as const, cost: { wood: 3, stone: 1 }, vp: 3 },
  ...Object.entries(MILL).map(([k, m], i) => ({ id: "Major_Mill_" + k, name: k + " Mill", deck: "major", number: 211 + i, type: "major" as const, cost: m.cost })),
].map(c => [c.id, c]));
const face = (id: string, name: string, text: string) => ({ [`cards.${id}.name`]: name, [`cardFaces.${id}.name`]: name, [`cardFaces.${id}.description`]: text });
export const WATER_TEXT: Record<string, string> = {
  "resources.fruit": "水果", "resources.cider": "苹果酒", "ui.interactionSkip": "跳过",
  "log.water.canal": "{player} 挖了 {count} 段水渠", "log.water.plant": "{player} 种了 {count} 棵果树", "log.water.cider": "{player} 酿了 {count} 瓶苹果酒", "log.water.cut": "{player} 砍倒果树，得 {count} 木材", "log.water.drink": "{player} 喝了 1 瓶苹果酒，挤进{place}",
  ...face("Major_Water_FoodPress", "食品榨机", "[随时]\n<FRUIT> <ARROW> <CIDER>      <VEGETABLE> <ARROW> <CIDER>\n[收获]\n<FRUIT> <ARROW-1X> <FOOD><CIDER>"),
  ...face("Major_Water_FermentationVat", "发酵桶", "[随时]\n2<FRUIT> <ARROW> 3<CIDER>      3<GRAIN> <ARROW> 4<CIDER>\n[收获]\n<GRAIN> <ARROW-1X> <FOOD><CIDER>"),
  ...Object.assign({}, ...Object.entries(MILL).map(([k, m]) => face("Major_Mill_" + k, m.name, `放在自家挨着水的空地上。从此「${m.now[0]}」对所有人变成：${m.now[2]}。\n\n建好时，以及别人每次去「${m.now[0]}」时，磨坊上放好奖励，收获时拿走。上面还有东西就不再放。\n挨 1 条水：1 食物\n挨 2 条水：再加 1 食物，终局 1 分\n挨 3 条水：再加 ${m.extra}，终局 1 分\n挨 4 条水：再加 1 食物，终局 2 分`))),
};
