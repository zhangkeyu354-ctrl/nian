/** 人机：一步一步贪心——每枚标记放在"放完后分数 + 能放动物的机会"最高的格子；拿中央那格时先试算三枚的最佳去处。
 * 也用于挂机超时托管。只读取公开信息。 */
import {applyHm,canPlaceToken,settleCells,scorePlayer,HM_CARDS,type HmState,type HmAction,type HmPlayer} from './engine.ts';
type Rng=()=>number;
const CELLS=Array.from({length:23},(_,i)=>i);
function value(p:HmPlayer,side:'A'|'B'):number{
  let v=scorePlayer(p,side).total;
  for(const h of p.held){const n=settleCells(p,h.id).length;if(n){const c=HM_CARDS[h.id];v+=c.spirit?6:(c.points[h.placed]??0)-(c.points[h.placed-1]??0);}}
  const empty=p.board.filter((st,i)=>!st.length&&p.cube[i]===null).length;
  return v+empty*1.2; // 留空格，避免过早结束
}
function bestPlacement(p:HmPlayer,hand:number[],side:'A'|'B',rng:Rng):{hand:number;cell:number;gain:number}|null{
  let best:{hand:number;cell:number;gain:number}|null=null;
  const base=value(p,side);
  hand.forEach((c,h)=>{for(const cell of CELLS){if(!canPlaceToken(p,c,cell)) continue;
    p.board[cell].push(c);const g=value(p,side)-base+rng()*0.4;p.board[cell].pop();
    if(!best||g>best.gain) best={hand:h,cell,gain:g};}});
  return best;
}
function groupValue(p:HmPlayer,group:number[],side:'A'|'B',rng:Rng):number{
  const q:HmPlayer=structuredClone(p),hand=group.slice();let total=0;
  while(hand.length){const b=bestPlacement(q,hand,side,rng);if(!b) break;q.board[b.cell].push(hand[b.hand]);hand.splice(b.hand,1);total+=b.gain;}
  return total;
}
export function hmBotStep(s:HmState,rng:Rng=Math.random):HmAction{
  const p=s.players[s.active],side=s.config.side;
  if(s.config.spirits&&p.spiritId===null&&p.spiritOffer.length===2) return {type:'spirit',pick:rng()<.5?0:1};
  let settle:{card:number;cell:number;pts:number}|null=null;
  for(const h of p.held){const cells=settleCells(p,h.id);if(!cells.length) continue;const c=HM_CARDS[h.id];
    const pts=c.spirit?8:(c.points[h.placed]??0);if(!settle||pts>settle.pts) settle={card:h.id,cell:cells[Math.floor(rng()*cells.length)],pts};}
  if(settle) return {type:'settle',card:settle.card,cell:settle.cell};
  if(!s.turn.drafted&&p.held.length<4&&(p.held.length<2||rng()<.35)){
    const slots=s.display.flatMap((id,i)=>id==null?[]:[{i,score:HM_CARDS[id].points.at(-1)!/HM_CARDS[id].points.length+rng()*3}]);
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
