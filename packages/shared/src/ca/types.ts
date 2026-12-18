/** Cascadia base game data and wire-safe interfaces. Axial east and south-east are +q and +r. */
export const ANIMALS = ['bear','elk','salmon','hawk','fox'] as const;
export const HABITATS = ['mountain','forest','prairie','wetland','river'] as const;
export const LETTERS = ['A','B','C','D'] as const;
export type Animal = typeof ANIMALS[number];
export type Habitat = typeof HABITATS[number];
export type Letter = typeof LETTERS[number];
export type Point = { q:number; r:number };
export type Tile = { id:string; edges:[Habitat,Habitat,Habitat,Habitat,Habitat,Habitat]; allows:Animal[]; keystone:boolean };
export type Starter = { id:string; cells:(Point & {tile:Tile; rotation:number})[] };
export type Catalog = {tiles:Tile[]; starters:Starter[]};
export type Cell = Point & {tile:Tile; rotation:number; animal:Animal|null};
export type CaPlayer = {seatId:string; board:Cell[]; nature:number; turns:number};
export type CaConfig = {mode:'standard'|'family'; cards?:Partial<Record<Animal,Letter>>; familyMajority?:boolean};
export type Score = {seatId:string; wildlife:Record<Animal,number>; corridors:Record<Habitat,number>; majorities:Record<Habitat,number>; nature:number; total:number};
export type MarketPair = {tile:Tile; animal:Animal};
export type CaView = {phase:'playing'|'ended'; activeSeatId:string|null; turn:number; market:MarketPair[]; players:CaPlayer[]; mode:CaConfig['mode']; cards:Record<Animal,Letter>; familyMajority:boolean; canClearTriple:boolean; results:Score[]|null; winners:string[]};
/** Not a wire type. Never send CaState to players. */
export type CaState = Omit<CaView,'canClearTriple'> & {deck:Tile[]; bag:Animal[]; retiring:{tiles:Tile[];animals:Animal[]}; tripleUsed:boolean};
export type PlaceAction = Point & {type:'place'; tileIndex:number; tokenIndex:number; rotation:number; wildlifeAt:Point|null};
export type CaAction = PlaceAction | {type:'clear-triple'} | {type:'refresh';indices:number[]};
