import { type PkmCard, PKM_COLORS, type PkmColor } from "./types.ts";
import { type FanCatalog,type FanEntry,type FanMode,isFanMode,isFanOn } from "./fan-types.ts";
const demand=(ok:unknown,msg:string):void=>{if(!ok)throw Error(msg);};
const n=(v:unknown,max=40)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max;
const col=(v:unknown):v is PkmColor=>PKM_COLORS.includes(v as PkmColor);
const ids=new Map<string,FanEntry>();const cards=new Map<string,PkmCard>();let revision:string|null=null;
const effects=["tm","dex","potion","candy","stone","spray"] as const;
const expectedParents=[94,3,15,6,18,6,9,150,65,150,149,142,71,719,807];
export const fanEntry=(id:string)=>ids.get(id);
export const allFanEntries=()=>[...ids.values()];
export const fanCard=(id:string)=>cards.get(id);
export const fanRevision=()=>revision;
/** Only the server boot loader supplies this table once, never bundled into the client.
 * Production defaults to no catalog. A mismatching or partial catalog is rejected atomically. */
export function installPrivateFanCatalog(input:unknown,allowTest=false){
 demand(!revision,"同人目录已经锁定。请重启本机私览。");const c=input as FanCatalog;
 demand(c?.mode==="private-checked" || (allowTest&&c?.mode==="test-fixture"),"同人数据未标注为已核的本机资料。");
 demand(/^[0-9a-f]{64}$/.test(c.revision)&&typeof c.basis==="string"&&c.basis.length>6&&c.basis.length<500,"同人资料版本无效。");
 demand(Array.isArray(c.entries)&&c.entries.length===47,"需要 15 张超级进化、30 张道具和 2 张替入牌。");
 const staged=new Map<string,FanEntry>(); const ordinary=new Map<string,PkmCard>();
 for(const row of c.entries){const e=structuredClone(row);
  demand(e&&Object.keys(e).every(k=>["id","artId","kind","name","points","cost","masterCost","bonus","dex","tier","plus","parent","replaces","effect","sacrifice"].includes(k))&&e.bonus&&Object.keys(e.bonus).every(k=>k==="color"||k==="amount"),"资料含未识别的私有字段，不能送到牌桌。");
  demand(e && typeof e.id==="string" && /^fan-(mg-\d{2}|sh-\d{2}|lg-(dia|zer))$/.test(e.id)&&!staged.has(e.id),"同人卡号重叠或不合法。");
  demand(typeof e.name==="string"&&e.name.length>0&&e.name.length<=24&&!/[<>]/.test(e.name)&&n(e.points,30)&&n(e.dex,2000),"同人卡牌身份或分值无效。");
  demand(e.cost&&Object.keys(e.cost).length===5&&PKM_COLORS.every(k=>n(e.cost[k],20))&&n(e.masterCost,3)&&col(e.bonus?.color)&&n(e.bonus.amount,5),"同人捕捉费用或奖励球无效。");
  if(e.kind==="mega"){const i=Number(e.id.slice(-2)); const parent=expectedParents[i-1];demand(e.id.startsWith("fan-mg-")&&parent===e.dex&&e.artId==="mg-"+String(i).padStart(2,"0")&&e.plus===(i>10)&&e.parent===(parent===719?"fan-lg-dia":parent===807?"fan-lg-zer":"pkm-"+String(parent).padStart(3,"0")+"-1"),"超级进化前置或插画未对上。");}
  else if(e.kind==="shop"){demand(e.id.startsWith("fan-sh-")&&effects.includes(e.effect!)&&e.artId==="shop-"+e.effect&&e.tier===(e.effect==="tm"||e.effect==="dex"?1:e.effect==="candy"||e.effect==="potion"?2:3)&&e.dex===0,"商店卡归类错误。");
    demand(e.effect==="spray"?Array.isArray(e.sacrifice)&&e.sacrifice.length===2&&e.sacrifice.every(col):e.sacrifice===undefined,"道具弃牌颜色无效。");
    demand(e.effect==="dex"?e.bonus.amount===0:e.effect==="potion"?e.bonus.amount===2:e.bonus.amount===1,"道具折扣与规则不一致。");}
  else{demand(e.kind==="alternate"&&(e.id==="fan-lg-dia"&&e.dex===719&&e.replaces==="pkm-146-1"||e.id==="fan-lg-zer"&&e.dex===807&&e.replaces==="pkm-144-1")&&e.artId===e.id.slice(4),"加选普通形态替入牌不正确。");}
  staged.set(e.id,Object.freeze(e));ordinary.set(e.id,Object.freeze({id:e.id,fanArt:e.artId,dex:e.dex,name:e.name,points:e.points,bonus:e.bonus,cost:e.cost,stage:e.kind==="alternate"?"legendary":(e.tier??3),requiresMaster:e.masterCost>0,evolution:null}));
 }
 const rows=[...staged.values()];demand(rows.filter(e=>e.kind==="mega").length===15&&rows.filter(e=>e.kind==="alternate").length===2&&effects.every(t=>rows.filter(e=>e.effect===t).length===5),"同人目录数量或同类构成不一致。");
 for(const [id,e] of staged)ids.set(id,e);for(const [id,e] of ordinary)cards.set(id,e);revision=c.revision;
}
export function requireFanMode(m:unknown):asserts m is FanMode {if(!isFanMode(m))throw Error("同人模式参数无效。");if(isFanOn(m)&&!revision)throw Error("还没有已核对的本机同人卡表，不能开启此模式。");}

