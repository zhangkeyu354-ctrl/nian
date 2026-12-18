import {describe,expect,it} from "vitest";
import {CA_ACHIEVEMENTS,caAchievement,caAchievementRound} from "../src/ca/achievements.ts";
import {BASE_CATALOG} from "../src/ca/ca-catalog.ts";
import {LANDMARK_EXPANSION_CATALOG} from "../src/ca/landmark-catalog.ts";
import {ANIMALS,HABITATS,type Animal,type CaView,type Cell,type Habitat,type Score} from "../src/ca/types.ts";
import {applyAction,chooseCaAutoAction,createGame,publicView} from "../src/ca/engine.ts";

const humans=new Set(["甲","乙","丙"]);
const zero=(lands=0)=>Object.fromEntries(HABITATS.map(h=>[h,lands])) as Record<Habitat,number>;
const score=(seatId="甲",over:Partial<Score>={}):Score=>({seatId,total:80,nature:0,
 wildlife:{bear:10,elk:10,salmon:10,hawk:10,fox:10},corridors:zero(6),majorities:zero(),...over});
const forest=BASE_CATALOG.tiles.find(t=>t.edges.every(h=>h==="forest")&&t.keystone)!;
const cell=(q:number,r:number,animal:Animal|null=null,habitat?:Habitat):Cell=>({
 q,r,animal,rotation:0,tile:forest,...(habitat?{landmark:LANDMARK_EXPANSION_CATALOG.cards.find(c=>c.habitat===habitat)!}:{}),
});
function view(landmarks=false, board=[cell(0,0)],results=[score(),score("乙")],winners=["甲"]):CaView{
 return {phase:"ended",activeSeatId:null,turn:39,market:[],mode:"standard",familyMajority:true,canClearTriple:false,
  cards:{bear:"A",elk:"A",salmon:"A",hawk:"A",fox:"A"},winners,results,
  players:results.map(s=>({seatId:s.seatId,board,nature:s.nature,turns:20})),
  ...(landmarks?{expansionTiles:true,landmarks:{tokens:zero(),offers:[],setupTiles:null,firstSeatId:null}}:{})};
}
const verify=(v:CaView,nums:string[])=>caAchievementRound(v,"甲",humans)!.checks.filter(x=>nums.includes(x.id)).map(x=>x.verdict);

describe("AEG 普通对局成就",()=>{
 it("本体25项、地标20项官方编号与每个阈值有完整、独立目录",()=>{
  expect(CA_ACHIEVEMENTS.base.map(x=>x.number)).toEqual(Array.from({length:25},(_,i)=>i+1));
  expect(CA_ACHIEVEMENTS.landmarks.map(x=>x.number)).toEqual(Array.from({length:20},(_,i)=>i+1));
  expect(CA_ACHIEVEMENTS.base.flatMap(x=>"threshold" in x.goal?[x.goal.threshold]:[])).toEqual(
   [80,85,90,95,100,105,110,0,11,5,12,15,10,20,30,5,10,0,3]);
  expect(CA_ACHIEVEMENTS.landmarks.flatMap(x=>"threshold" in x.goal?[x.goal.threshold]:[])).toEqual(
   [115,120,125,10,15,20,25,7,10,5,60,65,70,35,40,3,7,0,7]);
  expect(caAchievement("base-normal-0")).toBeUndefined();
 });
 it("本体只在常规完局向真实多人的最终赢家给候选；共享冠军两边均可，败家不能",()=>{
  const v=view();
  expect(caAchievementRound(v,"甲",humans)?.eligibility).toBe("eligible");
  expect(caAchievementRound(v,"乙",humans)).toMatchObject({eligibility:"base-not-winner",checks:[]});
  expect(caAchievementRound({...v,winners:["甲","乙"]},"乙",humans)?.eligibility).toBe("eligible");
  expect(caAchievementRound(v,"甲",new Set(["甲"]))).toBeNull();
  expect(caAchievementRound(v,"乙",new Set(["甲"]))).toBeNull();
  expect(caAchievementRound(view(false,[cell(0,0)],[score()]),"甲",humans)).toBeNull();
  expect(caAchievementRound({...v,phase:"playing"},"甲",humans)).toBeNull();
  for(const test of [{mode:"family" as const},{mode:"intermediate" as const},{scenarioId:"base-1" as const},
    {quick:{} as NonNullable<CaView["quick"]>},{expansionTiles:true as const},{expansionWildlife:true as const}]){
     expect(caAchievementRound({...v,...test},"甲",humans)).toBeNull();
  }
 });
 it("有地标时可一人、多人非赢家也可，仍排除快速/剧本/家庭",()=>{
  const solo=view(true,[cell(0,0)],[score()]);
  expect(caAchievementRound(solo,"甲",humans)).toMatchObject({edition:"landmarks",eligibility:"eligible"});
  expect(caAchievementRound(view(true),"乙",humans)?.eligibility).toBe("eligible");
  expect(caAchievementRound({...solo,scenarioId:"landmarks-11"},"甲",humans)).toBeNull();
  expect(caAchievementRound({...solo,quick:{} as NonNullable<CaView["quick"]>},"甲",humans)).toBeNull();
  expect(caAchievementRound({...solo,mode:"family"},"甲",humans)).toBeNull();
 });
 it("最高分和物种计数边界正确：≥11而非10、零分但有棋子、恰好三种",()=>{
  const b=[...Array.from({length:10},(_,q)=>cell(q,0,"bear")),cell(1,1,"elk"),cell(0,1,"fox")];
  const s=score("甲",{total:85,wildlife:{bear:0,elk:10,salmon:0,hawk:0,fox:10}});
  const v=view(false,b,[s,score("乙")]);
  expect(verify(v,["base-normal-2","base-normal-3","base-normal-9","base-normal-14","base-normal-24","base-normal-25"])).toEqual(
   ["met","not-met","not-met","not-met","not-met","met"]);
  expect(verify(view(false,[...b,cell(10,0,"bear"),cell(0,2,"salmon")]),["base-normal-14","base-normal-25"])).toEqual(["met","not-met"]);
 });
 it("地形大量的次名奖金不算第一；严格三种可领、依赖并列则待核",()=>{
  const small=score("乙",{corridors:{mountain:1,forest:4,prairie:3,wetland:8,river:8}});
  const onetie=score("甲",{corridors:{mountain:2,forest:4,prairie:4,wetland:7,river:7},majorities:zero(1)});
  const clear=score("甲",{...onetie,corridors:{...onetie.corridors,forest:5}});
  const insufficient=score("甲",{...onetie,corridors:{...onetie.corridors,forest:3}});
  expect(verify(view(false,[cell(0,0)],[onetie,small]),["base-normal-15"])).toEqual(["check-required"]);
  expect(verify(view(false,[cell(0,0)],[clear,small]),["base-normal-15"])).toEqual(["met"]);
  expect(verify(view(false,[cell(0,0)],[insufficient,small]),["base-normal-15"])).toEqual(["not-met"]);
 });
 it("任意/各自地形分含多数与虚加但不让地标加成重复计入地标目标",()=>{
  const v=view(true,[cell(0,0,"bear"),cell(1,0,null,"forest")],[score("甲",{
   total:120,nature:7,corridors:zero(4),majorities:zero(2),corridorBonuses:zero(1),wildlife:{bear:15,elk:15,salmon:15,hawk:15,fox:5},
   landmarks:[{cardId:"landmark-forest-I",habitat:"forest",points:0,corridorBonus:{habitat:"forest",points:1}}],
  })]);
  expect(verify(v,["landmarks-normal-2","landmarks-normal-3","landmarks-normal-4","landmarks-normal-13","landmarks-normal-14",
   "landmarks-normal-15","landmarks-normal-16","landmarks-normal-18","landmarks-normal-20"])).toEqual(
   ["met","not-met","not-met","met","not-met","met","not-met","met","met"]);
  expect(verify(view(),["base-normal-16","base-normal-17","base-normal-19","base-normal-20"])).toEqual(["met","not-met","met","not-met"]);
 });
 it("三枚互邻与链状分离；24格可由木标填满，任意空格不行",()=>{
  const w=Array.from({length:20},(_,q)=>cell(q,2,"bear"));
  const triangle=[cell(0,0,null,"forest"),cell(1,0,null,"wetland"),cell(0,1,null,"river")],fourth=cell(8,0,null,"mountain");
  const chain=[triangle[0],triangle[1],cell(2,0,null,"river")];
  const far=[triangle[0],triangle[1],cell(7,0,null,"river")];
  expect(verify(view(true,[...w,...triangle,fourth]),["landmarks-normal-11","landmarks-normal-19"])).toEqual(["met","met"]);
  expect(verify(view(true,[...w,...chain,fourth]),["landmarks-normal-11","landmarks-normal-19"])).toEqual(["check-required","met"]);
  expect(verify(view(true,[...w,...far,cell(8,0)]),["landmarks-normal-11","landmarks-normal-19"])).toEqual(["not-met","not-met"]);
 });
 it("真实组件走完整局的公共点数，不重新改变胜负或透出牌堆",()=>{
  let n=637;const rng=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
  let s=createGame(["甲"],{mode:"standard",landmarks:true},BASE_CATALOG,rng,LANDMARK_EXPANSION_CATALOG);
  for(let i=0;i<22&&s.phase==="playing";i++)s=applyAction(s,s.activeSeatId!,chooseCaAutoAction(publicView(s)),rng);
  const v=publicView(s),claimed=caAchievementRound(v,"甲",humans);
  expect(v.players[0].turns).toBe(20);expect(v.players[0].board).toHaveLength(24);
  expect(claimed?.checks).toHaveLength(20);
  expect(claimed?.checks[0].actual).toBe(v.results![0].total);
  expect(claimed).not.toHaveProperty("deck");
 });
});
