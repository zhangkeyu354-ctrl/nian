import { rank, shows, type Match, type Move } from "../../../packages/scout/src/index.ts";
import type { ScoutWait } from "../../../packages/shared/src/scout-protocol.ts";

export const SCOUT_OFFLINE_MS = 90_000;
export type ArmedScoutWait = ScoutWait & { key: string };
export function scoutOfflineWaits(
  match: Match | null,
  epoch: number,
  online: (seat: number) => boolean,
  waits: readonly ArmedScoutWait[],
  now: number,
): ArmedScoutWait[] {
  if (!match || !match.hands.some((_, seat) => online(seat))) return [];
  const mode = match.phase;
  const waiting = mode === "orient" ? match.ready.flatMap((ready, seat) => !ready && !online(seat) ? [seat] : [])
    : mode === "play" && !online(match.active) ? [match.active] : [];
  if (mode !== "play" && mode !== "orient") return [];
  return waiting.map(seat => {
    // Another seat marking its initial orientation must not restart this seat's own clock.
    const key = [epoch, match.round, mode, seat, mode === "play" ? match.revision : "deal"].join(":");
    return waits.find(w => w.key === key) ?? { key, seat, mode, deadline: now + SCOUT_OFFLINE_MS };
  });
}
export function scoutOfflineMove(match: Match, wait: ArmedScoutWait): Move | null {
  const i = wait.seat;
  if (wait.mode === "orient") return match.phase === "orient" && !match.ready[i] ? { type: "LOCK", flip: false } : null;
  if (match.phase !== "play" || match.active !== i) return null;
  const hand = match.hands[i]!;
  const legal = shows(hand, match.stage).map(([from, to]) => ({ from, to, value: rank(hand.slice(from, to + 1))! }));
  legal.sort((a, b) => a.value.n-b.value.n || a.value.same-b.value.same || a.value.low-b.value.low || a.from-b.from || a.to-b.to);
  if (legal.length) return { type: "SHOW", from: legal[0]!.from, to: legal[0]!.to };
  if (match.stage.length && match.owner !== null && match.owner !== i && (match.n !== 2 || match.tickets[i]! > 0)) {
    return { type: "SCOUT", end: "left", slot: hand.length, flip: false };
  }
  // The engine settles two-player no-action states at the preceding accepted move.
  return null;
}
