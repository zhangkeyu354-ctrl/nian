import type { PkmCard, PkmColor, PkmColorCounts, PkmTokens } from "./types.ts";

export type FanMode = { mega: "off" | "classic" | "plus"; shop: boolean };
export const FAN_OFF: FanMode = Object.freeze({ mega: "off", shop: false });
export type FanTier=1|2|3;
export type FanEffect="tm"|"dex"|"potion"|"candy"|"stone"|"spray";
export type FanEntry = {
  id:string; artId:string; kind:"mega"|"shop"|"alternate"; name:string; points:number;
  cost:PkmColorCounts;masterCost:number; bonus:{color:PkmColor;amount:number}; dex:number;
  tier?:FanTier; plus?:boolean; parent?:string; replaces?:string; effect?:FanEffect; sacrifice?:PkmColor[];
};
export type FanCatalog = { revision:string; basis:string; mode:"private-checked"|"test-fixture"; entries:FanEntry[] };
export type FanPick = { id:string; copy?:string; give?:string[]; child?:FanPick };
export type FanAction =
  | {type:"takeMega"}
  | {type:"megaEvolve";fromId:string;toId:string}
  | {type:"shopReserve";source:{cardId:string}|{tier:FanTier}}
  | {type:"shopBuy";pick:FanPick;dexIds?:string[]}
  | {type:"dexCapture";cardId:string;dexIds:string[]};
export type FanState = {mode:FanMode; revision:string; idle?:number;passStreak?:number;gained?:boolean;stalemate?:boolean; megaPool:string[]; tokens:number; removed:string[];
 shop:Record<FanTier,(string|null)[]>; stacks:Record<FanTier,string[]>; };
export type FanPlayerState = {token:boolean; links:Record<string,PkmColor>};
export type FanQuote = {pay:PkmTokens;burnDex:string[]};
export type FanLegal = {
 takeMega:boolean; evolve:{fromId:string;toId:string;pay:PkmTokens}[]; reserveTiers:FanTier[]; reserveIds:string[];
 buys:{id:string; quote:FanQuote; suggested:FanPick}[];
 dexCaptures:{id:string;quote:FanQuote}[];
};
export type FanView = {mode:FanMode;tokens:number;mega:FanEntry[];shop:Record<FanTier,(FanEntry|null)[]>;
 deckCounts:Record<FanTier,number>;ownReserved:FanEntry[];privateArtPrefix?:string;
 seats:{id:string;token:boolean;owned:{entry:FanEntry;linkedColor?:PkmColor}[]}[]; legal:FanLegal|null; };
export function isFanMode(value:unknown):value is FanMode{
 return !!value && typeof value==="object" && !Array.isArray(value) && Object.keys(value).length===2 && ["off","classic","plus"].includes((value as FanMode).mega)&&typeof (value as FanMode).shop==="boolean";
}
export const isFanOn=(m:FanMode)=>m.mega!=="off"||m.shop;
export type FanBaseHooks={ bonuses:(p:import("./types.ts").PkmPlayerState)=>PkmColorCounts; card:(id:string)=>PkmCard };

