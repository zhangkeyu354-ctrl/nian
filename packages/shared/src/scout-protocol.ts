import type {Move,MatchView} from "../../scout/src/index.ts";
export const SCOUT_EVENTS={create:"scout:create",join:"scout:join",claim:"scout:claim",action:"scout:action",update:"scout:update",removed:"scout:removed"} as const;
export type ScoutAction=Move|{type:"READY_LOBBY"}|{type:"START"}|{type:"REMATCH"}|{type:"LEAVE"}|{type:"TRANSFER";target:string}|{type:"REMOVE";target:string}|{type:"ADD_BOT"}|{type:"REMOVE_BOT";target:string};
export type ScoutWait={seat:number;mode:"orient"|"play";deadline:number};
export type ScoutAutoNotice={epoch:number;round:number;revision:number;seat:number;kind:"LOCK"|"SHOW"|"SCOUT"};
export type ScoutSnapshot={code:string;version:number;gameEpoch:number;mySeat:number|null;hostId:string|null;party:boolean;players:{id:string;name:string;seat:number;ready:boolean;connected:boolean;bot?:boolean}[];view:MatchView|null;nextSeq?:number;serverNow:number;waits:ScoutWait[];automatic:ScoutAutoNotice|null};
export type ScoutAck={ok:boolean;error?:string;code?:string;token?:string;playerId?:string;snapshot?:ScoutSnapshot;pending?:boolean;changed?:boolean};
