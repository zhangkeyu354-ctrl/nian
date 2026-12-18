import type {FanAction,FanMode,FanState,FanPlayerState,FanView} from "./fan-types.ts";
export const PKM_COLORS = ["red", "blue", "black", "pink", "yellow"] as const;
export const PKM_BALLS = [...PKM_COLORS, "master"] as const;
export const PKM_STAGES = [1, 2, 3, "rare", "legendary"] as const;
export const PKM_BALL_LIMIT = 10;
export const PKM_RESERVE_LIMIT = 3;
export const PKM_WIN_SCORE = 18;

export type PkmColor = (typeof PKM_COLORS)[number];
export type PkmBall = (typeof PKM_BALLS)[number];
export type PkmStage = (typeof PKM_STAGES)[number];
export type PkmNormalStage = 1 | 2 | 3;
export type PkmColorCounts = Record<PkmColor, number>;
export type PkmTokens = Record<PkmBall, number>;
export type PkmCard = Readonly<{
  id: string;
  fanArt?:string;
  dex: number;
  name: string;
  stage: PkmStage;
  points: number;
  cost: Readonly<PkmColorCounts>;
  bonus: Readonly<{ color: PkmColor; amount: number }>;
  requiresMaster: boolean;
  evolution: Readonly<{ toDex: number; toName: string; color: PkmColor; amount: number }> | null;
}>;
export type PkmReserveSource = { kind: "market"; cardId: string } | { kind: "deck"; stage: PkmNormalStage };
export type PkmEvolution = { fromId: string; toId: string };
export type PkmPhase = "action" | "discard" | "evolution" | "finished";

export type PkmClientAction = FanAction
  | { type: "take"; balls: Partial<PkmTokens> }
  | { type: "reserve"; source: PkmReserveSource }
  | { type: "capture"; cardId: string; payment?: Partial<PkmTokens> }
  | { type: "discard"; balls: Partial<PkmTokens> }
  | ({ type: "evolve" } & PkmEvolution)
  | { type: "skipEvolution" };

/** The room server alone may generate a pass when no main action is physically possible. */
export type PkmAction = PkmClientAction | { type: "pass" };

export type PkmOptions = {
  firstPlayerId?: string;
  seed?: number;
  variant?: "korean";
  fan?: FanMode;
};

export type PkmPlayerState = {
  fan?:FanPlayerState;
  id: string;
  balls: PkmTokens;
  captured: string[];
  reserved: string[];
  tucked: string[];
};

export type PkmRank = {
  id: string;
  score: number;
  evolutionCount: number;
  capturedCount: number;
  rank: number;
};

/** Server state, never send this object over the network. */
export type PkmGameState = {
  fan?:FanState;
  variant: "korean";
  phase: PkmPhase;
  players: PkmPlayerState[];
  firstPlayerId: string;
  turnPlayerId: string | null;
  round: number;
  /** One-based main turn, does not increment on discard or optional evolution. */
  turnNumber: number;
  finalRound: boolean;
  supply: PkmTokens;
  market: Record<PkmStage, (string | null)[]>;
  decks: Record<PkmStage, string[]>;
  winners: string[];
  ranking: PkmRank[];
};

export type PkmLegalActions = {
  takes: Partial<PkmTokens>[];
  reserves: PkmReserveSource[];
  captures: { cardId: string; payment: PkmTokens }[];
  evolutions: PkmEvolution[];
  discardCount: number;
};

export type PkmPublicPlayer = {
  id: string;
  balls: PkmTokens;
  captured: PkmCard[];
  reservedCount: number;
  score: number;
  bonuses: PkmColorCounts;
  evolutionCount: number;
};

export type PkmGameView = {
  fan?:FanView;
  variant: "korean";
  phase: PkmPhase;
  turnPlayerId: string | null;
  firstPlayerId: string;
  round: number;
  turnNumber: number;
  finalRound: boolean;
  market: Record<PkmStage, (PkmCard | null)[]>;
  deckCounts: Record<PkmStage, number>;
  supply: PkmTokens;
  players: PkmPublicPlayer[];
  own: { reserved: PkmCard[]; pokedex: number[] } | null;
  legal: PkmLegalActions | null;
  winners: string[];
  ranking: PkmRank[];
};
