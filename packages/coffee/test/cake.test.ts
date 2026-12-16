import {describe,it,expect} from "vitest";
import {setup,apply,readState,preview,type CoffeeState,type Order,type CakeCard} from "../src/engine.ts";
import {RETAIL_TOTAL} from "../src/menu.ts";
import {cakeOrders,cakeDeck,CAKE_TOKENS} from "../src/cake.ts";
import {playCrOffline} from "../../../apps/server/src/cr-offline.ts";
const cake=(n=2,opt={})=>setup(n,false,k=>k-1,0,{pairs:false,long:false,slots:4,...opt});
const place=(s:CoffeeState)=>{let cell=0;while(s.phase==="place")apply(s,s.turn,{type:"PLACE",cell:cell++,cup:1});return s;};
const order=(uid:number,needs={milk:1},extra:Partial<Order>={}):Order=>({uid,name:"试单",needs,feature:false,...extra});
const hand=(s:CoffeeState,seat:number,...kinds:CakeCard["kind"][])=>{s.seats[seat].cakes=kinds.map((kind,i)=>({uid:900+i,kind}));};
const tokens=(s:CoffeeState)=>s.cake!.tokens+s.seats.flatMap(p=>p.orders.flat()).filter(o=>o.cake).length+s.deck.filter(o=>o.cake).length;
describe("Coffee Rush · Piece of Cake",()=>{
 it("data: 30 expansion orders, 60 cake cards",()=>{
  expect(cakeOrders.reduce((n,o)=>n+o.copies,0)).toBe(30);
  expect(cakeDeck.reduce((n,o)=>n+o.copies,0)).toBe(60);
 });
 it.each([[2,30],[3,20],[4,10]])("setup %i players removes %i base orders and shuffles in 30, one cake card each",(n,removed)=>{
  const s=cake(n);
  const dealt=s.seats.flatMap(p=>p.orders.flat()).length;
  expect(s.deck.length+dealt).toBe(RETAIL_TOTAL-removed+30);
  expect(s.seats.every(p=>p.cakes!.length===1)).toBe(true);
  expect(tokens(s)).toBe(CAKE_TOKENS);
  expect(s.cake!.tiles).toHaveLength(4);
  const long=cake(n,{long:true});expect(long.deck.length+dealt).toBe(RETAIL_TOTAL+30);
  expect(cake(n,{slots:5}).cake!.tiles).toHaveLength(5);
 });
 it("puts a cake on a taken order when the next deck card has a cake back",()=>{
  const s=place(cake(2));const me=s.turn;
  s.deck=[order(1,{milk:1},{exp:true}),order(2),order(3,{milk:1},{exp:true}),order(4)];
  s.seats[me].orders=[[],[],[],[]];s.phase="order";apply(s,me,{type:"END"});
  // 两人局回合末补 1 张：拿到 order 4，下一张 order 3 是蛋糕背 → 放蛋糕
  expect(s.seats[me].orders[0][0]).toMatchObject({uid:4,cake:true});
 });
 it("pairs variant puts cakes on the 2nd, 4th, 6th order in tab 1",()=>{
  const s=place(cake(3,{pairs:true}));const me=s.turn;
  s.seats[me].orders=[[],[],[],[]];s.seats[me].orders[0]=[order(50)];
  s.deck=Array.from({length:6},(_,i)=>order(60+i));
  s.seats[me].cups=[{milk:1},{},{}];s.seats[(me+2)%3].orders[0]=[order(70)];s.seats[(me+2)%3].cups=[{milk:1},{},{}];
  s.turn=(me+2)%3;s.phase="order";apply(s,s.turn,{type:"SERVE",orders:[70,null,null]});
  expect(s.seats[me].orders[0].map(o=>!!o.cake)).toEqual([false,true]);
 });
 it("serving a cake order draws a cake card and returns the cake; expiry returns it too",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];
  p.orders=[[order(1,{milk:1},{cake:true})],[],[],[order(2,{milk:1},{cake:true})]];s.cake!.tokens+=CAKE_TOKENS-tokens(s);
  p.cups=[{milk:1},{},{}];s.phase="order";const before=p.cakes!.length,t=s.cake!.tokens;
  apply(s,me,{type:"SERVE",orders:[1,null,null]});
  expect(p.cakes!.length).toBe(before+1);expect(tokens(s)).toBe(CAKE_TOKENS);expect(p.done[0].cake).toBe(false);expect(s.cake!.discard).toHaveLength(0);
 });
 it("hides other players' cake hands",()=>{
  const s=cake(3);const v=readState(s,1);
  expect(v.seats[1].cakes).toHaveLength(1);expect(v.seats[0].cakes).toBeUndefined();expect(v.seats[0].cakeCount).toBe(1);
  expect(v.cake).not.toHaveProperty("deck");expect(readState(s).seats.every(p=>p.cakes===undefined)).toBe(true);
 });
 it("gain cards add to the tray after moving; multipliers and diagonal last one turn",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[5,15];s.seats[1-me].pawns=[14,13];
  hand(s,me,"tea","x-corners","diagonal","any");
  apply(s,me,{type:"CAKE",uid:900});apply(s,me,{type:"CAKE",uid:901});apply(s,me,{type:"CAKE",uid:902});apply(s,me,{type:"CAKE",uid:903,ingredient:"ice"});
  expect(preview(s,0,[0]).tray).toEqual({ice:2});
  apply(s,me,{type:"ROUTE",pawn:0,cells:[0]});
  expect(s.tray).toEqual({ice:3,tea:1});
  expect(p.cakes).toHaveLength(0);expect(s.cake!.discard).toHaveLength(4);
  s.phase="order";apply(s,me,{type:"END"});expect(s.cake!.fx).toEqual({x:[],diagonal:false,teleported:false,bonus:{}});
 });
 it("multipliers stack multiplicatively with upgrades and destination",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[1,15];s.seats[1-me].pawns=[14,13];
  p.upgrades=["corners","destination"];hand(s,me,"x-corners");apply(s,me,{type:"CAKE",uid:900});
  expect(preview(s,0,[0]).tray).toEqual({ice:8});
 });
 it("teleport, help, bloom, review, rush and swap",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[0,1];s.seats[1-me].pawns=[14,13];p.rush=1;
  p.orders=[[],[order(5)],[],[]];
  hand(s,me,"teleport","help","bloom","review");
  expect(()=>apply(s,me,{type:"CAKE",uid:900,pawn:0,cell:14})).toThrow();
  apply(s,me,{type:"CAKE",uid:900,pawn:0,cell:10});expect(p.pawns[0]).toBe(10);
  apply(s,me,{type:"CAKE",uid:901,cell:14});expect(s.cake!.fx.bonus).toEqual({chocolate:1});
  apply(s,me,{type:"CAKE",uid:902,order:5});expect(p.orders[0].map(o=>o.uid)).toEqual([5]);
  apply(s,me,{type:"CAKE",uid:903});expect(p.rush).toBe(0);expect(p.cakes).toHaveLength(2);
  hand(s,me,"rush","tea","milk");const bank=s.bank;
  apply(s,me,{type:"CAKE",uid:900,with:[901,902]});expect(p.rush).toBe(2);expect(s.bank).toBe(bank-2);
  hand(s,me,"swap");apply(s,me,{type:"ROUTE",pawn:0,cells:[11]});s.tray={coffee:3};
  apply(s,me,{type:"CAKE",uid:900,give:{coffee:3},get:{tea:1,water:1}});expect(s.tray).toEqual({tea:1,water:1});
 });
 it("discard 2 cake cards for 1 rush; hand limit 3 at end of turn",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];
  hand(s,me,"tea","milk","ice","coffee","steam","water");
  apply(s,me,{type:"CAKE_RUSH",uids:[900,901]});expect(p.rush).toBe(1);
  s.phase="order";apply(s,me,{type:"END"});
  expect(s.phase).toBe("discard");expect(s.turn).toBe(me);
  expect(()=>apply(s,me,{type:"DISCARD",uids:[]})).toThrow();
  apply(s,me,{type:"DISCARD",uids:[902]});expect(s.phase).toBe("route");expect(s.turn).not.toBe(me);expect(p.cakes).toHaveLength(3);
 });
 it("upgrades: only the drawn tiles, triple and assorted cards stand in for orders",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];s.cake!.tiles=["break","storage","destination","corners"];
  p.done=[order(1)];p.rush=1;hand(s,me,"triple","tea","milk","assorted");
  expect(()=>apply(s,me,{type:"UPGRADE",pick:"diagonal"})).toThrow();
  apply(s,me,{type:"UPGRADE",pick:"storage",triples:[[900,901,902]],assorted:[903]});
  expect(p.upgrades).toEqual(["storage"]);expect(p.done).toHaveLength(0);expect(p.rush).toBe(0);expect(p.cakes).toHaveLength(0);
 });
 it("storage keeps up to 2 ingredients between turns; break draws when 0–1 served",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.upgrades=["storage","break"];p.pawns=[1,15];s.seats[1-me].pawns=[14,13];
  apply(s,me,{type:"ROUTE",pawn:0,cells:[0]});
  expect(()=>apply(s,me,{type:"POUR",plan:[{},{},{}],empty:[false,false,false],store:{ice:2}})).toThrow();
  apply(s,me,{type:"POUR",plan:[{},{},{}],empty:[false,false,false],store:{ice:1}});
  expect(p.storage).toEqual({ice:1});
  const cards=p.cakes!.length;apply(s,me,{type:"END"});expect(p.cakes!.length).toBe(cards+1);
 });
 it("2 players: Helping Hand may use your own meeple that does not move this turn (rulebook p4)",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[0,5];s.seats[1-me].pawns=[14,13];
  hand(s,me,"help","help");
  apply(s,me,{type:"CAKE",uid:900,cell:5});expect(s.cake!.fx.bonus).toEqual({milk:1});expect(s.cake!.fx.held).toBe(1);
  expect(()=>apply(s,me,{type:"ROUTE",pawn:1,cells:[6]})).toThrow();
  apply(s,me,{type:"ROUTE",pawn:0,cells:[1]});
  expect(()=>apply(s,me,{type:"CAKE",uid:901,cell:1})).toThrow();
  apply(s,me,{type:"CAKE",uid:901,cell:5});expect(s.tray).toMatchObject({milk:2});
  const three=place(cake(3));const q=three.seats[three.turn];q.pawns=[5];hand(three,three.turn,"help");
  expect(()=>apply(three,three.turn,{type:"CAKE",uid:900,cell:5})).toThrow();
 });
 it("stacked doubles can take 32 coffee and pour them into one cup (rulebook p4)",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[2,1];s.seats[1-me].pawns=[14,13];
  p.upgrades=["corners","destination"];hand(s,me,"x-corners","x-coffee","x-corners");
  s.seats[me].pawns=[2,7];
  for(const uid of [900,901,902])apply(s,me,{type:"CAKE",uid});
  apply(s,me,{type:"ROUTE",pawn:0,cells:[3]});expect(s.tray).toEqual({coffee:32});
  apply(s,me,{type:"POUR",plan:[{coffee:32},{},{}],empty:[true,false,false]});
  expect(p.cups[0]).toMatchObject({coffee:32});
 });
 it("destination doubles only the final step, not earlier visits to the same cell",()=>{
  const s=place(cake(3));const me=s.turn,p=s.seats[me];p.pawns=[6];s.seats.forEach((q,i)=>{if(i!==me)q.pawns=[i===0?12:13];});
  p.upgrades=["destination"];expect(preview(s,0,[7,6,7]).tray).toEqual({water:3,ice:1});
 });
 it("2 players: two Helping Hands cannot pin both own meeples before moving",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[0,5];s.seats[1-me].pawns=[14,13];
  hand(s,me,"help","help","help");
  apply(s,me,{type:"CAKE",uid:900,cell:5});
  expect(()=>apply(s,me,{type:"CAKE",uid:901,cell:0})).toThrow();expect(s.cake!.fx.held).toBe(1);
  apply(s,me,{type:"CAKE",uid:901,cell:5});expect(s.cake!.fx.bonus).toEqual({milk:2});
  expect(()=>apply(s,me,{type:"ROUTE",pawn:1,cells:[6]})).toThrow();
  apply(s,me,{type:"ROUTE",pawn:0,cells:[1]});
  expect(()=>apply(s,me,{type:"CAKE",uid:902,cell:1})).toThrow();
 });
 it("offline autoplay skips the meeple pinned by Helping Hand and finishes the turn",()=>{
  for(const pinned of [0,1]){
   const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[0,5];s.seats[1-me].pawns=[14,13];
   hand(s,me,"help");apply(s,me,{type:"CAKE",uid:900,cell:p.pawns[pinned]});
   expect(playCrOffline(s)).toBe("turn");expect(s.turn).not.toBe(me);
   expect(p.pawns[pinned]).toBe(pinned===0?0:5);
  }
 });
 it("a teleported meeple counts as moved and cannot be used for Helping Hand",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[0,5];s.seats[1-me].pawns=[14,13];
  hand(s,me,"teleport","help");
  apply(s,me,{type:"CAKE",uid:900,pawn:0,cell:10});
  apply(s,me,{type:"ROUTE",pawn:1,cells:[6]});
  expect(()=>apply(s,me,{type:"CAKE",uid:901,cell:10})).toThrow();
 });
 it("two teleports then Helping Hand: both teleported meeples count as moved",()=>{
  const s=place(cake(2));const me=s.turn,p=s.seats[me];p.pawns=[1,5];s.seats[1-me].pawns=[14,13];
  hand(s,me,"teleport","teleport","help");
  apply(s,me,{type:"CAKE",uid:900,pawn:0,cell:0});apply(s,me,{type:"CAKE",uid:901,pawn:1,cell:4});
  apply(s,me,{type:"ROUTE",pawn:1,cells:[8]});
  expect(()=>apply(s,me,{type:"CAKE",uid:902,cell:0})).toThrow();
 });
 it("Different Upgrades variant: each player secretly picks their own tiles before placing",()=>{
  const s=cake(3,{choose:true,slots:5});
  expect(s.cake!.tiles).toHaveLength(7);expect(s.cake!.choose).toEqual([0,1,2]);expect(s.turn).toBe(0);
  expect(()=>apply(s,0,{type:"PLACE",cell:0,cup:0})).toThrow();
  expect(()=>apply(s,1,{type:"TILES",picks:["break","storage","destination","corners","special"]})).toThrow();
  expect(()=>apply(s,0,{type:"TILES",picks:["break","storage","destination","corners"]})).toThrow();
  expect(()=>apply(s,0,{type:"TILES",picks:["break","break","destination","corners","special"]})).toThrow();
  apply(s,0,{type:"TILES",picks:["break","storage","destination","corners","special"]});
  expect(readState(s,1).seats[0].tiles).toEqual([]);expect(readState(s,0).seats[0].tiles).toHaveLength(5);
  apply(s,1,{type:"TILES",picks:["occupied","diagonal","corners","special","storage"]});
  apply(s,2,{type:"TILES",picks:["occupied","diagonal","corners","special","destination"]});
  expect(s.cake!.choose).toBeUndefined();expect(readState(s,1).seats[0].tiles).toHaveLength(5);
  expect(s.turn).toBe(s.placeQueue[0]);
  place(s);const me=s.turn,p=s.seats[me];p.done=[order(1),order(2),order(3)];
  const notMine=(["occupied","diagonal","corners","special","break","storage","destination"] as const).find(u=>!p.tiles!.includes(u))!;
  expect(()=>apply(s,me,{type:"UPGRADE",pick:notMine})).toThrow();
  apply(s,me,{type:"UPGRADE",pick:p.tiles![0]});expect(p.upgrades).toEqual([p.tiles![0]]);
 });
 it("Different Upgrades variant: offline autoplay picks tiles so the game never stalls",()=>{
  const s=cake(2,{choose:true});
  expect(playCrOffline(s)).toBe("place");expect(playCrOffline(s)).toBe("place");
  expect(s.seats.every(p=>p.tiles?.length===4)).toBe(true);expect(s.phase).toBe("place");
  expect(playCrOffline(s)).toBe("place");
 });
});
