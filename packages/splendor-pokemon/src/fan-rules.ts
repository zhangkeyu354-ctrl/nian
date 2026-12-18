import { allFanEntries, fanEntry, fanRevision, requireFanMode } from "./fan-catalog.ts";
import { type FanAction,type FanBaseHooks,type FanEntry,type FanLegal,type FanMode,type FanPick,type FanQuote,type FanTier,type FanView,isFanOn } from "./fan-types.ts";
import { PKM_BALLS,PKM_COLORS,PKM_STAGES,type PkmCard,type PkmColor,type PkmGameState,type PkmPlayerState,type PkmTokens } from "./types.ts";
const tiers=[1,2,3] as const;
const tierMap=<T>(fn:(n:FanTier)=>T):Record<FanTier,T>=>({1:fn(1),2:fn(2),3:fn(3)});
const need=(yes:unknown,why:string):void=>{if(!yes)throw Error(why);};
export function initFan(s:PkmGameState,mode:FanMode,shuffle:(a:string[])=>string[]){
 requireFanMode(mode);if(!isFanOn(mode))return;
 const rows=allFanEntries();const mega=mode.mega!=="off";
 const stacks=tierMap(tier=>mode.shop?shuffle(rows.filter(e=>e.kind==="shop"&&e.tier===tier).map(e=>e.id)):[]);
 s.fan={mode:{...mode},revision:fanRevision()!,tokens:mega?4:0,megaPool:mega?rows.filter(e=>e.kind==="mega"&&(mode.mega==="plus"||!e.plus)).map(e=>e.id):[],shop:tierMap(t=>mode.shop?stacks[t].splice(0,2):[]),stacks,removed:[]};
 for(const p of s.players)p.fan={token:false,links:{}};
 if(mode.mega==="plus"){
  const swap=new Map(rows.filter(r=>r.kind==="alternate").map(r=>[r.replaces,r.id]));const rep=(id:string)=>swap.get(id)??id;
  s.decks.legendary=s.decks.legendary.map(rep);s.market.legendary=s.market.legendary.map(x=>x===null?null:rep(x));s.market.legendary.push(s.decks.legendary.shift()??null);
 }
}
export function fanColor(p:PkmPlayerState,c:PkmCard):PkmColor|null{const e=fanEntry(c.id);if(!e)return c.bonus.color;if(e.effect==="dex")return null;if(e.effect==="tm"||e.effect==="candy")return p.fan?.links[e.id]??null;return e.bonus.color;}
export const fanItem=(id:string)=>fanEntry(id)?.kind==="shop";
const visibleOrdinary=(s:PkmGameState)=>PKM_STAGES.flatMap(t=>s.market[t].filter((id):id is string=>id!==null));
const visibleShop=(s:PkmGameState)=>tiers.flatMap(t=>s.fan!.shop[t].filter((id):id is string=>id!==null));
const ownDices=(p:PkmPlayerState)=>p.captured.filter(id=>fanEntry(id)?.effect==="dex");
const bases=(p:PkmPlayerState,h:FanBaseHooks)=>p.captured.filter(id=>fanColor(p,h.card(id))!==null);
function quote(p:PkmPlayerState,c:PkmCard,h:FanBaseHooks,ids:string[]=[]):FanQuote|null{
 if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!p.captured.includes(id)||fanEntry(id)?.effect!=="dex"))return null;
 const d=h.bonuses(p);const pay:PkmTokens={red:0,blue:0,black:0,pink:0,yellow:0,master:0};let gap=fanEntry(c.id)?.masterCost??Number(c.requiresMaster);
 for(const color of PKM_COLORS){const due=Math.max(0,c.cost[color]-d[color]);pay[color]=Math.min(due,p.balls[color]);gap+=due-pay[color];}
 // 先付手里同色球；虚拟大师球只补缺口，多余作废。
 let credits=2*ids.length;const essential=Math.min(credits,gap);gap-=essential;credits-=essential;pay.master=gap;
 if(gap>p.balls.master)return null;
 return {pay,burnDex:[...ids]};
}
function bestQuote(p:PkmPlayerState,c:PkmCard,h:FanBaseHooks){const dex=ownDices(p);for(let n=0;n<=dex.length;n++){const q=quote(p,c,h,dex.slice(0,n));if(q)return q;}return null;}
function drop(p:PkmPlayerState,s:PkmGameState,id:string){const i=p.captured.indexOf(id);need(i>=0,"只能弃掉自己的场上牌。");p.captured.splice(i,1);delete p.fan!.links[id];s.fan!.removed.push(id);}
function pay(p:PkmPlayerState,s:PkmGameState,q:FanQuote){for(const id of q.burnDex)drop(p,s,id);for(const c of PKM_BALLS){p.balls[c]-=q.pay[c];s.supply[c]+=q.pay[c];}}
function consume(s:PkmGameState,p:PkmPlayerState,id:string){const r=p.reserved.indexOf(id);if(r>=0){p.reserved.splice(r,1);return;}const e=fanEntry(id);if(e?.kind==="shop"){const t=e.tier!,idx=s.fan!.shop[t].indexOf(id);need(idx>=0,"道具已经不在柜台。");s.fan!.shop[t][idx]=s.fan!.stacks[t].shift()??null;return;}const t=PKM_STAGES.find(t=>s.market[t].includes(id));need(t!==undefined,"目标牌不在明置区。");const idx=s.market[t!].indexOf(id);s.market[t!][idx]=s.decks[t!].shift()??null;}
function sacrifice(p:PkmPlayerState,entry:FanEntry,h:FanBaseHooks,chosen?:string[]):string[]|null{
 const req=entry.sacrifice!;const get=(id:string)=>fanColor(p,h.card(id));if(chosen){if(chosen.length!==2||chosen[0]===chosen[1]||!chosen.every(id=>p.captured.includes(id)))return null;
 const cols=chosen.map(get);return ((cols[0]===req[0]&&cols[1]===req[1])||(cols[1]===req[0]&&cols[0]===req[1]))?chosen:null;}
 for(const a of p.captured)if(get(a)===req[0])for(const b of p.captured)if(b!==a&&get(b)===req[1])return [a,b];return null;
}
const childLevel=(e:FanEntry)=>e.effect==="stone"?2:e.effect==="candy"?1:0;
function childIds(s:PkmGameState,p:PkmPlayerState,e:FanEntry,h:FanBaseHooks):string[]{
 const t=childLevel(e);if(!t)return [];return [...s.market[t],...s.fan!.shop[t]].filter((id):id is string=>id!==null).filter(id=>{const k=fanEntry(id);return !(k?.effect==="tm"||k?.effect==="candy")||bases(p,h).length>0;});
}
function plan(s:PkmGameState,p:PkmPlayerState,id:string,h:FanBaseHooks):FanPick|null{
 const e=fanEntry(id);if(e?.kind!=="shop")return{id};const o:FanPick={id};
 if(e.effect==="tm"||e.effect==="candy"){const own=bases(p,h)[0];if(!own)return null;o.copy=own;}
 if(e.effect==="spray"){const all=sacrifice(p,e,h);if(!all)return null;o.give=all;}
 for(const ch of childIds(s,p,e,h)){const sub=plan(s,p,ch,h);if(sub){o.child=sub;break;}}return o;
}
function validatePick(s:PkmGameState,p:PkmPlayerState,pick:FanPick,h:FanBaseHooks,depth=0){
 need(pick&&typeof pick==="object"&&typeof pick.id==="string"&&depth<=2,"道具选择无效。");const e=fanEntry(pick.id);
 if(!e||e.kind!=="shop"){need(!pick.child&&!pick.copy&&!pick.give,"普通宝可梦没有附加道具选择。");return;}
 if(e.effect==="tm"||e.effect==="candy")need(!!pick.copy&&bases(p,h).includes(pick.copy),"请选购买前自己场上有颜色的牌。");else need(!pick.copy,"这个道具不能复制折扣。");
 if(e.effect==="spray")need(Array.isArray(pick.give)&&sacrifice(p,e,h,pick.give),"请选择两张不同且颜色吻合的牌。");else need(!pick.give,"此道具不弃场上牌。");
 const allowed=childIds(s,p,e,h);if(allowed.length){need(pick.child&&allowed.includes(pick.child.id),"请选购买前明置的正确等级的赠牌。");validatePick(s,p,pick.child!,h,depth+1);}else need(!pick.child,"目前没有可拿的赠牌。");
}
function award(s:PkmGameState,p:PkmPlayerState,pick:FanPick,h:FanBaseHooks,original:PkmPlayerState){
 const e=fanEntry(pick.id);if(pick.give)for(const id of pick.give)drop(p,s,id);
 if(pick.copy)p.fan!.links[pick.id]=fanColor(original,h.card(pick.copy))!;
 consume(s,p,pick.id);p.captured.push(pick.id);if(pick.child)award(s,p,pick.child,h,original);
}
export function fanLegal(s:PkmGameState,p:PkmPlayerState,h:FanBaseHooks):FanLegal{
 const f=s.fan!,turn=s.turnPlayerId===p.id,acting=turn&&s.phase==="action";const shop=acting&&f.mode.shop;
 const reserve=shop&&p.reserved.length<3;
 const r:FanLegal={takeMega:acting&&f.mode.mega!=="off"&&!p.fan?.token&&f.tokens>0,evolve:[],reserveTiers:reserve?tiers.filter(t=>f.stacks[t].length>0):[],reserveIds:reserve?visibleShop(s):[],buys:[],dexCaptures:[]};
 if(turn&&s.phase==="evolution"&&p.fan?.token){for(const id of f.megaPool){const e=fanEntry(id)!;if(p.captured.includes(e.parent!)){const q=quote(p,h.card(id),h,[]);if(q)r.evolve.push({fromId:e.parent!,toId:id,pay:q.pay});}}}
 if(shop){for(const id of [...visibleShop(s),...p.reserved.filter(fanItem)]){const e=fanEntry(id)!,suggested=plan(s,p,id,h);if(!suggested)continue;
  const q=e.effect==="spray"?{pay:{red:0,blue:0,black:0,pink:0,yellow:0,master:0},burnDex:[]}:bestQuote(p,h.card(id),h);if(q)r.buys.push({id,quote:q,suggested});}
  const dex=ownDices(p);if(dex.length)for(const id of [...visibleOrdinary(s),...p.reserved.filter(x=>!fanItem(x))]){const q=bestQuote(p,h.card(id),h);if(q)r.dexCaptures.push({id,quote:quote(p,h.card(id),h,q.burnDex.length?q.burnDex:[dex[0]])!});}
 }return r;
}
export function hasMegaEvolution(s:PkmGameState,p:PkmPlayerState,h:FanBaseHooks){return !!s.fan&&!!p.fan?.token&&s.fan.megaPool.some(id=>p.captured.includes(fanEntry(id)!.parent!)&&quote(p,h.card(id),h,[])!==null);}
export function fanQualified(s:PkmGameState,p:PkmPlayerState,score:number,h:FanBaseHooks){if(!s.fan||s.fan.mode.mega==="off")return score>=18;const b=h.bonuses(p);return score>=20&&PKM_COLORS.every(c=>b[c]>0)&&p.captured.some(id=>fanEntry(id)?.kind==="mega");}
export function applyFan(s:PkmGameState,p:PkmPlayerState,a:FanAction,h:FanBaseHooks):"main"|"evolved" {
 need(s.fan&&p.fan,"本桌没有开启同人扩展。");const f=s.fan!;const legal=fanLegal(s,p,h);
 if(a.type==="megaEvolve"){const valid=legal.evolve.find(e=>e.toId===a.toId&&e.fromId===a.fromId);need(valid,"没有此变身路线、代币或所需的球。");
  pay(p,s,{pay:valid!.pay,burnDex:[]});p.captured[p.captured.indexOf(a.fromId)]=a.toId;p.tucked.push(a.fromId);p.fan!.token=false;f.tokens++;f.megaPool.splice(f.megaPool.indexOf(a.toId),1);return "evolved";}
 need(s.phase==="action","请先完成回合末操作。");
 if(a.type==="takeMega"){need(legal.takeMega,"每人限持一枚，且共用区须有代币。");f.tokens--;p.fan!.token=true;return "main";}
 need(f.mode.shop,"本桌没有开启道具商店。");
 if(a.type==="shopReserve"){need(a.source&&typeof a.source==="object","请选择道具或道具牌堆。");let id:string;
  if("cardId" in a.source){id=a.source.cardId;need(legal.reserveIds.includes(id),"不能预订这张道具。");consume(s,p,id);}
  else{const t=a.source.tier;need(legal.reserveTiers.includes(t),"道具堆空了，或预订已满。");id=f.stacks[t].shift()!;}
  p.reserved.push(id);if(s.supply.master){s.supply.master--;p.balls.master++;}return "main";}
 if(a.type==="dexCapture"){need(Array.isArray(a.dexIds)&&a.dexIds.length>0&&[...visibleOrdinary(s),...p.reserved.filter(id=>!fanItem(id))].includes(a.cardId),"请选择可捕捉的牌和自己已持有的图鉴。");
  const q=quote(p,h.card(a.cardId),h,a.dexIds);need(q,"购买前的图鉴或实球不足。");pay(p,s,q!);consume(s,p,a.cardId);p.captured.push(a.cardId);return "main";}
 need(a.type==="shopBuy"&&a.pick&&[...visibleShop(s),...p.reserved.filter(fanItem)].includes(a.pick.id),"只能购买柜台或自己预订的道具。");
 const e=fanEntry(a.pick.id)!,dex=a.dexIds??[];validatePick(s,p,a.pick,h);const old=structuredClone(p);
 if(e.effect==="spray"){need(dex.length===0,"驱虫喷雾不能消耗图鉴。");}else{const q=quote(p,h.card(e.id),h,dex);need(q,"球或购买前的图鉴不够。");pay(p,s,q!);}
 award(s,p,a.pick,h,old);return "main";
}
export function exposeFan(s:PkmGameState,viewer:string|null,h:FanBaseHooks):FanView{
 const f=s.fan!,p=s.players.find(n=>n.id===viewer);const copy=(id:string)=>structuredClone(fanEntry(id)!);
 return {mode:{...f.mode},tokens:f.tokens,mega:f.megaPool.map(copy),shop:tierMap(t=>f.shop[t].map(id=>id===null?null:copy(id))),deckCounts:tierMap(t=>f.stacks[t].length),
 ownReserved:p?p.reserved.filter(fanItem).map(copy):[],seats:s.players.map(pl=>({id:pl.id,token:!!pl.fan?.token,owned:pl.captured.filter(id=>fanEntry(id)&&fanEntry(id)?.kind!=="alternate").map(id=>({entry:copy(id),...(pl.fan?.links[id]?{linkedColor:pl.fan.links[id]}:{})}))})),
 legal:p&&s.turnPlayerId===p.id?fanLegal(s,p,h):null};
}

