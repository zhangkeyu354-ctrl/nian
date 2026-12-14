import { BASE_WORDS, createWM, DECK_VERSION } from "../../packages/word-mahjong/src/index.ts";

const extraCommon = [
  "也是", "都是", "还是", "就是", "还有", "好吧", "好吗", "很大", "很好", "太好",
  "给你", "让我", "不要", "可以", "什么", "怎么", "我们", "你们", "他们", "一个",
  "一起", "朋友", "开心", "再见", "今天", "明天", "真的", "其实", "已经", "如果",
  "时候", "地方", "东西", "问题", "意思", "时间", "大家", "自己", "现在", "知道",
  "觉得", "喜欢", "没有", "不会", "不能", "一定", "一下", "一样", "一直", "一点",
  "出来", "回来", "起来", "过来", "下来", "上去", "回去", "出去", "进来", "进去",
  "看到", "听到", "想到", "找到", "做到", "拿到", "吃到", "走到", "来到", "回到",
];
const wordSet = new Set([
  ...BASE_WORDS.map((w: any) => (typeof w === "string" ? w : w[0])),
  ...extraCommon,
]);

// Pre-filter: only run exact backtracking if every char has at least 1 partner in wordSet (100x faster!)
function exact7(cs: string[]): string[] | null {
  if (!cs.length) return [];
  // Quick degree check
  for (let i = 0; i < cs.length; i++) {
    let ok = false;
    for (let j = 0; j < cs.length; j++) {
      if (i !== j && (wordSet.has(cs[i] + cs[j]) || wordSet.has(cs[j] + cs[i]))) { ok = true; break; }
    }
    if (!ok) return null;
  }
  const a = cs[0];
  for (let i = 1; i < cs.length; i++) {
    const b = cs[i];
    const m = wordSet.has(a + b) ? a + b : wordSet.has(b + a) ? b + a : null;
    if (m) {
      const rest = cs.filter((_, idx) => idx !== 0 && idx !== i);
      const sub = exact7(rest);
      if (sub) return [m, ...sub];
    }
  }
  return null;
}

const names = ["阿猫", "小熊", "橙子", "松果"];
for (let s = 1; s <= 15000; s++) {
  const st = createWM(names, {
    seed: s,
    dealer: 0,
    rules: { pool: "spoken", chi: "next", specials: false, modes: ["sentence", "pairs", "words32"], packs: [], multiHu: true, deck: DECK_VERSION },
  });
  const res = exact7(st.players[0].hand.map((t) => t.ch));
  if (res) {
    console.log(`EXACT_7_WM seed=${s}: ${res.join(" · ")}`);
    break;
  }
}
