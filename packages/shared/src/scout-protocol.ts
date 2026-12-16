import type {Move,MatchView} from "../../scout/src/index.ts";
export const SCOUT_EVENTS={create:"scout:create",join:"scout:join",claim:"scout:claim",action:"scout:action",update:"scout:update"} as const;
export type ScoutAction=Move|{type:"READY_LOBBY"}|{type:"START"}|{type:"REMATCH"}|{type:"LEAVE"};
export type ScoutSnapshot={code:string;version:number;gameEpoch:number;mySeat:number|null;hostId:string|null;party:boolean;players:{id:string;name:string;seat:number;ready:boolean;connected:boolean}[];view:MatchView|null;nextSeq?:number;serverNow:number};
export type ScoutAck={ok:boolean;error?:string;code?:string;token?:string;playerId?:string;snapshot?:ScoutSnapshot;pending?:boolean;changed?:boolean};
