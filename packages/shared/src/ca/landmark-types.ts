import type { Animal, Catalog, Habitat, Tile } from "./types.ts";

export const LANDMARK_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"] as const;
export type LandmarkLetter = typeof LANDMARK_LETTERS[number];

/** One published objective card; affects only the habitat of its own deck. */
export type LandmarkRule =
  | { kind: "wildlife"; animals: Animal[]; points: number }
  | { kind: "diversity-largest"; points: number }
  | { kind: "keystone-pairs"; points: number }
  | { kind: "corridors"; minimum: 1 | 2; points: number }
  | { kind: "join-corridors" }
  | { kind: "increase-corridor"; bonus: number }
  | { kind: "limited-corridors"; total: number }
  | { kind: "flat"; points: number };

export type LandmarkCard = {
  id: string;
  habitat: Habitat;
  letter: LandmarkLetter;
  title?: string;
  rule: LandmarkRule;
};

/** Precisely the 45 draw tiles, five starters and 60 cards from the expansion. */
export type LandmarkExpansionCatalog = Catalog & { cards: LandmarkCard[] };

/** Additional information is all public; no shuffled tile or card order here. */
export type LandmarkView = {
  firstSeatId: string;
  setupTiles: Tile[] | null;
  offers: LandmarkCard[];
  tokens: Record<Habitat, number>;
};

export type LandmarkScore = {
  cardId: string;
  habitat: Habitat;
  /** Points in the separate Landmark column. */
  points: number;
  /** I/J credits change the size used for corridor scoring/majority, not geometry. */
  corridorBonus?: { habitat: Habitat; points: number };
};
