/** A board has at most 20 placed wildlife. Return the exact optimum over disjoint candidate masks. */
export function bestDisjoint(n: number, choices: ReadonlyMap<number, number>): number {
  if (!Number.isInteger(n) || n < 0 || n > 20) throw Error("动物数量超出本局上限");
  const byDisc: { mask: number; points: number }[][] = Array.from({ length: n }, () => []);
  for (const [mask, points] of choices) {
    if (points <= 0) continue;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) byDisc[i].push({ mask, points });
  }
  const memo = new Map<number, number>([[0, 0]]);
  function best(remaining: number): number {
    const cached = memo.get(remaining);
    if (cached !== undefined) return cached;
    const pivot = remaining & -remaining;
    let answer = best(remaining ^ pivot);
    for (const { mask, points } of byDisc[31 - Math.clz32(pivot)]) {
      if ((mask & remaining) === mask) answer = Math.max(answer, points + best(remaining ^ mask));
    }
    memo.set(remaining, answer);
    return answer;
  }
  return best((1 << n) - 1);
}
