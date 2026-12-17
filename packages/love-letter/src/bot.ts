import {cardCounts,ownView,valueFor,type Game,type Move,type Rank} from "./engine.ts";
import {premiumCards,premiumCount,premiumIds,premiumOwnView,type PCard,type PremiumGame,type PremiumMove} from "./premium.ts";

/** 情书人机：按场上公开信息和自己看过的牌做简单判断。随机数只用来在同分时挑人。 */
type Note={kind:string;seat:number;seen:number;event:number};
type Story={id:number;kind:string;seat:number;target?:number;targets?:number[]};
/** 自己看过、而且之后那个人手牌没变过的牌。 */
function known(log:readonly Story[],intel:readonly Note[],seat:number){
 const last=[...intel].reverse().find(n=>n.seat===seat);
 if(!last)return undefined;
 const changed=log.some(e=>e.id>last.event&&(e.seat===seat&&(e.kind==="played"||e.kind==="discarded")||(e.kind==="played"||e.kind==="exchanged")&&(e.target===seat||e.targets?.includes(seat))&&e.seat!==seat));
 return changed?undefined:last.seen;
}
/** 还没露面的牌：总牌减去所有弃牌、明牌和自己手牌。按剩余张数从多到少。 */
function likely(all:Map<number,number>,gone:readonly number[],mine:readonly number[]){
 const left=new Map(all);for(const c of [...gone,...mine])left.set(c,(left.get(c)??0)-1);
 return [...left].filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]).map(([c])=>c);
}
const pickOne=<T,>(xs:readonly T[],rand:(n:number)=>number)=>xs[rand(xs.length)];

export function loveLetterBotMove(g:Game,seat:number,rand:(n:number)=>number):Move|null{
 if(g.turn!==seat||!g.seats[seat]?.alive)return null;
 const me=g.seats[seat],mode=g.mode??"modern",value=(c:Rank)=>valueFor(c,mode);
 if(g.phase==="chancellor"){
  const sorted=[...me.hand].sort((a,b)=>value(b)-value(a));
  return {type:"KEEP",keep:sorted[0]!,bottom:sorted.slice(1)};
 }
 if(g.phase!=="play")return null;
 const view=ownView(g,seat)!;
 const counts=cardCounts(mode,g.seats.length);
 const all=new Map<number,number>(counts.map((n,c)=>[c,n]));
 const gone=[...g.seats.flatMap(s=>s.discard),...g.exposed];
 const intel=me.intel as Note[];
 const knownOf=(i:number)=>known(g.log,intel,i) as Rank|undefined;
 let best:{move:Move;score:number}|null=null;
 for(const ch of view.choices){
  const other=me.hand.find((c,i)=>i!==me.hand.indexOf(ch.card))??ch.card;
  const opp=ch.targets.filter(t=>t!==seat);
  let score=-value(ch.card),move:Move={type:"PLAY",card:ch.card};
  if(ch.card===9)score-=100;
  if(ch.targets.length){
   const knownTargets=opp.filter(t=>knownOf(t)!==undefined);
   let target=pickOne(opp.length?opp:ch.targets,rand)!;
   if(ch.card===1){
    const hit=knownTargets.find(t=>knownOf(t)!==1);
    if(hit!==undefined){target=hit;score+=20;}
    const guess=(hit!==undefined?knownOf(hit):likely(all,gone,me.hand).find(c=>c!==1&&counts[c]>0)) as Rank|undefined;
    move={type:"PLAY",card:1,target,guess:guess??2};
   }else{
    if(ch.card===3){
     const beat=knownTargets.find(t=>value(knownOf(t)!)<value(other));
     if(beat!==undefined){target=beat;score+=15;}else score+=value(other)>=5?2:-6;
    }
    if(ch.card===5){
     // 王子：对手手里是公主最好；自己留着公主时绝不点自己。
     const princess=knownTargets.find(t=>knownOf(t)===9);
     if(princess!==undefined){target=princess;score+=25;}
     if(!opp.length&&other===9)score-=50;
    }
    if(ch.card===7)score+=value(other)<=3?2:-4;
    move={type:"PLAY",card:ch.card,target};
   }
  }
  if(!best||score>best.score)best={move,score};
 }
 return best?.move??null;
}

export function premiumBotMove(g:PremiumGame,seat:number,rand:(n:number)=>number):PremiumMove|null{
 if(g.phase==="reply"&&g.reply?.seat===seat){
  if(g.reply.kind==="bishop")return {type:"PREMIUM_REPLY",choice:"keep"};
  const other=g.reply.targets.find(t=>t!==seat);
  return other===undefined?{type:"PREMIUM_REPLY",choice:"skip"}:{type:"PREMIUM_REPLY",choice:"view",target:other};
 }
 if(g.phase!=="play"||g.turn!==seat||!g.seats[seat]?.alive)return null;
 const me=g.seats[seat],view=premiumOwnView(g,seat)!;
 const value=(c:PCard)=>premiumCards[c].value;
 const all=new Map<number,number>();
 for(const c of premiumIds){const v=value(c);all.set(v,(all.get(v)??0)+premiumCount(c,g.seats.length));}
 const gone=[...g.seats.flatMap(s=>s.discard),...g.exposed].map(value);
 const intel=me.intel as Note[];
 const knownOf=(i:number)=>{const c=known(g.log,intel,i);return c===undefined?undefined:c as PCard;};
 let best:{move:PremiumMove;score:number}|null=null;
 for(const ch of view.choices){
  const other=me.hand.find((c,i)=>i!==me.hand.indexOf(ch.card))??ch.card;
  let score=-value(ch.card);
  if(ch.card===9)score-=100;
  if(ch.card===10)score-=3; // 刺客留在手里更有用
  const opp=ch.targets.filter(t=>t!==seat);
  const targets:number[]=[];
  if(ch.min>0){
   if(ch.must!==undefined)targets.push(ch.must);
   const pool=(opp.length?opp:ch.targets).filter(t=>!targets.includes(t));
   const knownT=pool.filter(t=>knownOf(t)!==undefined);
   if((ch.card===1||ch.card===18)&&knownT.length){
    const t=knownT.find(x=>value(knownOf(x)!)!==1);if(t!==undefined){targets.push(t);score+=20;}
   }
   if(ch.card===3||ch.card===17){
    const t=knownT.find(x=>ch.card===3?value(knownOf(x)!)<value(other):value(knownOf(x)!)>value(other));
    if(t!==undefined){targets.push(t);score+=15;}else score+=ch.card===3?(value(other)>=5?2:-6):(value(other)<=3?2:-6);
   }
   if(ch.card===5){const t=knownT.find(x=>knownOf(x)===9);if(t!==undefined){targets.push(t);score+=25;}if(!opp.length&&other===9)score-=50;}
   while(targets.length<ch.min){
    const rest=(opp.length?opp:ch.targets).filter(t=>!targets.includes(t));
    const fallback=ch.targets.filter(t=>!targets.includes(t));
    const t=pickOne(rest.length?rest:fallback,rand);if(t===undefined)break;targets.push(t);
   }
  }
  const move:PremiumMove={type:"PLAY",card:ch.card};
  if(targets.length===1)move.target=targets[0];else if(targets.length>1)move.targets=targets;
  if(ch.guess){
   const t=targets[0],k=t===undefined?undefined:knownOf(t);
   const guess=k!==undefined&&ch.guesses.includes(value(k))?value(k):likely(all,gone,me.hand.map(value)).find(v=>ch.guesses.includes(v))??ch.guesses[0];
   move.guess=guess;
  }
  if(!best||score>best.score)best={move,score};
 }
 return best?.move??null;
}
