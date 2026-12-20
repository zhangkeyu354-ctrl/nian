/** 自然和弦（Harmonies）基础及可选模块规则引擎。纯函数风格：applyHm 复制状态后修改，非法操作抛出中文错误。
 * 规则依据：Libellud 官方英文规则书（2024）+ 官方 FAQ；白鹳灵 6 分（Hobby Japan 勘误）。 */
import {HM_CARDS,type HmCard} from './cards.ts';
export {HM_CARDS,type HmCard} from './cards.ts';
import {PULSE_CARDS,TREX_CARD,SPRITE_CARDS,SANCTUARIES,C_CELLS,D_CELLS,D_DRY} from './expansions.ts';
export {SANCTUARIES,PULSE_CARDS,TREX_CARD,SPRITE_CARDS,D_DRY} from './expansions.ts';

export const BLUE=1,GRAY=2,BROWN=3,GREEN=4,YELLOW=5,RED=6;
export const TOKEN_COUNTS:Record<number,number>={1:23,2:23,3:21,4:19,5:19,6:15};
export type Point={q:number;r:number};
/** 23 格：5 列，格数 5/4/5/4/5，奇数列下移半格（平顶六边形）。 */
export const HM_CELLS:readonly Point[]=[0,1,2,3,4].flatMap(q=>Array.from({length:5-q%2},(_,row)=>({q,r:row-Math.floor(q/2)})));
const IDX=new Map(HM_CELLS.map((c,i)=>[c.q+','+c.r,i]));
export const cellIndex=(q:number,r:number)=>IDX.get(q+','+r)??-1;
const DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
export const HM_NEIGHBORS:readonly number[][]=HM_CELLS.map(c=>DIRS.map(([dq,dr])=>cellIndex(c.q+dq,c.r+dr)).filter(i=>i>=0));

export type HmSide='A'|'B'|'C'|'D';
export type HmConfig={side:HmSide;spirits:boolean;pulse?:boolean;trex?:boolean;sanctuaries?:boolean;sprites?:boolean};
export const boardCells=(side:HmSide='A'):readonly Point[]=>side==='C'?C_CELLS:side==='D'?D_CELLS:HM_CELLS;
const cellMaps=new Map<readonly Point[],Map<string,number>>([[HM_CELLS,IDX]]);
const neighborMaps=new Map<readonly Point[],readonly number[][]>([[HM_CELLS,HM_NEIGHBORS]]);
function lookup(cells:readonly Point[]):Map<string,number>{
  let m=cellMaps.get(cells);if(!m){m=new Map(cells.map((p,i)=>[p.q+','+p.r,i]));cellMaps.set(cells,m);}return m;
}
export function adjacentCells(side:HmSide='A'):readonly number[][]{
  const cs=boardCells(side);let ns=neighborMaps.get(cs);
  if(!ns){const m=lookup(cs);ns=cs.map(c=>DIRS.map(([q,r])=>m.get((c.q+q)+','+(c.r+r))).filter((n):n is number=>n!==undefined));neighborMaps.set(cs,ns);}return ns;
}
const dryAtStart=new Set<number>(D_DRY);
export function isDry(p:HmPlayer,cell:number):boolean{
  return p.side==='D'&&dryAtStart.has(cell)&&!adjacentCells('D')[cell]?.some(n=>!sanctuaryAt(p,n)&&p.board[n].at(-1)===BLUE);
}
export type HmSanctuary={id:number;cell:number|null;complete:boolean;cubes:number[]};
export type HmHeld={id:number;placed:number};
export type HmPlayer={seatId:string;board:number[][];cube:(number|null)[];held:HmHeld[];done:HmHeld[];
  side?:HmSide;sanctuaries?:HmSanctuary[];sprites?:(number|null)[];spiritOffer:number[];spiritId:number|null;turns:number};
export type HmTurn={group:number|null;hand:number[];drafted:boolean;sanctuaryDrafted?:boolean};
export type HmScore={seatId:string;trees:number;mountains:number;fields:number;buildings:number;water:number;animals:number;spirit:number;
  sanctuaries:number;sprites:number;trex:number;landscape:number;total:number;cubes:number;suns?:number};
export type HmState={config:HmConfig;phase:'playing'|'ended';players:HmPlayer[];active:number;first:number;
  central:number[][];display:(number|null)[];deck:number[];bag:number[];sanctuaryDeck?:number[];sanctuaryMarket?:(number|null)[];turn:HmTurn;finalRound:boolean;
  results:HmScore[]|null;winners:string[];snapshot:string|null;log:HmLog[]};
export type HmLog={seatId:string;kind:'take'|'place'|'draft'|'settle'|'spirit'|'end'|'sanctuary';color?:number;cell?:number;card?:number;group?:number;auto?:boolean};
export type HmAction=
  |{type:'take';group:number}
  |{type:'place';hand:number;cell:number}
  |{type:'draft';slot:number}
  |{type:'sanctuary';slot:number}
  |{type:'settle';card:number;cell:number}
  |{type:'spirit';pick:number}
  |{type:'undo'}
  |{type:'end';soloDiscard?:number};

type Rng=()=>number;
const fail=(m:string):never=>{throw new Error(m);};
function shuffle<T>(a:T[],rng:Rng):T[]{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const clone=(s:HmState):HmState=>structuredClone(s);
const note=(s:HmState,e:HmLog)=>{s.log.push(e);if(s.log.length>80) s.log.splice(0,s.log.length-80);};
const ALL=new Map<number,HmCard>([...HM_CARDS,TREX_CARD,...PULSE_CARDS,...SPRITE_CARDS].map(c=>[c.id,c]));
const EXT_BANDS=new Map<number,number>([...PULSE_CARDS,...SPRITE_CARDS].map(c=>[c.id,c.band]));
export const card=(id:number):HmCard=>ALL.get(id)??fail('卡牌不存在');
export const isSprite=(id:number)=>id>=110&&id<=119;
export const cardCapacity=(id:number)=>isSprite(id)?2:card(id).spirit?1:card(id).points.length;
export const cardBand=(id:number):number=>EXT_BANDS.get(id)??card(id).pattern.find(([q,r])=>q===0&&r===0)![2].at(-1)!;
const tileById=new Map(SANCTUARIES.map(t=>[Number(t.id),t]));
const sanctuaryAt=(p:HmPlayer,i:number)=>p.sanctuaries?.find(t=>t.cell===i);
const hasSpirit=(c:HmConfig)=>c.spirits||!!c.trex;
const isSolo=(s:HmState)=>s.players.length===1;

export function createHm(seatIds:string[],config:HmConfig,rng:Rng=Math.random):HmState{
  if(seatIds.length<1||seatIds.length>4) fail('自然和弦支持 1–4 人');
  const bag=shuffle(Object.entries(TOKEN_COUNTS).flatMap(([c,n])=>Array(n).fill(Number(c))),rng);
  const animals=[...HM_CARDS.filter(c=>!c.spirit),...(config.pulse?PULSE_CARDS:[]),...(config.sprites?SPRITE_CARDS:[])];
  const deck=shuffle(animals.map(c=>c.id),rng);
  const spirits=shuffle([...HM_CARDS.filter(c=>c.spirit),...(config.trex?[TREX_CARD]:[])].map(c=>c.id),rng);
  const cells=boardCells(config.side),tiles=config.sanctuaries?shuffle(SANCTUARIES.map(x=>Number(x.id)),rng):[];
  const market=config.sanctuaries?tiles.splice(0,3):undefined;
  const groups=seatIds.length===1?3:5;
  const s:HmState={config,phase:'playing',players:seatIds.map(seatId=>({seatId,side:config.side,board:cells.map(()=>[]),cube:cells.map(()=>null),
    ...(config.sprites?{sprites:cells.map(()=>null)}:{}),...(config.sanctuaries?{sanctuaries:[]}:{}),
    held:[],done:[],spiritOffer:hasSpirit(config)?spirits.splice(0,2):[],spiritId:null,turns:0})),
    active:0,first:0,central:Array.from({length:groups},()=>bag.splice(0,3)),display:deck.splice(0,groups===3?3:5),deck,bag,
    ...(config.sanctuaries?{sanctuaryDeck:tiles,sanctuaryMarket:market}:{}),turn:{group:null,hand:[],drafted:false},finalRound:false,results:null,winners:[],snapshot:null,log:[]};
  s.first=s.active=Math.floor(rng()*seatIds.length);
  s.snapshot=JSON.stringify(s);
  return s;
}

/** 堆叠规则（规则书 p.4）：空格任意；灰叠灰至 3 层；棕叠在 1 棕上；绿叠在 1–2 棕上；红叠在单个红/棕/灰上。 */
export function canStack(stack:number[],color:number):boolean{
  if(!stack.length) return true;
  const k=stack.join('');
  if(color===GRAY) return k==='2'||k==='22';
  if(color===BROWN) return k==='3';
  if(color===GREEN) return k==='3'||k==='33';
  if(color===RED) return k==='6'||k==='3'||k==='2';
  return false;
}
export function canPlaceToken(p:HmPlayer,color:number,cell:number):boolean{
  if(!Number.isInteger(cell)||cell<0||cell>=p.board.length||p.cube[cell]!==null||p.sprites?.[cell]!=null) return false;
  const bound=sanctuaryAt(p,cell);
  if(bound) return !bound.complete&&tileById.get(bound.id)?.stack[p.board[cell].length]===color;
  return canStack(p.board[cell],color)||!!newConstruction(p,color,cell);
}
/** A tile authorises just one otherwise illegal stack (Crescendo p.5).
 * Ordinary prefixes such as two grey tokens remain ordinary until a non-standard layer commits them. */
function newConstruction(p:HmPlayer,color:number,cell:number){
  const st=p.board[cell];
  return p.sanctuaries?.find(t=>t.cell===null&&tileById.get(t.id)!.stack[st.length]===color&&
    st.every((c,i)=>tileById.get(t.id)!.stack[i]===c));
}
export function placeTokenOnBoard(p:HmPlayer,color:number,cell:number):void{
  const bound=sanctuaryAt(p,cell)??(!canStack(p.board[cell],color)?newConstruction(p,color,cell):undefined);
  p.board[cell].push(color);
  if(bound){bound.cell=cell;bound.complete=p.board[cell].length===tileById.get(bound.id)!.stack.length;}
}

function rotations(pattern:HmCard['pattern']):HmCard['pattern'][]{
  const out=[];let p=pattern;for(let i=0;i<6;i++){out.push(p);p=p.map(([q,r,st])=>[-r,q+r,st] as [number,number,number[]]);}return out;
}
const ROT=new Map([...ALL].map(([id,c])=>[id,[
  ...rotations(c.pattern),
  ...(id>=100&&id<=109?rotations(c.pattern.map(([q,r,st])=>[r,q,st])):[])
]]));
function stackMatches(actual:number[],need:number[]):boolean{
  if(need.length===2&&need[0]===0) return actual.length===2&&actual[1]===RED&&[RED,BROWN,GRAY].includes(actual[0]);
  return actual.length===need.length&&actual.every((c,i)=>c===need[i]);
}
/** 动物方块可放在 cell：常规图案可旋转，律动另可镜像；保护区和精灵按各自的入住规则处理。 */
export function canSettle(p:HmPlayer,cardId:number,cell:number):boolean{
  if(!Number.isInteger(cell)||cell<0||cell>=p.board.length) return false;
  const t=sanctuaryAt(p,cell);
  if(t){
    if(!t.complete||isSprite(cardId)||card(cardId).spirit) return false;
    const h=p.held.find(x=>x.id===cardId);
    return !!h&&cardCapacity(cardId)-h.placed===1&&tileById.get(t.id)!.colors.some(x=>x===cardBand(cardId));
  }
  if(isSprite(cardId)?p.sprites?.[cell]!=null:p.cube[cell]!==null) return false;
  const cs=boardCells(p.side),c=cs[cell];if(!c) return false;
  const index=lookup(cs);
  return !!ROT.get(cardId)?.some(pat=>pat.every(([dq,dr,need])=>{
    const i=index.get((c.q+dq)+','+(c.r+dr));return i!==undefined&&stackMatches(p.board[i],need);
  }));
}
export function settleCells(p:HmPlayer,cardId:number):number[]{return p.board.map((_,i)=>i).filter(i=>canSettle(p,cardId,i));}
const cubesLeft=(cardId:number,h:HmHeld)=>cardCapacity(cardId)-h.placed;
export const openSlots=(p:HmPlayer)=>p.held.length+(p.sanctuaries?.filter(t=>!t.complete).length??0);

export function applyHm(prev:HmState,seatId:string,a:HmAction,rng:Rng=Math.random):HmState{
  if(prev.phase!=='playing') fail('对局已结束');
  const s=clone(prev),p=s.players[s.active];
  if(p.seatId!==seatId) fail('还没轮到你');
  const needSpirit=hasSpirit(s.config)&&p.spiritId===null&&p.spiritOffer.length===2;
  if(needSpirit&&a.type!=='spirit') fail('请先从两张自然之灵中选一张');
  switch(a.type){
    case 'spirit':{
      if(!needSpirit||(a.pick!==0&&a.pick!==1)) fail('现在不能选自然之灵');
      p.spiritId=p.spiritOffer[a.pick];p.spiritOffer=[];p.held.push({id:p.spiritId,placed:0});note(s,{seatId,kind:'spirit',card:p.spiritId});
      s.snapshot=JSON.stringify({...s,snapshot:null});return s;
    }
    case 'take':{
      if(s.turn.group!==null) fail('本回合已经拿过标记');
      const g=s.central[a.group];if(!g||g.length!==3) fail('这一格没有标记');
      s.turn={...s.turn,group:a.group,hand:g.slice()};s.central[a.group]=[];note(s,{seatId,kind:'take',group:a.group});return s;
    }
    case 'place':{
      const color=s.turn.hand[a.hand];if(color===undefined) fail('手上没有这枚标记');
      if(!canPlaceToken(p,color,a.cell)) fail(p.cube[a.cell]!==null?'有动物的格子不能再放标记':'这里不能这样叠放');
      placeTokenOnBoard(p,color,a.cell);s.turn.hand.splice(a.hand,1);note(s,{seatId,kind:'place',color,cell:a.cell});return s;
    }
    case 'draft':{
      if(s.turn.drafted) fail('每回合只能拿 1 张动物卡');
      if(openSlots(p)>=4) fail('面前最多 4 张未完成的卡');
      const id=s.display[a.slot];if(id==null) return fail('这里没有卡');
      p.held.push({id,placed:0});s.display[a.slot]=null;s.turn.drafted=true;note(s,{seatId,kind:'draft',card:id});return s;
    }
    case 'sanctuary':{
      if(!s.config.sanctuaries||!s.sanctuaryMarket||!s.sanctuaryDeck) return fail('本局没有保护区');
      if(s.turn.sanctuaryDrafted) fail('每回合只能拿一块保护区');
      if(openSlots(p)>=4) fail('面前最多 4 张未完成的卡或保护区');
      const id=s.sanctuaryMarket[a.slot];if(id==null) return fail('这里没有保护区');
      (p.sanctuaries??=[]).push({id,cell:null,complete:false,cubes:[]});
      s.sanctuaryMarket[a.slot]=a.slot===0?(s.sanctuaryDeck.shift()??null):null;
      s.turn.sanctuaryDrafted=true;note(s,{seatId,kind:'sanctuary',card:id});return s;
    }
    case 'settle':{
      const h=p.held.find(x=>x.id===a.card);if(!h) return fail('你没有这张卡');
      if(!canSettle(p,a.card,a.cell)) fail('这里不符合这张卡的栖息地图案');
      const t=sanctuaryAt(p,a.cell);
      if(t)t.cubes.push(a.card);else if(isSprite(a.card))(p.sprites??=p.board.map(()=>null))[a.cell]=a.card;
      else p.cube[a.cell]=a.card;
      h.placed++;note(s,{seatId,kind:'settle',card:a.card,cell:a.cell});
      if(cubesLeft(a.card,h)<=0){p.held=p.held.filter(x=>x!==h);p.done.push(h);}
      return s;
    }
    case 'undo':{
      if(!s.snapshot) return fail('无法撤回');const back=JSON.parse(s.snapshot) as HmState;back.snapshot=s.snapshot;return back;
    }
    case 'end':{
      if(s.turn.group===null) fail('请先拿一格标记');
      // 规则书要求全部放下；仅当剩余标记在板上已无合法位置时才允许弃掉（防卡死）。
      if(s.turn.hand.some(c=>p.board.some((_,i)=>canPlaceToken(p,c,i)))) fail('请把手上的标记全部放下');
      s.turn.hand=[];
      if(a.soloDiscard!==undefined){
        if(!isSolo(s)||s.turn.drafted||s.display[a.soloDiscard]==null) fail('现在不能弃卡');
        s.display[a.soloDiscard]=null;
      }
      note(s,{seatId,kind:'end'});
      return endTurn(s,rng);
    }
  }
  return fail('未知操作');
}

function endTurn(s:HmState,rng:Rng):HmState{
  const p=s.players[s.active];p.turns++;
  if(p.cube.filter((c,i)=>c===null&&!p.board[i].length).length<=2) s.finalRound=true;
  if(isSolo(s)) s.central=s.central.map(()=>[]); // 单人：剩余 6 枚移出游戏
  for(let i=0;i<s.central.length;i++) if(!s.central[i].length){
    if(s.bag.length<3){s.finalRound=true;break;}
    s.central[i]=s.bag.splice(0,3);
  }
  for(let i=0;i<s.display.length;i++) if(s.display[i]==null) s.display[i]=s.deck.shift()??null;
  if(s.sanctuaryMarket&&s.sanctuaryDeck){
    // Slots 1–2 sit next to the face-up deck (slot 0). Taking a side tile replenishes it only now.
    for(let i=1;i<s.sanctuaryMarket.length;i++)if(s.sanctuaryMarket[i]==null&&s.sanctuaryMarket[0]!=null){
      s.sanctuaryMarket[i]=s.sanctuaryMarket[0];s.sanctuaryMarket[0]=s.sanctuaryDeck.shift()??null;
    }
  }
  s.turn={group:null,hand:[],drafted:false};
  s.active=(s.active+1)%s.players.length;
  if(s.finalRound&&s.active===s.first) return finish(s);
  s.snapshot=JSON.stringify({...s,snapshot:null});
  void rng;return s;
}

function groupsOf(cells:number[],ns:readonly number[][]=HM_NEIGHBORS):number[][]{
  const set=new Set(cells),seen=new Set<number>(),out:number[][]=[];
  for(const c of cells){if(seen.has(c)) continue;const g=[c];seen.add(c);
    for(let i=0;i<g.length;i++) for(const n of ns[g[i]]) if(set.has(n)&&!seen.has(n)){seen.add(n);g.push(n);}
    out.push(g);}
  return out;
}
export const RIVER_POINTS=[0,0,2,5,8,11,15];
export function riverLength(water:number[],ns:readonly number[][]=HM_NEIGHBORS):number{
  const set=new Set(water);let best=0;
  for(const start of water){const dist=new Map([[start,1]]);const q=[start];
    for(let i=0;i<q.length;i++) for(const n of ns[q[i]]) if(set.has(n)&&!dist.has(n)){dist.set(n,dist.get(q[i])!+1);q.push(n);}
    best=Math.max(best,...dist.values());}
  return best;
}
const HEIGHT=[0,1,3,7];
export function scorePlayer(p:HmPlayer,side:HmSide):HmScore{
  const b=p.board,top=b.map(st=>st.at(-1)??0),all=b.map((_,i)=>i);
  const ns=adjacentCells(side),reserved=new Set(p.sanctuaries?.flatMap(t=>t.cell===null?[]:[t.cell]));
  const ordinary=all.filter(i=>!reserved.has(i)),trees=ordinary.filter(i=>top[i]===GREEN),mountains=ordinary.filter(i=>top[i]===GRAY),water=ordinary.filter(i=>top[i]===BLUE);
  const waterSet=new Set(water),irrigated=(i:number)=>!dryAtStart.has(i)||ns[i].some(n=>waterSet.has(n));
  const fieldGroups=groupsOf(ordinary.filter(i=>top[i]===YELLOW),ns),buildings=ordinary.filter(i=>b[i].length===2&&top[i]===RED);
  const sc={
    trees:trees.reduce((t,i)=>t+(side==='D'?(irrigated(i)?[0,2,4,9][b[i].length]:0):HEIGHT[b[i].length]),0),
    mountains:mountains.filter(i=>ns[i].some(n=>top[n]===GRAY&&!reserved.has(n))).reduce((t,i)=>t+HEIGHT[b[i].length],0),
    fields:(side==='D'?6:5)*fieldGroups.filter(g=>g.length>=2&&(side!=='D'||g.some(irrigated))).length,
    buildings:(side==='C'?8:5)*buildings.filter(i=>new Set(ns[i].map(n=>top[n]).filter(c=>c)).size>=(side==='C'?4:3)).length,
    water:0,animals:0,spirit:0,sanctuaries:0,sprites:0,trex:0};
  if(side==='B') sc.water=5*groupsOf(all.filter(i=>!waterSet.has(i)),ns).length;
  else{const L=riverLength(water,ns);sc.water=RIVER_POINTS[Math.min(L,6)]+Math.max(0,L-6)*4;}
  for(const h of [...p.held,...p.done]){const c=card(h.id);if(!c.spirit&&!isSprite(c.id)&&h.placed) sc.animals+=c.points[h.placed-1];}
  for(const t of p.sanctuaries??[])if(t.cell!==null&&t.complete)
    sc.sanctuaries+=3*ns[t.cell].filter(i=>tileById.get(t.id)!.colors.some(c=>c===top[i])).length;
  p.sprites?.forEach((id,i)=>{if(id!=null)sc.sprites+=p.cube[i]==null?2:5;});
  const sp=p.spiritId,spiritDone=sp!==null&&p.cube.includes(sp);
  if(sp===42&&spiritDone){
    const counts=p.cube.map(id=>id!==null&&!card(id).spirit&&!isSprite(id)?1:0);
    for(const t of p.sanctuaries??[]) if(t.cell!==null) counts[t.cell]+=t.cubes.length;
    const start=p.cube.indexOf(42),seen=new Set([start]),pending=[start];
    for(let k=0;k<pending.length;k++)for(const i of ns[pending[k]]) if(!seen.has(i)&&counts[i]>0){
      seen.add(i);pending.push(i);sc.trex+=2*counts[i];
    }
  }
  if(spiritDone){const n=card(sp).en;const bg=groupsOf(buildings,ns),wg=groupsOf(water,ns);
    sc.spirit={
      'Lion Spirit':fieldGroups.reduce((t,g)=>t+(g.length>=3?10:2),0),
      'Butterfly Spirit':5*fieldGroups.length,
      'Deer Spirit':4*trees.filter(i=>b[i].length>=2).length,
      'Owl Spirit':trees.reduce((t,i)=>t+(b[i].length===3?1:3),0),
      'Raven Spirit':4*bg.length,
      'Stork Spirit':6*bg.filter(g=>g.length>=2).length,
      'Ram Spirit':4*mountains.filter(i=>b[i].length>=2).length,
      'Marmot Spirit':mountains.reduce((t,i)=>t+(b[i].length===3?1:3),0),
      'Dragonfly Spirit':7*wg.filter(g=>g.length>=2).length,
      'Turtle Spirit':2*water.length,
    }[n]??0;}
  const landscape=sc.trees+sc.mountains+sc.fields+sc.buildings+sc.water;
  const cubes=p.cube.filter(c=>c!==null&&!card(c).spirit).length+(p.sanctuaries??[]).reduce((n,t)=>n+t.cubes.length,0);
  return {seatId:p.seatId,...sc,landscape,total:landscape+sc.animals+sc.spirit+sc.sanctuaries+sc.sprites+sc.trex,cubes};
}
export const SOLO_SUN_STEPS=[40,70,90,110,130,140,150,160];
const GROUP_SPIRITS=['Lion Spirit','Butterfly Spirit','Raven Spirit','Stork Spirit','Dragonfly Spirit'];
/** 单人太阳（规则书 p.11）：分数档 + A 面 1 + 不用自然之灵 2／群组类自然之灵 1／其他 0。 */
export function soloSuns(score:HmScore,side:HmSide,spiritId:number|null,spiritsOn:boolean):number{
  const spiritBonus=!spiritsOn||spiritId===null?2:GROUP_SPIRITS.includes(card(spiritId).en)?1:0;
  return SOLO_SUN_STEPS.filter(t=>score.total>=t).length+(side==='A'?1:0)+spiritBonus;
}
function finish(s:HmState):HmState{
  s.phase='ended';s.snapshot=null;
  s.results=s.players.map(p=>scorePlayer(p,s.config.side));
  if(isSolo(s)) s.results[0].suns=soloSuns(s.results[0],s.config.side,s.players[0].spiritId,hasSpirit(s.config));
  const best=Math.max(...s.results.map(r=>r.total)),top=s.results.filter(r=>r.total===best);
  const most=Math.max(...top.map(r=>r.cubes));
  s.winners=top.filter(r=>r.cubes===most).map(r=>r.seatId);
  return s;
}
/** 发给玩家的视图：隐藏布袋顺序、牌堆、其他人未选的自然之灵和撤回快照。 */
export function viewHm(s:HmState,seatId:string){
  const {bag,deck,snapshot,sanctuaryDeck,...rest}=s;
  return {...rest,sanctuaryDeckCount:sanctuaryDeck?.length??0,bagCount:bag.length,deckCount:deck.length,canUndo:!!snapshot&&s.players[s.active]?.seatId===seatId,
    players:s.players.map(p=>p.seatId===seatId?p:{...p,spiritOffer:p.spiritOffer.map(()=>-1)})};
}
export type HmView=ReturnType<typeof viewHm>;
