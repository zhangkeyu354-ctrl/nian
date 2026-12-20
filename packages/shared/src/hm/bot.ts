/** 人机：一步一步贪心——每枚标记放在"放完后分数 + 能放动物的机会"最高的格子；拿中央那格时先试算三枚的最佳去处。
 * 也用于挂机超时托管。只读取公开信息。 */
import {applyHm,canPlaceToken,settleCells,scorePlayer,card,isSprite,openSlots,placeTokenOnBoard,SANCTUARIES,type HmSide,type HmState,type HmAction,type HmPlayer} from './engine.ts';
type Rng=()=>number;
const TILES=new Map(SANCTUARIES.map(t=>[Number(t.id),t]));
function prefix(p:HmPlayer,id:number,cell:number){
  const st=p.board[cell],needed=TILES.get(id)!.stack;
  return p.cube[cell]===null&&p.sprites?.[cell]==null&&st.length<=needed.length&&st.every((c,i)=>c===needed[i])?st.length:0;
}
function constructionProgress(p:HmPlayer,id:number,cell:number|null){
  if(cell!==null)return p.board[cell].length;
  return Math.max(0,...p.board.map((_,i)=>p.sanctuaries?.some(t=>t.cell===i)?0:prefix(p,id,i)));
}
function value(p:HmPlayer,side:HmSide):number{
  let v=scorePlayer(p,side).total;
  for(const h of p.held){const n=settleCells(p,h.id).length;if(n){const c=card(h.id);v+=isSprite(h.id)?3:c.spirit?6:(c.points[h.placed]??0)-(c.points[h.placed-1]??0);}}
  for(const t of p.sanctuaries??[])v+=t.complete?11:constructionProgress(p,t.id,t.cell)*2.5;
  const empty=p.board.filter((st,i)=>!st.length&&p.cube[i]===null).length;
  return v+empty*1.2; // 留空格，避免过早结束
}
function bestPlacement(p:HmPlayer,hand:number[],side:HmSide,rng:Rng):{hand:number;cell:number;gain:number}|null{
  let best:{hand:number;cell:number;gain:number}|null=null;
  const base=value(p,side);
  hand.forEach((c,h)=>{for(let cell=0;cell<p.board.length;cell++){if(!canPlaceToken(p,c,cell)) continue;
    // Undo only the speculative tile binding; other cells and player data stay untouched.
    const saved=p.sanctuaries;
    if(saved)p.sanctuaries=saved.map(t=>({...t}));
    placeTokenOnBoard(p,c,cell);
    const g=value(p,side)-base+rng()*0.4;p.board[cell].pop();
    if(saved)p.sanctuaries=saved;
    if(!best||g>best.gain) best={hand:h,cell,gain:g};}});
  return best;
}
function groupValue(p:HmPlayer,group:number[],side:HmSide,rng:Rng):number{
  const q:HmPlayer=structuredClone(p),hand=group.slice();let total=0;
  while(hand.length){const b=bestPlacement(q,hand,side,rng);if(!b) break;placeTokenOnBoard(q,hand[b.hand],b.cell);hand.splice(b.hand,1);total+=b.gain;}
  return total;
}
export function hmBotStep(s:HmState,rng:Rng=Math.random):HmAction{
  const p=s.players[s.active],side=s.config.side;
  if((s.config.spirits||s.config.trex)&&p.spiritId===null&&p.spiritOffer.length===2) return {type:'spirit',pick:rng()<.5?0:1};
  let settle:{card:number;cell:number;pts:number}|null=null;
  for(const h of p.held){const cells=settleCells(p,h.id);if(!cells.length) continue;const c=card(h.id);
    const pts=isSprite(h.id)?(cells.some(i=>p.cube[i]!==null)?5:2):c.spirit?8:(c.points[h.placed]??0);if(!settle||pts>settle.pts) settle={card:h.id,cell:cells[Math.floor(rng()*cells.length)],pts};}
  if(settle) return {type:'settle',card:settle.card,cell:settle.cell};
  if(s.config.sanctuaries&&!s.turn.sanctuaryDrafted&&openSlots(p)<4&&!(p.sanctuaries??[]).some(t=>!t.complete)){
    const choices=(s.sanctuaryMarket??[]).flatMap((id,slot)=>id===null?[]:[{slot,value:constructionProgress(p,id,null)+rng()*.5}]);
    if(choices.length)return {type:'sanctuary',slot:choices.sort((a,b)=>b.value-a.value)[0].slot};
  }
  if(!s.turn.drafted&&openSlots(p)<4&&(p.held.length<2||rng()<.35)){
    const slots=s.display.flatMap((id,i)=>id==null?[]:[{i,score:(isSprite(id)?5:card(id).points.at(-1)!/card(id).points.length)+rng()*3}]);
    if(slots.length){slots.sort((a,b)=>b.score-a.score);return {type:'draft',slot:slots[0].i};}
  }
  if(s.turn.group===null){
    let bi=-1,bv=-Infinity;s.central.forEach((g,i)=>{if(g.length!==3) return;const v=groupValue(p,g,side,rng);if(v>bv){bv=v;bi=i;}});
    return {type:'take',group:bi};
  }
  if(s.turn.hand.length){const b=bestPlacement(p,s.turn.hand,side,rng);if(b) return {type:'place',hand:b.hand,cell:b.cell};}
  return {type:'end'};
}
/** 人机走完当前玩家整个回合。 */
export function hmBotTurn(s:HmState,rng:Rng=Math.random):HmState|null{
  const seat=s.players[s.active].seatId;
  for(let n=0;n<60;n++){const a=hmBotStep(s,rng);
    s=applyHm(s,seat,a,rng);if(a.type==='end'||s.phase==='ended') return s;}
  return null;
}
