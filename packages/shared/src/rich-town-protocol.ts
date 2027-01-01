import type {Action,Ev,Mode,Patch,State,Table} from "../../rich-town/src/index.ts";
export const RICH_EVENTS={create:"rt:create",join:"rt:join",claim:"rt:claim",action:"rt:action",play:"rt:play",mini:"rt:mini",ack:"rt:ack",update:"rt:update",step:"rt:step",table:"rt:table",removed:"rt:removed"} as const;
/** 每种决定最多等多久，毫秒；idle 是太久没动的人之后每次只等多久。页面的倒计时和服务器用同一份。 */
export const RICH_LIMIT={act:90_000,choose:60_000,mini:100_000,table:25_000,idle:12_000} as const;
export const MAX_RICH_ROUNDS=999;
export type RichSettings={rounds?:number|null;map:number;len:"short"|"normal"|"long";end:"round"|"goal"|"knock";team:boolean;roles:boolean;/** 每人开局多少钱；老房间没有 */cash?:number;garage?:boolean;/** 自定个人或全队总资产，null 恢复自动 */target?:number|null;/** 神仙、宝箱这些要停在那格才拿到；老房间没有，就是路过也算 */exact?:boolean};
/** 候场和房间管理的操作；棋盘上的操作走 rt:play。 */
export type RichAction={type:"READY_LOBBY"}|{type:"SET";settings:Partial<RichSettings>}|{type:"ADD_BOT"}|{type:"REMOVE_BOT";target:string}|{type:"START"}|{type:"REMATCH"}|{type:"LEAVE"}|{type:"TRANSFER";target:string}|{type:"REMOVE";target:string}|{/** 选队伍；null 是不选。房主可以带 target 给电脑选 */type:"TEAM";team:number|null;target?:string}|{/** 选人物；null 是随机 */type:"LOOK";look:number|null};
export type RichPlayer={id:string;name:string;seat:number;ready:boolean;connected:boolean;bot?:boolean;/** 自己选的队，没选就没有 */team?:number;/** 自己选的人物，没选开局随机 */look?:number;/** 掉线或者太久没动，由电脑代走 */away?:boolean;/** 掉线期间电脑替他走了几个回合，本人回来就清掉 */missed?:number};
export type RichSnapshot={settlementSeat?:number;settlement?:import("../../rich-town/src/receipt.ts").RichReceipt;code:string;version:number;gameEpoch:number;mySeat:number|null;hostId:string|null;party:boolean;players:RichPlayer[];settings:RichSettings;playing:boolean;over:boolean;nextSeq?:number;serverNow:number};
/** 棋盘的一步：rev 接在 base 后面；对不上就重新要整局。 */
export type RichStep={code:string;epoch:number;base:number;rev:number;/** 走完这步以后房间的版本号；页面靠它知道自己没有漏消息 */version:number;ev:Ev[];/** 买卖股票、说话、别人先投了票这种小事：不用停下来演 */quiet?:boolean;patch?:Patch};
export type RichFull={epoch:number;rev:number;view:State;table:Table|null};
export type RichTable={code:string;epoch:number;rev:number;table:Table|null};
export type RichAck={ok:boolean;error?:string;code?:string;token?:string;playerId?:string;snapshot?:RichSnapshot;full?:RichFull|null;pending?:boolean;changed?:boolean};
export type {Action as RichMove,Mode as RichMode,State as RichState,Table as RichMiniTable,Ev as RichEv};
