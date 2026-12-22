import type {Action,Ev,Mode,Patch,State,Table} from "../../rich-town/src/index.ts";
export const RICH_EVENTS={create:"rt:create",join:"rt:join",claim:"rt:claim",action:"rt:action",play:"rt:play",mini:"rt:mini",ack:"rt:ack",update:"rt:update",step:"rt:step",table:"rt:table",removed:"rt:removed"} as const;
export type RichSettings={map:number;len:"short"|"normal"|"long";end:"round"|"goal"|"knock";team:boolean;roles:boolean};
/** 候场和房间管理的操作；棋盘上的操作走 rt:play。 */
export type RichAction={type:"READY_LOBBY"}|{type:"SET";settings:Partial<RichSettings>}|{type:"ADD_BOT"}|{type:"REMOVE_BOT";target:string}|{type:"START"}|{type:"REMATCH"}|{type:"LEAVE"}|{type:"TRANSFER";target:string}|{type:"REMOVE";target:string};
export type RichPlayer={id:string;name:string;seat:number;ready:boolean;connected:boolean;bot?:boolean;/** 掉线或者太久没动，由电脑代走 */away?:boolean};
export type RichSnapshot={code:string;version:number;gameEpoch:number;mySeat:number|null;hostId:string|null;party:boolean;players:RichPlayer[];settings:RichSettings;playing:boolean;over:boolean;nextSeq?:number;serverNow:number};
/** 棋盘的一步：rev 接在 base 后面；对不上就重新要整局。 */
export type RichStep={code:string;epoch:number;base:number;rev:number;ev:Ev[];patch?:Patch};
export type RichFull={epoch:number;rev:number;view:State;table:Table|null};
export type RichTable={code:string;epoch:number;rev:number;table:Table|null};
export type RichAck={ok:boolean;error?:string;code?:string;token?:string;playerId?:string;snapshot?:RichSnapshot;full?:RichFull|null;pending?:boolean;changed?:boolean};
export type {Action as RichMove,Mode as RichMode,State as RichState,Table as RichMiniTable,Ev as RichEv};
