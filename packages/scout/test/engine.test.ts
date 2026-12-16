import {describe,it,expect} from "vitest";
import {deck,start,apply,turnHand,rank,beats,scoutPreview,shows,privateView,winners,partyPoints,type Card,type Match} from "../src/index.ts";
const c=(up:number,down=10)=>({id:Math.min(up,down)+"-"+Math.max(up,down),up,down});
const a=(...v:number[])=>v.map((x,i)=>({...c(x,10-i),id:"test-"+i+"-"+x}));
const test=(n=4)=>{const s=start(n,0xabc);s.phase="play";s.active=0;return s};
function through(s:Match,mode=0){
 for(let t=0;t<3000;t++){
  if(s.phase==="over")return s;
  if(s.phase==="orient"){s=apply(s,s.ready.indexOf(false),{type:"LOCK",flip:t%2===0});continue}
  if(s.phase==="score"){s=apply(s,0,{type:"NEXT"});continue}
  const i=s.active,h=s.hands[i]!,ss=shows(h,s.stage);
  const available=s.stage.length>0&&(s.n!==2||s.tickets[i]!>0);
  if(available&&s.both[i]&&(t+mode)%4===0){
   const pos=Math.floor(h.length/2),end=t%2===0?"left":"right";
   const hint=scoutPreview(h,s.stage,end,pos,true),options=shows(hint.hand,hint.rest);
   if(options.length){const [from,to]=options.at(-1)!;s=apply(s,i,{type:"BOTH",end,slot:pos,flip:true,from,to});continue}
  }
  if(available&&(!ss.length||(t+mode)%4===0))s=apply(s,i,{type:"SCOUT",end:t%2===0?"left":"right",slot:t%(h.length+1),flip:t%3===0});
  else {
   expect(ss.length).toBeGreaterThan(0);
   const [from,to]=ss[(t+mode)%ss.length]!;
   s=apply(s,i,{type:"SHOW",from,to})
  }
  const cards=[...s.hands.flat(),...s.stage,...s.captured.flat(),...s.reserved];
  expect(new Set(cards.map(x=>x.id)).size).toBe(cards.length);
  expect(s.tickets.every(x=>x>=0&&(s.n!==2||x<=3))).toBe(true);
 }
 throw Error("没有收轮")
}
describe("官方实体 SCOUT",()=>{
 it("D01 牌池、二人留摞、首席轮转",()=>{
  expect([2,3,4,5].map(n=>deck(n).length)).toEqual([44,36,44,45]);
  expect(deck(3).every(x=>x.down!==10)).toBe(true);
  for(const n of [2,3,4,5]){
   const x=start(n,4111,n-1);
   expect(x.hands.map(h=>h.length)).toEqual(Array(n).fill(n===3?12:n===5?9:11));
   expect(x.hands).toEqual(start(n,4111,n-1).hands);
   const r=apply({...x,phase:"score"},0,{type:"NEXT"});
   expect(r.first).toBe(0);expect(r.hands.flat().length).toBe(n*(n===3?12:n===5?9:11));
   if(n===2){
    expect(r.hands.flat()).toEqual(x.reserved);
    expect(r.hands.flat().some(c=>x.hands.flat().some(a=>a.id===c.id))).toBe(false);
    expect(r.tickets).toEqual([3,3])
   }
  }
 });
 it("D02 反序, 不能第二次锁定并且隐藏私牌",()=>{
  const h=[c(1,8),c(2,7),c(3,9)];expect(turnHand(h).map(x=>x.up)).toEqual([9,7,8]);expect(turnHand(turnHand(h))).toEqual(h);
  const s=apply({...start(2,20),hands:[h,[c(4,5)]]},0,{type:"LOCK",flip:true});
  expect(()=>apply(s,0,{type:"LOCK",flip:false})).toThrow();
  expect(privateView(s,1)).not.toHaveProperty("hands");expect(privateView(s,1)).not.toHaveProperty("reserved");expect(privateView(s,1)).not.toHaveProperty("seed");expect(privateView(s,-1).hand).toEqual([])
 });
 it("R01/R02 牌型和相邻",()=>{
  expect(beats(a(3,2,1),a(8,8))).toBe(true);
  expect(beats(a(2,2),a(9,10))).toBe(true);
  expect(beats(a(5,4),a(4,3))).toBe(true);
  expect(beats(a(4,3),a(3,4))).toBe(false);
  expect(rank(a(3,9,4))).toBeNull();expect(rank(a(5,7,6))).toBeNull();
  expect(rank(a(1,10))).toBeNull();expect(beats([c(1,9)],a(8))).toBe(false)
 });
 it("R03 端点、首中尾、反向",()=>{
  for(const slot of [0,1,2]){
   const now=scoutPreview(a(2,3),[c(5,8),c(6,9),c(7,10)],"right",slot,true);
   expect(now.hand[slot]!.up).toBe(10);expect(now.rest.map(c=>c.up)).toEqual([5,6]);
   expect(now.hand.filter((_,i)=>i!==slot).map(c=>c.up)).toEqual([2,3])
  }
  expect(()=>scoutPreview(a(2),a(5,6,7),"middle" as "left",0,false)).toThrow()
 });
 it("R04 精确挖空与全员纯挖同时收",()=>{
  let s=test();s.owner=0;s.active=1;s.stage=a(4,5,6);
  for(const i of [1,2,3])s=apply(s,i,{type:"SCOUT",end:i===2?"right":"left",slot:0,flip:false});
  expect(s.stage).toEqual([]);expect(s.phase).toBe("score");expect(s.history[0]!.by).toBe(0);
  expect(s.history[0]!.rows[0]).toMatchObject({chips:3,penalty:0})
 });
 it("R05 提前挖空不收轮，下一席任意演出",()=>{
  const s=test();s.stage=a(6);s.owner=0;s.active=1;s.hands[2]=a(2,5);
  const z=apply(s,1,{type:"SCOUT",end:"left",slot:0,flip:false});
  expect(z.active).toBe(2);expect(z.phase).toBe("play");
  const q=apply(z,2,{type:"SHOW",from:0,to:0});expect(q.owner).toBe(2);expect(q.captured[2]).toEqual([])
 });
 it("R06/R07 复合动作原子，按剩余比较",()=>{
  const s=test();s.stage=[c(6,9),c(7,10)];s.owner=0;s.active=3;s.scouts=[1,2];s.hands[3]=[c(8,10),c(3,9)];
  expect(()=>apply(s,3,{type:"BOTH",end:"left",slot:2,flip:false,from:1,to:1})).toThrow();
  expect(s.both[3]).toBe(true);expect(s.stage.length).toBe(2);expect(s.tickets[0]).toBe(0);
  const q=apply(s,3,{type:"BOTH",end:"left",slot:2,flip:false,from:0,to:0});
  expect(q.owner).toBe(3);expect(q.both[3]).toBe(false);expect(q.tickets[0]).toBe(1);expect(q.phase).toBe("play");expect(q.captured[3]!.map(c=>c.up)).toEqual([7]);
  const r=apply({...s,stage:[c(6,9)]},3,{type:"BOTH",end:"left",slot:2,flip:false,from:1,to:1});
  expect(r.owner).toBe(3);expect(r.phase).toBe("play")
 });
 it("R08/R09 清手与并列，最后场牌不计",()=>{
  const s=test();s.stage=[c(6,9)];s.owner=1;s.hands[0]=[c(8,9)];
  const r=apply(s,0,{type:"SHOW",from:0,to:0});expect(r.phase).toBe("score");expect(r.history[0]!.rows[0]!.delta).toBe(1);
  expect(winners([10,10,3])).toEqual([0,1]);expect(partyPoints([10,10,3])).toEqual([3,3,1])
 });
 it("T01/T02/T03 双人没有联合，挖空仍同席，余额0才限挖",()=>{
  const s=test(2);s.owner=0;s.active=1;s.stage=[c(7,8)];s.tickets=[2,1];s.hands[1]=[c(1,5),c(2,6)];
  expect(()=>apply(s,1,{type:"BOTH",end:"left",slot:0,flip:false,from:0,to:0})).toThrow();
  const q=apply(s,1,{type:"SCOUT",end:"left",slot:0,flip:false});
  expect(q.active).toBe(1);expect(q.tickets).toEqual([2,0]);expect(q.phase).toBe("play");
  const r=apply(q,1,{type:"SHOW",from:1,to:1});expect(r.active).toBe(0);
  const j=apply({...s,hands:[s.hands[0]!,[c(2,5),c(5,6)]],stage:[c(7,10),c(8,9)]},1,{type:"SCOUT",end:"left",slot:0,flip:false});
  expect(j.phase).toBe("score");expect(j.history[0]!.rows[0]).toMatchObject({chips:2,penalty:0,delta:2})
 });
 it("48 个固定种子、4种人数的全轮回合，保持牌量与预算",()=>{
  for(const n of [2,3,4,5])for(let seed=0;seed<12;seed++)expect(through(start(n,seed,seed%n),seed).history).toHaveLength(n)
 },30_000)
});
