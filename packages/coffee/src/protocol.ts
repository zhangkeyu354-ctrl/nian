import type { Move, readState } from "./engine.ts";
export const CR_EVENTS={create:"cr:create",join:"cr:join",claim:"cr:claim",act:"cr:act",update:"cr:update"} as const;
export type CrAction=Move|{type:"START"|"RESTART"}|{type:"SETTINGS";fair:boolean;starterId?:string|null;cake?:CrCakeSettings|null}|{type:"KICK_OFFLINE"|"TRANSFER_HOST"|"REMOVE_BOT";target:string}|{type:"ADD_BOT"};
export type CrOffline={waiting:true;seat:number;seconds:number}|{waiting:false;seat:number;kind:"place"|"turn"};
/** 蛋糕扩展开局选项：两杯一蛋糕、长局（不移出基础订单）、升级格 4 或 5、自选升级。 */
export type CrCakeSettings={pairs:boolean;long:boolean;slots:4|5;choose?:boolean};
export type CrSettings={fair:boolean;starterId?:string|null;cake?:CrCakeSettings|null};
export type CrView=ReturnType<typeof readState>;
export type CrSnapshot={offline?:CrOffline;code:string;version:number;mySeat:string|null;match:number;settings:CrSettings;players:{id:string;name:string;online:boolean;host:boolean;bot?:boolean}[];view:CrView|null};
