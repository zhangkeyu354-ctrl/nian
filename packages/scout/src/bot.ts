import {rank,shows,scoutPreview,turnHand,type Card,type Match,type Move} from "./index.ts";

/** 手里最长的一组可出的牌（同点或连号），用来粗略评估一手牌好不好。 */
function bestSet(hand:readonly Card[]){
 let best=0;
 for(let i=0;i<hand.length;i++)for(let j=i;j<hand.length;j++){
  const r=rank(hand.slice(i,j+1));if(!r)break;
  best=Math.max(best,r.n*10+r.same*5+r.low/2);
 }
 return best;
}
/** 人机的下一步；null 表示这一刻人机不用动（不是它的回合，或者引擎会自己结算）。 */
export function scoutBotMove(match:Match,seat:number):Move|null{
 const hand=match.hands[seat];if(!hand)return null;
 if(match.phase==="orient")return match.ready[seat]?null:{type:"LOCK",flip:bestSet(turnHand(hand))>bestSet(hand)};
 if(match.phase!=="play"||match.active!==seat)return null;
 const legal=shows(hand,match.stage).map(([from,to])=>({from,to,r:rank(hand.slice(from,to+1))!}));
 // 优先一次出掉更多张；同样张数先出小的，留大的压人。
 legal.sort((a,b)=>b.r.n-a.r.n||a.r.same-b.r.same||a.r.low-b.r.low||a.from-b.from);
 const canScout=match.stage.length>0&&match.owner!==null&&match.owner!==seat&&(match.n!==2||match.tickets[seat]!>0);
 let scout:{move:Move;score:number}|null=null;
 if(canScout){
  for(const end of ["left","right"] as const)for(const flip of [false,true])for(let slot=0;slot<=hand.length;slot++){
   const next=scoutPreview(hand,match.stage,end,slot,flip);
   const score=bestSet(next.hand);
   if(!scout||score>scout.score)scout={move:{type:"SCOUT",end,slot,flip},score};
  }
 }
 const play=legal[0];
 // 只能压一张、而挖角能凑出明显更好的组合时，先挖角（三人以上局挖角还会给台上的人发券，所以门槛高一点）。
 if(play&&scout&&play.r.n===1&&hand.length>2&&scout.score>=bestSet(hand)+(match.n===2?8:12))return scout.move;
 if(play)return {type:"SHOW",from:play.from,to:play.to};
 return scout?.move??null;
}
