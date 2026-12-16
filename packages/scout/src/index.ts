export type Card={id:string,up:number,down:number};
export type Move={type:"LOCK";flip:boolean}|{type:"SHOW";from:number;to:number}|{type:"SCOUT";end:"left"|"right";slot:number;flip:boolean}|{type:"BOTH";end:"left"|"right";slot:number;flip:boolean;from:number;to:number}|{type:"NEXT"};
export type Show={n:number,same:number,low:number};
export type RoundRow={takes:number,chips:number,left:number,penalty:number,delta:number,total:number};
export type Event={kind:"show"|"scout"|"both";actor:number;original?:number;card?:Card;slot?:number;flipped?:boolean;played?:Card[];captured:number};
export type Match={n:number;seed:number;first:number;active:number;round:number;phase:"orient"|"play"|"score"|"over";ready:boolean[];
 hands:Card[][];stage:Card[];owner:number|null;scouts:number[];reserved:Card[];captured:Card[][];
 tickets:number[];both:boolean[];points:number[];history:{by:number;why:"wentOut"|"unbeaten";rows:RoundRow[]}[];event:Event|null;revision:number};
const check=(x:unknown,m:string)=>{if(!x)throw new Error(m)};
export function deck(n:number):Card[]{
 check(Number.isInteger(n)&&n>=2&&n<=5,"需要 2–5 位玩家");const res:Card[]=[];
 for(let i=1;i<10;i++) for(let j=i+1;j<=10;j++){
  if(n===3&&j===10||(n===2||n===4)&&i===9&&j===10)continue;
  res.push({id:i+"-"+j,up:i,down:j});
 }
 return res
}
export const turnCard=(c:Card):Card=>({id:c.id,up:c.down,down:c.up});
export const turnHand=(h:readonly Card[])=>[...h].reverse().map(turnCard);
function shuffled(n:number,seed:number){
 const cs=deck(n);let x=seed|0;
 const rand=()=>{x=(x+0x6d2b79f5)|0;let t=Math.imul(x^(x>>>15),x|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296};
 for(let i=cs.length-1;i>0;i--){let j=Math.floor(rand()*(i+1));[cs[i],cs[j]]=[cs[j]!,cs[i]!]}
 return cs.map(c=>rand()<.5?c:turnCard(c))
}
const slots=<T>(n:number,fn:(i:number)=>T)=>Array.from({length:n},(_,i)=>fn(i));
function nextRound(s:Match,r:number):Match{
 const size=s.n===3?12:s.n===5?9:11;
 const cd=r===2&&s.n===2?s.reserved:shuffled(s.n,s.seed+(r-1)*0x9e3779b1);
 const first=(s.first+(r===1?0:1))%s.n;
 return {...s,first,active:first,round:r,phase:"orient",ready:slots(s.n,()=>false),hands:slots(s.n,i=>cd.slice(i*size,(i+1)*size)),
 stage:[],owner:null,scouts:[],reserved:cd.slice(s.n*size),captured:slots(s.n,()=>[]),tickets:slots(s.n,()=>s.n===2?3:0),both:slots(s.n,()=>s.n>2),event:null}
}
export function start(n:number,seed:number,first=0):Match{
 check(Number.isInteger(n)&&n>=2&&n<=5,"需要 2–5 位玩家");check(Number.isInteger(first)&&first>=0&&first<n,"首家不合法");
 return nextRound({n,seed,first,active:first,round:0,phase:"orient",ready:[],hands:[],stage:[],owner:null,scouts:[],reserved:[],captured:[],tickets:[],both:[],points:slots(n,()=>0),history:[],event:null,revision:0},1)
}
export function rank(cards:readonly Card[]):Show|null{
 const a=cards.map(c=>c.up);if(!a.length)return null;
 const same=a.every(x=>x===a[0]);const d=(a[1]??0)-(a[0]??0);
 if(!same&&(Math.abs(d)!==1||!a.slice(1).every((x,i)=>x-a[i]===d)))return null;
 return {n:a.length,same:+same,low:Math.min(...a)}
}
export function beats(x:readonly Card[],y:readonly Card[]):boolean{
 const a=rank(x),b=rank(y); if(!a)return false;if(!y.length)return true;if(!b)return false;
 return (a.n-b.n||a.same-b.same||a.low-b.low)>0
}
export function shows(h:readonly Card[],stage:readonly Card[]):[number,number][]{
 const out:[number,number][]=[];
 for(let i=0;i<h.length;i++)for(let j=i;j<h.length;j++){const a=h.slice(i,j+1);if(!rank(a))break;if(beats(a,stage))out.push([i,j])}
 return out
}
export function scoutPreview(h:readonly Card[],stage:readonly Card[],end:"left"|"right",slot:number,flip:boolean){
 check(end==="left"||end==="right","只能取演出两端");check(typeof flip==="boolean","方向不合法");
 check(stage.length,"空台不能挖角");check(Number.isInteger(slot)&&slot>=0&&slot<=h.length,"插位不合法");
 const c=stage[end==="left"?0:stage.length-1]!;
 const card=flip?turnCard(c):c;
 return {card,hand:[...h.slice(0,slot),card,...h.slice(slot)],rest:end==="left"?stage.slice(1):stage.slice(0,-1)}
}
function settle(s:Match,by:number,why:"wentOut"|"unbeaten"){
 const rows=s.hands.map((h,i)=>{
  const takes=s.captured[i]!.length,chips=s.tickets[i]!,left=h.length,penalty=why==="unbeaten"&&i===by?0:left,delta=takes+chips-penalty,total=s.points[i]!+delta;
  return {takes,chips,left,penalty,delta,total}
 });
 s.points=rows.map(x=>x.total);s.history.push({by,why,rows});s.phase=s.round===s.n?"over":"score"
}
export function winners(points:number[]){const best=Math.max(...points);return points.flatMap((p,i)=>p===best?[i]:[])}
export function partyPoints(points:number[]){return points.map(p=>points.length-points.filter(q=>q>p).length)}
export function apply(old:Match,who:number,m:Move):Match{
 check(Number.isInteger(who)&&who>=0&&who<old.n,"座位不合法");
 const s=structuredClone(old);
 const done=()=>{s.revision++;return s};
 if(m.type==="NEXT"){
  check(s.phase==="score","还不能发下一轮");
  return {...nextRound(s,s.round+1),revision:s.revision+1}
 }
 if(m.type==="LOCK"){
  check(s.phase==="orient"&&!s.ready[who]&&typeof m.flip==="boolean","已经锁定方向");
  if(m.flip)s.hands[who]=turnHand(s.hands[who]!);
  s.ready[who]=true;if(s.ready.every(Boolean))s.phase="play";
  return done()
 }
 check(s.phase==="play"&&s.active===who,"现在不是你的手番");
 check(m.type==="SHOW"||m.type==="SCOUT"||m.type==="BOTH","未知行动");
 const ev:Event={kind:m.type==="SHOW"?"show":m.type==="SCOUT"?"scout":"both",actor:who,captured:0};
 if(m.type!=="SHOW"){
  check(s.owner!==null&&s.owner!==who,"没有可挖角的对手");
  if(m.type==="BOTH")check(s.n>2&&s.both[who],"本轮联合券不可用");
  if(s.n===2)check(s.tickets[who]!>0,"没有挖角券");
  const next=scoutPreview(s.hands[who]!,s.stage,m.end,m.slot,m.flip);
  if(s.n===2)s.tickets[who]!--;else s.tickets[s.owner!]!++;
  if(m.type==="BOTH")s.both[who]=false;
  ev.original=s.owner!;ev.card=next.card;ev.slot=m.slot;ev.flipped=m.flip;s.hands[who]=next.hand;s.stage=next.rest;
 }
 if(m.type!=="SCOUT"){
  const hand=s.hands[who]!;
  check(Number.isInteger(m.from)&&Number.isInteger(m.to)&&m.from>=0&&m.to>=m.from&&m.to<hand.length,"请选相邻手牌");
  const a=hand.slice(m.from,m.to+1);
  check(rank(a),"必须是同点数或逐一递增/递减");check(beats(a,s.stage),"这组牌压不过舞台");
  ev.captured=s.stage.length;ev.played=a;
  s.captured[who]!.push(...s.stage);s.stage=a;s.hands[who]=[...hand.slice(0,m.from),...hand.slice(m.to+1)];
  s.owner=who;s.scouts=[];s.active=(who+1)%s.n;s.event=ev;
  if(!s.hands[who]!.length){settle(s,who,"wentOut");return done()}
 }else{
  s.event=ev;
  if(s.n>2){
   s.scouts.push(who);
   if(s.scouts.length===s.n-1){settle(s,s.owner!,"unbeaten");return done()}
   s.active=(who+1)%s.n
  }
 }
 if(s.n===2&&s.stage.length&&s.tickets[s.active]===0&&shows(s.hands[s.active]!,s.stage).length===0)settle(s,s.owner!,"unbeaten");
 return done()
}
export function privateView(s:Match,me:number){
 const {hands,captured,reserved,seed,event,...rest}=s;
 const projection:Event|null=event&&event.actor!==me?(({slot,flipped,card,...publicEvent})=>publicEvent)(event):event;
 return {...rest,event:projection,hand:hands[me]??[],counts:hands.map(h=>h.length),takes:captured.map(h=>h.length)}
}
export type MatchView=ReturnType<typeof privateView>;
