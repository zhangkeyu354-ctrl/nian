/** 简单机器人：随机但合法地走完一整回合，用于单人陪玩、AFK 托管和测试。 */
import {applyHm,canPlaceToken,settleCells,type HmState,type HmAction} from './engine.ts';
type Rng=()=>number;
const pick=<T,>(xs:T[],rng:Rng)=>xs[Math.floor(rng()*xs.length)];
export function hmBotStep(s:HmState,rng:Rng=Math.random):HmAction{
  const p=s.players[s.active];
  if(s.config.spirits&&p.spiritId===null&&p.spiritOffer.length===2) return {type:'spirit',pick:rng()<.5?0:1};
  for(const h of p.held){const cells=settleCells(p,h.id);if(cells.length) return {type:'settle',card:h.id,cell:pick(cells,rng)};}
  if(s.turn.group===null){const g=s.central.flatMap((x,i)=>x.length===3?[i]:[]);return {type:'take',group:pick(g,rng)};}
  if(!s.turn.drafted&&p.held.length<4){const slots=s.display.flatMap((x,i)=>x!=null?[i]:[]);if(slots.length&&rng()<.6) return {type:'draft',slot:pick(slots,rng)};}
  if(s.turn.hand.length){
    for(let h=0;h<s.turn.hand.length;h++){
      const cells=Array.from({length:23},(_,i)=>i).filter(i=>canPlaceToken(p,s.turn.hand[h],i));
      if(cells.length) return {type:'place',hand:h,cell:pick(cells,rng)};
    }
  }
  return {type:'end'};
}
/** 机器人走完当前玩家整个回合；若手上标记无处可放则返回 null（极少见，由调用方处理）。 */
export function hmBotTurn(s:HmState,rng:Rng=Math.random):HmState|null{
  const seat=s.players[s.active].seatId;
  for(let n=0;n<60;n++){const a=hmBotStep(s,rng);
    s=applyHm(s,seat,a,rng);if(a.type==='end'||s.phase==='ended') return s;}
  return null;
}
