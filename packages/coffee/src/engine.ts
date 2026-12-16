import { demoMenu } from "./menu.ts";
export const ingredients = ["coffee","milk","steam","ice","chocolate","caramel","tea","water"] as const;
export type Ingredient=(typeof ingredients)[number];
export type Count=Partial<Record<Ingredient,number>>;
export const grid:Ingredient[]=["ice","caramel","steam","coffee","coffee","milk","ice","water","tea","steam","milk","coffee","milk","ice","chocolate","steam"];
export const upgrades=["occupied","diagonal","corners","special"] as const;
export type Upgrade=(typeof upgrades)[number];
export type Order={uid:number;name:string;needs:Count;feature:boolean;easy?:boolean};
export type Seat={pawns:number[];cups:Count[];orders:Order[][];done:Order[];lost:number;rush:number;upgrades:Upgrade[]};
export type CoffeeState={phase:"place"|"route"|"pour"|"order"|"finished";turn:number;startingSeat?:number;placeQueue:number[];seats:Seat[];deck:Order[];discard:Order[];supply:Count;bank:number;tray:Count;closed:null|"deck"|"penalty";round:number;locked:boolean;last:string;turnReport?:{source:number;round:number;served:number;dispatch:{seat:number;count:number}[];refill:number;expired:number;rescue?:number};outcomes:{score:number;done:number;rush:number}[]};
export type Move={type:"PLACE";cell:number;cup:number}|{type:"UPGRADE";pick:Upgrade}|{type:"ROUTE";pawn:number;cells:number[]}|{type:"POUR";plan:Count[];empty:boolean[]}|{type:"SERVE";orders:(number|null)[]}|{type:"END"};
export const count=(bag:Count,key:Ingredient)=>bag[key]??0;
export const score=(s:Seat)=>s.done.length+2*s.upgrades.length-s.lost;
export const equal=(a:Count,b:Count)=>ingredients.every(k=>count(a,k)===count(b,k));
const sum=(target:Count,key:Ingredient,n:number)=>{target[key]=count(target,key)+n;};
const invariant=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg);};
const validCell=(v:number)=>Number.isInteger(v)&&v>=0&&v<16;
const fresh=():Seat=>({pawns:[],cups:[{},{},{}],orders:[[],[],[],[]],done:[],lost:0,rush:0,upgrades:[]});
export function setup(n:number,fair:boolean,pick:(max:number)=>number,startingSeat=0):CoffeeState{
  invariant(Number.isInteger(n)&&n>=2&&n<=4,"需要两到四名玩家");
  invariant(Number.isInteger(startingSeat)&&startingSeat>=0&&startingSeat<n,"起始玩家不在当前游戏座位");
  const deck=demoMenu.flatMap(d=>Array.from({length:d.copies},()=>({name:d.name,needs:d.needs,feature:!!d.feature,easy:d.easy,uid:0}))).map((d,i)=>({...d,uid:i+1}));
  for(let i=deck.length-1;i>0;i--){const j=pick(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  const easy=fair?deck.filter(x=>x.easy):[];
  const before=(startingSeat+n-1)%n;
  const s:CoffeeState={phase:"place",turn:before,startingSeat,placeQueue:n===2?[before,startingSeat,before,startingSeat]:Array.from({length:n},(_,i)=>(startingSeat+n-i-1)%n),seats:Array.from({length:n},fresh),deck:fair?deck.filter(x=>!x.easy):deck,discard:easy.slice(n),supply:Object.fromEntries(ingredients.map(k=>[k,k==="coffee"?18:12])),bank:15,tray:{},closed:null,round:1,locked:false,last:"后手先选择起始格",outcomes:[]};
  s.seats.forEach((p,i)=>{
    p.orders[0].push(fair?easy[i]:s.deck.pop()!);
    if(i===startingSeat)p.orders[0].push(s.deck.pop()!);
    p.orders[1].push(s.deck.pop()!);
  });
  return s;
}
export function readState(s:CoffeeState){
  const {deck,discard,placeQueue,...pub}=s;
  return {...pub,remaining:deck.length};
}
function receive(s:CoffeeState,p:Seat,n:number){const actual=Math.min(n,s.bank);p.rush+=actual;s.bank-=actual;}
function take(s:CoffeeState,bag:Count,k:Ingredient,n:number){const actual=Math.min(n,count(s.supply,k));sum(s.supply,k,-actual);sum(bag,k,actual);}
const occupied=(s:Pick<CoffeeState,"seats">,seat:number,pawn:number,cell:number)=>s.seats.some((p,a)=>p.pawns.some((v,b)=>v===cell&&(a!==seat||b!==pawn)));
export function preview(s:Pick<CoffeeState,"seats"|"supply"|"turn">,pawn:number,cells:number[]){
  const p=s.seats[s.turn], diagonal=p.upgrades.includes("diagonal");
  invariant(Number.isInteger(pawn)&&p.pawns[pawn]!==undefined,"请先选择一枚自己的棋子");
  invariant(Array.isArray(cells)&&cells.length<=3+p.rush,"步数超过可用冲刺");
  const supply={...s.supply}, tray:Count={};
  let prev=p.pawns[pawn];
  for(const c of cells){
    invariant(validCell(c),"位置无效");
    const dx=Math.abs(c%4-prev%4),dy=Math.abs(Math.floor(c/4)-Math.floor(prev/4));
    invariant(dx+dy===1||(diagonal&&dx===1&&dy===1),"只能移动到相邻原料格");
    const key=grid[c];
    let n=1;
    if(p.upgrades.includes("occupied")&&occupied(s,s.turn,pawn,c))n*=2;
    if(p.upgrades.includes("corners")&&[0,3,12,15].includes(c))n*=2;
    if(p.upgrades.includes("special")&&["caramel","chocolate","water","tea"].includes(key))n*=2;
    const actual=Math.min(n,count(supply,key));sum(supply,key,-actual);sum(tray,key,actual);prev=c;
  }
  return {supply,tray,cost:Math.max(0,cells.length-3),blocked:occupied(s,s.turn,pawn,prev)};
}
function draw(s:CoffeeState,n:number,seat:number){
  const before=s.deck.length;
  while(n-- > 0&&s.deck.length)s.seats[seat].orders[0].push(s.deck.pop()!);
  if(!s.deck.length)s.closed??="deck";
  return before-s.deck.length;
}
function advance(s:CoffeeState,p:Seat,served:number,dispatch:{seat:number;count:number}[]){
  const aged=p.orders.pop()!;
  p.lost+=aged.length;receive(s,p,aged.length);p.orders.unshift([]);
  if(p.lost>=5)s.closed??="penalty";
  const refill=s.seats.length===2?draw(s,1,s.turn):0;
  s.turnReport={source:s.turn,round:s.round,served,dispatch,refill,expired:aged.length};
  const start=s.startingSeat??0, next=(s.turn+1)%s.seats.length;
  if(s.closed&&next===start){
    s.outcomes=s.seats.map(p=>({score:score(p),done:p.done.length,rush:p.rush}));
    s.last="打烊，今日账单已结清";s.phase="finished";return;
  }
  if(next===start)s.round++;
  s.turn=next;
  s.phase="route";s.locked=false;
  // 房规兜底（2026-12-16 用户选定，官方规则未写）：3–4 人局所有人都没有小票时没人能出单、牌堆也不会再动，游戏会卡死。
  // 只在这种情况下，轮到的人从牌堆摸 1 张到第 1 格；平时完全按官方规则。
  if(s.seats.length>2&&s.deck.length&&s.seats.every(x=>x.orders.every(t=>!t.length))){
    const rescue=draw(s,1,next);
    s.turnReport={...s.turnReport!,rescue};s.last="大家都没有小票，轮到的人从牌堆补 1 单";
  }
}
function validBag(v:unknown):v is Count {
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 return Object.entries(v).every(([k,n])=>ingredients.includes(k as Ingredient)&&typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=18);
}
export function apply(s:CoffeeState,seat:number,a:Move){
 invariant(seat===s.turn&&s.phase!=="finished","现在不是你的回合");
 invariant(a&&typeof a==="object","操作无效");
 const p=s.seats[seat];
 switch(a.type){
 case "PLACE":
  invariant(s.phase==="place"&&validCell(a.cell)&&!occupied(s,seat,-1,a.cell),"这里不能放棋");
  invariant(Number.isInteger(a.cup)&&a.cup>=0&&a.cup<3,"请选择一只杯子");
p.pawns.push(a.cell);take(s,p.cups[a.cup],grid[a.cell],1);
  s.placeQueue.shift();s.turn=s.placeQueue[0]??s.startingSeat??0;
  if(!s.placeQueue.length){s.phase="route";s.last="开始营业，规划第一段路线";}
  return;
 case "UPGRADE":
  invariant(s.phase==="route"&&!s.locked&&upgrades.includes(a.pick)&&!p.upgrades.includes(a.pick)&&p.done.length>=3,"当前不能升级");
  p.upgrades.push(a.pick);s.discard.push(...p.done.splice(0,3));s.locked=true;s.last="完成三单换取了新能力";return;
 case "ROUTE":{
  invariant(s.phase==="route"&&Array.isArray(a.cells)&&a.cells.length>=1,"至少移动一步");
  const result=preview(s,a.pawn,a.cells);
  invariant(!result.blocked,"可以经过其他棋子，但不能停在上面");
  p.pawns[a.pawn]=a.cells.at(-1)!;p.rush-=result.cost;s.bank+=result.cost;
  s.tray=result.tray;s.supply=result.supply;s.phase="pour";s.last="原料已放上托盘";return;
 }
 case "POUR":
  invariant(s.phase==="pour"&&Array.isArray(a.plan)&&Array.isArray(a.empty)&&a.plan.length===3&&a.empty.length===3&&a.plan.every(validBag)&&a.empty.every(x=>typeof x==="boolean"),"分杯数据无效");
  invariant(ingredients.every(k=>a.plan.reduce((n,b)=>n+count(b,k),0)<=count(s.tray,k)),"托盘没有这么多原料");
  ingredients.forEach(k=>{
    const total=a.plan.reduce((n,b)=>n+count(b,k),0);
    sum(s.supply,k,count(s.tray,k)-total);
    p.cups.forEach((b,i)=>{if(a.empty[i]){sum(s.supply,k,count(b,k));b[k]=0;}sum(b,k,count(a.plan[i],k));});
  });s.tray={};s.phase="order";s.last="可以出餐：杯中原料须与订单完全一致";return;
 case "SERVE":{
   invariant(s.phase==="order"&&Array.isArray(a.orders)&&a.orders.length===3,"还不能交单");
   const ids=a.orders.filter((x):x is number=>x!==null);
   invariant(new Set(ids).size===ids.length,"一张订单不能交两杯");
   const list=a.orders.map((id,i)=>{
    if(id===null)return null;
    const matching=p.orders.flat().find(o=>o.uid===id);
    invariant(matching&&equal(p.cups[i],matching.needs),"订单不匹配：检查缺少或多放的原料");return matching!;
   });
   list.forEach((o,i)=>{if(!o)return;for(const k of ingredients)sum(s.supply,k,count(p.cups[i],k));p.cups[i]={};p.orders=p.orders.map(b=>b.filter(x=>x.uid!==o.uid));p.done.push(o);if(o.feature)receive(s,p,1);});
   const dispatch:{seat:number;count:number}[]=[];
   if(ids.length)for(let d=1;d<=Math.min(2,s.seats.length-1);d++){const next=(seat+d)%s.seats.length;const added=draw(s,ids.length,next);if(added)dispatch.push({seat:next,count:added});}
   s.last=ids.length?"已出餐 "+ids.length+" 杯 · 新订单按座次送达":"本轮没有出餐";
   advance(s,p,ids.length,dispatch);return;
 }
 case "END":
  invariant(s.phase==="order","请完成移动和分杯");s.last="本轮没有出餐";advance(s,p,0,[]);return;
 default: throw Error("操作无效");
 }
}
export function compare(a:{score:number;done:number;rush:number},b:{score:number;done:number;rush:number}){return b.score-a.score||b.done-a.done||b.rush-a.rush;}
