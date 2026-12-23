import { demoMenu } from "./menu.ts";
import { cakeOrders, cakeDeck, cakeRemoval, CAKE_TOKENS, type CakeKind } from "./cake.ts";
export const ingredients = ["coffee","milk","steam","ice","chocolate","caramel","tea","water"] as const;
export type Ingredient=(typeof ingredients)[number];
export type Count=Partial<Record<Ingredient,number>>;
export const grid:Ingredient[]=["ice","caramel","steam","coffee","coffee","milk","ice","water","tea","steam","milk","coffee","milk","ice","chocolate","steam"];
export const upgrades=["occupied","diagonal","corners","special"] as const;
/** 蛋糕扩展新增的三种升级：休息时间、储物、终点加倍。 */
export const cakeUpgrades=["break","storage","destination"] as const;
export type Upgrade=(typeof upgrades)[number]|(typeof cakeUpgrades)[number];
export type CakeCard={uid:number;kind:CakeKind};
/** moved：本回合移动过的店员；held：双人局「帮手」用过的自己店员（本回合不能再动）。 */
export type CakeFx={x:("corners"|"special"|"coffee"|"occupied")[];diagonal:boolean;teleported:boolean;bonus:Count;moved?:number;held?:number;teleportedPawns?:number[]};
/** 扩展规则书：原料不限量。给一个用不完的数，分杯也按这个上限校验。 */
export const CAKE_SUPPLY=9999;
export type CakeOptions={long?:boolean;pairs?:boolean;slots?:4|5;choose?:boolean};
export type CakeState={deck:CakeCard[];discard:CakeCard[];tokens:number;tiles:Upgrade[];slots:number;pairs:boolean;long:boolean;fx:CakeFx;choose?:number[]};
export type Order={uid:number;name:string;needs:Count;feature:boolean;easy?:boolean;exp?:boolean;cake?:boolean};
export type Seat={pawns:number[];cups:Count[];orders:Order[][];done:Order[];lost:number;rush:number;upgrades:Upgrade[];tiles?:Upgrade[];cakes?:CakeCard[];cakeCount?:number;storage?:Count};
/** 桌上刚发生的事，给界面演出和流水账用；都是本来就公开的信息，不参与规则。 */
export type PlayBody=
 |{kind:"place";pawn:number;cell:number;cup:number}
 |{kind:"route";pawn:number;from:number;cells:number[];gains:Count[];extra:Count;cost:number}
 |{kind:"pour";plan:Count[];empty:boolean[]}
 |{kind:"serve";drinks:{cup:number;uid:number;name:string;needs:Count;feature:boolean;cake:boolean}[];dispatch:{seat:number;count:number}[];refill:number;rescue:number;angry:{uid:number;name:string}[];coins:number}
 |{kind:"upgrade";pick:Upgrade}
 |{kind:"cake";card:CakeKind}
 |{kind:"trade"};
export type Play={n:number;seat:number;round:number}&PlayBody;
export const PLAY_KEEP=14;
export type CoffeeState={plays?:Play[];cake?:CakeState;phase:"place"|"route"|"pour"|"order"|"discard"|"finished";turn:number;startingSeat?:number;placeQueue:number[];seats:Seat[];deck:Order[];discard:Order[];supply:Count;bank:number;tray:Count;closed:null|"deck"|"penalty";round:number;locked:boolean;last:string;turnReport?:{source:number;round:number;served:number;dispatch:{seat:number;count:number}[];refill:number;expired:number;rescue?:number};outcomes:{score:number;done:number;rush:number}[]};
export type Move={type:"PLACE";cell:number;cup:number}|{type:"UPGRADE";pick:Upgrade;triples?:number[][];assorted?:number[]}|{type:"ROUTE";pawn:number;cells:number[]}|{type:"POUR";plan:Count[];empty:boolean[];store?:Count}|{type:"SERVE";orders:(number|null)[]}|{type:"END"}
 |{type:"CAKE";uid:number;ingredient?:Ingredient;give?:Count;get?:Count;cell?:number;pawn?:number;order?:number;with?:number[]}
 |{type:"CAKE_RUSH";uids:number[]}|{type:"DISCARD";uids:number[]}|{type:"TILES";picks:Upgrade[]};
export const count=(bag:Count,key:Ingredient)=>bag[key]??0;
export const score=(s:Seat)=>s.done.length+2*s.upgrades.length-s.lost;
export const equal=(a:Count,b:Count)=>ingredients.every(k=>count(a,k)===count(b,k));
const sum=(target:Count,key:Ingredient,n:number)=>{target[key]=count(target,key)+n;};
const note=(s:CoffeeState,seat:number,body:PlayBody)=>{
 const n=(s.plays?.at(-1)?.n??0)+1;
 s.plays=[...(s.plays??[]),{n,seat,round:s.round,...body} as Play].slice(-PLAY_KEEP);
};
const invariant=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg);};
const validCell=(v:number)=>Number.isInteger(v)&&v>=0&&v<16;
const fresh=():Seat=>({pawns:[],cups:[{},{},{}],orders:[[],[],[],[]],done:[],lost:0,rush:0,upgrades:[]});
export function setup(n:number,fair:boolean,pick:(max:number)=>number,startingSeat=0,cake?:CakeOptions|null):CoffeeState{
  invariant(Number.isInteger(n)&&n>=2&&n<=4,"需要两到四名玩家");
  invariant(Number.isInteger(startingSeat)&&startingSeat>=0&&startingSeat<n,"起始玩家不在当前游戏座位");
  const shuffle=<T,>(a:T[])=>{for(let i=a.length-1;i>0;i--){const j=pick(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
  let deck:Order[]=shuffle(demoMenu.flatMap(d=>Array.from({length:d.copies},()=>({name:d.name,needs:d.needs,feature:!!d.feature,easy:d.easy,uid:0}))).map((d,i)=>({...d,uid:i+1})));
  if(cake){
    // 蛋糕扩展：按人数随机移出基础订单（新手开局用的简单卡不移），再混入 30 张蛋糕背扩展订单。
    if(!cake.long){let removed=0;deck=deck.filter(o=>o.easy&&fair||removed++>=cakeRemoval[n]);}
    const extra=cakeOrders.flatMap(d=>Array.from({length:d.copies},()=>({name:d.name,needs:d.needs,feature:!!d.feature,exp:true,uid:0}))).map((d,i)=>({...d,uid:1001+i}));
    deck=shuffle([...deck,...extra]);
  }
  const easy=fair?deck.filter(x=>x.easy):[];
  const before=(startingSeat+n-1)%n;
  const s:CoffeeState={phase:"place",turn:before,startingSeat,placeQueue:n===2?[before,startingSeat,before,startingSeat]:Array.from({length:n},(_,i)=>(startingSeat+n-i-1)%n),seats:Array.from({length:n},fresh),deck:fair?deck.filter(x=>!x.easy):deck,discard:easy.slice(n),supply:Object.fromEntries(ingredients.map(k=>[k,k==="coffee"?18:12])),bank:15,tray:{},closed:null,round:1,locked:false,last:"后手先选择起始格",outcomes:[]};
  if(cake){
    const cards=shuffle(cakeDeck.flatMap(d=>Array.from({length:d.copies},()=>d.kind)).map((kind,i)=>({uid:i+1,kind})));
    const slots=cake.slots===5?5:4;
    // 变体「自选升级」：开局每人自己从 7 块里挑；否则起始玩家随机放，大家照抄。
    const tiles=cake.choose?[...upgrades,...cakeUpgrades]:shuffle<Upgrade>([...upgrades,...cakeUpgrades]).slice(0,slots);
    s.cake={deck:cards,discard:[],tokens:CAKE_TOKENS,tiles,slots,pairs:!!cake.pairs,long:!!cake.long,fx:freshFx()};
    if(cake.choose){
      // 本站裁定：规则书没说怎么选，按起始玩家起顺时针轮流暗选，全员选完才翻开。
      s.cake.choose=Array.from({length:n},(_,i)=>(startingSeat+i)%n);
      s.turn=s.cake.choose[0];s.last="每人先自选升级板块";
    }
    // 扩展规则书：原料不限量（用完可拿别的东西代替）。
    s.supply=Object.fromEntries(ingredients.map(k=>[k,CAKE_SUPPLY]));
  }
  s.seats.forEach((p,i)=>{
    give(s,i,fair?easy[i]:s.deck.pop()!,0);
    if(i===startingSeat)give(s,i,s.deck.pop()!,0);
    give(s,i,s.deck.pop()!,1);
    if(s.cake){p.cakes=[];p.storage={};drawCake(s,p,1);}
  });
  return s;
}
export function readState(s:CoffeeState,viewer=-1){
  const {deck,discard,placeQueue,cake,...pub}=s;
  // 蛋糕卡是暗手牌：别人只看得到张数。
  // 自选升级：全员选完前，别人选了什么看不到。
  const choosing=!!cake?.choose?.length;
  const seats=s.seats.map((p,i)=>{const q=p.cakes&&i!==viewer?{...p,cakes:undefined,cakeCount:p.cakes.length}:{...p,cakeCount:p.cakes?.length};return choosing&&i!==viewer?{...q,tiles:q.tiles?[]:undefined}:q;});
  const cakeView=cake?{tokens:cake.tokens,tiles:cake.tiles,choose:cake.choose??null,slots:cake.slots,pairs:cake.pairs,long:cake.long,fx:cake.fx,deckCount:cake.deck.length,lastDiscard:cake.discard.at(-1)?.kind??null}:undefined;
  return {...pub,seats,cake:cakeView,remaining:deck.length};
}
export type CakeView=NonNullable<ReturnType<typeof readState>["cake"]>;
const freshFx=():CakeFx=>({x:[],diagonal:false,teleported:false,bonus:{}});
/** 把订单放进某格；蛋糕扩展下按「牌堆下一张是蛋糕背」或「两杯一蛋糕」放蛋糕。 */
function give(s:CoffeeState,seat:number,o:Order|undefined,tab=0){
  if(!o)return;
  const p=s.seats[seat];p.orders[tab].push(o);
  const c=s.cake;if(!c||c.tokens<=0)return;
  if(c.pairs?tab===0&&[2,4,6].includes(p.orders[0].length):!!s.deck.at(-1)?.exp){o.cake=true;c.tokens--;}
}
function drawCake(s:CoffeeState,p:Seat,n:number){
  // 规则书没写蛋糕卡抽完后怎么办：抽空就不再给（不自行洗回弃牌）。
  let got=0;while(n-->0&&s.cake?.deck.length){p.cakes!.push(s.cake.deck.pop()!);got++;}return got;
}
function receive(s:CoffeeState,p:Seat,n:number){const actual=Math.min(n,s.bank);p.rush+=actual;s.bank-=actual;}
function take(s:CoffeeState,bag:Count,k:Ingredient,n:number){const actual=Math.min(n,count(s.supply,k));sum(s.supply,k,-actual);sum(bag,k,actual);}
const occupied=(s:Pick<CoffeeState,"seats">,seat:number,pawn:number,cell:number)=>s.seats.some((p,a)=>p.pawns.some((v,b)=>v===cell&&(a!==seat||b!==pawn)));
export function preview(s:Pick<CoffeeState,"seats"|"supply"|"turn">&{cake?:{fx:CakeFx}|null},pawn:number,cells:number[]){
  const p=s.seats[s.turn], fx=s.cake?.fx, diagonal=p.upgrades.includes("diagonal")||!!fx?.diagonal;
  const extra=(k:CakeFx["x"][number])=>2**(fx?.x.filter(x=>x===k).length??0);
  invariant(Number.isInteger(pawn)&&p.pawns[pawn]!==undefined,"请先选择一枚自己的棋子");
  invariant(Array.isArray(cells)&&cells.length<=3+p.rush,"步数超过可用冲刺");
  const supply={...s.supply}, tray:Count={}, gains:Count[]=[];
  let prev=p.pawns[pawn];
  for(const [step,c] of cells.entries()){
    invariant(validCell(c),"位置无效");
    const dx=Math.abs(c%4-prev%4),dy=Math.abs(Math.floor(c/4)-Math.floor(prev/4));
    invariant(dx+dy===1||(diagonal&&dx===1&&dy===1),"只能移动到相邻原料格");
    const key=grid[c];
    let n=1;
    const busy=occupied(s,s.turn,pawn,c), corner=[0,3,12,15].includes(c), special=["caramel","chocolate","water","tea"].includes(key);
    if(busy){if(p.upgrades.includes("occupied"))n*=2;n*=extra("occupied");}
    if(corner){if(p.upgrades.includes("corners"))n*=2;n*=extra("corners");}
    if(special){if(p.upgrades.includes("special"))n*=2;n*=extra("special");}
    if(key==="coffee")n*=extra("coffee");
    // 终点加倍只算最后停下的那一步（路线中途经过同一格不算）。
    if(step===cells.length-1&&p.upgrades.includes("destination"))n*=2;
    const actual=Math.min(n,count(supply,key));sum(supply,key,-actual);sum(tray,key,actual);gains.push(actual?{[key]:actual}:{});prev=c;
  }
  return {supply,tray,gains,cost:Math.max(0,cells.length-3),blocked:occupied(s,s.turn,pawn,prev)};
}
function draw(s:CoffeeState,n:number,seat:number){
  const before=s.deck.length;
  while(n-- > 0&&s.deck.length)give(s,seat,s.deck.pop()!,0);
  if(!s.deck.length)s.closed??="deck";
  return before-s.deck.length;
}
function advance(s:CoffeeState,p:Seat,served:number,dispatch:{seat:number;count:number}[],drinks:Extract<PlayBody,{kind:"serve"}>["drinks"]){
  const aged=p.orders.pop()!;
  p.lost+=aged.length;const before=p.rush;receive(s,p,aged.length);p.orders.unshift([]);
  if(s.cake)s.cake.tokens+=aged.filter(o=>o.cake).length;
  if(p.lost>=5)s.closed??="penalty";
  const refill=s.seats.length===2?draw(s,1,s.turn):0;
  s.turnReport={source:s.turn,round:s.round,served,dispatch,refill,expired:aged.length};
  note(s,s.turn,{kind:"serve",drinks,dispatch,refill,rescue:0,angry:aged.map(o=>({uid:o.uid,name:o.name})),coins:p.rush-before});
  if(s.cake){
    if(p.upgrades.includes("break")&&served<=1)drawCake(s,p,1);
    // 回合结束最多留 3 张蛋糕卡，多的由自己挑着弃。
    if(p.cakes!.length>3){s.phase="discard";s.last="蛋糕卡最多留 3 张，请弃掉多的";return;}
  }
  finish(s);
}
function finish(s:CoffeeState){
  const start=s.startingSeat??0, next=(s.turn+1)%s.seats.length;
  if(s.closed&&next===start){
    s.outcomes=s.seats.map(p=>({score:score(p),done:p.done.length,rush:p.rush}));
    s.last="打烊，今日账单已结清";s.phase="finished";return;
  }
  if(next===start)s.round++;
  s.turn=next;
  s.phase="route";s.locked=false;
  if(s.cake)s.cake.fx=freshFx();
  // 房规兜底（2026-12-16 用户选定，官方规则未写）：3–4 人局所有人都没有小票时没人能出单、牌堆也不会再动，游戏会卡死。
  // 只在这种情况下，轮到的人从牌堆摸 1 张到第 1 格；平时完全按官方规则。
  if(s.seats.length>2&&s.deck.length&&s.seats.every(x=>x.orders.every(t=>!t.length))){
    const rescue=draw(s,1,next);
    s.turnReport={...s.turnReport!,rescue};const told=s.plays?.at(-1);if(told?.kind==="serve")told.rescue=rescue;s.last="大家都没有小票，轮到的人从牌堆补 1 单";
  }
}
function validBag(v:unknown,max=18):v is Count {
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 return Object.entries(v).every(([k,n])=>ingredients.includes(k as Ingredient)&&typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=max);
}
const bagMax=(s:CoffeeState)=>s.cake?CAKE_SUPPLY:18;
export function apply(s:CoffeeState,seat:number,a:Move){
 invariant(seat===s.turn&&s.phase!=="finished","现在不是你的回合");
 invariant(a&&typeof a==="object","操作无效");
 const p=s.seats[seat];
 switch(a.type){
 case "TILES":{
  invariant(s.cake?.choose?.[0]===seat,"现在不用选升级");
  const c=s.cake!,queue=c.choose!;
  invariant(Array.isArray(a.picks)&&a.picks.length===c.slots&&new Set(a.picks).size===a.picks.length&&a.picks.every(u=>c.tiles.includes(u)),"要选 "+c.slots+" 块不同的升级板块");
  p.tiles=[...a.picks];queue.shift();
  if(queue.length){s.turn=queue[0];s.last="下一位自选升级板块";}
  else{delete c.choose;s.turn=s.placeQueue[0];s.last="升级选好了，后手先选择起始格";}
  return;
 }
 case "PLACE":
  invariant(!s.cake?.choose?.length,"请先选好升级板块");
  invariant(s.phase==="place"&&validCell(a.cell)&&!occupied(s,seat,-1,a.cell),"这里不能放棋");
  invariant(Number.isInteger(a.cup)&&a.cup>=0&&a.cup<3,"请选择一只杯子");
note(s,seat,{kind:"place",pawn:p.pawns.length,cell:a.cell,cup:a.cup});p.pawns.push(a.cell);take(s,p.cups[a.cup],grid[a.cell],1);
  s.placeQueue.shift();s.turn=s.placeQueue[0]??s.startingSeat??0;
  if(!s.placeQueue.length){s.phase="route";s.last="开始营业，规划第一段路线";}
  return;
 case "UPGRADE":
  if(s.cake){upgradeCake(s,p,a);return;}
  invariant(s.phase==="route"&&!s.locked&&upgrades.includes(a.pick as never)&&!p.upgrades.includes(a.pick)&&p.done.length>=3,"当前不能升级");
  note(s,seat,{kind:"upgrade",pick:a.pick});p.upgrades.push(a.pick);s.discard.push(...p.done.splice(0,3));s.locked=true;s.last="完成三单换取了新能力";return;
 case "ROUTE":{
  invariant(s.phase==="route"&&Array.isArray(a.cells)&&a.cells.length>=1,"至少移动一步");
  invariant(!s.cake||s.cake.fx.held!==a.pawn,"这名店员本回合用来帮手，不能移动");
  const result=preview(s,a.pawn,a.cells);
  invariant(!result.blocked,"可以经过其他棋子，但不能停在上面");
  note(s,seat,{kind:"route",pawn:a.pawn,from:p.pawns[a.pawn],cells:[...a.cells],gains:result.gains,extra:s.cake?tidy(s.cake.fx.bonus):{},cost:result.cost});
  p.pawns[a.pawn]=a.cells.at(-1)!;p.rush-=result.cost;s.bank+=result.cost;
  s.tray=result.tray;s.supply=result.supply;
  if(s.cake){s.cake.fx.moved=a.pawn;for(const k of ingredients)sum(s.tray,k,count(s.cake.fx.bonus,k));s.cake.fx.bonus={};s.tray=tidy(s.tray);}s.phase="pour";s.last="原料已放上托盘";return;
 }
 case "POUR":
  invariant(s.phase==="pour"&&Array.isArray(a.plan)&&Array.isArray(a.empty)&&a.plan.length===3&&a.empty.length===3&&a.plan.every(b=>validBag(b,bagMax(s)))&&a.empty.every(x=>typeof x==="boolean"),"分杯数据无效");
  {
  // 储物升级：托盘和储物格里的原料一起分，剩下最多 2 份可以留进储物格，其余丢回供给。
  const store=a.store??{}, stored=p.storage??{};
  invariant(validBag(store,bagMax(s)),"储物数据无效");
  const keep=ingredients.reduce((n,k)=>n+count(store,k),0);
  invariant(keep===0||p.upgrades.includes("storage")&&keep<=2,"储物格最多存 2 份原料");
  invariant(ingredients.every(k=>a.plan.reduce((n,b)=>n+count(b,k),0)+count(store,k)<=count(s.tray,k)+count(stored,k)),"托盘没有这么多原料");
  ingredients.forEach(k=>{
    const total=a.plan.reduce((n,b)=>n+count(b,k),0)+count(store,k);
    sum(s.supply,k,count(s.tray,k)+count(stored,k)-total);
    p.cups.forEach((b,i)=>{if(a.empty[i]){sum(s.supply,k,count(b,k));b[k]=0;}sum(b,k,count(a.plan[i],k));});
  });if(p.storage)p.storage=Object.fromEntries(Object.entries(store).filter(([,n])=>n));
  note(s,seat,{kind:"pour",plan:a.plan.map(tidy),empty:[...a.empty]});
  s.tray={};s.phase="order";s.last="可以出餐：杯中原料须与订单完全一致";return;
  }
 case "SERVE":{
   invariant(s.phase==="order"&&Array.isArray(a.orders)&&a.orders.length===3,"还不能交单");
   const ids=a.orders.filter((x):x is number=>x!==null);
   invariant(new Set(ids).size===ids.length,"一张订单不能交两杯");
   const list=a.orders.map((id,i)=>{
    if(id===null)return null;
    const matching=p.orders.flat().find(o=>o.uid===id);
    invariant(matching&&equal(p.cups[i],matching.needs),"订单不匹配：检查缺少或多放的原料");return matching!;
   });
   const drinks=list.flatMap((o,i)=>o?[{cup:i,uid:o.uid,name:o.name,needs:o.needs,feature:o.feature,cake:!!o.cake}]:[]);
   list.forEach((o,i)=>{if(!o)return;for(const k of ingredients)sum(s.supply,k,count(p.cups[i],k));p.cups[i]={};p.orders=p.orders.map(b=>b.filter(x=>x.uid!==o.uid));p.done.push(o);if(o.feature)receive(s,p,1);
     if(o.cake&&s.cake){o.cake=false;s.cake.tokens++;drawCake(s,p,1);}});
   const dispatch:{seat:number;count:number}[]=[];
   if(ids.length)for(let d=1;d<=Math.min(2,s.seats.length-1);d++){const next=(seat+d)%s.seats.length;const added=draw(s,ids.length,next);if(added)dispatch.push({seat:next,count:added});}
   s.last=ids.length?"已出餐 "+ids.length+" 杯 · 新订单按座次送达":"本轮没有出餐";
   advance(s,p,ids.length,dispatch,drinks);return;
 }
 case "CAKE": playCake(s,p,a);return;
 case "CAKE_RUSH":{
  invariant(s.cake&&["route","pour","order"].includes(s.phase),"现在不能用蛋糕卡");
  const cards=pickCakes(p,a.uids,2);
  invariant(s.bank>0,"银行没有冲刺币了");
  s.cake!.discard.push(...cards);receive(s,p,1);note(s,seat,{kind:"trade"});s.last="弃 2 张蛋糕卡换了 1 个冲刺币";return;
 }
 case "DISCARD":{
  invariant(s.phase==="discard","现在不用弃牌");
  invariant(Array.isArray(a.uids)&&p.cakes!.length-a.uids.length===3,"弃到只剩 3 张蛋糕卡");
  s.cake!.discard.push(...pickCakes(p,a.uids,a.uids.length));finish(s);return;
 }
 case "END":
  invariant(s.phase==="order","请完成移动和分杯");s.last="本轮没有出餐";advance(s,p,0,[],[]);return;
 default: throw Error("操作无效");
 }
}
/** 从手牌按 uid 取出指定张数的蛋糕卡（取出即离手）。 */
function pickCakes(p:Seat,uids:unknown,n:number){
  invariant(Array.isArray(uids)&&uids.length===n&&new Set(uids).size===n,"蛋糕卡选择无效");
  const cards=(uids as number[]).map(u=>p.cakes?.find(c=>c.uid===u));
  invariant(cards.every(Boolean),"手里没有这张蛋糕卡");
  p.cakes=p.cakes!.filter(c=>!(uids as number[]).includes(c.uid));return cards as CakeCard[];
}
const tidy=(b:Count)=>Object.fromEntries(Object.entries(b).filter(([,n])=>n)) as Count;
const gainKinds=["tea","chocolate","caramel","water","milk","steam","ice","coffee"] as const;
function playCake(s:CoffeeState,p:Seat,a:Extract<Move,{type:"CAKE"}>){
  const c=s.cake;
  invariant(c&&["route","pour","order"].includes(s.phase),"现在不能用蛋糕卡");
  const card=p.cakes!.find(x=>x.uid===a.uid);
  invariant(card,"手里没有这张蛋糕卡");
  const k=card!.kind, fx=c!.fx;
  // 拿到的原料：移动前先记着，移动后并进托盘；分杯时直接上托盘。
  const gain=(key:Ingredient,n=1)=>{invariant(s.phase==="route"||s.phase==="pour","原料要在分杯前拿");take(s,s.phase==="route"?fx.bonus:s.tray,key,n);};
  const ing=(v:unknown)=>{invariant(ingredients.includes(v as Ingredient),"请选一种原料");return v as Ingredient;};
  let extraCards:CakeCard[]=[];
  if((gainKinds as readonly string[]).includes(k))gain(k as Ingredient);
  else switch(k){
  case "any": gain(ing(a.ingredient));break;
  case "swap":{
    invariant(s.phase==="pour","在分杯时，从托盘弃 3 份原料");
    invariant(validBag(a.give,CAKE_SUPPLY)&&validBag(a.get,CAKE_SUPPLY),"请选要弃和要换的原料");
    const out=ingredients.reduce((n,x)=>n+count(a.give!,x),0), inn=ingredients.reduce((n,x)=>n+count(a.get!,x),0);
    invariant(out===3&&inn===2,"弃 3 份，换 2 份");
    invariant(ingredients.every(x=>count(a.give!,x)<=count(s.tray,x)),"托盘没有这些原料");
    ingredients.forEach(x=>{sum(s.tray,x,-count(a.give!,x));sum(s.supply,x,count(a.give!,x));});
    ingredients.forEach(x=>take(s,s.tray,x,count(a.get!,x)));s.tray=tidy(s.tray);break;
  }
  case "x-corners":case "x-special":case "x-coffee":case "x-occupied":
    invariant(s.phase==="route","加倍要在移动前用");fx.x.push(k.slice(2) as CakeFx["x"][number]);break;
  case "diagonal": invariant(s.phase==="route","斜走要在移动前用");fx.diagonal=true;break;
  case "teleport":{
    invariant(s.phase==="route","要在移动前用");
    invariant(Number.isInteger(a.pawn)&&p.pawns[a.pawn!]!==undefined&&validCell(a.cell!)&&!occupied(s,s.turn,-1,a.cell!),"请选一个空格");
    invariant(a.pawn!==fx.held,"这名店员本回合用来帮手，不能移动");
    p.pawns[a.pawn!]=a.cell!;fx.teleported=true;fx.moved=a.pawn;fx.teleportedPawns=[...(fx.teleportedPawns??[]),a.pawn!];break;
  }
  case "bloom":{
    const tab=p.orders.findIndex((t,i)=>i>0&&t.some(o=>o.uid===a.order));
    invariant(tab>0,"请选第 2–4 格里的一张订单");
    const o=p.orders[tab].find(x=>x.uid===a.order)!;
    p.orders[tab]=p.orders[tab].filter(x=>x!==o);p.orders[0].push(o);break;
  }
  case "help":{
    // 规则书第 4 页：双人局也可以从自己本回合不移动的那名店员所在格拿。
    // 传送也算移动：传送过、或已经走过的店员都不能当帮手。
    const own=s.seats.length===2?p.pawns.findIndex((c,i)=>c===a.cell&&i!==fx.moved&&!fx.teleportedPawns?.includes(i)):-1;
    invariant(validCell(a.cell!)&&(s.seats.some((q,i)=>i!==s.turn&&q.pawns.includes(a.cell!))||own>=0),s.seats.length===2?"请选有别人店员、或自己本回合不动的店员所在的格":"请选一个有别人店员的格");
    if(own>=0&&!s.seats.some((q,i)=>i!==s.turn&&q.pawns.includes(a.cell!))){
      // 移动前用：这名店员就定为本回合不动。只剩它能动时不允许。
      // 移动前用：这名店员就定为本回合不动。另一名已经被定住时不能再定（总要有一名店员走）。
      if(s.phase==="route"){invariant(p.pawns.length>1&&(fx.held===undefined||fx.held===own),"另一名店员已用来帮手，至少要留一名店员移动");fx.held=own;}
    }
    gain(grid[a.cell!]);break;
  }
  case "review":
    invariant(p.rush>0,"需要 1 个冲刺币");p.rush--;s.bank++;break;
  case "rush":{
    invariant(Array.isArray(a.with)&&!a.with.includes(card!.uid),"再选 2 张蛋糕卡一起弃");
    extraCards=pickCakes(p,a.with,2);invariant(s.bank>0,"银行没有冲刺币了");break;
  }
  default: throw Error("这张卡在升级时使用");
  }
  note(s,s.turn,{kind:"cake",card:k});
  p.cakes=p.cakes!.filter(x=>x!==card);c!.discard.push(card!,...extraCards);
  if(k==="review")drawCake(s,p,2);
  if(k==="rush")receive(s,p,2);
  s.last="用了蛋糕卡";
}
function upgradeCake(s:CoffeeState,p:Seat,a:Extract<Move,{type:"UPGRADE"}>){
  const c=s.cake!;
  invariant(s.phase==="route"&&!s.locked&&(p.tiles??c.tiles).includes(a.pick)&&!p.upgrades.includes(a.pick),"当前不能升级");
  const triples=a.triples??[], assorted=a.assorted??[];
  invariant(Array.isArray(triples)&&Array.isArray(assorted)&&triples.every(t=>Array.isArray(t)&&t.length===3),"蛋糕卡选择无效");
  const uids=[...triples.flat(),...assorted];
  invariant(new Set(uids).size===uids.length&&uids.every(u=>p.cakes!.some(x=>x.uid===u)),"手里没有这些蛋糕卡");
  invariant(triples.every(t=>t.some(u=>p.cakes!.find(x=>x.uid===u)!.kind==="triple")),"每组要有一张三拼蛋糕");
  invariant(assorted.every(u=>p.cakes!.find(x=>x.uid===u)!.kind==="assorted"),"冲刺拼盘蛋糕选择无效");
  invariant(p.rush>=assorted.length,"冲刺拼盘每张还要弃 1 个冲刺币");
  const need=3-triples.length-assorted.length;
  invariant(need>=0&&p.done.length>=need,"需要 3 张已完成订单（蛋糕卡可顶替）");
  p.rush-=assorted.length;s.bank+=assorted.length;
  c.discard.push(...pickCakes(p,uids,uids.length));
  note(s,s.turn,{kind:"upgrade",pick:a.pick});p.upgrades.push(a.pick);s.discard.push(...p.done.splice(0,need));s.locked=true;s.last="完成三单换取了新能力";
}
export function compare(a:{score:number;done:number;rush:number},b:{score:number;done:number;rush:number}){return b.score-a.score||b.done-a.done||b.rush-a.rush;}
