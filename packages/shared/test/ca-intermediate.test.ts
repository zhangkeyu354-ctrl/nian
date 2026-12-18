import {describe,expect,it} from "vitest";
import {BASE_CATALOG} from "../src/ca/ca-catalog.ts";
import {applyAction,chooseAutoAction,createGame,publicView,scoreGame,wildlifeScore,type Animal,type Cell} from "../src/ca/engine.ts";

const mountain=BASE_CATALOG.tiles.find(t=>t.edges.every(h=>h==="mountain"))!;
const row=(n:number,r=0,animal:Animal="bear"):Cell[]=>Array.from({length:n},(_,q)=>({q,r,rotation:0,animal,tile:mountain}));
const allA={bear:"A",elk:"A",salmon:"A",hawk:"A",fox:"A"} as const;
function rng(x:number){return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}

describe("AEG 实物中级计分卡",()=>{
 it("每个连通群分别按 0/5/8/12 封顶，同种群不能靠拆组增分",()=>{
  for(const animal of ["bear","elk","salmon","hawk","fox"] as const){
   expect([1,2,3,4,5,9].map(n=>wildlifeScore(row(n,0,animal),animal,"D","intermediate"))).toEqual([0,5,8,12,12,12]);
  }
  const board=[...row(1,0),...row(2,3),...row(3,6),...row(4,9),...row(5,12)];
  expect(wildlifeScore(board,"bear","A","intermediate")).toBe(37);
  expect(wildlifeScore(board,"bear","A","family")).toBe(34);
  expect(wildlifeScore([...row(3,0),{...row(1)[0],q:1,r:1,animal:"elk"}],"bear","C","intermediate")).toBe(8);
  expect(wildlifeScore([...row(3,0),{...row(1)[0],q:1,r:1,animal:"elk"}],"elk","C","intermediate")).toBe(0);
 });
 it("中级可关多数但保留连片，标准版与家庭版原行为不变",()=>{
  const p={seatId:"松林",board:row(7),nature:1,turns:7};
  expect(scoreGame([p],allA,"intermediate",false)[0]).toMatchObject({total:20,majorities:{mountain:0},corridors:{mountain:7},wildlife:{bear:12}});
  expect(scoreGame([p],allA,"intermediate",true)[0].total).toBe(22);
  expect(scoreGame([p],allA,"family",false)[0].total).toBe(17);
  expect(scoreGame([p],allA,"standard",false)[0].total).toBe(10);
 });
 it("本体单人完整20轮、只改变结算模式，不把暗抽堆发出",()=>{
  const rand=rng(812);
  let s=createGame(["山谷"],{mode:"intermediate",familyMajority:false},BASE_CATALOG,rand);
  for(let i=0;i<20;i++){
   const v=publicView(s);
   expect(v.mode).toBe("intermediate");
   expect(v).not.toHaveProperty("deck");
   s=applyAction(s,"山谷",chooseAutoAction(v),rand);
  }
  expect(s.phase).toBe("ended");
  expect(s.players[0].turns).toBe(20);
  expect(s.players[0].board.length).toBe(23);
  expect(s.winners).toEqual(["山谷"]);
  expect(s.results).toEqual(scoreGame(s.players,s.cards,"intermediate",false));
  expect(s.results?.[0].total).toBeGreaterThan(0);
  expect(()=>createGame(["山谷"],{mode:"intermediate",expansionWildlife:true},BASE_CATALOG)).toThrow("只用同一张");
 });
});
