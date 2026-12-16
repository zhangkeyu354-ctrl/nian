import type {PremiumComparison} from "../../../../packages/love-letter/src/premium.ts";
import type {Rank} from "../../../../packages/love-letter/src/engine.ts";
import {CourtMark} from "./art.tsx";

type Row={seat:number;card:number}|{seat:number;card:number;value:number;discardSum:number};
type CardDetails={name:string;value:number;art:Rank};

export function RevealReceipt({rows,winners,comparison,who,meta}:{
 rows:Row[];winners:number[];comparison?:PremiumComparison;
 who:(seat:number)=>string;meta:(card:number)=>CardDetails;
}){
 if(!rows.length)return null;
 const enhanced=rows.some(row=>"value" in row);
 const hasTie=!!comparison?.tiedSeats.length;
 const hasBonus=rows.some(row=>"value" in row&&row.value!==meta(row.card).value);
 return <>
  {comparison?.princessAndBishop&&<p className="ll-score-explanation" data-testid="ll-princess-precedence">公主在场：主教不参与本次轮末比牌；其他角色按实算点数比较。</p>}
  {hasTie&&<p className="ll-score-explanation" data-testid="ll-discard-tie">{comparison?.shared?"最高牌序并列，弃牌总点仍并列，胜者各得一枚好感。":"最高牌序并列，改比弃牌总点，较高者拿到好感。"}</p>}
  <ul className={"ll-reveals"+(enhanced&&(hasTie||hasBonus)?" ll-reveals-detail":"")}>
   {rows.map(d=>{
    const card=meta(d.card);
    const actual="value" in d?d.value:card.value;
    const bonus=actual-card.value;
    const discard=hasTie&&comparison?.tiedSeats.includes(d.seat)&&"discardSum" in d?d.discardSum:null;
    return <li key={d.seat} data-testid={"ll-reveal-"+d.seat}>
     <CourtMark rank={card.art}/><span>{who(d.seat)}<b>{card.name} · {card.value}{enhanced&&hasTie&&winners.includes(d.seat)&&<small className="ll-score-winner">本轮胜</small>}</b>
      {enhanced&&hasBonus&&<small className="ll-score-detail">{bonus>0?`印值 ${card.value} ＋ 伯爵 ${bonus} ＝ 实算 ${actual}`:`印值 ${card.value} · 实算 ${actual}`}</small>}
      {comparison?.princessAndBishop&&d.card===18&&<small className="ll-score-detail">公主在场，本轮不计主教</small>}
      {discard!==null&&<small className="ll-score-detail">弃牌总点 {discard}</small>}
     </span>
    </li>;
   })}
  </ul>
 </>;
}
