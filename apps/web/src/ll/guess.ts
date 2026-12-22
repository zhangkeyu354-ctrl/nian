import type {Story} from "../../../../packages/love-letter/src/engine.ts";
import type {PremiumStory} from "../../../../packages/love-letter/src/premium.ts";

export type GuessCall={id:number;seat:number;target:number;card:number;guess:number;byNumber:boolean;hit:boolean;last:boolean};

/** 桌面上仍要显示的猜牌：每人只留最近一次，等这个人再次出牌就收起。只用公开记录。 */
export function openGuesses(log:readonly (Story|PremiumStory)[]):GuessCall[]{
 const calls=new Map<number,GuessCall>();
 log.forEach((e,i)=>{
  if(e.kind!=="played")return;
  for(const c of calls.values())c.last=false;
  calls.delete(e.seat);
  if(e.guess===undefined||e.target===undefined||e.card===undefined)return;
  // 没猜中会记 miss；豪华版猜到刺客则是出牌人退席，同样不算猜中。
  let hit=true;
  for(const next of log.slice(i+1)){
   if(next.kind==="played")break;
   if(next.kind==="miss"||next.kind==="out"&&next.reason==="assassin")hit=false;
  }
  calls.set(e.seat,{id:e.id,seat:e.seat,target:e.target,card:e.card,guess:e.guess,byNumber:"guessNumber" in e&&!!e.guessNumber,hit,last:true});
 });
 return [...calls.values()];
}
