import {cardCounts,isRank,names,ranks,valueFor,type Rank} from "../../../../packages/love-letter/src/engine.ts";
import type {Edition} from "../../../../packages/love-letter/src/modes.ts";
import {premiumCards,premiumCount,premiumIds,premiumIsCard} from "../../../../packages/love-letter/src/premium.ts";
import {CourtMark,CourtPortrait,roleRules} from "./art.tsx";

export function cardMeta(edition:Edition,people:number,id:number){
 if(edition==="premium"&&premiumIsCard(id)){const x=premiumCards[id];return {name:x.name as string,value:x.value as number,qty:premiumCount(id,people),art:x.faces as Rank,rule:x.short as string};}
 if(edition!=="premium"&&isRank(id))return {name:names[id] as string,value:valueFor(id,edition) as number,qty:cardCounts(edition,people)[id]!,art:id,rule:roleRules[id] as string};
 return {name:"未知角色",value:0,qty:0,art:0 as Rank,rule:""};
}
export const cardIds=(edition:Edition,people:number)=>((edition==="premium"?premiumIds:ranks) as readonly number[]).filter(id=>cardMeta(edition,people,id).qty>0);

/** 牌面：编号、角色名、画像和规则。小尺寸只留前三样，规则在手牌上看。 */
export function CardFace({card,people,mode,small=false}:{card:number;people:number;mode:Edition;small?:boolean}){
 const {value,name,qty,art,rule}=cardMeta(mode,people,card);
 return <span className="ll-face" data-small={small||undefined}>
  <span className="ll-card-head"><b>{value}</b><strong>{name}</strong><CourtMark rank={art}/></span>
  <span className="ll-card-engraving"><CourtPortrait rank={art} variant={card>=10?card:undefined}/>{!small&&<span className="ll-card-pips" aria-label={qty+" 张同角色牌"}>{Array.from({length:qty},(_,i)=><i key={i}/>)}</span>}</span>
  {!small&&<span className="ll-card-rule" data-long={rule.length>36||undefined}>{rule}</span>}
 </span>;
}
/** 牌背：酒红底烫金菱格，正中一枚火漆 */
export function CardBack(){return <span className="ll-back" aria-hidden="true"><i/></span>;}
