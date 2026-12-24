// 规则程序的最小类型说明：只写本站用到的部分。完整定义见 vendor/open-agricola/shared/contract/types.ts。
export type Good = "wood" | "clay" | "reed" | "stone" | "food" | "grain" | "vegetable" | "sheep" | "boar" | "cattle" | "horse" | "fuel" | "begging" | "fruit" | "cider";
export type Goods = Partial<Record<Good, number>>;
export type Tile = { row: number; col: number };
export type Animal = "sheep" | "boar" | "cattle" | "horse";
export interface Option { value: string; labelKey: string; labelParams?: Record<string, unknown>; sourceCard?: string; disabled?: boolean; disabledReasonKey?: string; effectPreview?: { kind: string; resourcesPaid?: Goods; resourcesGained?: Goods } & Record<string, unknown>; [k: string]: unknown }
export interface Zone { id: string; zoneType: "pasture" | "house" | "stable" | "card"; cardId?: string; ownerPlayerId?: string; animalOwnerPlayerId?: string; animalType: Animal | null; animalCount: number; animalCounts?: Partial<Record<Animal, number>>; capacity: number; farmPosition?: Tile; allowedAnimalTypes?: Animal[]; occupancyGroup?: string; occupiedZoneLimit?: number }
export interface Trade { sourceId: string; exchangeIndex: number; from: Goods; to: Goods; max?: number }
export type Farm =
  | { farmType: "fence"; selectableEdges: string[] }
  | { farmType: "room"; selectableTiles: Tile[]; maxSelections: number }
  | { farmType: "stable"; selectableTiles: Tile[]; maxSelections: number }
  | { farmType: "plow"; selectableTiles: Tile[] }
  | { farmType: "sow"; selectableFields: { tile: Tile; allowedCrops: string[]; sourceCard?: string; groupKey?: string }[]; minSelections?: number; maxSelections?: number; maxSeedSelections?: number };
/** 灌溉：挖水渠、放磨坊、用水果、砍树 */
export type WaterAsk =
  | { kind: "canal"; edges: string[]; canals: string[]; min: number; max: number; free: boolean }
  | { kind: "mill"; id: string; tiles: Tile[] }
  | { kind: "fruit"; tiles: Tile[]; fruit: number; cider: boolean }
  | { kind: "cut"; trees: Record<string, number> };
export interface WaterFarm { canals: string[]; trees: Record<string, number>; mills: Record<string, { id: string; goods: Partial<Record<Good | "canal", number>> }>; food: Record<string, number> }
export interface Request { kind: string; water?: WaterAsk; /** 组队：改在队友农场上弄；prices 是弄 1、2、3…处的价钱 */ partner?: { playerId: string; farm: Farm; prices: Goods[] }; /** 组队的集市 */ team?: { playerId: string; mine: Goods; theirs: Goods }; options?: Option[]; farm?: Farm; selection?: { kind: string; selectablePositions?: Tile[]; selectableCards?: string[]; minSelections?: number; maxSelections: number; validPositionGroups?: Tile[][]; allowedSelectionCounts?: number[] }; zones?: Zone[]; exchangeCatalog?: Trade[]; maxTradeTimesBySourceId?: Record<string, number>; remaining?: number; required?: number; requiredWithWoodConversion?: number; groups?: { id: string; kind: string; cardIds: string[]; keepCount: number }[]; multiSelect?: Record<string, unknown>; [k: string]: unknown }
export interface Interaction { stateId: "idle" | "wait" | "gameover"; requestKey?: string; playerIndex?: number; spaceId?: string; promptKey?: string; promptParams?: Record<string, unknown>; sourceCard?: string; request?: Request; allowedCommands: string[]; anytimeActions: { id: string; labelKey: string }[]; winners?: string[] }
export interface Farmer { id: string; isActive: boolean; isNewborn: boolean }
export interface PlayerState { id: string; name: string; color: string; resources: Record<Good, number>; workers: Farmer[]; rooms: number; houseType: "wood" | "clay" | "stone"; fields: (Tile & { stacks: { kind: string; remaining: number }[] })[]; roomTiles: Tile[]; stableTiles: Tile[]; pastures: (Tile & { id: string; tiles: Tile[]; animalType: Animal | null; animalCount: number })[]; fenceSegments: { edge: string; type: string }[]; improvements: string[]; minorHand: string[]; minorPlayed: string[]; occupationHand: string[]; occupationPlayed: string[]; startPlayer: boolean; water?: WaterFarm; [k: string]: unknown }
export interface GameState { round: number; phase: string; currentPlayerIndex: number; players: PlayerState[]; actionSpaces: { id: string; resources: Goods; takenBy?: unknown }[]; draft?: Draft | null; parentSelection?: { candidates: Record<string, { mother: string[]; father: string[] }>; [k: string]: unknown } | null; gameOver: boolean; withoutHands?: boolean; water?: { mills: { id: string; owner: string | null }[] }; [k: string]: unknown }
export interface DraftPool { occ: string[]; minor: string[] }
export interface Draft { seatOrder: string[]; stages: { kind: string; totalRounds: number; seats: Record<string, { kept: DraftPool; inbox: Record<number, DraftPool> }> }[] }
export interface Score { playerId: string; playerName: string; total: number; categories: { key: string; total: number; quantity?: number }[] }
export interface Response { ok: boolean; error?: string; state: GameState; interaction: Interaction; scores?: Score[] | null; actionAvailability?: Record<string, boolean>; /** 手牌和主要改良现在打不打得出，键是「occupation:牌」「minor:牌」「major:牌」 */ cardAvailability?: Record<string, boolean>; pastureCapacities?: Record<string, Record<string, number>>; historyLength: number }
export interface SetupOptions { playerCount: number; playerNames?: string[]; soloHandMode?: "random" | "choose-7"; draftMode?: "simultaneous"; draftPoolSize?: number; deckIds?: string[]; cardEdition?: "classic"; classicDeckIds?: string[]; enableParentCards?: boolean; draftParents?: boolean; enableThroughTheSeasons?: boolean; enableFarmersOfTheMoor?: boolean; enableMoorBalanceRules?: boolean; enableSnakeOpening?: boolean; enableTeamPlay?: boolean; /** 不发手牌 */ withoutHands?: boolean; /** 灌溉，要和不发手牌一起开 */ enableIrrigation?: boolean }
export class GameCore {
  constructor(options: { stateOrSeed?: unknown; initialStateOptions?: SetupOptions });
  state: GameState;
  getState(): Response;
  createSessionPrivateCursor(): unknown;
  withCtx<T>(fn: () => T): T;
  getAvailableActions(player: number): { spaceId: string; nameKey: string }[];
  takeAction(player: number, spaceId: string): Response;
  takeAnytimeAction(player: number, actionId: string): Response;
  takeSpecialAction(player: number, cardId: string, actionId: string, payload?: unknown): Response;
  resolveChoice(player: number, value: string, payload?: Record<string, unknown>): Response;
  commitSelectionChoice(player: number, payload: Record<string, unknown>): Response;
  submitDraftPick(playerId: string, pick: { opportunityKey: string; occCardId?: string; minorCardId?: string }): Response;
  submitSoloHandSelection(player: number, submission: unknown): Response;
  submitParentSelection(player: number, submission: { mother: string; father: string }): Response;
  quoteFenceSelection(player: number, requestKey: string, payload: { edges: string[]; partner?: boolean }): { woodCost: number; affordable: boolean; valid: boolean; error: string | null };
  undoStep(): Response;
  undoAction(): Response;
  dispose(): void;
}
export const REGISTERED_CARDS: number;
export function buildSyncPayload(core: GameCore, response: Response, visiblePlayerIds: string[]): Response & { waitingSeatIndexes?: number[] };
export function serializeSessionSnapshot(state: GameState, session: GameCore): unknown;
export function rehydrateState(raw: unknown): unknown;
export type DraftProgress = { kind: string; kept: DraftPool; pool?: DraftPool; opportunityKey?: string; round?: number; stageIndex?: number };
export function draftSeatProgress(draft: Draft, playerId: string): DraftProgress;
