// 传情画意原创词库：只在服务器读取，开局时按词池洗牌，尽量避开在场玩家玩过的词。
import { randomInt } from "node:crypto";
import bank from "../../../packages/drawing-party/data/tp-words.zh.json" with { type: "json" };
import type { WordCard } from "../../../packages/drawing-party/src/index.ts";

const CODES: Record<string, string> = { 影视: "ys", 成语: "cy", 童话故事: "th", 动漫: "dm", 歌名: "gm", 日常: "rc", 经典: "jd" };
/** 词池名 → 词卡（编号 = 词池代码 + 三位序号，null 是删掉的占位） */
export const TP_WORD_BANK: Record<string, WordCard[]> = Object.fromEntries(
  Object.entries(CODES).map(([pool, code]) => [
    pool,
    ((bank as unknown as Record<string, (string | null)[]>)[pool] ?? []).flatMap((text, i) =>
      text ? [{ id: "tp-" + code + String(i + 1).padStart(3, "0"), text }] : [],
    ),
  ]),
);
function shuffle<T>(xs: T[], rand: (n: number) => number) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}
/** 每个词池洗好一副：没玩过的在前，玩过的洗乱后垫底（词池不够时才会用到） */
export function buildWordDecks(seen: string[], rand: (n: number) => number = randomInt) {
  const old = new Set(seen);
  return Object.fromEntries(
    Object.entries(TP_WORD_BANK).map(([pool, cards]) => [
      pool,
      [...shuffle(cards.filter((c) => !old.has(c.id)), rand), ...shuffle(cards.filter((c) => old.has(c.id)), rand)],
    ]),
  );
}
