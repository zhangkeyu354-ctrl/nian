/** Cascadia base game data and wire-safe interfaces. Axial east and south-east are +q and +r. */
import type {LandmarkCard, LandmarkScore, LandmarkView} from './landmark-types.ts';
import type {CaScenarioId} from './scenario-catalog.ts';
import type {CaScenarioResult} from './scenario-scoring.ts';
import type {QuickAction, QuickStock, QuickView} from './quick.ts';

export const ANIMALS = ['bear','elk','salmon','hawk','fox'] as const;
export const HABITATS = ['mountain','forest','prairie','wetland','river'] as const;
export const BASE_LETTERS = ['A','B','C','D'] as const;
export const LETTERS = [...BASE_LETTERS,'E','F','G'] as const;
export const CA_MODES = ['standard','family','intermediate'] as const;
export type CaMode = typeof CA_MODES[number];
export const isCaMode = (mode:unknown):mode is CaMode => CA_MODES.some(m=>m===mode);
export type Animal = typeof ANIMALS[number];
export type Habitat = typeof HABITATS[number];
export type Letter = typeof LETTERS[number];
export type Point = { q:number; r:number };
export type Tile = { id:string; edges:[Habitat,Habitat,Habitat,Habitat,Habitat,Habitat]; allows:Animal[]; keystone:boolean };
export type Starter = { id:string; cells:(Point & {tile:Tile; rotation:number})[] };
export type Catalog = {tiles:Tile[]; starters:Starter[]};
export type Cell = Point & {tile:Tile; rotation:number; animal:Animal|null; landmark?:LandmarkCard};
export type CaPlayer = {seatId:string; board:Cell[]; nature:number; turns:number};
export type CaConfig = {mode:CaMode; scenarioId?:CaScenarioId; quick?:boolean; cards?:Partial<Record<Animal,Letter>>; familyMajority?:boolean; landmarks?:boolean; expansionTiles?:boolean; expansionWildlife?:boolean};
export type Score = {seatId:string; wildlife:Record<Animal,number>; corridors:Record<Habitat,number>; majorities:Record<Habitat,number>; nature:number; total:number; landmarks?:LandmarkScore[]; corridorBonuses?:Record<Habitat,number>};
export type MarketPair = {tile:Tile; animal:Animal};
export type CaView = {phase:'playing'|'ended'; activeSeatId:string|null; turn:number; market:MarketPair[]; players:CaPlayer[]; mode:CaConfig['mode']; cards:Record<Animal,Letter>; familyMajority:boolean; canClearTriple:boolean; results:Score[]|null; winners:string[]; landmarks?:LandmarkView; expansionTiles?:true; expansionWildlife?:true; scenarioId?:CaScenarioId; scenarioResults?:CaScenarioResult[]; quick?:QuickView};
/** Not a wire type. Never send CaState to players. */
export type CaState = Omit<CaView,'canClearTriple'|'scenarioResults'|'quick'> & {quickStock?:QuickStock; deck:Tile[]; bag:Animal[]; retiring:{tiles:Tile[];animals:Animal[]}; tripleUsed:boolean};
export type PlaceAction = Point & {type:'place'; tileIndex:number; tokenIndex:number; rotation:number; wildlifeAt:Point|null; landmarkCardId?:string};
export type SetupKeystoneAction = Point & {type:'setup-keystone'; tileIndex:number; rotation:number};
export type CaAction = PlaceAction | SetupKeystoneAction | QuickAction | {type:'clear-triple'} | {type:'refresh';indices:number[]};
