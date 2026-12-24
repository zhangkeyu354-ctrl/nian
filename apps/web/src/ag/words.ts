import textUrl from "../../../../packages/agricola/data/text.zh.json?url";
import { registerText, say, type CardMeta } from "./words.mjs";
import type { AgView } from "../../../../packages/agricola/src/protocol.ts";
import { dressed, dressedGoods, WATER_CARDS, WATER_TEXT } from "./water.ts";
export { cardName, effect, Goods, logParts, moorEffect, optionContent, Rich, say, type CardMeta } from "./words.mjs";

let cards: Record<string, CardMeta> = {}, loading: Promise<void> | null = null;
/** 一千多张牌的中文有点大，进房间才取；失败了下次再试。 */
export function loadWords() {
  return loading ??= fetch(textUrl).then(r => { if (!r.ok) throw Error("卡牌文字没取到"); return r.json(); }).then((t: { messages: Record<string, string>; cards: Record<string, CardMeta> }) => { cards = Object.assign(t.cards, WATER_CARDS); Object.assign(t.messages, WATER_TEXT);
    // 行动格的名字全站用同一套
    for (const [id, [name]] of Object.entries(SPACE)) t.messages[`actions.${id}.name`] = name; Object.assign(t.messages, PLAIN); registerText(t.messages, t.cards); }).catch(e => { loading = null; throw e; });
}
/** 语言包里像程序术语的词，换成桌上会说的话。整句的改写在 Plain.tsx。 */
const PLAIN: Record<string, string> = {
  "ui.actionPreviewOptional": "可以", "ui.actionPreviewSequence": "", "ui.actionPreviewXor": "选一样", "ui.actionPreviewOr": "选几样都行", "ui.actionPreviewParallel": "", "ui.chooseQuantity": "数量随你", "ui.perUnit": "每段", "ui.improvementKinds.major": "主要改良", "ui.improvementKinds.minor": "小改良", "ui.ruleSelectCards": "选{types}", "ui.ruleConfirmLayoutCost": "围好以后会算出实际价钱",
  "actions.plow.name": "犁田", "actions.pay.name": "付", "actions.gain.name": "拿", "actions.exchange.name": "换东西", "actions.place-farmer.name": "派一个人", "actions.activate-extra-turn.name": "马上多走一步", "actions.construct.name": "盖房间", "actions.family-growth.name": "家里添人", "actions.renovate-house.name": "翻修房子", "actions.breed.name": "牲口生崽", "actions.reorganize.name": "重新安置牲口",
  "actions.special-effect.pop-card-stack-top.name": "从牌上拿东西", "actions.special-effect.move-resource-between-spaces.name": "把行动格上的东西挪走", "actions.special-effect.add-resource-to-space.name": "往行动格上放东西", "actions.special-effect.promote-first-newborn.name": "新生的孩子马上能干活", "actions.pop-card-stack.name": "从牌上拿掉一个", "actions.push-to-card-stack.name": "放到牌上", "actions.selection.name": "在农场上选格子", "actions.reap.name": "收一次田",
  "ui.interactionSelectReplacement": "要不要换一种做法", "ui.interactionFurnisherCount": "要打几张改良", "ui.rulePaymentBudget": "最多付", "ui.ruleRecordedQuantity": "牌上记的数", "ui.ruleReserveForScoring": "留着算分", "actions.store-on-card.name": "放到牌上", "ui.ruleExchangeMaximum": "能换多少换多少，最多{maximum}次", "ui.ruleChooseUpTo": "最多换{maximum}次", "ui.ruleTakeFieldCrop": "从一块田里拿走",
};
export const wordsReady = () => !!Object.keys(cards).length;
export const allCards = () => Object.values(cards);
export const metaOf = (id: string): CardMeta | undefined => cards[id];
/** 没有这一条就返回空，不把内部名字露给玩家。 */
export const maybe = (key: string, params?: Record<string, string | number>) => { const t = say(key, params); return t === key ? "" : t; };
export const spaceName = (id: string) => SPACE[id]?.[0] ?? (maybe(`actions.${id}.name`) || (isCard(id) ? say(`cards.${cardIdIn(id)}.name`) : "行动格"));
type Look = Pick<AgView, "bare" | "water">;
export const spaceBrief = (id: string, v?: Look) => (dressed(v, id) ?? SPACE[id])?.[1] ?? "";
export const spaceText = (id: string, v?: Look) => (dressed(v, id) ?? SPACE[id])?.[2] ?? maybe(`actions.${id}.description`);
const CARD = /(?:(?:[A-EM]|C(?:WM|FL|E|G|I|NL|PI|WA|Z))\d{3}_[A-Za-z0-9]+|Major_[A-Za-z0-9_]+?\d?)(?=$|[^A-Za-z0-9_])/;
/** 一段内部文字里提到的那张牌。 */
export const cardIdIn = (text: string) => { const id = CARD.exec(text)?.[0]; return id && cards[id] ? id : undefined; };
const isCard = (text: string) => !!cardIdIn(text);

/** 行动格：名字、格子上的短说明、点开后的完整说明。 */
const SPACE: Record<string, [string, string, string]> = {
  "farm-expansion": ["扩建农场", "建房 畜栏", "建任意间房，也可以建畜栏。木屋每间 5 木材 2 芦苇，砖屋换成黏土，石屋换成石料。畜栏每个 2 木材"],
  "team-market": ["集市", "和队友换", "和队友换东西：送过去、拿过来都行，搬多少都行。动到的每种货物付 1 个给公家"],
  "meeting-place": ["集会所", "先手", "拿到起始玩家标记，从下一轮起你先走。还可以打出 1 张小改良"],
  "grain-seeds": ["谷物种子", "", "拿 1 谷物"], "vegetable-seeds": ["蔬菜种子", "", "拿 1 蔬菜"], "farmland": ["农田", "犁田", "犁 1 块田。新田要挨着旧田"],
  "lessons": ["课堂", "打职业", "打出 1 张职业。第一张免费，之后每张 1 食物"], "lessons-3": ["课堂", "打职业", "付 2 食物，打出 1 张职业"], "lessons-4": ["课堂", "打职业", "打出 1 张职业，付 2 食物；你的前两张职业各付 1 食物"],
  "lessons-56-2f": ["课堂", "打职业", "付 2 食物，打出 1 张职业"], "lessons-56-variable": ["课堂", "打职业", "打出 1 张职业，付 2 食物；你的前两张职业各付 1 食物"],
  "day-laborer": ["打零工", "", "拿 2 食物"], "forest": ["森林", "", "拿走这里所有木材。每轮补 3 木材"], "clay-pit": ["黏土坑", "", "拿走这里所有黏土。每轮补 1 黏土"], "reed-bank": ["芦苇岸", "", "拿走这里所有芦苇。每轮补 1 芦苇"], "fishing": ["捕鱼", "", "拿走这里所有食物。每轮补 1 食物"],
  "copse": ["小树林", "", "拿走这里所有木材。每轮补 1 木材"], "grove": ["树林", "", "拿走这里所有木材。每轮补 2 木材"], "hollow": ["洼地", "", "拿走这里所有黏土。每轮补 1 黏土"], "hollow-4": ["洼地", "", "拿走这里所有黏土。每轮补 2 黏土"],
  "resource-market": ["资源市场", "", "拿 1 食物，再从芦苇和石料里选 1 份"], "resource-market-4": ["资源市场", "", "拿 1 芦苇、1 石料和 1 食物"], "traveling-players": ["流浪艺人", "", "拿走这里所有食物。每轮补 1 食物"], "traveling-players-56": ["流浪艺人", "", "拿走这里所有食物。每轮补 1 食物"],
  "grain-utilization": ["利用谷物", "播种 烤面包", "播种，也可以再烤面包"], "fencing": ["围栏", "围牧场", "建围栏，每段 1 木材"], "sheep-market": ["羊市", "", "拿走这里所有羊。每轮补 1 只"], "pig-market": ["猪市", "", "拿走这里所有野猪。每轮补 1 只"], "cattle-market": ["牛市", "", "拿走这里所有牛。每轮补 1 头"],
  "major-improvement": ["主要改良", "大小改良", "建 1 个主要改良，或者打出 1 张小改良"], "western-quarry": ["西采石场", "", "拿走这里所有石料。每轮补 1 石料"], "eastern-quarry": ["东采石场", "", "拿走这里所有石料。每轮补 1 石料"],
  "wish-children": ["想要孩子", "添人", "家里有空房才能用。添 1 口人，还可以打出 1 张小改良"], "urgent-wish-children": ["急着要孩子", "添人", "没有空房也能添 1 口人"], "house-redevelopment": ["翻修房屋", "翻修 改良", "把整座房子翻修一级，之后可以建 1 个主要改良或打出 1 张小改良"],
  "cultivation": ["耕作", "犁田 播种", "犁 1 块田，也可以播种"], "farm-redevelopment": ["翻修农场", "翻修 围栏", "把整座房子翻修一级，之后可以建围栏"],
  "moor-infirmary": ["医务室", "人数不限", "拿 1 食物。来几个人都行。生病的人只能派到这里"], "moor-resource-market-12": ["资源市场", "", "拿 1 食物和 1 石料"],
  "season-spring-animal-and-fruit": ["动物与果实", "生崽 播种", "只有自己的牲口生崽，也可以播种，先后随意"], "season-summer-farmers-market": ["农夫市场", "犁田 烤面包", "犁 1 块田，也可以再烤面包或卖谷物"], "season-autumn-thanksgiving": ["感恩节", "收田 蔬菜", "只收自己的田，也可以拿 1 蔬菜"], "season-winter-romantic-evening": ["浪漫夜晚", "添人", "没有空房也能添 1 口人。付 2 木材，另外剩几次收获就付几食物"],
  "copse-56": ["小树林", "", "拿走这里所有木材。每轮补 1 木材"], "grove-56": ["树林", "", "拿走这里所有木材。每轮补 2 木材"], "hollow-56": ["洼地", "", "拿走这里所有黏土。每轮补 3 黏土"], "riverbank-forest-56": ["河岸森林", "＋1 芦苇", "拿走这里所有木材，再拿 1 芦苇。每轮补 1 木材"], "resource-market-56": ["资源市场", "", "拿 1 芦苇、1 木材和 1 石料"],
  "animal-market-56": ["动物市场", "选动物", "选一种：1 羊加 1 食物，1 野猪，或者付 1 食物换 1 牛"], "house-building-56": ["建造房屋", "建房", "只能建房间"], "modest-wish-children-56": ["想要孩子", "添人", "第 5 轮起可用。家里有空房才能添 1 口人"],
  "farm-supplies-6": ["农场补给", "买谷 犁田", "付 1 食物买 1 谷物，付 1 食物犁 1 块田，可以都做"], "corral-6": ["小畜栏", "补动物", "按羊、野猪、牛的顺序，拿 1 只你还没有的动物"], "side-job": ["副业", "畜栏 烤面包", "付 1 木材建 1 个畜栏，也可以再烤面包"],
  "water-irrigation": ["灌溉", "挖水渠", "挖 1 到 3 段水渠，每段 1 木材。再拿 1 黏土"], "water-seeds": ["水果种子", "选 1 份", "拿 1 水果，或者 1 苹果酒"], "water-fruit": ["利用水果", "种树 酿酒", "每 1 水果种 1 棵果树，或者酿 1 瓶苹果酒。酿酒要有炉灶"], "water-trench": ["挖沟", "＋1 段水渠", "拿 2 食物，还可以免费挖 1 段水渠"],
  "side-job-6": ["副业", "畜栏 烤面包", "付 1 木材建 1 个畜栏，也可以再烤面包"], "improvement-6": ["改良", "改良", "打出 1 张小改良。第 5 轮起也可以建主要改良"], "resource-trade-6": ["资源交易", "选材料", "拿 1 食物，再选芦苇或石料，再选木材或黏土"],
};
/** 固定拿的货，格子上直接画出来。 */
export const goodsOf = (id: string, v: Look) => dressedGoods(v, id) ?? FIXED[id];
const FIXED: Record<string, Record<string, number>> = { "grain-seeds": { grain: 1 }, "vegetable-seeds": { vegetable: 1 }, "day-laborer": { food: 2 }, "resource-market-4": { reed: 1, stone: 1, food: 1 }, "resource-market": { food: 1 }, "resource-market-56": { reed: 1, wood: 1, stone: 1 }, "moor-resource-market-12": { food: 1, stone: 1 }, "moor-infirmary": { food: 1 }, "water-irrigation": { clay: 1 }, "water-trench": { food: 2 } };
/** 每个季节的规矩。 */
export const SEASON: Record<string, [string, string]> = { spring: ["春", "建围栏时白送 2 段，至少要自己付 1 段"], summer: ["夏", "捕鱼多拿 1 食物，打零工多拿 1 谷物，每建 1 间房可以白建 1 个畜栏，不用取暖"], autumn: ["秋", "主要改良少付 1 份建材"], winter: ["冬", "每犁 1 块田付 1 食物，第 11 轮前不能捕鱼"] };
