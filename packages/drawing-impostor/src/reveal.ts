import type { Verdict } from "./rules.ts";
export type CountBeat = { seat: string | null };

/** Visual ordering only: anonymous aggregate marks, never individual voters or ballots. */
export function tallyBeats(verdict: Verdict | null, roster: readonly { id: string }[]): CountBeat[] {
  if (!verdict) return [];
  const beats: CountBeat[] = [];
  for (let step = 0; step < 12; step++) {
    for (const a of roster) if (step < (verdict.counts?.[a.id] ?? 0)) beats.push({ seat: a.id });
  }
  for (let i = 0; i < Math.min(12, verdict.skips ?? 0); i++) beats.push({ seat: null });
  return beats.slice(0, 12);
}

export function countAt(remainingWindow: number, elapsed: number, votes: number) {
  const runway = Math.min(Math.max(0, remainingWindow - 1300), 1830);
  const first = Math.min(180, runway * .2);
  const countSpan = Math.max(1, runway - first);
  const shown = Math.max(0, Math.min(votes, Math.floor((elapsed - first) / countSpan * votes)));
  return { shown, resolved: elapsed >= (votes ? runway + 190 : Math.min(620, runway)) };
}
