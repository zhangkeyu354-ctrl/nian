import { HABITATS, type Score } from "../../../../packages/shared/src/ca/types.ts";
import { corridorCredit, parts } from "./ca-score-story.ts";

/** Group the authoritative result, without looking at the board or recomputing points. */
export function settlementLedger(score: Score, withLandmarks: boolean) {
  const p = parts(score);
  const cells = [
    { key: "wildlife", label: "动物", value: p.wildlife },
    { key: "habitat", label: "栖息地", value: p.corridors + p.majorities },
    { key: "nature", label: "自然标记", value: p.nature },
  ];
  if (withLandmarks || score.landmarks !== undefined || score.corridorBonuses !== undefined) {
    cells.push({ key: "landmarks", label: "地标直得", value: p.landmarks });
  }
  const difference = score.total - cells.reduce((sum, cell) => sum + cell.value, 0);
  return {
    cells,
    // A legacy/malformed result can have an unitemized remainder: never pretend it came from a scenario.
    difference,
    physical: HABITATS.reduce((sum, land) => sum + score.corridors[land], 0),
    majority: p.majorities,
    virtual: corridorCredit(score),
  };
}
