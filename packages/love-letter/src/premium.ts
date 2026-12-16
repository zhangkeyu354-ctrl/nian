// AEG Premium, independent state machine composed for the local negotiation demo.
// Never index a role by its printed number: several roles intentionally share one value.
const roles = {
 1:{value:1,name:"侍卫",short:"猜一名对手的手牌点数；不能猜 1。猜中则对方退席。",small:5,large:8,faces:1},
 2:{value:2,name:"神官",short:"秘密看一位对手的手牌。",small:2,large:2,faces:2},
 3:{value:3,name:"男爵",short:"与一位对手秘密比点数。较低者退席，相同则都留下。",small:2,large:2,faces:3},
 4:{value:4,name:"侍女",short:"直到你的下一次回合开始，其他人的牌不能选择你。",small:2,large:2,faces:4},
 5:{value:5,name:"王子",short:"令一人弃牌再摸一张，可以选择自己。弃公主则直接退席。",small:2,large:2,faces:5},
 7:{value:6,name:"国王",short:"与一位对手交换手牌。",small:1,large:1,faces:7},
 8:{value:7,name:"伯爵夫人",short:"若另一张是王子或国王，本手必须打你；不用解释。",small:1,large:1,faces:8},
 9:{value:8,name:"公主",short:"不论怎样弃掉这张牌，你都立刻退席。",small:1,large:1,faces:9},
 10:{value:0,name:"刺客",short:"留在手里反制侍卫。被当作猜牌目标时，侍卫打出者退席，你公开弃刺客并换牌。",small:0,large:1,faces:0},
 11:{value:0,name:"弄臣",short:"押一名对手赢本轮；押中你另得一枚好感，即使已经退席。",small:0,large:1,faces:6},
 12:{value:2,name:"枢机",short:"交换两名玩家的手牌（可含自己），然后可以秘密查阅其中一手。",small:0,large:2,faces:2},
 13:{value:3,name:"男爵夫人",short:"秘密查看一名或两名对手的手牌。",small:0,large:2,faces:8},
 14:{value:4,name:"谄臣",short:"指定一人，只约束紧接着打出的那一张。那张若需选人，必须包含此人；不需选人，指定也结束。",small:0,large:2,faces:6},
 15:{value:5,name:"伯爵",short:"牌堆耗尽比牌时，弃牌区每张伯爵令你的手牌点数加一。",small:0,large:2,faces:3},
 16:{value:6,name:"警卫长",short:"这张牌已经在你的弃牌区时，你退席便获一枚好感。",small:0,large:1,faces:1},
 17:{value:7,name:"王太后",short:"和一名对手秘密比点数；这次较高者退席，相同无事发生。",small:0,large:1,faces:4},
 18:{value:9,name:"主教",short:"猜一名对手非侍卫的点数。猜中得一枚好感；若对局未结束，对方可换手牌。",small:0,large:1,faces:2},
} as const;
export const premiumCards=roles;
export type PCard=keyof typeof roles;
export const premiumIds=Object.keys(roles).map(Number) as PCard[];
export const premiumCount=(c:PCard,n:number)=>n>4?roles[c].large:roles[c].small;
export const premiumThreshold=(n:number)=>n===2?7:n===3?5:4;
export const premiumIsCard=(id:unknown):id is PCard=>typeof id==="number"&&Number.isInteger(id)&&Object.hasOwn(roles,id);
type Seat={alive:boolean;protected:boolean;favor:number;hand:PCard[];discard:PCard[];intel:PremiumNote[]};
export type PremiumNote={kind:"priest"|"baron"|"baroness"|"cardinal"|"queen";seat:number;seen:PCard;own?:PCard;event:number};
type PremiumReason="guard"|"baron"|"princess"|"queen"|"assassin";
export type PremiumStory={id:number;kind:"played"|"out"|"miss"|"blocked"|"exchanged"|"discarded"|"reported"|"forced"|"prediction"|"favor";seat:number;card?:PCard;target?:number;targets?:number[];guess?:number;guessNumber?:boolean;reason?:PremiumReason};
type Reply={kind:"bishop";actor:number;seat:number}|{kind:"cardinal";actor:number;seat:number;targets:number[];event:number};
export type PremiumComparison={tiedSeats:number[];shared:boolean;princessAndBishop:boolean};
export type PremiumResult={reason:"last"|"deck"|"bonus";roundWinners:number[];winners:number[];revealed:{seat:number;card:PCard;value:number;discardSum:number}[];spyWinner:null;playoff?:number[];comparison?:PremiumComparison};
export type PremiumGame={mode:"premium";round:number;turn:number;phase:"play"|"reply"|"round-end"|"finished";seats:Seat[];deck:PCard[];reserve:PCard|null;exposed:PCard[];log:PremiumStory[];serial:number;result:PremiumResult|null;forced:number|null;bet:{owner:number;target:number}|null;reply:Reply|null;finalists:number[]|null};
export type PremiumMove={type:"PLAY";card:number;target?:number;targets?:number[];guess?:number}
 |{type:"PREMIUM_REPLY";choice:"keep"|"replace"|"skip"|"view";target?:number};
export type PremiumChoice={card:PCard;targets:number[];min:number;max:number;must?:number;guess:boolean;guesses:number[];thrownOut:boolean};
function check(val:unknown,error:string):asserts val{if(!val)throw Error(error);}
function note(g:PremiumGame,e:Omit<PremiumStory,"id">){const id=++g.serial;g.log.push({id,...e});return id;}
function seatAwards(g:PremiumGame,seat:number,via:PCard){g.seats[seat].favor++;note(g,{kind:"favor",seat,card:via});}
const rank=(c:PCard)=>roles[c].value,one=(p:Seat)=>p.hand[0];
const remaining=(g:PremiumGame)=>g.seats.flatMap((s,i)=>s.alive?[i]:[]);
function begin(g:PremiumGame,seat:number){const top=g.deck.pop();check(top!==undefined,"牌堆已经用完");g.turn=seat;g.phase="play";g.seats[seat].protected=false;g.seats[seat].hand.push(top);}
export function premiumSetup(n:number,first:number,random:(max:number)=>number,prior?:PremiumGame,finalists:number[]|null=null):PremiumGame{
 check(Number.isInteger(n)&&n>=2&&n<=8,"豪华版需要2至8人");check(Number.isInteger(first)&&first>=0&&first<n,"先手不在场");
 const live=finalists??Array.from({length:n},(_,i)=>i);check(live.includes(first)&&new Set(live).size===live.length&&live.length>=2&&live.every(i=>Number.isInteger(i)&&i>=0&&i<n),"加赛座位无效");
 // Keep the original game list for an in-match playoff (AEG does not specify a change of deck).
 const deck=premiumIds.flatMap(c=>Array<PCard>(premiumCount(c,n)).fill(c));
 for(let i=deck.length-1;i>0;i--){const j=random(i+1);check(Number.isInteger(j)&&j>=0&&j<=i,"系统洗牌失败");[deck[i],deck[j]]=[deck[j],deck[i]];}
 const reserve=deck.pop()!,exposed=live.length===2?[deck.pop()!,deck.pop()!,deck.pop()!]:[];
 const seats=Array.from({length:n},(_,i):Seat=>({alive:live.includes(i),protected:false,discard:[],intel:[],hand:live.includes(i)?[deck.pop()!]:[],favor:prior?.seats[i].favor??0}));
 const g:PremiumGame={mode:"premium",round:(prior?.round??0)+1,turn:first,phase:"play",seats,deck,reserve,exposed,log:[],serial:prior?.serial??0,result:null,forced:null,bet:null,reply:null,finalists};
 begin(g,first);return g;
}
function eliminate(g:PremiumGame,seat:number,reason:PremiumReason,hadConstable=g.seats[seat].discard.includes(16)){
 const p=g.seats[seat];if(!p.alive)return;
 p.alive=false;p.protected=false;p.discard.push(...p.hand);p.hand=[];note(g,{kind:"out",seat,reason});
 if(hadConstable)seatAwards(g,seat,16);
}
function drawReplacement(g:PremiumGame,who:number){
 const c=g.deck.pop();if(c!==undefined){g.seats[who].hand.push(c);return;}
 check(g.reserve!==null,"备用牌已经使用");g.seats[who].hand.push(g.reserve);g.reserve=null;
}
function discardHand(g:PremiumGame,seat:number){
 const p=g.seats[seat],hadConstable=p.discard.includes(16),card=p.hand.pop();
 check(card!==undefined,"该座位没有手牌");p.discard.push(card);note(g,{kind:"discarded",seat,card});
 if(card===9){eliminate(g,seat,"princess",hadConstable);return;}
 drawReplacement(g,seat);
}
function leaders(g:PremiumGame){
 const survivors=remaining(g),rows=survivors.map(seat=>{
  const p=g.seats[seat],card=one(p),extra=p.discard.filter(c=>c===15).length;
  return {seat,card,value:rank(card)+extra,discardSum:p.discard.reduce((sum,d)=>sum+rank(d),0)};
 });
 // Exception is local to the final reveal. A three-way cycle is resolved by the
 // documented site ruling: remove the Bishop when both Princess and Bishop remain.
 const princessAndBishop=rows.some(r=>r.card===9)&&rows.some(r=>r.card===18);
 const candidates=princessAndBishop?rows.filter(r=>r.card!==18):rows;
 const high=Math.max(...candidates.map(r=>r.value)),tied=candidates.filter(r=>r.value===high);
 const total=Math.max(...tied.map(r=>r.discardSum));
 const win=tied.filter(r=>r.discardSum===total).map(r=>r.seat);
 return {revealed:rows,win,comparison:{tiedSeats:tied.length>1?tied.map(r=>r.seat):[],shared:win.length>1,princessAndBishop}};
}
function finish(g:PremiumGame){
 const live=remaining(g),roundEnded=live.length<=1||!g.deck.length;
 let reason:PremiumResult["reason"]="bonus",roundWinners:number[]=[],revealed:PremiumResult["revealed"]=[],comparison:PremiumComparison|undefined;
 if(roundEnded){
  reason=live.length<=1?"last":"deck";
  if(reason==="last")roundWinners=live;
  else {const x=leaders(g);roundWinners=x.win;revealed=x.revealed;comparison=x.comparison;}
  for(const i of roundWinners){g.seats[i].favor++;}
  if(g.bet&&roundWinners.includes(g.bet.target))seatAwards(g,g.bet.owner,11);
 }
 const threshold=premiumThreshold(g.seats.length);
 const reached=g.finalists?(roundEnded?roundWinners:[]):g.seats.flatMap((s,i)=>s.favor>=threshold?[i]:[]);
 if(roundEnded||reached.length){
  g.reply=null;
  const playoff=reached.length>1?reached:undefined;
  g.result={reason,roundWinners,revealed,spyWinner:null,winners:reached,playoff,comparison};
  g.phase=reached.length===1?"finished":"round-end";
  return;
 }
 for(let off=1;off<=g.seats.length;off++){const at=(g.turn+off)%g.seats.length;if(g.seats[at].alive){begin(g,at);return;}}
}
export function premiumNextRound(g:PremiumGame,random:(n:number)=>number,starter?:number){
 check(g.phase==="round-end"&&g.result,"这轮还未结束");
 const qualifying=g.result.playoff??g.result.roundWinners;
 // The physical game uses most recent date for a tied first seat. Let the room confirm it manually.
 check(!qualifying.length||qualifying.length===1||typeof starter==="number"&&qualifying.includes(starter),"请从符合条件的座位选先手");
 check(starter===undefined||qualifying.includes(starter),"此座位不是本轮的候选先手");
 const first=starter??qualifying[0]??((g.turn+1)%g.seats.length);
 return premiumSetup(g.seats.length,first,random,g,g.result.playoff??g.finalists);
}
function choice(g:PremiumGame,who:number,card:PCard):PremiumChoice{
 const other=[1,2,3,7,11,13,17,18].includes(card),any=[5,12,14].includes(card);
 let min=card===12?2:other||any?1:0,max=card===12||card===13?2:min,must:number|undefined;
 let targets=min?g.seats.flatMap((s,i)=>s.alive&&(who===i?any:!s.protected)?[i]:[]):[];
 if(min&&g.forced!==null){
  if(!targets.includes(g.forced))targets=[];
  else if(max===1)targets=[g.forced];
  else must=g.forced;
 }
 if(targets.length<min){targets=[];min=0;max=0;must=undefined;}
 else max=Math.min(max,targets.length);
 const guesses=(card===1||card===18)&&targets.length?Array.from({length:10},(_,i)=>i).filter(i=>i!==1&&(g.seats.length>=5||i>=2&&i<=8)):[];
 return {card,targets,min,max,must,guess:guesses.length>0,guesses,thrownOut:card===9};
}
function allowed(g:PremiumGame,who:number){
 const p=g.seats[who];
 if(g.phase!=="play"||g.turn!==who||!p?.alive)return [];
 if(p.hand.includes(8)&&(p.hand.includes(5)||p.hand.includes(7)))return [8] as PCard[];
 return [...new Set(p.hand)];
}
export function premiumApply(g:PremiumGame,who:number,m:PremiumMove):void{
 const p=g.seats[who];check(p?.alive,"你不在本轮");
 if(m.type==="PREMIUM_REPLY"){
  const r=g.reply;check(g.phase==="reply"&&r?.seat===who,"你不是本次回应的人");
  if(r.kind==="bishop"){
   check((m.choice==="keep"||m.choice==="replace")&&m.target===undefined,"请留牌或弃后换牌");
   if(m.choice==="replace")discardHand(g,who);
  }else{
   check(m.choice==="skip"&&m.target===undefined||m.choice==="view"&&typeof m.target==="number"&&r.targets.includes(m.target),"只能查看交换中的一手，也可跳过");
   if(m.choice==="view"){const i=m.target!;p.intel.push({kind:"cardinal",seat:i,seen:one(g.seats[i]),event:r.event});}
  }
  g.reply=null;finish(g);return;
 }
 check(m.type==="PLAY"&&premiumIsCard(m.card)&&allowed(g,who).includes(m.card),"当前不能打这张牌");
 const c=m.card,a=choice(g,who,c);
 check(!(m.targets!==undefined&&m.target!==undefined),"目标请只提交一次");
 const ids=m.targets??(m.target===undefined?[]:[m.target]);
 check(Array.isArray(ids)&&ids.length>=a.min&&ids.length<=a.max&&new Set(ids).size===ids.length&&ids.every(i=>Number.isInteger(i)&&a.targets.includes(i))&&(a.must===undefined||ids.includes(a.must)),"请选择当前可用的目标");
 check(a.guess?typeof m.guess==="number"&&a.guesses.includes(m.guess):m.guess===undefined,"请选择正确范围的点数");
 g.forced=null;p.hand.splice(p.hand.indexOf(c),1);p.discard.push(c);
 const target=ids[0],q=g.seats[target],id=note(g,{kind:"played",seat:who,card:c,target,targets:ids.length>1?ids:undefined,guess:m.guess,guessNumber:a.guess||undefined});
 if(!ids.length&&[1,2,3,5,7,11,12,13,14,17,18].includes(c))note(g,{kind:"blocked",seat:who,card:c});
 if(c===9)eliminate(g,who,"princess");
 if(c===4)p.protected=true;
 if(c===1&&q){
  if(one(q)===10){eliminate(g,who,"assassin");discardHand(g,target);}
  else if(rank(one(q))===m.guess)eliminate(g,target,"guard");
  else note(g,{kind:"miss",seat:who,target});
 }
 if((c===2||c===13)&&ids.length)ids.forEach(i=>p.intel.push({kind:c===2?"priest":"baroness",event:id,seat:i,seen:one(g.seats[i])}));
 if((c===3||c===17)&&q){
  const own=one(p),seen=one(q),kind=c===3?"baron":"queen";
  p.intel.push({kind,seat:target,seen,own,event:id});q.intel.push({kind,seat:who,seen:own,own:seen,event:id});
  if(rank(own)!==rank(seen))eliminate(g,(c===3?rank(own)<rank(seen):rank(own)>rank(seen))?who:target,kind);
 }
 if(c===5&&q)discardHand(g,target);
 if(c===7&&q)[p.hand,q.hand]=[q.hand,p.hand];
 if(c===11&&q){g.bet={owner:who,target};note(g,{kind:"prediction",seat:who,target,card:c});}
 if(c===12&&ids.length===2){
  const q2=g.seats[ids[1]];[q.hand,q2.hand]=[q2.hand,q.hand];
  note(g,{kind:"exchanged",seat:who,targets:[...ids],card:c});
  g.phase="reply";g.reply={kind:"cardinal",actor:who,seat:who,targets:ids,event:id};return;
 }
 if(c===14&&q){g.forced=target;note(g,{kind:"forced",seat:who,target,card:c});}
 if(c===18&&q){
  if(rank(one(q))===m.guess){
   seatAwards(g,who,18);
   if(!g.finalists&&p.favor>=premiumThreshold(g.seats.length)){
    g.result={reason:"bonus",winners:[who],roundWinners:[],revealed:[],spyWinner:null};g.phase="finished";return;
   }
   g.phase="reply";g.reply={kind:"bishop",actor:who,seat:target};return;
  }
  note(g,{kind:"miss",seat:who,target});
 }
 finish(g);
}
export function premiumPublicView(g:PremiumGame){
 return {mode:g.mode,round:g.round,turn:g.reply?.seat??g.turn,phase:g.phase,seats:g.seats.map(p=>({alive:p.alive,protected:p.protected,discard:[...p.discard],favor:p.favor,bet:g.bet?.target===g.seats.indexOf(p)||undefined,forced:g.forced===g.seats.indexOf(p)||undefined})),deckCount:g.deck.length,exposed:[...g.exposed],log:structuredClone(g.log),result:g.result?structuredClone(g.result):null,reply:g.reply?{kind:g.reply.kind,seat:g.reply.seat}:null,finalists:g.finalists?.slice()??null};
}
export function premiumOwnView(g:PremiumGame,who:number){
 const p=g.seats[who];if(!p)return null;
 return {hand:[...p.hand],intel:structuredClone(p.intel),choices:allowed(g,who).map(c=>choice(g,who,c)),reply:g.reply?.seat===who?structuredClone(g.reply):null};
}
