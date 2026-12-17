import {apply,count,equal,grid,ingredients,preview,upgrades,type CoffeeState,type Count,type Ingredient,type Move,type Order} from "./engine.ts";

/** 胡闹咖啡厅人机：只用基础动作（走位、分杯、出餐、升级），不打蛋糕卡。 */
type Target={order:Order;tab:number};
const total=(b:Count)=>ingredients.reduce((n,k)=>n+count(b,k),0);
const within=(cup:Count,needs:Count)=>ingredients.every(k=>count(cup,k)<=count(needs,k));
function targets(s:CoffeeState,seat:number):Target[]{
 return s.seats[seat].orders.flatMap((tab,i)=>tab.map(order=>({order,tab:i})));
}
/** 一只杯子现在离某张订单有多近：做完的单按越老越急给分，半成品按完成度给分。 */
function cupValue(cup:Count,list:Target[]){
 if(!total(cup))return 0;
 let best=-3;
 for(const t of list){
  if(!within(cup,t.order.needs))continue;
  const need=total(t.order.needs),have=total(cup);
  const v=have===need?100+t.tab*25+(t.order.feature?10:0):12*have/need+t.tab*2;
  if(v>best)best=v;
 }
 return best;
}
type Pour={plan:Count[];empty:boolean[];value:number};
const doneValue=(t:Target)=>100+t.tab*25+(t.order.feature?10:0);
/** 把托盘上的原料分进三只杯子：每只杯子瞄准一张订单（或不动），挑最终局面最好的分法。 */
export function bestPour(s:CoffeeState,seat:number,tray:Count):Pour{
 const p=s.seats[seat];
 // 只看最急的 5 张单，控制计算量（服务器上每步要在几十毫秒内算完）。
 const list=targets(s,seat).sort((a,b)=>b.tab-a.tab||total(a.order.needs)-total(b.order.needs)).slice(0,5);
 const idle=p.cups.map(c=>cupValue(c,list));
 let best:Pour={plan:[{},{},{}],empty:[false,false,false],value:-Infinity};
 const plan:Count[]=[],empty:boolean[]=[];
 const pick=(i:number,left:Count,used:number,value:number)=>{
  if(i===3){if(value>best.value)best={plan:plan.map(x=>({...x})),empty:[...empty],value};return;}
  const cup=p.cups[i];
  plan[i]={};empty[i]=false;pick(i+1,left,used,value+idle[i]);
  list.forEach((t,j)=>{
   if(used&1<<j)return;
   const fits=within(cup,t.order.needs);
   for(const wipe of total(cup)?(fits?[false,true]:[true]):[false]){
    const base=wipe?{}:cup,add:Count={},rest={...left};let added=0,have=0,need=0;
    for(const k of ingredients){
     const want=count(t.order.needs,k),n=Math.min(Math.max(0,want-count(base,k)),count(rest,k));
     if(n){add[k]=n;rest[k]=count(rest,k)-n;added+=n;}
     have+=count(base,k)+n;need+=want;
    }
    if(!added&&wipe)continue;
    plan[i]=add;empty[i]=wipe;
    const v=have===need?doneValue(t):have?12*have/need+t.tab*2:0;
    pick(i+1,rest,used|1<<j,value+v);
   }
  });
 };
 pick(0,tray,0,0);
 return best;
}
function* paths(start:number,len:number,diagonal:boolean):Generator<number[]>{
 const step=(from:number)=>{
  const out:number[]=[],x=from%4,y=Math.floor(from/4);
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   if(!dx&&!dy||(!diagonal&&dx&&dy))continue;
   const nx=x+dx,ny=y+dy;if(nx>=0&&nx<4&&ny>=0&&ny<4)out.push(ny*4+nx);
  }
  return out;
 };
 const walk=function*(at:number,trail:number[]):Generator<number[]>{
  if(trail.length)yield trail;
  if(trail.length===len)return;
  for(const c of step(at))yield* walk(c,[...trail,c]);
 };
 yield* walk(start,[]);
}
function bestRoute(s:CoffeeState,seat:number):Extract<Move,{type:"ROUTE"}>|null{
 const p=s.seats[seat],held=s.cake?.fx.held,diagonal=p.upgrades.includes("diagonal")||!!s.cake?.fx.diagonal;
 let best:{move:Extract<Move,{type:"ROUTE"}>;value:number}|null=null;
 const seen=new Map<string,number>();
 for(const [pawn,at] of p.pawns.entries()){
  if(pawn===held)continue;
  for(const cells of paths(at,3,diagonal)){
   let r:ReturnType<typeof preview>;
   try{r=preview(s,pawn,cells);}catch{continue;}
   if(r.blocked||r.cost>0)continue;
   // 不同路线常常拿到同一托盘原料，算过的直接复用。
   const key=ingredients.map(k=>count(r.tray,k)).join();
   let pour=seen.get(key);if(pour===undefined){pour=bestPour(s,seat,r.tray).value;seen.set(key,pour);}
   const value=pour-cells.length*0.01;
   if(!best||value>best.value)best={move:{type:"ROUTE",pawn,cells},value};
  }
 }
 return best?.move??null;
}
function serve(s:CoffeeState,seat:number):Move{
 const p=s.seats[seat],list=targets(s,seat).sort((a,b)=>b.tab-a.tab),taken=new Set<number>();
 const orders=p.cups.map(cup=>{
  const t=list.find(x=>!taken.has(x.order.uid)&&equal(cup,x.order.needs));
  if(!t)return null;taken.add(t.order.uid);return t.order.uid;
 });
 return orders.some(x=>x!==null)?{type:"SERVE",orders}:{type:"END"};
}
/** 轮到人机时的下一步。调用方负责确认现在轮到它。 */
export function coffeeBotMove(s:CoffeeState,seat:number):Move|null{
 if(s.turn!==seat||s.phase==="finished")return null;
 const p=s.seats[seat],c=s.cake;
 if(c?.choose?.length)return {type:"TILES",picks:c.tiles.slice(0,c.slots)};
 if(s.phase==="place"){
  const used=new Set(s.seats.flatMap(x=>x.pawns));
  const wanted=new Set<Ingredient>(targets(s,seat).flatMap(t=>ingredients.filter(k=>count(t.order.needs,k)>0)));
  const free=grid.map((k,i)=>({k,i})).filter(x=>!used.has(x.i));
  const cell=(free.find(x=>wanted.has(x.k))??free[0])?.i;
  if(cell===undefined)return null;
  const cup=Math.max(0,p.cups.findIndex(x=>!total(x)));
  return {type:"PLACE",cell,cup};
 }
 if(s.phase==="route"){
  if(!s.locked&&p.done.length>=3){
   const pick=(c?(p.tiles??c.tiles):upgrades).find(u=>!p.upgrades.includes(u));
   if(pick)return {type:"UPGRADE",pick};
  }
  return bestRoute(s,seat);
 }
 if(s.phase==="pour"){const b=bestPour(s,seat,s.tray);return {type:"POUR",plan:b.plan,empty:b.empty};}
 if(s.phase==="order")return serve(s,seat);
 if(s.phase==="discard"){const hand=p.cakes??[];return {type:"DISCARD",uids:hand.slice(0,hand.length-3).map(x=>x.uid)};}
 return null;
}
/** 方便测试：在副本上试一步，确认引擎接受。 */
export function tryCoffeeBot(s:CoffeeState,seat:number){
 const m=coffeeBotMove(s,seat);if(!m)return null;
 const copy=structuredClone(s);apply(copy,seat,m);return {move:m,state:copy};
}
