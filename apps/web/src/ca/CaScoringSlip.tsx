import { ANIMALS, type Animal, type CaView } from "../../../../packages/shared/src/ca/types.ts";
import { CARD_TEXT } from "../../../../packages/shared/src/ca/scoring-reference.ts";
import { BeastMark, fauna } from "./ca-art.tsx";

function lead(text:string){return text.split(/[。！？]/,1)[0]+"。";}

/** The five physical goals of this game, not an estimated score or a new choice. */
export function ScoringSlip({game,focus}:{game:CaView;focus?:Animal}){
  return <section className="ca-score-slip" aria-label="本局动物目标">
    <header><h2>计分手记</h2><span>{game.mode==="family"?"家庭玩法":"盘边速读"}</span></header>
    {game.mode==="family"?<p>同种动物连成一群。每群 1 只得 2 分，2 只得 5 分，3 只或更多得 9 分。</p>:
      <ul>{ANIMALS.map(animal=>{
        const letter=game.cards[animal],rule=CARD_TEXT[animal][letter];
        return <li key={animal} data-current={focus===animal||undefined}>
          <svg viewBox="0 0 64 54" aria-hidden="true"><BeastMark animal={animal}/></svg>
          <strong>{fauna[animal]} <small>{letter}</small></strong>
          <p>{lead(rule)}</p>
        </li>;
      })}</ul>}
  </section>;
}
