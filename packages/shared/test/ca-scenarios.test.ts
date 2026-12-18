import {describe,expect,it} from "vitest";
import {BASE_CATALOG} from "../src/ca/ca-catalog.ts";
import {LANDMARK_EXPANSION_CATALOG} from "../src/ca/landmark-catalog.ts";
import {CA_SCENARIOS,caScenario,configureCaScenario} from "../src/ca/scenario-catalog.ts";
import {scoreScenario} from "../src/ca/scenario-scoring.ts";
import {ANIMALS,applyAction,chooseCaAutoAction,createGame,publicView,type Cell,type Score} from "../src/ca/engine.ts";

function rng(x:number){return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const forest=BASE_CATALOG.tiles.find(t=>t.edges.every(h=>h==="forest"))!;
const land={mountain:7,forest:7,prairie:7,wetland:7,river:7};
const score:Score={seatId:"甲",total:97,nature:6,corridors:{...land},majorities:{...land},wildlife:{bear:20,elk:20,salmon:20,hawk:20,fox:20}};
const cell=(q:number,r:number,animal:Cell["animal"]=null):Cell=>({q,r,animal,tile:forest,rotation:0});

describe("AEG 官方剧本",()=>{
 it("目视对照官方两表，每行阈值/字母；有争议的六行不可强开",()=>{
  expect(CA_SCENARIOS).toHaveLength(35);
  expect(CA_SCENARIOS.map(s=>s.minimum)).toEqual([80,80,80,85,85,85,90,90,90,95,95,95,100,100,100,
   85,85,85,90,90,90,95,95,95,100,85,85,90,95,95,100,100,105,110,115]);
  expect(CA_SCENARIOS.map(s=>ANIMALS.map(a=>s.cards[a]).join(""))).toEqual([
   "AAAAA","BBBBB","CCCCC","DDDDD","CDBBB","DBCCB","BCCDC","CBBAD","CADCB","CBDBB","BAACA","ABAAC","DCCBC","ACBAD","ADADA",
   "GDDAE","CGFDB","ECGFA","AFCGF","DAEEG","FEGBE","GEEGD","FGAEG","EFGGG","GGFFF","CBAEG","BCFGA","EGBBD","AFGDB","GDECF","EGCAE","FAGFC","FEDGF","DFEFG","GEFEE",
  ]);
  expect(CA_SCENARIOS.filter(s=>s.checkRequired).map(s=>s.id)).toEqual(["base-11","base-14","landmarks-9","landmarks-15","landmarks-17","landmarks-20"]);
  expect(()=>createGame(["甲"],{mode:"standard",scenarioId:"base-11"},BASE_CATALOG)).toThrow("CHECK_REQUIRED");
  expect(()=>createGame(["甲"],{mode:"standard",scenarioId:"base-99"},BASE_CATALOG)).toThrow("未找到");
 });
 it("真到总分不够仍不通过；地形多数计入阈值，鹰靠鹿只单向核对",()=>{
  const t=caScenario("base-9")!;
  const near={...score,total:90,corridors:{...land,forest:3},majorities:{...land,forest:2}};
  expect(scoreScenario(t,[],near).passed).toBe(true);
  expect(scoreScenario(t,[],{...near,total:89}).passed).toBe(false);
  expect(scoreScenario(t,[],{...near,majorities:{...near.majorities,forest:1}}).passed).toBe(false);
  const p=caScenario("base-13")!;
  const herd=Array.from({length:8},(_,q)=>cell(q,0,"elk"));
  const birds=Array.from({length:5},(_,q)=>cell(q,1,"hawk"));
  const ended={...score,total:100};
  expect(scoreScenario(p,[...herd,...birds,cell(20,-20,"elk")],ended).passed).toBe(true);
  expect(scoreScenario(p,[...herd,...birds,cell(20,-20,"hawk")],ended).checks.at(-1)).toMatchObject({actual:1,met:false});
 });
 it("满档是单只/单群达到印刷流水，不把多组总分误当作满档",()=>{
  const s=caScenario("base-12")!,ended={...score,total:96};
  const fourRows=[0,3,6,9].flatMap(r=>[cell(0,r,"salmon"),cell(1,r,"salmon"),cell(2,r,"salmon")]);
  expect(scoreScenario(s,fourRows,ended).checks[1]).toMatchObject({actual:0,met:false});
  const run=Array.from({length:7},(_,q)=>cell(q,0,"salmon"));
  expect(scoreScenario(s,run,ended).checks[1]).toMatchObject({actual:1,met:true});
  expect(scoreScenario(s,[...run,cell(20,20,"elk")],ended).checks[2]).toMatchObject({actual:1,met:false});
 });
 it("指定地标牌且两人皆可选择同一实体卡编号（刻意构造的规则夹具）",()=>{
  const wanted=caScenario("landmarks-11")!,rand=rng(56);
  let s=createGame(["甲","乙"],configureCaScenario(wanted),BASE_CATALOG,rand,LANDMARK_EXPANSION_CATALOG);
  while(s.landmarks!.setupTiles)s=applyAction(s,s.activeSeatId!,chooseCaAutoAction(publicView(s)),rand);
  const offered=s.landmarks!.offers.map(c=>c.id);
  expect(offered).toEqual(["landmark-mountain-A","landmark-mountain-F","landmark-forest-B","landmark-forest-G",
   "landmark-prairie-C","landmark-prairie-H","landmark-wetland-D","landmark-wetland-I","landmark-river-E","landmark-river-J"]);
  for(const p of s.players)p.board=[cell(0,0),cell(1,0),cell(2,0),cell(3,0)];
  const move={type:"place",tileIndex:0,tokenIndex:0,q:4,r:0,rotation:0,wildlifeAt:null,landmarkCardId:"landmark-forest-B"} as const;
  for(let i=0;i<2;i++){
   s.market[0]={tile:forest,animal:"bear"};
   const player=s.activeSeatId!;
   s=applyAction(s,player,move,rand);
   expect(s.players.find(p=>p.seatId===player)!.board.at(-1)?.landmark?.id).toBe(move.landmarkCardId);
   expect(s.landmarks!.offers.map(c=>c.id)).toEqual(offered);
  }
  expect(s.landmarks!.tokens.forest).toBe(0);
 });
 it("29 查清剧本都能以真实牌库玩完整20手并回传本人挑战结果",()=>{
  for(const scenario of CA_SCENARIOS.filter(s=>!s.checkRequired)){
   const rand=rng(1024+scenario.number);
   let s=createGame(["甲"],configureCaScenario(scenario),BASE_CATALOG,rand,LANDMARK_EXPANSION_CATALOG);
   let moves=0;while(s.phase==="playing"&&moves++<23){
    s=applyAction(s,s.activeSeatId!,chooseCaAutoAction(publicView(s)),rand);
   }
   expect(s.phase,scenario.id).toBe("ended");
   expect(s.players[0].turns,scenario.id).toBe(20);
   const v=publicView(s);
   expect(v.scenarioResults).toEqual([scoreScenario(scenario,s.players[0].board,s.results![0])]);
   expect(v.scenarioResults![0].checks).toHaveLength(1+scenario.goals.length);
   expect(v).not.toHaveProperty("bag");expect(v).not.toHaveProperty("deck");
  }
 });
});
