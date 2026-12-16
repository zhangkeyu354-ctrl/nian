import {describe,it,expect} from "vitest";
import {ingredients,setup,apply,readState,preview,compare,score,type CoffeeState,type Order,type Move,type Count} from "../src/engine.ts";
import {RETAIL_TOTAL} from "../src/menu.ts";
const init=(n=4)=>setup(n,false,k=>k-1);
const place=(s:CoffeeState)=>{let cell=0;while(s.phase==="place")apply(s,s.turn,{type:"PLACE",cell:cell++,cup:1});return s;};
const newOrder=(uid:number,needs:Count={milk:1}):Order=>({uid,name:"试单",needs,feature:false});
describe("Coffee Rush · original base mechanics",()=>{
 it.each([2,3,4])("setup with %i and bounded public snapshot",n=>{const s=init(n);expect(s.deck.length).toBe(RETAIL_TOTAL-(n*2+1));expect(s.seats.map(p=>p.orders.map(o=>o.length))).toEqual([[2,1,0,0],...new Array(n-1).fill([1,1,0,0])]);place(s);expect(s.seats.flatMap(p=>p.pawns)).toHaveLength(n===2?4:n);expect(readState(s)).not.toHaveProperty("deck");expect(readState(s)).not.toHaveProperty("discard");});
 it("chooses a non-zero starting seat, prepares counterclockwise and closes before that seat's next turn",()=>{
 const s=setup(4,false,k=>k-1,2);
 expect(s.turn).toBe(1);expect(s.placeQueue).toEqual([1,0,3,2]);
 expect(s.seats.map(p=>p.orders[0].length)).toEqual([1,1,2,1]);
 place(s);expect(s.turn).toBe(2);expect(s.round).toBe(1);
 s.seats[2].lost=4;s.seats[2].orders[3]=[newOrder(12345)];s.phase="order";apply(s,2,{type:"END"});
 expect(s.closed).toBe("penalty");expect([s.turn,s.phase]).toEqual([3,"route"]);
 for(const actor of [3,0,1]){s.phase="order";expect(s.turn).toBe(actor);apply(s,actor,{type:"END"});}
 expect(s.phase).toBe("finished");expect(s.round).toBe(1);
 expect(()=>setup(4,false,k=>k-1,4)).toThrow();
 });
 it("when the second physical seat starts a two-player game, the other seat gets the final turn",()=>{
 const s=setup(2,true,k=>k-1,1);
 expect(s.placeQueue).toEqual([0,1,0,1]);place(s);
 expect(s.turn).toBe(1);expect(s.seats[1].orders[0]).toHaveLength(2);
 s.deck=s.deck.slice(0,1);s.phase="order";apply(s,1,{type:"END"});
 expect(s.turnReport?.refill).toBe(1);expect(s.turn).toBe(0);expect(s.phase).toBe("route");
 s.phase="order";apply(s,0,{type:"END"});expect(s.phase).toBe("finished");
 });
 it("house fallback: 3–4 players with no tickets anywhere draw 1 for the next barista, otherwise untouched",()=>{
 const s=place(init(3));const actor=s.turn,next=(actor+1)%3;
 s.seats.forEach(p=>p.orders=[[],[],[],[]]);s.seats[actor].orders[3]=[newOrder(9001)];const deck=s.deck.length;
 s.phase="order";apply(s,actor,{type:"END"});
 expect(s.seats.every(p=>p.orders.every(o=>!o.length))).toBe(false);
 expect(s.turn).toBe(next);expect(s.turnReport?.rescue).toBe(1);expect(s.seats[next].orders[0]).toHaveLength(1);expect(s.deck.length).toBe(deck-1);
 const q=place(init(3));const a=q.turn;q.seats.forEach((p,i)=>p.orders=i===a?[[],[],[],[]]:[[newOrder(9100+i)],[],[],[]]);const d=q.deck.length;
 q.phase="order";apply(q,a,{type:"END"});expect(q.turnReport?.rescue).toBeUndefined();expect(q.deck.length).toBe(d);
 const w=place(init(2));w.seats.forEach(p=>p.orders=[[],[],[],[]]);w.phase="order";apply(w,w.turn,{type:"END"});expect(w.turnReport?.rescue).toBeUndefined();expect(w.turnReport?.refill).toBe(1);
 });
 it("fair opening produces one of four designated starters for each player",()=>{const s=setup(3,true,k=>k-1);expect(s.seats.every(p=>p.orders[0][0].easy)).toBe(true);expect(s.deck.some(o=>o.easy)).toBe(false);expect(s.discard).toHaveLength(1)});
 it("occupancy, diagonal upgrade, revisit, and no bonus for stationary piece",()=>{const s=place(init(2));s.seats[0].pawns=[1,0];s.seats[1].pawns=[14,15];expect(()=>preview(s,0,[6])).toThrow();s.seats[0].upgrades=["diagonal","occupied","corners"];expect(preview(s,0,[0]).blocked).toBe(true);expect(preview(s,0,[0]).tray.ice).toBe(4);s.supply.ice=1;expect(preview(s,0,[0,1,0,1].slice(0,3)).tray.ice).toBe(1);s.seats[0].rush=1;expect(preview(s,0,[0,1,0,1]).cost).toBe(1);expect(()=>apply(s,0,{type:"ROUTE",pawn:0,cells:[0]})).toThrow();});
 it.each([3,4])("surge in %i seats: first downstream takes two before the second downstream; depletion ends round",deck=>{const s=place(init());s.deck=s.deck.slice(0,deck);const p=s.seats[0];p.orders=[[newOrder(200),newOrder(201)],[],[],[]];p.cups=[{milk:1},{milk:1},{}];s.phase="order";apply(s,0,{type:"SERVE",orders:[200,201,null]});expect(s.seats.slice(1).map(x=>x.orders[0].length)).toEqual([3,deck-1,1]);expect(s.phase).toBe("route");expect(s.closed).toBe("deck");for(const seat of [1,2,3]){s.phase="order";apply(s,seat,{type:"END"});}expect(s.phase).toBe("finished");});
 it("a later zero-service hand clears the previous dispatch and does not add orders",()=>{
  const s=place(init(3));s.phase="order";s.seats[0].orders=[[newOrder(777)],[],[],[]];s.seats[0].cups=[{milk:1},{},{}];
  apply(s,0,{type:"SERVE",orders:[777,null,null]});
  expect(s.turnReport).toEqual({source:0,round:1,served:1,dispatch:[{seat:1,count:1},{seat:2,count:1}],refill:0,expired:0});
  const next=s.seats[2].orders.map(o=>o.map(c=>c.uid));
  s.phase="order";apply(s,1,{type:"END"});
  expect(s.turnReport).toEqual({source:1,round:1,served:0,dispatch:[],refill:0,expired:0});
  expect(s.seats[2].orders.map(o=>o.map(c=>c.uid))).toEqual(next);
 });
 it("records a two-player automatic self-refill separately from the opponent dispatch",()=>{
  const s=place(init(2));s.phase="order";s.seats[0].orders=[[newOrder(888)],[],[],[]];s.seats[0].cups=[{milk:1},{},{}];
  apply(s,0,{type:"SERVE",orders:[888,null,null]});
  expect(s.turnReport).toEqual({source:0,round:1,served:1,dispatch:[{seat:1,count:1}],refill:1,expired:0});
  expect(s.seats[0].orders.map(o=>o.length)).toEqual([1,0,0,0]);
 });
 it("two players self-draw after aging even with no serves",()=>{const s=place(init(2));s.phase="order";s.deck=s.deck.slice(0,1);apply(s,0,{type:"END"});expect(s.seats[0].orders.map(o=>o.length)).toEqual([1,2,1,0]);expect(s.closed).toBe("deck");s.phase="order";apply(s,1,{type:"END"});expect(s.phase).toBe("finished")});
 it("fifth penalty awards rush, end of last seat finishes immediately",()=>{const s=place(init(3));s.phase="order";s.turn=2;s.seats[2].lost=4;s.seats[2].orders[3]=[newOrder(999)];apply(s,2,{type:"END"});expect(s.closed).toBe("penalty");expect(s.seats[2].rush).toBe(1);expect(s.phase).toBe("finished");});
 it("consumes scored orders, validates exact match and unchanged trays on rejection",()=>{const s=place(init(3));const p=s.seats[0];p.done=[newOrder(996),newOrder(997),newOrder(998)];apply(s,0,{type:"UPGRADE",pick:"diagonal"});expect(score(p)).toBe(2);expect(p.done).toHaveLength(0);s.phase="pour";s.tray={milk:1};expect(()=>apply(s,0,{type:"POUR",plan:[{}, {milk:2},{}],empty:[false,false,false]})).toThrow();apply(s,0,{type:"POUR",plan:[{milk:1},{},{}],empty:[false,false,false]});p.orders[0]=[newOrder(999,{milk:1,steam:1})];expect(()=>apply(s,0,{type:"SERVE",orders:[999,null,null]})).toThrow();expect(s.phase).toBe("order")});
 it("tie breaks by retained orders, then rush, then joint win",()=>{const x={score:5,done:3,rush:0};expect(compare(x,{score:5,done:2,rush:12})).toBeLessThan(0);expect(compare(x,{score:5,done:3,rush:1})).toBeGreaterThan(0);expect(compare(x,{...x})).toBe(0);});
 it("supply conservation over seeded full matches",()=>{
  const step=(s:CoffeeState,a:Move)=>apply(s,s.turn,a);
  function choose(s:CoffeeState){
    for(let i=0;i<s.seats[s.turn].pawns.length;i++)for(let c=0;c<16;c++)try{const r=preview(s,i,[c]);if(!r.blocked)return {pawn:i,cells:[c]};}catch{}
    throw Error("no available move");
  }
  for(let n=2;n<=4;n++){
   const s=place(init(n));
   for(let t=0;t<100&&s.phase!=="finished";t++){
    step(s,{type:"ROUTE",...choose(s)});step(s,{type:"POUR",plan:[{},{},{}],empty:[false,false,false]});step(s,{type:"END"});
    for(const k of ingredients)expect((s.supply[k]??0)+s.seats.reduce((a,p)=>a+p.cups.reduce((b,c)=>b+(c[k]??0),0),0)).toBe(k==="coffee"?18:12);
    expect(s.bank+s.seats.reduce((a,p)=>a+p.rush,0)).toBe(15);
   }
   if(n===2)expect(s.phase).toBe("finished");
  }
 });
});
