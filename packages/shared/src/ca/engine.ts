import {ANIMALS,HABITATS,BASE_LETTERS,LETTERS,isCaMode,type Animal,type Tile,type Catalog,type Point,type Cell,type CaAction,type CaState,type CaView,type CaConfig,type CaPlayer,type PlaceAction,type SetupKeystoneAction,type Letter} from './types.ts';
import {key,neighbor,neighbors,distance,frontier,edge} from './hex.ts';
import {scoreGame,winningSeats} from './scoring.ts';
import {eligibleLandmarks} from './landmark-scoring.ts';
import {QUICK_MARKET_TURNS,QUICK_MIN_PLAYERS,QUICK_SCENARIO_NOTICE,dealQuickStock,planQuickPlacement,planQuickSwap,viewQuickStock,
  type QuickPlace,type QuickPosition} from './quick.ts';
import {validateExpansionCatalog} from './landmark-catalog-validation.ts';
import type {LandmarkExpansionCatalog,LandmarkView} from './landmark-types.ts';
import {caScenario,configureCaScenario} from './scenario-catalog.ts';
import {scoreScenario} from './scenario-scoring.ts';
export * from './types.ts';
export {frontier,edge,DIRECTIONS} from './hex.ts';
export {eligibleLandmarks,corridorGroups,scoreLandmarks} from './landmark-scoring.ts';
export {validateExpansionCatalog} from './landmark-catalog-validation.ts';
export type {LandmarkCard,LandmarkExpansionCatalog,LandmarkScore,LandmarkView} from './landmark-types.ts';
export {scoreGame,winningSeats,wildlifeScore,habitatScore,majorityBonuses} from './scoring.ts';

type Random=()=>number;
const reject=(message:string):never=>{throw new Error(message);};
const validInt=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n);
const rotationOK=(n:unknown)=>validInt(n)&&n>=0&&n<6;
const pointOK=(p:unknown):p is Point=>!!p&&typeof p==='object'&&validInt((p as Point).q)&&validInt((p as Point).r);
const idxOK=(i:unknown)=>validInt(i)&&i>=0&&i<4;
const sample=(n:number,random:Random)=>{
  const u=random(); if(!n||!Number.isFinite(u)||u<0||u>=1) reject('随机来源无效');return Math.floor(u*n);
};
function shuffled<T>(xs:T[],random:Random):T[]{const a=xs.slice();
  for(let i=a.length-1;i>0;i--){const j=sample(i+1,random);[a[j],a[i]]=[a[i],a[j]];} return a;}
function draw(s:CaState,random:Random):Animal{
  const i=sample(s.bag.length,random),v=s.bag[i];s.bag[i]=s.bag[s.bag.length-1];s.bag.pop();return v;
}
function checkTile(t:Tile):void{
  if(!t||typeof t.id!=='string'||!t.id||!Array.isArray(t.edges)||t.edges.length!==6||
     t.edges.some(h=>!HABITATS.includes(h))||typeof t.keystone!=='boolean'||!Array.isArray(t.allows)||
     t.allows.length<1||t.allows.length>3||new Set(t.allows).size!==t.allows.length||
     t.allows.some(a=>!ANIMALS.includes(a))) reject('栖息地板片资料不完整');
  const kinds=new Set(t.edges), transitions=t.edges.filter((h,i)=>h!==t.edges[(i+1)%6]).length;
  if(kinds.size>2||t.keystone!==(kinds.size===1)||(t.keystone&&t.allows.length!==1)||
     (kinds.size===2&&(transitions!==2||t.edges.filter(h=>h===t.edges[0]).length!==3)))
     reject('栖息地边缘或原生板块资料不符');
}
/** Structural guard; trusted photographic/catalog provenance belongs to the server catalogue, not to client input. */
export function validateCatalog(c:Catalog):void{
  if(!c||!Array.isArray(c.tiles)||c.tiles.length!==85||!Array.isArray(c.starters)||c.starters.length!==5)
    reject('本体板块清单尚未核齐：需要 85 块可抽板与 5 块起始板');
  const ids=new Set<string>(),seen=(id:string)=>{if(ids.has(id)) reject('板块编号重复');ids.add(id);};
  for(const t of c.tiles){checkTile(t);seen(t.id);}
  if(c.tiles.filter(t=>t.keystone).length!==25) reject('原生板块数量不符');
  for(const start of c.starters){
    if(!start||typeof start.id!=='string'||!start.id||!Array.isArray(start.cells)||start.cells.length!==3) reject('起始板清单不完整');
    seen(start.id);
    for(const a of start.cells){checkTile(a.tile);seen(a.tile.id);
      if(!pointOK(a)||!rotationOK(a.rotation)||start.cells.some(b=>a!==b&&distance(a,b)!==1))
        reject('起始板的三格形状或方向不符');
    }
  }
}
function trio(s:CaState):number[]{
  for(const a of ANIMALS){
    const which=s.market.flatMap((p,i)=>p.animal===a?[i]:[]);if(which.length===3) return which;
  }
  return [];
}
function wipe(s:CaState,indices:number[],rng:Random):void{
  // Each individual wipe is resolved fully: hold old discs out while drawing,
  // return them AFTER replacements, before checking a subsequent wipe (Dustin Schwartz).
  const removed=indices.map(i=>s.market[i].animal);
  for(const i of [...indices].sort((a,b)=>a-b)) s.market[i].animal=draw(s,rng);
  s.bag.push(...removed);
}
function forcedWipes(s:CaState,rng:Random):void{
  let n=0;while(s.market.length===4&&s.market.every(p=>p.animal===s.market[0].animal)){
    // Diagnose an invalid injected deterministic source rather than hang a server worker.
    if(++n>512) reject('连续重复的随机来源异常，请重试');
    wipe(s,[0,1,2,3],rng);
  }
}
function dealMarket(s:CaState,rng:Random):void{
  for(let i=0;i<4;i++){
    const tile=s.deck.pop();
    if(!tile) throw Error('可抽地块不足');
    s.market.push({tile,animal:draw(s,rng)});
  }
  forcedWipes(s,rng);
}

export function createGame(
  seatIds:string[],config:CaConfig,catalog:Catalog,rng:Random=Math.random,expansionCatalog?:LandmarkExpansionCatalog,
):CaState{
  if(!config||!isCaMode(config.mode)||
     [config.familyMajority,config.landmarks,config.expansionTiles,config.expansionWildlife,config.quick]
       .some(value=>value!==undefined&&typeof value!=='boolean')) reject('玩法设置无效');
  const scenario=caScenario(config.scenarioId);
  if(config.scenarioId!==undefined){
    if(config.quick) reject(QUICK_SCENARIO_NOTICE);
    if(!scenario)throw Error('未找到该官方剧本');
    config=configureCaScenario(scenario);
  }
  if(config.mode==='intermediate'&&config.expansionWildlife===true) reject('中级玩法只用同一张动物计分卡');
  const hasExpandedTiles=config.landmarks===true||config.expansionTiles===true;
  const pool:readonly Letter[]=config.expansionWildlife===true?LETTERS:BASE_LETTERS;
  if(config.cards!==undefined&&(!config.cards||typeof config.cards!=='object'||Array.isArray(config.cards)||
    Object.entries(config.cards).some(([a,l])=>!ANIMALS.includes(a as Animal)||!pool.includes(l)))) reject('玩法设置或动物计分卡无效');
  const maxPlayers=hasExpandedTiles?6:4;
  if(!Array.isArray(seatIds)||seatIds.length<1||seatIds.length>maxPlayers||new Set(seatIds).size!==seatIds.length||
     seatIds.some(s=>typeof s!=='string'||!s.trim()))
    reject(hasExpandedTiles?'地标扩展需要一至六位不同的玩家':'本体需要一至四位不同的玩家；五至六人须使用扩展板块');
  if(config.quick&&seatIds.length<QUICK_MIN_PLAYERS) reject('快速局需要至少两席；单人请用普通规则');
  validateCatalog(catalog);
  let starters=catalog.starters;
  let poolTiles=catalog.tiles;
  if(hasExpandedTiles){
    if(!expansionCatalog) throw Error('地标扩展组件尚未核齐，不能开这局');
    validateExpansionCatalog(expansionCatalog);
    starters=[...starters,...expansionCatalog.starters];
    poolTiles=[...poolTiles,...expansionCatalog.tiles];
    const ids=[...poolTiles.map(t=>t.id),...starters.flatMap(t=>[t.id,...t.cells.map(c=>c.tile.id)])];
    if(new Set(ids).size!==ids.length) reject('本体与扩展的板块编号冲突');
  }
  // Preserve the base RNG order when no expansion is selected.
  starters=shuffled(starters,rng);
  const tileCount=20*Math.max(2,seatIds.length)+3+(config.landmarks===true?seatIds.length:0);
  let deck=shuffled(poolTiles,rng).slice(0,tileCount);
  const cards=Object.fromEntries(ANIMALS.map(a=>[a,config.cards?.[a]??pool[sample(pool.length,rng)]])) as Record<Animal,Letter>;
  const first=sample(seatIds.length,rng);
  let landmarks:LandmarkView|undefined;
  if(config.landmarks===true){
    if(!expansionCatalog) throw Error('地标卡尚未核齐');
    const extra:Tile[]=[], revealButReturn:Tile[]=[];
    while(extra.length<seatIds.length){
      const tile=deck.pop();
      if(!tile) throw Error('这次抽样的原生板不足以给每人一块，请重新开局');
      if(tile.keystone) extra.push(tile); else revealButReturn.push(tile);
    }
    deck=shuffled([...deck,...revealButReturn],rng);
    const n=seatIds.length;
    const fixed=scenario?.landmarkCards;
    const offers=HABITATS.flatMap(h=>{
      const available=expansionCatalog.cards.filter(c=>c.habitat===h);
      if(!fixed)return shuffled(available,rng).slice(0,Math.max(2,n));
      return fixed[h].map(l=>{
        const target=available.find(c=>c.letter===l);
        if(!target)throw Error('剧本指定地标卡缺失');
        return target;
      });
    });
    landmarks={firstSeatId:seatIds[first],setupTiles:extra,
      offers,
      tokens:Object.fromEntries(HABITATS.map(h=>[h,n])) as LandmarkView['tokens']};
  }
  const s:CaState={phase:'playing',activeSeatId:seatIds[landmarks?(first+seatIds.length-1)%seatIds.length:first],turn:1,
    market:[],mode:config.mode,cards,familyMajority:config.mode==='standard'||(config.familyMajority??true),
    players:seatIds.map((seatId,i)=>({seatId,nature:0,turns:0,board:starters[i].cells.map(c=>({...structuredClone(c),animal:null}))})),
    results:null,winners:[],...(scenario?{scenarioId:scenario.id}:{}),deck:structuredClone(deck),bag:ANIMALS.flatMap(a=>Array<Animal>(hasExpandedTiles?27:20).fill(a)),
    retiring:{animals:[],tiles:[]},tripleUsed:false,
    ...(landmarks?{landmarks:structuredClone(landmarks)}:{}),
    ...(hasExpandedTiles?{expansionTiles:true as const}:{}),
    ...(config.expansionWildlife===true?{expansionWildlife:true as const}:{})};
  if(config.quick){
    // After any extra setup keystones were reserved, and before the main market.
    const q=dealQuickStock(seatIds,s.deck,s.bag);
    s.quickStock=q.stock;s.deck=q.deck;s.bag=q.bag;
  }
  if(!landmarks) dealMarket(s,rng);
  return s;
}
export function quickPosition(s:Pick<CaState,'phase'|'activeSeatId'|'players'|'landmarks'>):QuickPosition{
  return {phase:s.phase,activeSeatId:s.activeSeatId,players:s.players,setupInProgress:s.landmarks?.setupTiles!=null};
}
export function publicView(s:CaState):CaView{
  const {phase,activeSeatId,turn,market,players,mode,cards,familyMajority,results,winners,landmarks,expansionTiles,expansionWildlife,scenarioId}=s;
  const scenario=caScenario(scenarioId);
  const scenarioResults=phase==='ended'&&scenario&&results?results.map(score=>{
    const board=players.find(p=>p.seatId===score.seatId)?.board;
    if(!board)throw Error('剧本结算缺少对应地图');
    return scoreScenario(scenario,board,score);
  }):undefined;
  return structuredClone({phase,activeSeatId,turn,market,players,mode,cards,familyMajority,results,winners,
    ...(scenarioId?{scenarioId}:{}),...(scenarioResults?{scenarioResults}:{}),
    canClearTriple:phase==='playing'&&!s.tripleUsed&&trio(s).length===3,
    ...(landmarks?{landmarks}:{}),...(expansionTiles?{expansionTiles}:{}),...(expansionWildlife?{expansionWildlife}:{}),
    ...(s.quickStock&&landmarks?.setupTiles==null?{quick:viewQuickStock(s.quickStock,quickPosition(s))}:{})});
}
function putTileAndWildlife(s:CaState,player:CaPlayer,tile:Tile,animal:Animal,action:Pick<PlaceAction,'q'|'r'|'rotation'|'wildlifeAt'|'landmarkCardId'>){
  const {q,r,rotation,wildlifeAt,landmarkCardId}=action;
  if(!rotationOK(rotation)||!pointOK({q,r})||(wildlifeAt!==null&&!pointOK(wildlifeAt)))
    reject('位置、方向或动物落点无效');
  if(player.board.some(c=>c.q===q&&c.r===r)||!player.board.some(c=>distance(c,{q,r})===1))
    reject('新板块须空位落地，并和已有板块共边');
  const cell:Cell={q,r,rotation,tile,animal:null};
  if(landmarkCardId!==undefined){
    // Only the caller, having authorized a market or bonus placement, may pick.
    const card=typeof landmarkCardId==='string'?
      eligibleLandmarks({...s,activeSeatId:player.seatId},player.seatId,tile,q,r,rotation).find(c=>c.id===landmarkCardId):undefined;
    if(!card||!s.landmarks) throw Error('这张地标卡不可领取：请核对新连片、地形、库存和先前的地标');
    cell.landmark=card;
    s.landmarks.tokens[card.habitat]--;
    // Landmarks rulebook p.9: scenarios 11–20 give all players access to the same printed cards.
    if(!caScenario(s.scenarioId)?.landmarkCards)s.landmarks.offers=s.landmarks.offers.filter(c=>c.id!==card.id);
  }
  player.board.push(cell);
  if(wildlifeAt===null){s.bag.push(animal);}
  else{
    const target=player.board.find(c=>c.q===wildlifeAt.q&&c.r===wildlifeAt.r);
    if(!target||target.animal!==null||target.landmark||!target.tile.allows.includes(animal)) throw Error('目标格必须空着，并印有这种动物');
    target.animal=animal;if(target.tile.keystone) player.nature++;
  }
}
export function applyAction(old:CaState,seatId:string,action:CaAction,rng:Random=Math.random):CaState{
  if(!action||typeof action!=='object') reject('操作无效');
  if(action.type==='quick-swap'||action.type==='quick-place'){
    const s=structuredClone(old),player=s.players.find(p=>p.seatId===seatId),stock=s.quickStock;
    if(!stock||!player) throw Error('本席没有快速局的个人供应');
    const position=quickPosition(s);
    if(action.type==='quick-swap'){
      const next=planQuickSwap(stock,position,seatId,player.nature,action);
      s.quickStock=next.stock;player.nature=next.nature;
    }else{
      const next=planQuickPlacement(stock,position,seatId,action);
      putTileAndWildlife(s,player,next.pair.tile,next.pair.animal,action);
      s.quickStock=next.stock;
    }
    // A bonus never refreshes the main market, changes its turn, or alters an inactivity deadline.
    return s;
  }
  if(old.phase!=='playing'||old.activeSeatId!==seatId) reject('现在不是你的回合');
  const s=structuredClone(old), pi=s.players.findIndex(p=>p.seatId===seatId), player=s.players[pi];
  const setup=s.landmarks?.setupTiles;
  if(s.landmarks&&setup){
    if(action.type!=='setup-keystone') throw Error('先按反向座次挑好额外原生板');
    const {tileIndex,q,r,rotation}=action;
    if(!validInt(tileIndex)||tileIndex<0||tileIndex>=setup.length||!pointOK({q,r})||!rotationOK(rotation)||
      player.board.some(c=>c.q===q&&c.r===r)||!player.board.some(c=>distance(c,{q,r})===1))
      throw Error('请选择有效的原生板，并接在自身地图的空位');
    const tile=setup.splice(tileIndex,1)[0];
    player.board.push({q,r,rotation,tile,animal:null});
    if(setup.length>0) s.activeSeatId=s.players[(pi+s.players.length-1)%s.players.length].seatId;
    else{
      s.activeSeatId=s.landmarks.firstSeatId;
      s.landmarks.setupTiles=null;
      dealMarket(s,rng);
    }
    return s;
  }
  if(action.type==='setup-keystone') throw Error('本局不在额外原生板准备环节');
  if(action.type==='clear-triple'){
    const indices=trio(s);if(s.tripleUsed||indices.length!==3) reject('现在不能免费更换三枚相同的动物');
    s.tripleUsed=true;wipe(s,indices,rng);forcedWipes(s,rng);return s;
  }
  if(action.type==='refresh'){
    const a=action.indices;
    if(!Array.isArray(a)||a.length<1||a.length>4||a.some(i=>!idxOK(i))||new Set(a).size!==a.length) reject('请选择要更换的动物，不能重复');
    if(player.nature<1) reject('没有可用的自然标记');
    player.nature--;wipe(s,a,rng);forcedWipes(s,rng);return s;
  }
  if(action.type!=='place') reject('未知操作');
  const {tileIndex,tokenIndex}=action;
  if(!idxOK(tileIndex)||!idxOK(tokenIndex)) reject('展示区编号无效');
  if(tileIndex!==tokenIndex&&player.nature<1) reject('跨组选择需要一枚自然标记');
  putTileAndWildlife(s,player,s.market[tileIndex].tile,s.market[tokenIndex].animal,action);
  if(tileIndex!==tokenIndex) player.nature--;
  player.turns++;
  const solo=s.players.length===1, oldMarket=s.market;
  const tiles=oldMarket.map(p=>p.tile).filter((_,i)=>i!==tileIndex), animals=oldMarket.map(p=>p.animal).filter((_,i)=>i!==tokenIndex);
  if(solo){s.retiring.tiles.push(tiles.pop()!);s.retiring.animals.push(animals.pop()!);}
  if(s.players.every(p=>p.turns===(s.quickStock?QUICK_MARKET_TURNS:20))){
    // Do not draw an artificial extra turn / resolve a meaningless replenishment at game end.
    s.retiring.tiles.push(...tiles);s.retiring.animals.push(...animals);s.market=[];
    s.phase='ended';s.activeSeatId=null;s.results=scoreGame(s.players,s.cards,s.mode,s.familyMajority,!!s.landmarks);
    s.winners=winningSeats(s.results);return s;
  }
  if(solo){
    const a=s.deck.pop(),b=s.deck.pop();if(!a||!b) throw Error('可抽地块不足');
    s.market=[{tile:a,animal:draw(s,rng)},{tile:b,animal:draw(s,rng)},...tiles.map((tile,i)=>({tile,animal:animals[i]}))];
  }else{
    const fresh=s.deck.pop();if(!fresh) throw Error('可抽地块不足');
    oldMarket[tileIndex].tile=fresh;oldMarket[tokenIndex].animal=draw(s,rng);
  }
  s.activeSeatId=s.players[(pi+1)%s.players.length].seatId;s.turn++;s.tripleUsed=false;
  forcedWipes(s,rng);return s;
}
/** Legal, deterministic timeout/bot choice, using public information only. Prefer an empty target,
 * keystone reward, connected habitat and compact board without looking at the bag. */
export function chooseAutoAction(s:Pick<CaView,'phase'|'activeSeatId'|'players'|'market'>):PlaceAction{
  if(s.phase!=='playing') reject('对局已结束');
  const p=s.players.find(p=>p.seatId===s.activeSeatId);if(!p) throw Error('没有当前玩家');
  const index=new Map(p.board.map(c=>[key(c),c])),free=frontier(p.board);
  let best=-Infinity,choice:PlaceAction|undefined;
  for(const [i,{tile,animal}] of s.market.entries()){
    const eligible=p.board.filter(c=>!c.animal&&!c.landmark&&c.tile.allows.includes(animal));
    const existing=eligible.find(c=>c.tile.keystone)??eligible[0];
    for(const pos of free) for(let rotation=0;rotation<6;rotation++){
      const placed:Cell={...pos,tile,rotation,animal:null};
      const target=existing?.tile.keystone?existing:(tile.allows.includes(animal)&&tile.keystone?placed:existing??(tile.allows.includes(animal)?placed:undefined));
      let weight=(target?40:0)+(target?.tile.keystone?12:0)-0.1*distance(pos,{q:0,r:0});
      for(let d=0;d<6;d++){const adj=index.get(key(neighbor(pos,d)));if(adj) weight+=1+(edge(placed,d)===edge(adj,(d+3)%6)?4:0);}
      if(weight>best){best=weight;choice={type:'place',tileIndex:i,tokenIndex:i,...pos,rotation,wildlifeAt:target?{q:target.q,r:target.r}:null};}
    }
  }
  if(!choice) throw Error('没有可落子的空位');
  return choice;
}

/** Server timeout/bot path: calculate a real action from the same public information as a player. */
export function chooseCaAutoAction(
  s:Pick<CaView,'phase'|'activeSeatId'|'players'|'market'|'landmarks'>,
):CaAction{
  if(s.phase!=='playing') reject('对局已结束');
  const turnSeat=s.activeSeatId;
  const player=s.players.find(p=>p.seatId===turnSeat);
  if(!player||turnSeat===null) throw Error('没有当前玩家');
  if(s.landmarks?.setupTiles){
    const index=new Map(player.board.map(c=>[key(c),c]));
    let best=-Infinity,choice:SetupKeystoneAction|undefined;
    for(const [tileIndex,tile] of s.landmarks.setupTiles.entries())
      for(const pos of frontier(player.board)) for(let rotation=0;rotation<6;rotation++){
        const newCell:Cell={...pos,rotation,tile,animal:null};
        let weight=-0.1*distance(pos,{q:0,r:0});
        for(let d=0;d<6;d++){
          const near=index.get(key(neighbor(pos,d)));
          if(near) weight+=1+(edge(newCell,d)===edge(near,(d+3)%6)?4:0);
        }
        if(weight>best){best=weight;choice={type:'setup-keystone',tileIndex,...pos,rotation};}
      }
    if(!choice) throw Error('没有可安置额外原生板的位置');
    return choice;
  }
  const base=chooseAutoAction(s);
  const [landmark]=eligibleLandmarks(s,turnSeat,s.market[base.tileIndex].tile,base.q,base.r,base.rotation);
  if(!landmark) return base;
  if(base.wildlifeAt?.q===base.q&&base.wildlifeAt.r===base.r){
    const species=s.market[base.tokenIndex].animal;
    const substitute=player.board.find(c=>!c.animal&&!c.landmark&&c.tile.allows.includes(species));
    if(!substitute) return base;
    return {...base,wildlifeAt:{q:substitute.q,r:substitute.r},landmarkCardId:landmark.id};
  }
  return {...base,landmarkCardId:landmark.id};
}

/** Face-up bonus planning uses the same Landmark eligibility and geometry as market placement. */
export function eligibleQuickLandmarks(view:CaView,seatId:string,pairId:string,q:number,r:number,rotation:number){
  const quick=view.quick?.seats.find(p=>p.seatId===seatId);
  const pair=quick?.window.ticket&&quick.pairs.find(p=>p.tile.id===pairId);
  return pair?eligibleLandmarks({...view,activeSeatId:seatId},seatId,pair.tile,q,r,rotation):[];
}

/** An existing bot/managed seat can choose a legal bonus; human 90s substitution stays one market move. */
export function chooseCaQuickAutoAction(view:CaView,seatId:string):QuickPlace|null{
  const p=view.quick?.seats.find(s=>s.seatId===seatId);
  const ticket=p?.window.ticket;
  if(!p||!ticket) return null;
  const chosen=chooseCaAutoAction({...view,activeSeatId:seatId,market:p.pairs});
  if(chosen.type!=='place') return null;
  const {tileIndex,q,r,rotation,wildlifeAt,landmarkCardId}=chosen;
  return {type:'quick-place',ticket,pairId:p.pairs[tileIndex].tile.id,q,r,rotation,wildlifeAt,
    ...(landmarkCardId?{landmarkCardId}:{})};
}
