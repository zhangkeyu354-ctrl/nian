import { describe,expect,it } from "vitest";
import { CZ_ROUNDS } from "../../../packages/shared/src/cz-protocol.ts";
import { actCz,newCzRound,timeoutCz,viewCz,CZ_TIME, type CzCard } from "../src/cz-engine.ts";
const card:CzCard={id:"CZ000",center:"山",seats:["峰","坡","洞","火","谷","岩"]};
const draw=()=>card;
const act=(s:ReturnType<typeof newCzRound>,i:number,cmd:Parameters<typeof actCz>[2])=>actCz(s,i,cmd,10,draw);
describe("猜字解底",()=>{
 it.each([5,6])("%i 人五轮、分数与隐私",n=>{
  let s=newCzRound(card,1,Array.from({length:n},()=>0),0);
  for(let round=1;round<=CZ_ROUNDS;round++){
   expect(viewCz(s,-1).mine).toBeNull();
   expect(viewCz(s,0)).not.toHaveProperty("card");
   expect(viewCz(s,0).mine).toBe("峰");
   for(let i=0;i<n;i++){
    s=act(s,i,{type:"CLUES",clues:["字","句"],round,match:1});
    if(i<n-1){expect(viewCz(s,(i+1)%n).clues).toBeNull();expect(viewCz(s,(i+1)%n).mineClues).toBeNull();}
   }
   expect(viewCz(s,0).clues).toHaveLength(n);
   expect(viewCz(s,0).result).toBeNull();
   s=act(s,0,{type:"GUESS",guess:{letters:["火","坡"],center:"山"},round,match:1});
   expect(viewCz(s,1)).not.toHaveProperty("guesses");
   for(let i=1;i<n;i++)s=act(s,i,{type:"GUESS",guess:{letters:[],center:null},round,match:1});
   expect(s.result?.gained).toEqual(Array.from({length:n},(_,i)=>i===0?5:i===1||i===3?1:0));
   expect(s.result?.letters).toEqual(card.seats.slice(0,n));
   for(let i=0;i<n;i++)s=act(s,i,{type:"CONTINUE",round,match:1});
  }
  expect(s.phase).toBe("FINISHED");expect(s.totals[0]).toBe(25);
  const log=viewCz(s,2).log!;
  expect(log).toHaveLength(CZ_ROUNDS);
  for(const r of log){
   expect(r.gained).toEqual(Array.from({length:n},(_,i)=>i===0?5:i===1||i===3?1:0));
   expect(r.made).toEqual(Array.from({length:n},(_,i)=>i===0?2:0));
   expect(r.given).toEqual(Array.from({length:n},(_,i)=>i===1||i===3?1:0));
   expect(r.center).toEqual(Array.from({length:n},(_,i)=>i===0));
  }
  expect(JSON.stringify(log)).not.toMatch(/字|句|火|坡|山/);
 });
 it.each([3,4])("%i 人局：多翻一个公开字给所有人看，计分不变",n=>{
  let s=newCzRound(card,1,Array.from({length:n},()=>0),0);
  const open=card.seats[n];
  for(let i=0;i<n;i++)expect(viewCz(s,i).open).toBe(open);
  expect(viewCz(s,-1).open).toBe(open);
  for(let i=0;i<n;i++)s=act(s,i,{type:"CLUES",clues:["字","句"],round:1,match:1});
  // 猜公开字不算猜中任何人；猜别人的字、猜中心字照常计分
  s=act(s,0,{type:"GUESS",guess:{letters:["坡",open],center:"山"},round:1,match:1});
  for(let i=1;i<n;i++)s=act(s,i,{type:"GUESS",guess:{letters:[],center:null},round:1,match:1});
  expect(s.result?.gained).toEqual(Array.from({length:n},(_,i)=>i===0?4:i===1?1:0));
  expect(s.result?.letters).toEqual(card.seats.slice(0,n));
  expect(s.result?.open).toBe(open);
 });
 it("5–6 人没有公开字",()=>{
  for(const n of [5,6])expect(viewCz(newCzRound(card,1,Array.from({length:n},()=>0),0),0).open).toBeNull();
 });
 it("旧存档没有每轮记录时照常结算并补上",()=>{
  const s=newCzRound(card,1,[0,0,0,0,0],0);
  delete s.log;
  for(let i=0;i<5;i++)act(s,i,{type:"CLUES",clues:["字","句"],round:1,match:1});
  for(let i=0;i<5;i++)act(s,i,{type:"GUESS",guess:{letters:[],center:null},round:1,match:1});
  expect(s.phase).toBe("ROUND_END");expect(viewCz(s,0).log).toHaveLength(1);
 });
 it("超时不伪造线索，未提交提示者不产生座位匹配",()=>{
  const s=newCzRound(card,1,[0,0,0,0,0],0);
  act(s,0,{type:"CLUES",clues:["字","句"],round:1,match:1});
  timeoutCz(s,CZ_TIME.CLUES,draw);
  actCz(s,0,{type:"GUESS",guess:{letters:["坡"],center:null},round:1,match:1},CZ_TIME.CLUES+1,draw);
  timeoutCz(s,CZ_TIME.CLUES+CZ_TIME.GUESS,draw);
  expect(s.result?.gained).toEqual([0,0,0,0,0]);expect(s.result?.guesses[2]).toBeNull();
 });
 it("拒绝非汉字、猜自己的字、跨轮迟到命令",()=>{
  const s=newCzRound(card,1,[0,0,0,0,0],0);
  expect(()=>act(s,0,{type:"CLUES",clues:["あ","句"],round:1,match:1})).toThrow();
  expect(()=>act(s,0,{type:"CLUES",clues:["峰","句"],round:1,match:1})).toThrow();
  expect(()=>act(s,0,{type:"CLUES",clues:["字","句"],round:2,match:1})).toThrow();
  timeoutCz(s,CZ_TIME.CLUES,draw);
  expect(()=>actCz(s,0,{type:"GUESS",guess:{letters:["峰"],center:null},round:1,match:1},CZ_TIME.CLUES+1,draw)).toThrow();
 });
});
