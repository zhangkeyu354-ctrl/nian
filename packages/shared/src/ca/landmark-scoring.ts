import { edge, distance, groups, key } from "./hex.ts";
import { HABITATS, type CaView, type Cell, type Habitat, type Point, type Tile } from "./types.ts";
import type { LandmarkCard, LandmarkScore } from "./landmark-types.ts";

export function corridorGroups(board: Cell[], habitat: Habitat): Cell[][] {
  return groups(board.filter(c => c.tile.edges.includes(habitat)),
    (from, d, to) => edge(from, d) === habitat && edge(to, (d + 3) % 6) === habitat);
}

/** An override to the supply/claim phase, not a separate move or a second occupancy slot. */
export function eligibleLandmarks(
  view: Pick<CaView, "phase" | "activeSeatId" | "players" | "landmarks">,
  seatId: string,
  tile: Tile,
  q: number,
  r: number,
  rotation: number,
): LandmarkCard[] {
  const options = view.landmarks;
  if (!options || options.setupTiles !== null || view.phase !== "playing" || view.activeSeatId !== seatId ||
    !tile || !Number.isSafeInteger(q) || !Number.isSafeInteger(r) ||
    !Number.isInteger(rotation) || rotation < 0 || rotation > 5) return [];
  const p = view.players.find(x => x.seatId === seatId);
  const target: Point = {q, r};
  if (!p || p.board.some(c => c.q === q && c.r === r) || !p.board.some(c => distance(c, target) === 1)) return [];
  const at = key(target);
  const withTile: Cell[] = [...p.board, { ...target, tile, rotation, animal: null }];
  const already = new Set(p.board.flatMap(c => c.landmark ? [c.landmark.habitat] : []));
  const possible = new Set(tile.edges);
  for (const h of possible) {
    if (already.has(h) || options.tokens[h] < 1 ||
      !corridorGroups(withTile, h).some(g => g.length >= 5 && g.some(c => key(c) === at))) possible.delete(h);
  }
  return options.offers.filter(c => possible.has(c.habitat));
}

export function scoreLandmarks(board: Cell[]): { breakdown: LandmarkScore[]; corridorBonuses: Record<Habitat, number> } {
  const corridorBonuses = Object.fromEntries(HABITATS.map(h => [h, 0])) as Record<Habitat, number>;
  const breakdown: LandmarkScore[] = [];
  for (const cell of board) {
    const card = cell.landmark;
    if (!card) continue;
    const habitat = card.habitat;
    const rule = card.rule;
    const status: LandmarkScore = { cardId: card.id, habitat, points: 0 };
    switch (rule.kind) {
      case "wildlife":
        status.points = board.filter(c => c.animal !== null && rule.animals.includes(c.animal) && c.tile.edges.includes(habitat)).length * rule.points;
        break;
      case "diversity-largest": {
        const candidates = corridorGroups(board, habitat);
        const maxSize = Math.max(0, ...candidates.map(g => g.length));
        // Tied real maximums are each a largest corridor; take the one that fulfills this objective best.
        const variety = Math.max(0, ...candidates.filter(g => g.length === maxSize).map(g =>
          new Set(g.flatMap(c => c.animal === null ? [] : [c.animal])).size));
        status.points = variety * rule.points;
        break;
      }
      case "keystone-pairs":
        // Official designer clarification specifically in the context of Landmark F: either token occupies a tile.
        status.points = Math.floor(board.filter(c => c.tile.keystone && (c.animal !== null || !!c.landmark) &&
          c.tile.edges.includes(habitat)).length / 2) * rule.points;
        break;
      case "corridors":
        status.points = corridorGroups(board, habitat).filter(g => g.length >= rule.minimum).length * rule.points;
        break;
      case "join-corridors": {
        const sizes = corridorGroups(board, habitat).map(g => g.length).sort((a, b) => b - a);
        const points = sizes[1] ?? 0;
        status.corridorBonus = { habitat, points };
        corridorBonuses[habitat] += points;
        break;
      }
      case "increase-corridor":
        status.corridorBonus = { habitat, points: rule.bonus };
        corridorBonuses[habitat] += rule.bonus;
        break;
      case "limited-corridors":
        status.points = Math.max(0, Math.min(rule.total - 1, rule.total - corridorGroups(board, habitat).length));
        break;
      case "flat": status.points = rule.points; break;
    }
    breakdown.push(status);
  }
  return { breakdown, corridorBonuses };
}
