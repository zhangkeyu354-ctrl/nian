import type { PkmCard, PkmGameView, PkmTokens } from "../../../../packages/splendor-pokemon/src/types.ts";
import type { PkmRoomSnapshot } from "../../../../packages/shared/src/pkm-protocol.ts";
import { BALLS, zeroBalls } from "./pkm-view.ts";

export type PkmBeat = {
  version: number;
  playerId: string;
  card: PkmCard;
  from: PkmCard | null;
  paid: PkmTokens;
};

/**
 * Presentation only: use two legitimate seat snapshots, never the clicked
 * intent or a hidden card. Rapid/ambiguous catch-up is not replayed.
 */
export function confirmedBeat(prev: PkmRoomSnapshot | null, next: PkmRoomSnapshot | null): PkmBeat | null {
  if (!prev?.view || !next?.view || prev.code !== next.code ||
      prev.match !== next.match || next.version !== prev.version + 1 ||
      next.view.turnNumber > prev.view.turnNumber + 1) return null;
  return comparePublic(prev.view, next.view, next.version);
}

function comparePublic(old: PkmGameView, next: PkmGameView, version: number): PkmBeat | null {
  const before = old.players.find(p => p.id === old.turnPlayerId);
  const after = next.players.find(p => p.id === before?.id);
  if (!before || !after) return null;
  const newCards = after.captured.filter(c => !before.captured.some(b => b.id === c.id));
  if (newCards.length !== 1) return null;
  const removed = before.captured.filter(c => !after.captured.some(b => b.id === c.id));
  const evolved = after.evolutionCount === before.evolutionCount + 1;
  if ((evolved && removed.length !== 1) || (!evolved && removed.length !== 0)) return null;
  const paid = zeroBalls();
  if (!evolved || newCards[0]?.fanArt?.startsWith("mg-")) for (const color of BALLS) paid[color] = Math.max(0, before.balls[color] - after.balls[color]);
  return { version, playerId: after.id, card: newCards[0]!, from: evolved ? removed[0]! : null, paid };
}
