import type { View } from "../../../../packages/xiabaiwang/src/engine.ts";
import { scoreRound } from "../../../../packages/xiabaiwang/src/rules.ts";
export function settlement(view: View) {
  const h = view.history.at(-1);
  if (!h) return [];
  const steps =
    h.scoring ??
    scoreRound(
      view.players.map((p) => p.id),
      h.guesser,
      h.truth,
      h.selected,
      h.challenged,
      h.difficulty,
    );
  return [
    {
      kind: "guess",
      label:
        h.selected === h.truth
          ? "指认结果 · 找到老实人"
          : "指认结果 · 瞎掰成功",
      delta: steps[0].delta,
    },
    {
      kind: "challenge",
      label: !h.challenged
        ? "质疑结果 · 本轮未使用"
        : h.challenged === h.truth
          ? "质疑结果 · 误中老实人"
          : "质疑结果 · 命中瞎掰人",
      delta: steps[1].delta,
    },
    { kind: "total", label: "总分变化", delta: h.delta },
  ];
}
/** 翻牌顺序：先翻没被指认的瞎掰人，把悬念留给被指认的人和老实人。想想的身份本来就公开，不翻。 */
export function revealOrder(view: View) {
  const h = view.history.at(-1);
  const ids = view.players.map((p) => p.id).filter((id) => id !== view.guesser);
  if (!h) return ids;
  const tail = [...new Set([h.selected, h.truth])];
  return [...ids.filter((id) => !tail.includes(id)), ...tail];
}
/** 揭晓的时间表：聚光灯乱扫 → 逐个翻牌（最后两张放慢）→ 宣布结果 → 指认分、质疑分 → 可以继续。最长不超过 12 秒。 */
export function showTimeline(elapsed: number, players: number, challenged: boolean) {
  const cards = players - 1, fast = Math.max(0, cards - 2), step = fast ? Math.min(800, 4000 / fast) : 0;
  const openAt = Array.from({ length: cards }, (_, i) => (i < fast ? 1700 + i * step : 2400 + fast * step + (i - fast) * 1500));
  const verdictAt = openAt[cards - 1] + 800, guessAt = verdictAt + 1000, challengeAt = guessAt + (challenged ? 800 : 0), doneAt = challengeAt + 900;
  let focus = -1;
  openAt.forEach((t, i) => { if (elapsed >= t - (i < fast ? step * 0.55 : i === cards - 1 ? 1000 : 600)) focus = i; });
  return {
    visible: openAt.filter((t) => elapsed >= t).length,
    focus,
    warmup: focus < 0,
    verdict: elapsed >= verdictAt,
    settlementIndex: elapsed < guessAt ? -1 : elapsed < challengeAt || !challenged ? 0 : 1,
    scores: elapsed >= challengeAt,
    done: elapsed >= doneAt,
    duration: doneAt,
  };
}
/** 主持人怎么坐：在给定的地方里让头像最大；大小差不多时少排几排。 */
export function castLayout(width: number, height: number, n: number, plate: number, max = 300) {
  let best = { rows: [n], size: 0 };
  for (let r = 1; r <= Math.min(4, n); r++) {
    const cols = Math.ceil(n / r), size = Math.floor(Math.max(30, Math.min(max, (width / cols) * 1.06, (height / r - plate) / 0.95)));
    if (size > best.size * 1.12) best = { rows: Array.from({ length: r }, (_, i) => Math.floor(n / r) + (i >= r - (n % r) ? 1 : 0)), size };
  }
  return best;
}
export function titles(
  view: View,
  hits: Record<string, number>,
  crowns?: Record<string, number>,
) {
  const bluff: Record<string, number> = {},
    fooled: Record<string, number> = {};
  for (const h of view.history)
    if (h.selected !== h.truth) {
      bluff[h.selected] = (bluff[h.selected] ?? 0) + 1;
      fooled[h.guesser] = (fooled[h.guesser] ?? 0) + 1;
    }
  const best = (values: Record<string, number>) => {
    const max = Math.max(0, ...view.players.map((p) => values[p.id] ?? 0));
    return max
      ? view.players
          .filter((p) => values[p.id] === max)
          .map((p) => p.name)
          .join("、")
      : "本局无人";
  };
  return [
    { title: "最佳瞎掰王", names: best(bluff), icon: "🎭" },
    { title: "最容易上当", names: best(fooled), icon: "❔" },
    { title: "粑粑收集者", names: best(hits), icon: "💩" },
    ...(crowns
      ? [{ title: "最离谱瞎掰", names: best(crowns), icon: "👑" }]
      : []),
  ];
}
export function ranking(view: View, previous = false) {
  const last = view.history.at(-1);
  return view.players
    .map((p, i) => ({
      ...p,
      seat: i,
      displayScore: p.score - (previous ? (last?.delta[p.id] ?? 0) : 0),
    }))
    .sort((a, b) => b.displayScore - a.displayScore || a.seat - b.seat);
}
