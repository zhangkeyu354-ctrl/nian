// 传情画意词库：只在服务器读取，开局时按词池洗牌，尽量避开在场玩家玩过的词。
import { randomInt } from "node:crypto";
import bank from "../../../packages/drawing-party/data/tp-words.zh.json" with { type: "json" };
import type { WordCard } from "../../../packages/drawing-party/src/index.ts";

const SOURCE = (bank as unknown as { pools: Record<string, Record<string, string>> }).pools;
/** 游戏里的词池 ← 审核表分类。词少的分类并成一个主题；“经典”是默认混合池（自定义主题也用它） */
export const TP_POOL_SOURCES: Record<string, string[]> = {
  经典: ["经典", "日常生活", "童年回忆"],
  网络: ["经典影视", "电子游戏", "经典歌曲", "网络热梗"],
  成语: ["成语"],
  童话与神话: ["童话与神话"],
  动漫: ["经典动漫"],
};
export const TP_WORD_BANK: Record<string, WordCard[]> = Object.fromEntries(
  Object.entries(TP_POOL_SOURCES).map(([pool, from]) => [
    pool,
    from.flatMap((k) => Object.entries(SOURCE[k] ?? {}).map(([id, text]) => ({ id, text }))),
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
