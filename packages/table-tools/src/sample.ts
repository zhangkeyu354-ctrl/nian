import { randomInt } from "node:crypto";
import type { Piece } from "./swap.ts";
export type Stage = "beforeAssignment" | "afterAssignment";
export type CutPolicy = Readonly<{
  minSeats: number;
  maxSeats: number;
  stage: Stage;
  numerator: number;
  denominator: number;
  keep: readonly string[];
}>;
/** Server-only inventory sampling. A phase marker is persistent; revisiting the
 * same phase must never reduce the same inventory twice. No removed IDs leave
 * this function. A caller publishes only the resulting count, not the stock.
 */
export function sample<T extends Piece>(
  stock: readonly T[],
  seats: number,
  stage: Stage,
  policy: CutPolicy | null,
  applied: boolean,
  rng: (upper: number) => number = randomInt,
) {
  const validStage = (value: unknown) =>
    value === "beforeAssignment" || value === "afterAssignment";
  if (
    !validStage(stage) ||
    !Number.isSafeInteger(seats) ||
    seats < 2 ||
    typeof applied !== "boolean"
  )
    throw Error("调用状态无效");
  if (!policy) return { stock: [...stock], applied };
  const { minSeats, maxSeats, numerator, denominator, keep } = policy;
  if (
    ![minSeats, maxSeats, numerator, denominator].every(Number.isSafeInteger) ||
    minSeats < 2 ||
    maxSeats < minSeats ||
    numerator <= 0 ||
    denominator <= numerator ||
    !validStage(policy.stage) ||
    !Array.isArray(keep) ||
    keep.some((k) => typeof k !== "string" || !k.trim())
  )
    throw Error("抽样配置无效");
  if (seats < minSeats || seats > maxSeats)
    throw Error("当前人数不支持精简配置");
  if (applied || stage !== policy.stage) return { stock: [...stock], applied };
  const protectedFamilies = new Set(keep);
  const candidates: number[] = [];
  for (const [i, p] of stock.entries())
    if (!p.locked && !protectedFamilies.has(p.family)) candidates.push(i);
  const count = Number(
    (BigInt(candidates.length) * BigInt(numerator)) / BigInt(denominator),
  );
  const removed = new Set<number>();
  for (let i = 0; i < count; i++) {
    const extent = candidates.length - i;
    const r = rng(extent);
    if (!Number.isInteger(r) || r < 0 || r >= extent)
      throw Error("随机回调超出范围");
    const j = i + r;
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    removed.add(candidates[i]);
  }
  return { stock: stock.filter((_, i) => !removed.has(i)), applied: true };
}
