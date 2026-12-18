import { ANIMALS, type Animal, type CaView } from "../../../../packages/shared/src/ca/types.ts";
import { CARD_TEXT, CA_MODE_LABELS, GROUPED_SCORING_TEXT } from "../../../../packages/shared/src/ca/scoring-reference.ts";
import { BeastMark, fauna } from "./ca-art.tsx";

function lead(text:string){return text.split(/[。！？]/,1)[0]+"。";}

/** The five physical goals of this game, not an estimated score or a new choice. */
export function ScoringSlip({game,focus}:{game:CaView;focus?:Animal}){
  return <section className="ca-score-slip" aria-label="本局动物目标">
    <header><h2>计分手记</h2><span>{game.mode==="standard"?"盘边速读":CA_MODE_LABELS[game.mode]}</span></header>
    {game.mode!=="standard"?<p>{GROUPED_SCORING_TEXT[game.mode]}</p>:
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
