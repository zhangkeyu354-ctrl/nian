import type { CoffeeState, Move } from "./engine.ts";
export const CR_EVENTS={create:"cr:create",join:"cr:join",claim:"cr:claim",act:"cr:act",update:"cr:update"} as const;
export type CrAction=Move|{type:"START"|"RESTART"}|{type:"SETTINGS";fair:boolean;starterId?:string|null}|{type:"KICK_OFFLINE"|"TRANSFER_HOST";target:string};
export type CrOffline={waiting:true;seat:number;seconds:number}|{waiting:false;seat:number;kind:"place"|"turn"};
export type CrSnapshot={offline?:CrOffline;code:string;version:number;mySeat:string|null;match:number;settings:{fair:boolean;starterId?:string|null};players:{id:string;name:string;online:boolean;host:boolean}[];view:(Omit<CoffeeState,"deck"|"discard"|"placeQueue">&{remaining:number})|null};
