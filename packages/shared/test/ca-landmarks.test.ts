import { describe, it, expect } from "vitest";
import { ANIMALS, HABITATS, applyAction, chooseCaAutoAction, createGame, eligibleLandmarks, frontier,
  majorityBonuses, publicView, scoreGame, scoreLandmarks, validateExpansionCatalog,
  type CaConfig, type CaState, type Cell, type Habitat, type LandmarkCard, type LandmarkExpansionCatalog } from "../src/ca/engine.ts";
import { BASE_CATALOG } from "../src/ca/ca-catalog.ts";
import { LANDMARK_CARDS } from "../src/ca/landmark-cards.ts";
import { LANDMARK_EXPANSION_CATALOG } from "../src/ca/landmark-catalog.ts";
import type { LandmarkLetter } from "../src/ca/landmark-types.ts";

const catalogue=():LandmarkExpansionCatalog=>structuredClone(LANDMARK_EXPANSION_CATALOG);

const config:CaConfig={mode:"standard",landmarks:true,expansionWildlife:true,cards:{bear:"F",elk:"G",salmon:"F",hawk:"G",fox:"E"}};
const baseCards={bear:"A",elk:"A",salmon:"A",hawk:"A",fox:"A"} as const;
const helper=(h:Habitat,l:LandmarkLetter)=>LANDMARK_CARDS.find(c=>c.habitat===h&&c.letter===l)!;
function random(seed=232) {return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function game(n=2, seed=232, cfg=config) {return createGame(Array.from({length:n},(_,i)=>"座"+i),cfg,BASE_CATALOG,random(seed),catalogue());}
function formal(s:CaState) {
  while(s.landmarks?.setupTiles) s=applyAction(s,s.activeSeatId!,chooseCaAutoAction(publicView(s)),random(17));
  return s;
}
type Edges = Cell["tile"]["edges"];
const terrain=(h:Habitat)=>Array<Habitat>(6).fill(h) as Edges;
const mix=(a:Habitat,b:Habitat):Edges=>[a,a,a,b,b,b];
function cell(q:number,r:number, h:Habitat|Edges, animal:Cell["animal"]=null, landmark?:LandmarkCard, keystone=false):Cell{
  return {q,r,rotation:0,tile:{id:"test:"+q+":"+r,edges:typeof h==="string"?terrain(h):h,allows:[animal??"bear"],keystone},
    animal,...(landmark?{landmark}:{})};
}
const row=(n:number,h:Habitat,offset=0,r=0)=>Array.from({length:n},(_,i)=>cell(offset+i,r,h));
const coins=(s:CaState)=>{
  const stock=[...s.bag,...s.retiring.animals,...s.market.map(p=>p.animal),
    ...s.players.flatMap(p=>p.board.flatMap(c=>c.animal?[c.animal]:[]))];
  return ANIMALS.map(a=>stock.filter(t=>t===a).length);
};

describe("官方地标模块的开局、回合与引擎门禁",()=>{
  it("未核齐拒绝开局；基本四人限制不变；可只开 E–G 官方计分卡",()=>{
    expect(()=>createGame(["甲"],config,BASE_CATALOG,random())).toThrow(/尚未核齐/);
    expect(()=>createGame(["1","2","3","4","5"],{mode:"standard"},BASE_CATALOG,random())).toThrow(/四位/);
    expect(()=>createGame(["甲"],{mode:"standard",cards:{bear:"G"}},BASE_CATALOG,random())).toThrow(/计分卡无效/);
    const s=createGame(["甲"],{mode:"standard",expansionWildlife:true,cards:{bear:"G"}},BASE_CATALOG,random());
    expect(publicView(s).cards.bear).toBe("G");
    expect(publicView(s).landmarks).toBeUndefined();
    expect(publicView(s).expansionTiles).toBeUndefined();
    expect(coins(s)).toEqual([20,20,20,20,20]);
  });
  it("缺张、扩展错误类型、重复卡或错误牌效不能过正式目录结构校验",()=>{
    const c=catalogue();
    expect(()=>validateExpansionCatalog(c)).not.toThrow();
    expect(()=>validateExpansionCatalog({...c,tiles:c.tiles.slice(0,44)})).toThrow(/核齐/);
    const multi=c.tiles.findIndex(t=>t.keystone&&new Set(t.edges).size===3);
    expect(multi).toBeGreaterThanOrEqual(0);
    expect(c.tiles.some(t=>!t.keystone&&new Set(t.edges).size===1)).toBe(true);
    expect(()=>validateExpansionCatalog({...c,tiles:c.tiles.map((t,i)=>i===multi?{...t,keystone:false}:t)})).toThrow();
    const dup=structuredClone(c);dup.cards[1]=dup.cards[0];
    expect(()=>validateExpansionCatalog(dup)).toThrow(/地标卡/);
    const wrong=structuredClone(c);wrong.cards[0].rule={kind:"flat",points:5};
    expect(()=>validateExpansionCatalog(wrong)).toThrow(/计分/);
  });
  it("先按反序各选一块额外原生板，未开始时无四格供应，不计回合、不赠松果",()=>{
    let s=game(4);const goal=s.landmarks!.firstSeatId;
    const index=s.players.findIndex(x=>x.seatId===goal);
    const turns=[1,2,3,4].map(i=>s.players[(index+4-i)%4].seatId);
    expect(s.market).toHaveLength(0);
    expect(s.deck).toHaveLength(83);
    expect(s.landmarks!.offers).toHaveLength(20);
    expect(s.landmarks!.setupTiles).toHaveLength(4);
    expect(Object.values(s.landmarks!.tokens)).toEqual([4,4,4,4,4]);
    const pub=publicView(s);
    expect(pub).not.toHaveProperty("deck");expect(pub).not.toHaveProperty("bag");expect(pub).not.toHaveProperty("retiring");
    pub.landmarks!.setupTiles!.pop();
    expect(s.landmarks!.setupTiles).toHaveLength(4);
    for(const seat of turns){
      expect(s.activeSeatId).toBe(seat);
      const a=chooseCaAutoAction(publicView(s));
      expect(a.type).toBe("setup-keystone");
      if(a.type!=="setup-keystone")throw Error("not setup");
      expect(()=>applyAction(s,seat,{...a,q:798},random())).toThrow(/空位/);
      expect(()=>applyAction(s,seat,{type:"clear-triple"},random())).toThrow(/先按/);
      const source=s.landmarks!.setupTiles![a.tileIndex].id;
      s=applyAction(s,seat,a,random());
      const p=s.players.find(x=>x.seatId===seat)!;
      expect(p.turns).toBe(0);expect(p.nature).toBe(0);
      expect(p.board).toHaveLength(4);expect(p.board.at(-1)?.tile.id).toBe(source);
    }
    expect(s.landmarks!.setupTiles).toBeNull();expect(s.activeSeatId).toBe(goal);expect(s.turn).toBe(1);
    expect(s.market).toHaveLength(4);expect(s.deck).toHaveLength(79);
    expect(()=>applyAction(s,goal,{type:"setup-keystone",q:5,r:0,rotation:0,tileIndex:0})).toThrow(/不在/);
  });
  it("两种真实共边廊道同时够五，可从符合的牌中选但一块只能放一地标",()=>{
    const s=formal(game()), me=s.players.find(p=>p.seatId===s.activeSeatId)!;
    const f=helper("forest","L"),r=helper("river","L");
    const land=[...row(4,"forest",1),...row(4,"river",-4),...row(7,"mountain",-4,1)];
    me.board=land;
    const tile=cell(0,0,mix("forest","river"),"bear",undefined,true).tile;
    s.market[0]={tile,animal:"bear"};s.landmarks!.offers=[f,r];
    const a={type:"place",tileIndex:0,tokenIndex:0,q:0,r:0,rotation:0,wildlifeAt:null} as const;
    expect(eligibleLandmarks(s,me.seatId,tile,0,0,0).map(c=>c.id)).toEqual([f.id,r.id]);
    expect(eligibleLandmarks(s,me.seatId,tile,0,0,3)).toHaveLength(0);
    const before=structuredClone(s);
    expect(()=>applyAction(s,me.seatId,{...a,landmarkCardId:f.id,wildlifeAt:{q:0,r:0}},random())).toThrow(/目标格/);
    expect(s).toEqual(before);
    const after=applyAction(s,me.seatId,{...a,landmarkCardId:r.id},random());
    const q=after.players.find(x=>x.seatId===me.seatId)!;
    expect(q.board.at(-1)?.landmark?.id).toBe(r.id);
    expect(q.board.at(-1)?.animal).toBeNull();expect(q.nature).toBe(0);
    expect(after.landmarks!.offers.map(c=>c.id)).toEqual([f.id]);
    expect(after.landmarks!.tokens.river).toBe(1);
    expect(after.landmarks!.tokens.forest).toBe(2);
  });
  it("不勉强放地标；已经放过的类型禁取，越五才是新置那枚的真实同边连片",()=>{
    let s=formal(game());const me=s.players.find(p=>p.seatId===s.activeSeatId)!;
    me.board=[...row(6,"forest"),cell(0,1,"mountain")];
    const f=helper("forest","L");s.landmarks!.offers=[f];
    const tile=cell(0,0,"forest").tile;
    expect(eligibleLandmarks(s,me.seatId,tile,0,2,0)).toEqual([]);
    expect(eligibleLandmarks(s,me.seatId,tile,6,0,0)).toEqual([f]);
    s.market[0]={tile,animal:"bear"};
    const a={type:"place",tileIndex:0,tokenIndex:0,q:6,r:0,rotation:0,wildlifeAt:{q:6,r:0}} as const;
    const voluntary=applyAction(s,me.seatId,a,random());
    expect(voluntary.players.find(x=>x.seatId===me.seatId)?.board.at(-1)?.landmark).toBeUndefined();
    me.board[0].landmark=helper("forest","G");
    expect(eligibleLandmarks(s,me.seatId,tile,6,0,0)).toEqual([]);
    expect(()=>applyAction(s,me.seatId,{...a,landmarkCardId:f.id},random())).toThrow(/不可领取/);
    expect(()=>applyAction(s,me.seatId,{...a,wildlifeAt:{q:0,r:0}},random())).toThrow(/目标格/);
    const base=createGame(["甲"],{mode:"standard"},BASE_CATALOG,random());
    const ordinary=chooseCaAutoAction(base);
    if(ordinary.type!=="place")throw Error("本体不得要求准备");
    expect(()=>applyAction(base,"甲",{...ordinary,landmarkCardId:f.id},random())).toThrow(/不可领取/);
  });
  it("不启用地标但使用扩组件时，6人直接发牌，仍然没有地标或额外起始板",()=>{
    const s=game(6,8,{mode:"standard",expansionTiles:true});
    expect(s.market).toHaveLength(4);expect(s.deck).toHaveLength(119);
    expect(s.landmarks).toBeUndefined();expect(s.players.every(p=>p.board.length===3)).toBe(true);
    expect(coins(s)).toEqual([27,27,27,27,27]);
  });
  it.each([1,2,3,4,5,6])("使用本体85+5与完整真实扩展45+5/60目录，%i 人都完成20轮", (n)=>{
    const rnd=random(701+n);
    let s=createGame(Array.from({length:n},(_,i)=>"座"+i),config,BASE_CATALOG,rnd,catalogue());
    let moves=0;
    do{
      const before=publicView(s);
      expect(before).not.toHaveProperty("deck");
      const next=chooseCaAutoAction(before);
      s=applyAction(s,s.activeSeatId!,next,rnd);
      moves++;
      expect(moves).toBeLessThanOrEqual(21*n);
      expect(coins(s)).toEqual([27,27,27,27,27]);
    }while(s.phase==="playing");
    expect(moves).toBe(21*n);expect(s.turn).toBe(20*n);
    expect(s.players.every(p=>p.turns===20&&p.board.length===24)).toBe(true);
    expect(s.players.flatMap(p=>p.board).every(c=>!(c.animal&&c.landmark))).toBe(true);
    const claims=s.players.flatMap(p=>p.board.flatMap(c=>c.landmark?[c.landmark.id]:[]));
    expect(new Set(claims).size).toBe(claims.length);
    expect(s.results).toHaveLength(n);expect(s.results!.every(r=>r.landmarks&&r.corridorBonuses&&r.total>0)).toBe(true);
    expect(s.winners.length).toBeGreaterThan(0);
    console.log("地标实目录",n,"人，额外原生及正式合计",moves,"步；地标",claims.length,"枚；总分",s.results?.map(r=>r.total).join("/"));
  });
});

describe("地标分项与地形多数",()=>{
  const land=(l:LandmarkLetter, h:Habitat="forest")=>cell(20,0,h,null,helper(h,l));
  it("真实 D 卡双物种且混合地块算，F 地标视作占用，未入住原生不算",()=>{
    const board=[land("D"),cell(0,0,mix("forest","river"),"hawk"),cell(1,0,"forest","salmon"),
      cell(2,0,"forest","bear"),cell(3,0,"river","hawk")];
    expect(scoreLandmarks(board).breakdown.map(s=>s.points)).toEqual([2]);
    const f=cell(20,0,"forest",null,helper("forest","F"),true);
    const occupancy=[f,cell(0,0,mix("forest","river"),"bear",undefined,true),
      cell(1,0,"forest",null,undefined,true)];
    expect(scoreLandmarks(occupancy).breakdown.map(s=>s.points)).toEqual([3]);
  });
  it("E 最长连片去重，最大并列选更合适者，不能把两个并列群合起来",()=>{
    const forestsA=[cell(0,0,"forest","elk"),cell(1,0,"forest","elk"),cell(2,0,"forest","elk")];
    const forestsB=[cell(5,0,"forest","bear"),cell(6,0,"forest",null,helper("forest","E")),cell(7,0,"forest","salmon")];
    const smaller=[cell(9,0,"forest","hawk"),cell(10,0,"forest","fox")];
    expect(scoreLandmarks([...forestsA,...forestsB,...smaller]).breakdown[0].points).toBe(2);
  });
  it("G/H分别数单格和两格以上；K至少0至多5；L固定3",()=>{
    const board=[...row(3,"forest"),...row(2,"forest",6),...row(1,"forest",13)];
    for(const [l,pts] of [["G",3],["H",4],["K",3],["L",3]] as const){
      const marked=[{...board[0],landmark:helper("forest",l)},...board.slice(1)];
      expect(scoreLandmarks(marked).breakdown[0].points).toBe(pts);
    }
    expect(scoreLandmarks([land("K"),...Array.from({length:6},(_,i)=>cell(3*i,2,"forest"))]).breakdown[0].points).toBe(0);
    expect(scoreLandmarks([land("K")]).breakdown[0].points).toBe(5);
  });
  it("I合并两个最大连片、J只虚加2；实际最大不改，不在地标列重复加，且能赢多数",()=>{
    const primary=[...row(6,"forest"),...row(2,"forest",10)];
    const opponent=row(7,"forest");
    for(const l of ["I","J"] as const){
      const a=[{...primary[0],landmark:helper("forest",l)},...primary.slice(1)];
      const scores=scoreGame([{seatId:"甲",board:a,turns:20,nature:0},{seatId:"乙",board:opponent,turns:20,nature:0}],baseCards,"standard",true,true);
      expect(scores[0].corridors.forest).toBe(6);
      expect(scores[0].corridorBonuses?.forest).toBe(2);
      expect(scores[0].landmarks?.[0].points).toBe(0);
      expect(scores[0].majorities.forest).toBe(2);
      expect(scores[0].total).toBe(10);
      expect(scores[1].total).toBe(7);
    }
    expect(majorityBonuses([7,7,7,7,6,5])).toEqual([1,1,1,1,0,0]);
    expect(majorityBonuses([8,7,7,6,5,4])).toEqual([3,0,0,0,0,0]);
  });
});

it("官方扩展规则第8页的SS盘面：逐格读取共24格，地标12分，最后111分",()=>{
  // AEG Landmarks Rulebook p.8. Coordinates, facing habitat edges and visible
  // tokens transcribed from the printed diagram; does not incorporate its art.
  const glyph={F:"forest",W:"wetland",M:"mountain",P:"prairie",R:"river"} as const;
  const species={B:"bear",E:"elk",S:"salmon",H:"hawk",X:"fox","":null} as const;
  const printed:[number,number,string,keyof typeof species,boolean?,string?][]=[
    [0,0,"RRMMMR","H"],
    [-2,1,"MMMMMM","E",true],[-1,1,"RRRMMM","",false,"mountain-G"],
    [-4,2,"MFFFMM","H"],[-3,2,"MMMMMM","B",true],[-2,2,"RRRMMR","B"],[-1,2,"RRRRRR","H",true],
    [-5,3,"FFFFFF","X",true],[-4,3,"WWWFFF","X"],[-3,3,"RPPPRR","S"],
    [-6,4,"FFFFFF","E",true],[-5,4,"WWMMMW","E"],[-4,4,"PPWWWP","H"],[-3,4,"RPPPPR","S"],[-2,4,"WPPRRW","S",true],
    [-7,5,"FFFFFF","",true,"forest-I"],[-6,5,"MWWFFM","S"],[-5,5,"WWWWWW","X",true],[-4,5,"MMPPPM","B"],[-3,5,"MMMPPP","",false,"prairie-C"],[-2,5,"PFFFPP","S"],
    [-7,6,"WWMMMW","",false,"wetland-F"],[-6,6,"FFPPWW","X",true],[-5,6,"PPFFFP","B"],
  ];
  const visibleBoard=printed.map(([q,r,edges,a,keystone,card])=>cell(q,r,
    [...edges].map(g=>glyph[g as keyof typeof glyph]) as Edges,species[a],
    card?LANDMARK_CARDS.find(x=>x.id==="landmark-"+card):undefined,keystone));
  // RF's actual board is not pictured. This proxy supplies only the opposing
  // corridor sizes recorded on the scorepad, not RF's animal or final score.
  const otherSizes=[2,7,10,8,6];
  const otherCorridors=HABITATS.flatMap((h,i)=>row(otherSizes[i],h,0,14+i*3));
  const [,score]=scoreGame([
    {seatId:"RF",board:otherCorridors,nature:1,turns:20},
    {seatId:"SS",board:visibleBoard,nature:3,turns:20},
  ],baseCards,"standard",true,true);
  expect(visibleBoard).toHaveLength(24);
  expect(ANIMALS.map(a=>score.wildlife[a])).toEqual([11,7,14,11,16]);
  expect(HABITATS.map(h=>score.corridors[h])).toEqual([6,6,8,7,4]);
  expect(HABITATS.map(h=>score.corridorBonuses?.[h])).toEqual([0,2,0,0,0]);
  expect(HABITATS.map(h=>score.majorities[h])).toEqual([2,2,0,0,0]);
  expect(score.landmarks?.map(x=>x.points)).toEqual([5,0,4,3]);
  expect(score.nature).toBe(3);
  expect(score.total).toBe(111);
});
