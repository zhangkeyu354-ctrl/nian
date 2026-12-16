// Original court card identity and displayed value can differ between editions.
import {eligible,validSizes,type BaseEdition} from "./modes.ts";
export const ranks = [0,1,2,3,4,5,6,7,8,9] as const;
export type Rank=(typeof ranks)[number];
export const names=["间谍","侍卫","神官","男爵","侍女","王子","大臣","国王","伯爵夫人","公主"] as const;
export const counts=[2,6,2,2,2,2,2,1,1,1] as const;
const classicCounts=[0,5,2,2,2,2,0,1,1,1] as const;
const bigCounts:Record<number,readonly number[]>={
 5:[0,5,3,3,3,3,0,1,1,1],6:[0,8,3,3,3,3,0,2,1,1],
 7:[0,8,4,4,4,4,0,2,1,1],8:[0,10,4,4,4,4,0,2,1,1],
};
export const cardCounts=(edition:BaseEdition,players:number):readonly number[]=>edition==="classic"?classicCounts:edition==="big"?(bigCounts[players]??Array(10).fill(0)):counts;
export const valueFor=(card:Rank,edition:BaseEdition)=>edition==="big"&&card>=7?card-1:card;
export const deckFor=(edition:BaseEdition,players:number):Rank[]=>ranks.flatMap(rank=>Array<Rank>(cardCounts(edition,players)[rank]).fill(rank));
export const standardDeck=()=>deckFor("modern",2);
export const BIG_ROUNDS=8;
export const winThreshold=(players:number)=>[0,0,6,5,4,3,3][players]??0;
export type PublicSeat={alive:boolean;protected:boolean;discard:Rank[];favor:number};
type Seat=PublicSeat&{hand:Rank[];intel:ReadNote[]};
export type ReadNote={kind:"priest"|"baron";seat:number;seen:Rank;own?:Rank;event:number};
export type Story={id:number;kind:"played"|"out"|"miss"|"blocked"|"exchanged"|"discarded"|"reported";seat:number;card?:Rank;target?:number;guess?:Rank;reason?:"guard"|"baron"|"princess"};
export type Result={reason:"last"|"deck";roundWinners:number[];spyWinner:number|null;winners:number[];revealed:{seat:number;card:Rank}[]};
export type Game={mode?:BaseEdition;round:number;turn:number;phase:"play"|"chancellor"|"round-end"|"finished";seats:Seat[];deck:Rank[];reserve:Rank|null;exposed:Rank[];log:Story[];serial:number;result:Result|null};
export type Move={type:"PLAY";card:Rank;target?:number;guess?:Rank}|{type:"KEEP";keep:Rank;bottom:Rank[]};
export type TableView={mode:BaseEdition;round:number;turn:number;phase:Game["phase"];seats:PublicSeat[];deckCount:number;exposed:Rank[];log:Story[];result:Result|null};
export type OwnView={hand:Rank[];intel:ReadNote[];choices:{card:Rank;targets:number[];guess:boolean;thrownOut:boolean}[]};
const assert=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg);};
export const isRank=(n:unknown):n is Rank=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=9;
const otherOnly=(c:Rank)=>c===1||c===2||c===3||c===7;
function note(g:Game,e:Omit<Story,"id">){const id=++g.serial;g.log.push({id,...e});return id;}
function beginTurn(g:Game,seat:number){g.turn=seat;g.phase="play";g.seats[seat].protected=false;const next=g.deck.pop();assert(next!==undefined,"已经没有牌");g.seats[seat].hand.push(next!);}
export function setup(n:number,first:number,random:(max:number)=>number,prior?:Game,mode:BaseEdition=prior?.mode??"modern"):Game{
 assert(eligible(mode,n),"此版本需要 "+validSizes(mode));
 assert(Number.isInteger(first)&&first>=0&&first<n,"无效先手");
 const deck=deckFor(mode,n);
 for(let i=deck.length-1;i>0;i--){const j=random(i+1);assert(Number.isInteger(j)&&j>=0&&j<=i,"抽取异常");[deck[i],deck[j]]=[deck[j],deck[i]];}
 const reserve=deck.pop()!, exposed=n===2?[deck.pop()!,deck.pop()!,deck.pop()!]:[];
 const seats=Array.from({length:n},(_,i):Seat=>({hand:[deck.pop()!],alive:true,protected:false,discard:[],favor:prior?.seats[i].favor??0,intel:[]}));
 const game:Game={mode,round:(prior?.round??0)+1,turn:first,phase:"play",deck,reserve,exposed,seats,result:null,log:[],serial:prior?.serial??0};
 beginTurn(game,first);return game;
}
export function nextRound(g:Game,random:(max:number)=>number,youngest?:number){
 assert(g.phase==="round-end"&&g.result,"这局尚未结算");
 const r=g.result!,w=r.roundWinners;
 if(g.mode==="big"&&g.round===BIG_ROUNDS){
   assert(typeof youngest==="number"&&r.winners.includes(youngest),"请从好感并列第一的玩家中选最年轻者");
   return {...g,phase:"finished" as const,result:{...r,winners:[youngest!]}};
 }
 if(g.mode==="big"&&w.length>1){
   assert(typeof youngest==="number"&&w.includes(youngest),"请从本轮并列赢家中选最年轻的先手");
   return setup(g.seats.length,youngest!,random,g);
 }
 assert(youngest===undefined,"这轮无需选择并列先手");
 return setup(g.seats.length,w.length===1?w[0]:w[random(w.length)],random,g);
}
function remove(g:Game,i:number,reason:NonNullable<Story["reason"]>){
 const t=g.seats[i];t.alive=false;t.protected=false;t.discard.push(...t.hand);t.hand=[];note(g,{kind:"out",seat:i,reason});
}
function finishTurn(g:Game){
 const survivors=g.seats.flatMap((s,seat)=>s.alive?[seat]:[]);
 if(survivors.length===1||!g.deck.length){
   const reason=survivors.length===1?"last":"deck";
   const revealed=reason==="deck"?survivors.map(seat=>({seat,card:g.seats[seat].hand[0]})):[];
   const high=Math.max(...revealed.map(e=>e.card));
   const roundWinners=reason==="last"?survivors:revealed.filter(e=>e.card===high).map(e=>e.seat);
   // Only still-active players can qualify. Playing both Spies still awards a single favor.
   const spies=survivors.filter(i=>g.seats[i].discard.includes(0));
   const spyWinner=spies.length===1?spies[0]:null;
   for(const i of roundWinners)g.seats[i].favor++;
   if(spyWinner!==null)g.seats[spyWinner].favor++;
   const highFavor=Math.max(...g.seats.map(p=>p.favor));
   const big=g.mode==="big";
   const winners=g.seats.flatMap((p,i)=>(big?g.round===BIG_ROUNDS&&p.favor===highFavor:p.favor>=winThreshold(g.seats.length))?[i]:[]);
   g.result={reason,roundWinners,spyWinner,winners,revealed};g.phase=winners.length&&(!big||winners.length===1)?"finished":"round-end";return;
 }
 for(let o=1;o<=g.seats.length;o++){const i=(g.turn+o)%g.seats.length;if(g.seats[i].alive){beginTurn(g,i);return;}}
}
export function validTargets(g:Game,who:number,c:Rank):number[]{
 if(!otherOnly(c)&&c!==5)return [];
 return g.seats.flatMap((s,i)=>s.alive&&((i===who&&c===5)||(i!==who&&!s.protected))?[i]:[]);
}
export function allowedCards(g:Game,who:number):Rank[]{
 const p=g.seats[who];if(!p?.alive||g.phase!=="play"||g.turn!==who)return [];
 if(p.hand.includes(8)&&(p.hand.includes(5)||p.hand.includes(7)))return [8];
 return [...new Set(p.hand)];
}
export function apply(g:Game,who:number,m:Move):void{
 assert(g.seats[who]?.alive&&g.turn===who,"还未轮到你");
 const p=g.seats[who];
 if(m.type==="KEEP"){
   assert(g.phase==="chancellor"&&isRank(m.keep)&&Array.isArray(m.bottom)&&m.bottom.length===p.hand.length-1&&m.bottom.every(isRank),"请保留一张，并给余牌排好顺序");
   const all=[m.keep,...m.bottom].sort((a,b)=>a-b);
   assert(all.join()===p.hand.slice().sort((a,b)=>a-b).join(),"只能使用刚才手中的牌");
   p.hand=[m.keep];
   // The deck's top is the array end; bottom[i] uses physical bottom-first order.
   g.deck.unshift(...m.bottom);
   finishTurn(g);return;
 }
 assert(m.type==="PLAY"&&g.phase==="play"&&isRank(m.card)&&allowedCards(g,who).includes(m.card),"当前不能打出这张牌");
 const c=m.card,targs=validTargets(g,who,c);let target:number|undefined;
 if(otherOnly(c)||c===5){
   if(targs.length){assert(typeof m.target==="number"&&targs.includes(m.target),"请选择一位合法对象");target=m.target;}
   else assert(m.target===undefined&&m.guess===undefined,"没有合法对象，只能打出但不发动");
 }else assert(m.target===undefined,"这张牌不选择对象");
 if(c===1&&target!==undefined)assert(isRank(m.guess)&&m.guess!==1&&cardCounts(g.mode??"modern",g.seats.length)[m.guess]>0,"不能猜侍卫或本版本不包含的角色");
 else assert(m.guess===undefined,"这个行动不需要猜牌");
 p.hand.splice(p.hand.indexOf(c),1);p.discard.push(c);
 const id=note(g,{kind:"played",seat:who,card:c,target,guess:m.guess});
 const opp=target===undefined?undefined:g.seats[target];
 if(otherOnly(c)&&!opp)note(g,{kind:"blocked",seat:who,card:c});
 if(c===1&&opp){if(opp.hand[0]===m.guess)remove(g,target!,"guard");else note(g,{kind:"miss",seat:who,target});}
 if(c===2&&opp)p.intel.push({kind:"priest",seat:target!,seen:opp.hand[0],event:id});
 if(c===3&&opp){
   const a=p.hand[0],b=opp.hand[0];
   p.intel.push({kind:"baron",seat:target!,seen:b,own:a,event:id});opp.intel.push({kind:"baron",seat:who,seen:a,own:b,event:id});
   if(a!==b)remove(g,a<b?who:target!,"baron");
 }
 if(c===4)p.protected=true;
 if(c===5&&opp){
   const old=opp.hand.pop()!;opp.discard.push(old);note(g,{kind:"discarded",seat:target!,card:old});
   if(old===9)remove(g,target!,"princess");
   else {const replacement=g.deck.pop();if(replacement!==undefined)opp.hand.push(replacement);
    else {assert(g.reserve!==null,"暗置牌已经使用");opp.hand.push(g.reserve!);g.reserve=null;}}
 }
 if(c===6&&g.deck.length){
   for(let j=0;j<2&&g.deck.length;j++)p.hand.push(g.deck.pop()!);
   g.phase="chancellor";return;
 }
 if(c===7&&opp)[p.hand,opp.hand]=[opp.hand,p.hand];
 if(c===9)remove(g,who,"princess");
 finishTurn(g);
}
export function publicView(g:Game):TableView{
 return {mode:g.mode??"modern",round:g.round,turn:g.turn,phase:g.phase,seats:g.seats.map(({alive,protected:shield,discard,favor})=>({alive,protected:shield,discard:[...discard],favor})),deckCount:g.deck.length,exposed:[...g.exposed],log:g.log.map(x=>({...x})),result:g.result?structuredClone(g.result):null};
}
export function ownView(g:Game,who:number):OwnView|null{
 const p=g.seats[who];if(!p)return null;
 return {hand:[...p.hand],intel:p.intel.map(x=>({...x})),choices:allowedCards(g,who).map(card=>{const targets=validTargets(g,who,card);return {card,targets,guess:card===1&&targets.length>0,thrownOut:card===9||(card===5&&p.hand.includes(9)&&targets.length===1)}})};
}
