import { useEffect, useState } from "react";
import { ANIMALS, type Animal, type CaView } from "../../../../packages/shared/src/ca/types.ts";
import { CARD_TEXT, CA_MODE_LABELS, GROUPED_SCORING_TEXT } from "../../../../packages/shared/src/ca/scoring-reference.ts";
import { artUrl, fauna, tokenFields } from "./ca-art.tsx";
import "./ca-goal-cards.css";

function lead(text:string){return text.split(/[。！？]/,1)[0]+"。";}

/** 一张动物计分卡：左侧动物原画，右上角卡字母印章，像原版实体卡。 */
export function GoalCard({animal,letter,text,current}:{animal:Animal;letter:string;text:string;current?:boolean}){
  return <article className="ca-goal-card" data-current={current||undefined} style={{"--goal":tokenFields[animal]} as React.CSSProperties}>
    <div className="ca-goal-art" aria-hidden="true"><img src={artUrl("wildlife",animal)} alt="" loading="lazy" decoding="async"/></div>
    <div className="ca-goal-body">
      <header><strong>{fauna[animal]}</strong><span className="ca-goal-seal" aria-label={"计分卡 "+letter}>{letter}</span></header>
      <p>{text}</p>
    </div>
  </article>;
}

/** The five physical goals of this game, not an estimated score or a new choice.
 * 电脑右侧栏高度有限：上方一排五个卡头，下方展开选中的那张；轮到放某种动物时自动切过去。 */
export function ScoringSlip({game,focus}:{game:CaView;focus?:Animal}){
  const [picked,setPicked]=useState<Animal>(focus??"bear");
  useEffect(()=>{if(focus)setPicked(focus)},[focus]);
  return <section className="ca-score-slip" aria-label="本局动物目标">
    <header><h2>计分卡</h2><span>{game.mode==="standard"?"点卡头查看":CA_MODE_LABELS[game.mode]}</span></header>
    {game.mode!=="standard"?<p>{GROUPED_SCORING_TEXT[game.mode]}</p>:<>
      <div className="ca-goal-tabs" role="tablist">{ANIMALS.map(animal=>
        <button key={animal} type="button" role="tab" aria-selected={picked===animal} aria-label={fauna[animal]+" 计分卡 "+game.cards[animal]}
          style={{"--goal":tokenFields[animal]} as React.CSSProperties} onClick={()=>setPicked(animal)} data-current={focus===animal||undefined}>
          <img src={artUrl("wildlife",animal)} alt="" decoding="async"/><span>{game.cards[animal]}</span>
        </button>)}</div>
      <div className="ca-goal-deck ca-goal-deck-compact" role="tabpanel">
        <GoalCard animal={picked} letter={game.cards[picked]} text={CARD_TEXT[picked][game.cards[picked]]} current={focus===picked}/>
      </div></>}
  </section>;
}
