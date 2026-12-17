/**
 * A generic cut line for knockout brackets with optional reinstatement.
 * Call once all changes from one event have been applied. Connectivity and
 * player identity belong to the caller, never infer absence from disconnection.
 */
export type Slot = Readonly<{
  id: string;
  state: "active" | "retired" | "appealing";
  returns: number; // successful reinstatements during the whole match
}>;
export type CutLine = Readonly<{
  remaining: number;
  afterReturn?: number;
}>;
export type Decision =
  | { done: false; cause: "appeals" | "continue"; limit: number }
  | { done: true; cause: "empty" | "qualified"; limit: number; ids: string[] };

export function decide(roster: readonly Slot[], policy: CutLine): Decision {
  if (!Array.isArray(roster) || roster.length < 2)
    throw Error("至少需要两名参赛者");
  const ids = new Set<string>();
  let hasReturn = false;
  let appeals = false;
  const active: string[] = [];
  for (const slot of roster) {
    if (
      !slot ||
      typeof slot.id !== "string" ||
      !slot.id.trim() ||
      slot.id.trim() !== slot.id ||
      ids.has(slot.id)
    )
      throw Error("席位编号无效或重复");
    if (!Number.isSafeInteger(slot.returns) || slot.returns < 0)
      throw Error("复归次数无效");
    if (slot.state === "active") active.push(slot.id);
    else if (slot.state === "appealing") appeals = true;
    else if (slot.state !== "retired") throw Error("席位状态无效");
    ids.add(slot.id);
    hasReturn ||= slot.returns > 0;
  }
  const normal = policy?.remaining;
  const post = policy?.afterReturn === undefined ? normal : policy.afterReturn;
  for (const n of [normal, post]) {
    if (!Number.isSafeInteger(n) || n < 1 || n >= roster.length)
      throw Error("晋级线应小于参赛人数，且至少为一人");
  }
  const limit = hasReturn ? post : normal;
  // No early awards while an appeal could still change the outcome.
  if (appeals) return { done: false, cause: "appeals", limit };
  if (active.length > limit) return { done: false, cause: "continue", limit };
  return {
    done: true,
    cause: active.length ? "qualified" : "empty",
    ids: active,
    limit,
  };
}
