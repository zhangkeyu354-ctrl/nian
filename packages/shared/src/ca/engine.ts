import {ANIMALS,HABITATS,LETTERS,type Animal,type Tile,type Catalog,type Point,type Cell,type CaAction,type CaState,type CaView,type CaConfig,type PlaceAction,type Letter} from './types.ts';
import {key,neighbor,neighbors,distance,frontier,edge} from './hex.ts';
import {scoreGame,winningSeats} from './scoring.ts';
export * from './types.ts';
export {frontier,edge,DIRECTIONS} from './hex.ts';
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
export function createGame(seatIds:string[],config:CaConfig,catalog:Catalog,rng:Random=Math.random):CaState{
  if(!Array.isArray(seatIds)||seatIds.length<1||seatIds.length>4||new Set(seatIds).size!==seatIds.length||
     seatIds.some(s=>typeof s!=='string'||!s.trim())) reject('本体需要一至四位不同的玩家');
  if(!config||!['standard','family'].includes(config.mode)||
     (config.familyMajority!==undefined&&typeof config.familyMajority!=='boolean')||
     (config.cards!==undefined&&(!config.cards||typeof config.cards!=='object'||Array.isArray(config.cards)||
       Object.entries(config.cards).some(([a,l])=>!ANIMALS.includes(a as Animal)||!LETTERS.includes(l))))) reject('玩法设置无效');
  validateCatalog(catalog);
  const starters=shuffled(catalog.starters,rng), deck=shuffled(catalog.tiles,rng).slice(0,20*Math.max(2,seatIds.length)+3);
  const cards=Object.fromEntries(ANIMALS.map(a=>[a,config.cards?.[a]??LETTERS[sample(4,rng)]])) as Record<Animal,Letter>;
  const s:CaState={phase:'playing',activeSeatId:seatIds[sample(seatIds.length,rng)],turn:1,market:[],mode:config.mode,
    cards,familyMajority:config.mode==='standard'||(config.familyMajority??true),
    players:seatIds.map((seatId,i)=>({seatId,nature:0,turns:0,board:starters[i].cells.map(c=>({...structuredClone(c),animal:null}))})),
    results:null,winners:[],deck:structuredClone(deck),bag:ANIMALS.flatMap(a=>Array<Animal>(20).fill(a)),
    retiring:{animals:[],tiles:[]},tripleUsed:false};
  for(let i=0;i<4;i++)s.market.push({tile:s.deck.pop()!,animal:draw(s,rng)}); forcedWipes(s,rng);return s;
}
export function publicView(s:CaState):CaView{
  const {phase,activeSeatId,turn,market,players,mode,cards,familyMajority,results,winners}=s;
  return structuredClone({phase,activeSeatId,turn,market,players,mode,cards,familyMajority,results,winners,
    canClearTriple:phase==='playing'&&!s.tripleUsed&&trio(s).length===3});
}
export function applyAction(old:CaState,seatId:string,action:CaAction,rng:Random=Math.random):CaState{
  if(old.phase!=='playing'||old.activeSeatId!==seatId) reject('现在不是你的回合');
  if(!action||typeof action!=='object') reject('操作无效');
  const s=structuredClone(old), pi=s.players.findIndex(p=>p.seatId===seatId), player=s.players[pi];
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
  const {tileIndex,tokenIndex,q,r,rotation,wildlifeAt}=action as PlaceAction;
  if(!idxOK(tileIndex)||!idxOK(tokenIndex)||!rotationOK(rotation)||!pointOK({q,r})||
     (wildlifeAt!==null&&!pointOK(wildlifeAt))) reject('位置、方向或展示区编号无效');
  if(tileIndex!==tokenIndex&&player.nature<1) reject('跨组选择需要一枚自然标记');
  if(player.board.some(c=>c.q===q&&c.r===r)||!player.board.some(c=>distance(c,{q,r})===1))
    reject('新板块须空位落地，并和已有板块共边');
  const tile=s.market[tileIndex].tile, animal=s.market[tokenIndex].animal;
  const cell:Cell={q,r,rotation,tile,animal:null};player.board.push(cell);
  if(tileIndex!==tokenIndex) player.nature--;
  if(wildlifeAt===null){s.bag.push(animal);}
  else{
    const target=player.board.find(c=>c.q===wildlifeAt.q&&c.r===wildlifeAt.r);
    if(!target||target.animal!==null||!target.tile.allows.includes(animal)) throw Error('目标格必须空着，并印有这种动物');
    target.animal=animal;if(target.tile.keystone) player.nature++;
  }
  player.turns++;
  const solo=s.players.length===1, oldMarket=s.market;
  const tiles=oldMarket.map(p=>p.tile).filter((_,i)=>i!==tileIndex), animals=oldMarket.map(p=>p.animal).filter((_,i)=>i!==tokenIndex);
  if(solo){s.retiring.tiles.push(tiles.pop()!);s.retiring.animals.push(animals.pop()!);}
  if(s.players.every(p=>p.turns===20)){
    // Do not draw an artificial extra turn / resolve a meaningless replenishment at game end.
    s.retiring.tiles.push(...tiles);s.retiring.animals.push(...animals);s.market=[];
    s.phase='ended';s.activeSeatId=null;s.results=scoreGame(s.players,s.cards,s.mode,s.familyMajority);
    s.winners=winningSeats(s.results);return s;
  }
  if(solo){
    const a=s.deck.pop(),b=s.deck.pop();if(!a||!b) throw Error('本体板块不足');
    s.market=[{tile:a,animal:draw(s,rng)},{tile:b,animal:draw(s,rng)},...tiles.map((tile,i)=>({tile,animal:animals[i]}))];
  }else{
    const fresh=s.deck.pop();if(!fresh) throw Error('本体板块不足');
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
    const eligible=p.board.filter(c=>!c.animal&&c.tile.allows.includes(animal));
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
