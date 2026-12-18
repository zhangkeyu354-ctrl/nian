import {fanCard} from "./fan-catalog.ts";
import { PKM_POKEDEX } from "./pokedex.ts";
import type { PkmCard, PkmColor, PkmStage } from "./types.ts";

/**
 * 韓版: independently normalized game facts, grouped by National Pokédex number.
 * Each costs array entry is one separate printed card. Order: red, blue, black, pink, yellow.
 * Sources and verification limits: docs/splendor-pokemon/韩版规则与卡表来源.md.
 */
type Costs = readonly [red: number, blue: number, black: number, pink: number, yellow: number];
type SpeciesFact = readonly [
  dex: number, stage: PkmStage, points: number, color: PkmColor,
  evolution: readonly [toDex: number, color: PkmColor, amount: number] | null,
  costs: readonly Costs[],
];

const KR_FACTS: readonly SpeciesFact[] = [
  [1, 1, 1, "yellow", [2, "pink", 3], [[0, 0, 0, 0, 4], [3, 0, 2, 0, 0]]],
  [2, 2, 3, "yellow", [3, "blue", 4], [[0, 0, 0, 0, 6], [4, 1, 0, 4, 0]]],
  [3, 3, 5, "yellow", null, [[7, 0, 0, 3, 0]]],
  [4, 1, 1, "blue", [5, "yellow", 3], [[0, 0, 3, 2, 0], [0, 4, 0, 0, 0]]],
  [5, 2, 3, "blue", [6, "red", 4], [[0, 6, 0, 0, 0], [1, 0, 4, 0, 4]]],
  [6, 3, 5, "blue", null, [[0, 0, 7, 0, 3]]],
  [7, 1, 1, "red", [8, "black", 3], [[0, 2, 0, 3, 0], [4, 0, 0, 0, 0]]],
  [8, 2, 3, "red", [9, "pink", 4], [[0, 4, 4, 1, 0], [6, 0, 0, 0, 0]]],
  [9, 3, 5, "red", null, [[0, 7, 3, 0, 0]]],
  [10, 1, 0, "pink", [11, "blue", 3], [[0, 1, 2, 0, 1], [1, 1, 1, 0, 1]]],
  [11, 2, 2, "pink", [12, "yellow", 3], [[0, 0, 2, 5, 0], [2, 4, 0, 0, 1]]],
  [12, 3, 4, "pink", null, [[0, 6, 4, 0, 0]]],
  [13, 1, 0, "black", [14, "red", 3], [[1, 1, 0, 1, 1], [1, 2, 0, 1, 0]]],
  [14, 2, 2, "black", [15, "pink", 3], [[0, 0, 5, 0, 2], [4, 2, 0, 1, 0]]],
  [15, 3, 4, "black", null, [[6, 0, 0, 0, 4]]],
  [16, 1, 0, "blue", [17, "red", 2], [[0, 0, 0, 3, 0], [0, 0, 1, 0, 2], [2, 2, 0, 0, 0]]],
  [17, 2, 1, "blue", [18, "red", 4], [[0, 3, 2, 2, 0], [3, 0, 0, 2, 2]]],
  [18, 3, 3, "blue", null, [[0, 5, 2, 0, 2]]],
  [29, 1, 0, "yellow", [30, "blue", 2], [[0, 0, 3, 0, 0], [0, 2, 0, 0, 2], [2, 0, 0, 1, 0]]],
  [30, 2, 1, "yellow", [31, "blue", 4], [[0, 3, 2, 2, 0], [2, 0, 0, 2, 3]]],
  [31, 3, 3, "yellow", null, [[2, 0, 0, 2, 5]]],
  [43, 1, 0, "black", [44, "yellow", 2], [[0, 0, 2, 0, 2], [0, 3, 0, 0, 0], [1, 0, 0, 2, 0]]],
  [44, 2, 1, "black", [45, "yellow", 4], [[2, 2, 0, 0, 3], [2, 2, 3, 0, 0]]],
  [45, 3, 3, "black", null, [[0, 2, 5, 2, 0]]],
  [60, 1, 0, "pink", [61, "black", 2], [[0, 0, 2, 2, 0], [0, 2, 0, 0, 1], [3, 0, 0, 0, 0]]],
  [61, 2, 1, "pink", [62, "black", 4], [[0, 2, 0, 3, 2], [2, 2, 3, 0, 0]]],
  [62, 3, 3, "pink", null, [[2, 0, 0, 5, 2]]],
  [63, 1, 1, "pink", [64, "red", 3], [[0, 0, 0, 4, 0], [0, 3, 0, 0, 2]]],
  [64, 2, 3, "pink", [65, "black", 4], [[0, 0, 0, 6, 0], [4, 0, 1, 0, 4]]],
  [65, 3, 5, "pink", null, [[3, 0, 0, 0, 7]]],
  [66, 1, 0, "red", [67, "yellow", 3], [[0, 0, 1, 1, 2], [0, 1, 1, 1, 1]]],
  [67, 2, 2, "red", [68, "blue", 3], [[0, 1, 2, 0, 4], [5, 0, 0, 2, 0]]],
  [68, 3, 4, "red", null, [[0, 0, 0, 4, 6]]],
  [69, 1, 0, "red", [70, "pink", 2], [[0, 0, 0, 0, 3], [0, 1, 2, 0, 0], [2, 0, 0, 2, 0]]],
  [70, 2, 1, "red", [71, "pink", 4], [[0, 0, 2, 3, 2], [3, 0, 2, 0, 2]]],
  [71, 3, 3, "red", null, [[5, 2, 2, 0, 0]]],
  [74, 1, 0, "blue", [75, "pink", 3], [[1, 0, 1, 1, 1], [2, 1, 0, 0, 1]]],
  [75, 2, 2, "blue", [76, "black", 3], [[0, 0, 1, 4, 2], [2, 5, 0, 0, 0]]],
  [76, 3, 4, "blue", null, [[4, 0, 0, 6, 0]]],
  [92, 1, 0, "yellow", [93, "black", 3], [[1, 0, 1, 2, 0], [1, 1, 1, 1, 0]]],
  [93, 2, 2, "yellow", [94, "red", 3], [[0, 2, 0, 0, 5], [1, 0, 4, 2, 0]]],
  [94, 3, 4, "yellow", null, [[0, 4, 6, 0, 0]]],
  [131, "rare", 0, "red", null, [[0, 2, 3, 0, 0]]],
  [132, "rare", 0, "blue", null, [[0, 0, 0, 3, 2]]],
  [133, "rare", 0, "black", null, [[2, 0, 0, 0, 3]]],
  [142, "rare", 0, "yellow", null, [[0, 3, 0, 2, 0]]],
  [143, "rare", 0, "pink", null, [[3, 0, 2, 0, 0]]],
  [144, "legendary", 2, "yellow", null, [[3, 0, 3, 3, 0]]],
  [145, "legendary", 2, "red", null, [[0, 3, 0, 3, 3]]],
  [146, "legendary", 2, "pink", null, [[0, 3, 3, 0, 3]]],
  [147, 1, 1, "black", [148, "blue", 3], [[0, 0, 4, 0, 0], [2, 0, 0, 0, 3]]],
  [148, 2, 3, "black", [149, "yellow", 4], [[0, 0, 6, 0, 0], [0, 4, 0, 4, 1]]],
  [149, 3, 5, "black", null, [[0, 3, 0, 7, 0]]],
  [150, "legendary", 2, "black", null, [[3, 3, 0, 3, 0]]],
  [151, "legendary", 2, "blue", null, [[3, 0, 3, 0, 3]]],
];

const speciesNames = new Map(PKM_POKEDEX.map(({ dex, name }) => [dex, name]));

function speciesName(dex: number): string {
  const name = speciesNames.get(dex);
  if (!name) throw new Error("图鉴缺少编号：" + dex);
  return name;
}

export const PKM_KOREAN_CARD_SOURCE = Object.freeze({
  source_level: "D",
  source_ref: Object.freeze([
    "https://github.com/LeonJoeeee/splendor-pokemon/blob/8393c8cd081e8e9ffd96554850153d8c8d79192c/src/data/cards.ts",
    "https://github.com/Ethan9123/pokemon-splendor/blob/17670cb7d2fc04e8862f9e9930e9d7a3c297441f/data/cards.json",
  ]),
  status: "CHECK_REQUIRED",
  crossCheck: "社区两份逐张数值已互核；未逐张实物原卡校勘",
} as const);

export const PKM_KOREAN_CARDS: readonly PkmCard[] = Object.freeze(
  KR_FACTS.flatMap(([dex, stage, points, color, next, variants]) =>
    variants.map(([red, blue, black, pink, yellow], n): PkmCard => {
      const special = typeof stage !== "number";
      const evolution = next ? Object.freeze({
        toDex: next[0], toName: speciesName(next[0]), color: next[1], amount: next[2],
      }) : null;
      return Object.freeze({
        id: `pkm-${String(dex).padStart(3, "0")}-${n + 1}`,
        dex,
        name: speciesName(dex),
        stage,
        points,
        cost: Object.freeze({ red, blue, black, pink, yellow }),
        bonus: Object.freeze({ color, amount: special ? 2 : 1 }),
        requiresMaster: special,
        evolution,
      });
    }),
  ),
);

const byId = new Map(PKM_KOREAN_CARDS.map((card) => [card.id, card]));

export function getPkmCard(id: string): PkmCard {
  const card = byId.get(id) ?? fanCard(id);
  if (!card) throw new Error("找不到这张宝可梦牌。");
  return card;
}

/** All ninety physical entries share these two individually cross-checked source refs. */
export function getPkmCardProvenance(id: string): typeof PKM_KOREAN_CARD_SOURCE {
  if(!byId.has(id))throw Error("这不是韩版印刷卡。");
  return PKM_KOREAN_CARD_SOURCE;
}
