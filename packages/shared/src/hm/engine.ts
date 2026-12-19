/** 自然和弦（Harmonies）基础版规则引擎。纯函数风格：applyHm 复制状态后修改，非法操作抛出中文错误。
 * 规则依据：Libellud 官方英文规则书（2024）+ 官方 FAQ；白鹳灵 6 分（Hobby Japan 勘误）。 */
import {HM_CARDS,type HmCard} from './cards.ts';
export {HM_CARDS,type HmCard} from './cards.ts';

export const BLUE=1,GRAY=2,BROWN=3,GREEN=4,YELLOW=5,RED=6;
export const TOKEN_COUNTS:Record<number,number>={1:23,2:23,3:21,4:19,5:19,6:15};
export type Point={q:number;r:number};
/** 23 格：5 列，格数 5/4/5/4/5，奇数列下移半格（平顶六边形）。 */
export const HM_CELLS:readonly Point[]=[0,1,2,3,4].flatMap(q=>Array.from({length:5-q%2},(_,row)=>({q,r:row-Math.floor(q/2)})));
const IDX=new Map(HM_CELLS.map((c,i)=>[c.q+','+c.r,i]));
export const cellIndex=(q:number,r:number)=>IDX.get(q+','+r)??-1;
const DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
export const HM_NEIGHBORS:readonly number[][]=HM_CELLS.map(c=>DIRS.map(([dq,dr])=>cellIndex(c.q+dq,c.r+dr)).filter(i=>i>=0));

export type HmSide='A'|'B';
export type HmConfig={side:HmSide;spirits:boolean};
export type HmHeld={id:number;placed:number};
export type HmPlayer={seatId:string;board:number[][];cube:(number|null)[];held:HmHeld[];done:HmHeld[];
  spiritOffer:number[];spiritId:number|null;turns:number};
export type HmTurn={group:number|null;hand:number[];drafted:boolean};
export type HmScore={seatId:string;trees:number;mountains:number;fields:number;buildings:number;water:number;animals:number;spirit:number;
  landscape:number;total:number;cubes:number;suns?:number};
export type HmState={config:HmConfig;phase:'playing'|'ended';players:HmPlayer[];active:number;first:number;
  central:number[][];display:(number|null)[];deck:number[];bag:number[];turn:HmTurn;finalRound:boolean;
  results:HmScore[]|null;winners:string[];snapshot:string|null;log:HmLog[]};
export type HmLog={seatId:string;kind:'take'|'place'|'draft'|'settle'|'spirit'|'end';color?:number;cell?:number;card?:number;group?:number;auto?:boolean};
export type HmAction=
  |{type:'take';group:number}
  |{type:'place';hand:number;cell:number}
  |{type:'draft';slot:number}
  |{type:'settle';card:number;cell:number}
  |{type:'spirit';pick:number}
  |{type:'undo'}
  |{type:'end';soloDiscard?:number};

type Rng=()=>number;
const fail=(m:string):never=>{throw new Error(m);};
function shuffle<T>(a:T[],rng:Rng):T[]{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const clone=(s:HmState):HmState=>structuredClone(s);
const note=(s:HmState,e:HmLog)=>{s.log.push(e);if(s.log.length>80) s.log.splice(0,s.log.length-80);};
export const card=(id:number):HmCard=>HM_CARDS[id]??fail('卡牌不存在');
const isSolo=(s:HmState)=>s.players.length===1;

export function createHm(seatIds:string[],config:HmConfig,rng:Rng=Math.random):HmState{
  if(seatIds.length<1||seatIds.length>4) fail('自然和弦支持 1–4 人');
  const bag=shuffle(Object.entries(TOKEN_COUNTS).flatMap(([c,n])=>Array(n).fill(Number(c))),rng);
  const deck=shuffle(HM_CARDS.filter(c=>!c.spirit).map(c=>c.id),rng);
  const spirits=shuffle(HM_CARDS.filter(c=>c.spirit).map(c=>c.id),rng);
  const groups=seatIds.length===1?3:5;
  const s:HmState={config,phase:'playing',players:seatIds.map(seatId=>({seatId,board:HM_CELLS.map(()=>[]),cube:HM_CELLS.map(()=>null),
    held:[],done:[],spiritOffer:config.spirits?spirits.splice(0,2):[],spiritId:null,turns:0})),
    active:0,first:0,central:Array.from({length:groups},()=>bag.splice(0,3)),display:deck.splice(0,groups===3?3:5),deck,bag,
    turn:{group:null,hand:[],drafted:false},finalRound:false,results:null,winners:[],snapshot:null,log:[]};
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
  return cell>=0&&cell<23&&p.cube[cell]===null&&canStack(p.board[cell],color);
}

function rotations(pattern:HmCard['pattern']):HmCard['pattern'][]{
  const out=[];let p=pattern;for(let i=0;i<6;i++){out.push(p);p=p.map(([q,r,st])=>[-r,q+r,st] as [number,number,number[]]);}return out;
}
const ROT=HM_CARDS.map(c=>rotations(c.pattern));
function stackMatches(actual:number[],need:number[]):boolean{
  if(need.length===2&&need[0]===0) return actual.length===2&&actual[1]===RED&&[RED,BROWN,GRAY].includes(actual[0]);
  return actual.length===need.length&&actual.every((c,i)=>c===need[i]);
}
/** 动物方块可放在 cell：图案可旋转（不可镜像），高度须完全一致，方块格当前没有方块。 */
export function canSettle(p:HmPlayer,cardId:number,cell:number):boolean{
  if(cell<0||cell>=23||p.cube[cell]!==null) return false;
  const c=HM_CELLS[cell];
  return ROT[cardId].some(pat=>pat.every(([dq,dr,need])=>{const i=cellIndex(c.q+dq,c.r+dr);return i>=0&&stackMatches(p.board[i],need);}));
}
export function settleCells(p:HmPlayer,cardId:number):number[]{return HM_CELLS.map((_,i)=>i).filter(i=>canSettle(p,cardId,i));}
const cubesLeft=(cardId:number,h:HmHeld)=>(card(cardId).spirit?1:card(cardId).points.length)-h.placed;
const openSlots=(p:HmPlayer)=>p.held.length;

export function applyHm(prev:HmState,seatId:string,a:HmAction,rng:Rng=Math.random):HmState{
  if(prev.phase!=='playing') fail('对局已结束');
  const s=clone(prev),p=s.players[s.active];
  if(p.seatId!==seatId) fail('还没轮到你');
  const needSpirit=s.config.spirits&&p.spiritId===null&&p.spiritOffer.length===2;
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
      s.turn={group:a.group,hand:g.slice(),drafted:s.turn.drafted};s.central[a.group]=[];note(s,{seatId,kind:'take',group:a.group});return s;
    }
    case 'place':{
      const color=s.turn.hand[a.hand];if(color===undefined) fail('手上没有这枚标记');
      if(!canPlaceToken(p,color,a.cell)) fail(p.cube[a.cell]!==null?'有动物的格子不能再放标记':'这里不能这样叠放');
      p.board[a.cell].push(color);s.turn.hand.splice(a.hand,1);note(s,{seatId,kind:'place',color,cell:a.cell});return s;
    }
    case 'draft':{
      if(s.turn.drafted) fail('每回合只能拿 1 张动物卡');
      if(openSlots(p)>=4) fail('面前最多 4 张未完成的卡');
      const id=s.display[a.slot];if(id==null) return fail('这里没有卡');
      p.held.push({id,placed:0});s.display[a.slot]=null;s.turn.drafted=true;note(s,{seatId,kind:'draft',card:id});return s;
    }
    case 'settle':{
      const h=p.held.find(x=>x.id===a.card);if(!h) return fail('你没有这张卡');
      if(!canSettle(p,a.card,a.cell)) fail('这里不符合这张卡的栖息地图案');
      p.cube[a.cell]=a.card;h.placed++;note(s,{seatId,kind:'settle',card:a.card,cell:a.cell});
      if(cubesLeft(a.card,h)<=0){p.held=p.held.filter(x=>x!==h);p.done.push(h);}
      return s;
    }
    case 'undo':{
      if(!s.snapshot) return fail('无法撤回');const back=JSON.parse(s.snapshot) as HmState;back.snapshot=s.snapshot;return back;
    }
    case 'end':{
      if(s.turn.group===null) fail('请先拿一格标记');
      // 规则书要求全部放下；仅当剩余标记在板上已无合法位置时才允许弃掉（防卡死）。
      if(s.turn.hand.some(c=>HM_CELLS.some((_,i)=>canPlaceToken(p,c,i)))) fail('请把手上的标记全部放下');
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
  s.turn={group:null,hand:[],drafted:false};
  s.active=(s.active+1)%s.players.length;
  if(s.finalRound&&s.active===s.first) return finish(s);
  s.snapshot=JSON.stringify({...s,snapshot:null});
  void rng;return s;
}

function groupsOf(cells:number[]):number[][]{
  const set=new Set(cells),seen=new Set<number>(),out:number[][]=[];
  for(const c of cells){if(seen.has(c)) continue;const g=[c];seen.add(c);
    for(let i=0;i<g.length;i++) for(const n of HM_NEIGHBORS[g[i]]) if(set.has(n)&&!seen.has(n)){seen.add(n);g.push(n);}
    out.push(g);}
  return out;
}
export const RIVER_POINTS=[0,0,2,5,8,11,15];
export function riverLength(water:number[]):number{
  const set=new Set(water);let best=0;
  for(const start of water){const dist=new Map([[start,1]]);const q=[start];
    for(let i=0;i<q.length;i++) for(const n of HM_NEIGHBORS[q[i]]) if(set.has(n)&&!dist.has(n)){dist.set(n,dist.get(q[i])!+1);q.push(n);}
    best=Math.max(best,...dist.values());}
  return best;
}
const HEIGHT=[0,1,3,7];
export function scorePlayer(p:HmPlayer,side:HmSide):HmScore{
  const b=p.board,top=b.map(st=>st.at(-1)??0),all=b.map((_,i)=>i);
  const trees=all.filter(i=>top[i]===GREEN),mountains=all.filter(i=>top[i]===GRAY),water=all.filter(i=>top[i]===BLUE);
  const fieldGroups=groupsOf(all.filter(i=>top[i]===YELLOW)),buildings=all.filter(i=>b[i].length===2&&top[i]===RED);
  const sc={
    trees:trees.reduce((t,i)=>t+HEIGHT[b[i].length],0),
    mountains:mountains.filter(i=>HM_NEIGHBORS[i].some(n=>top[n]===GRAY)).reduce((t,i)=>t+HEIGHT[b[i].length],0),
    fields:5*fieldGroups.filter(g=>g.length>=2).length,
    buildings:5*buildings.filter(i=>new Set(HM_NEIGHBORS[i].map(n=>top[n]).filter(c=>c)).size>=3).length,
    water:0,animals:0,spirit:0};
  if(side==='B') sc.water=5*groupsOf(all.filter(i=>top[i]!==BLUE)).length;
  else{const L=riverLength(water);sc.water=RIVER_POINTS[Math.min(L,6)]+Math.max(0,L-6)*4;}
  for(const h of [...p.held,...p.done]){const c=card(h.id);if(!c.spirit&&h.placed) sc.animals+=c.points[h.placed-1];}
  const sp=p.spiritId,spiritDone=sp!==null&&p.cube.includes(sp);
  if(spiritDone){const n=card(sp).en;const bg=groupsOf(buildings),wg=groupsOf(water);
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
  const cubes=p.cube.filter(c=>c!==null&&!card(c).spirit).length;
  return {seatId:p.seatId,...sc,landscape,total:landscape+sc.animals+sc.spirit,cubes};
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
  if(isSolo(s)) s.results[0].suns=soloSuns(s.results[0],s.config.side,s.players[0].spiritId,s.config.spirits);
  const best=Math.max(...s.results.map(r=>r.total)),top=s.results.filter(r=>r.total===best);
  const most=Math.max(...top.map(r=>r.cubes));
  s.winners=top.filter(r=>r.cubes===most).map(r=>r.seatId);
  return s;
}
/** 发给玩家的视图：隐藏布袋顺序、牌堆、其他人未选的自然之灵和撤回快照。 */
export function viewHm(s:HmState,seatId:string){
  const {bag,deck,snapshot,...rest}=s;
  return {...rest,bagCount:bag.length,deckCount:deck.length,canUndo:!!snapshot&&s.players[s.active]?.seatId===seatId,
    players:s.players.map(p=>p.seatId===seatId?p:{...p,spiritOffer:p.spiritOffer.map(()=>-1)})};
}
export type HmView=ReturnType<typeof viewHm>;
