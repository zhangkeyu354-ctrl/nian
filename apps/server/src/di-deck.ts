import { readFileSync } from "node:fs";
import type { Prompt } from "../../../packages/drawing-impostor/src/rules.ts";

/** Independent playable smoke-test pack; NOT the candidate deck awaiting the owner. Keep server-only. */
const TEST_RAW: [string, number[][]][] = [
  ["松鼠抱气球", [[2], [2, 4], [1, 2, 4]]],
  ["兔子骑自行车", [[2], [2, 5], [1, 2, 5]]],
  ["企鹅戴草帽", [[2], [2, 4], [1, 2, 4]]],
  ["熊猫拿雨伞", [[2], [2, 4], [1, 2, 4]]],
  ["青蛙坐小船", [[2], [2, 4], [1, 2, 4]]],
  ["猫咪吃西瓜", [[2], [2, 4], [1, 2, 4]]],
  ["小狗追蝴蝶", [[2], [0, 2], [0, 2, 4]]],
  ["海狮顶皮球", [[2], [0, 2], [0, 2, 4]]],
  ["老鼠拉奶酪", [[2], [2, 3], [1, 2, 3]]],
  ["狐狸戴围巾", [[2], [2, 4], [0, 2, 4]]],
  ["水獭抱贝壳", [[2], [2, 4], [0, 2, 4]]],
  ["小鸡踩水坑", [[2], [0, 2], [0, 2, 3]]],
  ["河马吹泡泡", [[2], [2, 3], [1, 2, 3]]],
  ["小熊推购物车", [[2], [0, 2], [0, 2, 5]]],
  ["猴子剥香蕉", [[2], [2, 4], [1, 2, 4]]],
  ["袋鼠背书包", [[2], [2, 4], [1, 2, 4]]],
  ["小猪踩滑板", [[2], [0, 2], [0, 2, 4]]],
  ["乌龟举风筝", [[2], [2, 3], [1, 2, 3]]],
  ["长颈鹿吃饼干", [[3], [3, 5], [0, 3, 5]]],
  ["小鸭抱枕头", [[2], [0, 2], [0, 2, 4]]],
  ["狮子画太阳", [[2], [2, 4], [1, 2, 4]]],
  ["章鱼敲小鼓", [[2], [2, 3], [1, 2, 3]]],
  ["大象提水桶", [[2], [2, 4], [0, 2, 4]]],
  ["小羊吃冰棍", [[2], [0, 2], [0, 2, 3]]],
];
export const TEST_DECK = TEST_RAW.map(([text, reveals], index) => ({ id: "test-" + (index + 1), text, reveals }));
export function parsePromptDeck(raw: unknown): Prompt[] {
  const input = raw && typeof raw === "object" && "prompts" in raw ? raw.prompts : raw;
  if (!Array.isArray(input) || input.length < 16 || input.length > 1000) throw Error("画里有鬼题库必须有 16 到 1000 条");
  const ids = new Set<string>(), titles = new Set<string>();
  return input.map((row, i) => {
    if (!row || typeof row !== "object") throw Error("题库第 " + (i + 1) + " 条格式无效");
    const { id, text, reveals, pack } = row as Record<string, unknown>;
    const bad = () => Error("题库第 " + (i + 1) + " 条编号、题目或露字不合规");
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,36}$/.test(id) || ids.has(id) || typeof text !== "string" ||
      !/^[\p{Script=Han}]{4,12}$/u.test(text) || titles.has(text) || !Array.isArray(reveals) || reveals.length !== 3) throw bad();
    let prior: number[] = [];
    const checked = reveals.map(values => {
      if (!Array.isArray(values) || values.length > Array.from(text).length - 2 ||
        new Set(values).size !== values.length || !prior.every(x => values.includes(x)) ||
        values.some(x => !Number.isInteger(x) || x < 0 || x >= Array.from(text).length)) throw bad();
      prior = values as number[];
      return [...prior];
    });
    if (pack !== undefined && (typeof pack !== "string" || !/^[\p{Script=Han}A-Za-z0-9 ·-]{1,20}$/u.test(pack))) throw bad();
    ids.add(id); titles.add(text);
    return { id, text, reveals: checked, ...(pack ? { pack } : {}) };
  });
}
export function loadPromptDeck(path = process.env.DI_APPROVED_DECK_PATH) {
  if (process.env.DI_DEV_TEST_DECK === "1" && !path) return { prompts: parsePromptDeck(TEST_DECK), test: true };
  const file = path || new URL("./di-data/approved-200-rev3.json", import.meta.url);
  return { prompts: parsePromptDeck(JSON.parse(readFileSync(file, "utf8"))), test: false };
}
