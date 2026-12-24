import { useState } from "react";
import { actorName } from "../../../../packages/game-engine/src/index.ts";

/** 官方立牌全身图；head 只取头肩，用在小头像框里 */
export function Standee({ id, head = false, className = "" }: { id: string; head?: boolean; className?: string }) {
  const [failed, setFailed] = useState("");
  return (
    <span className={"dt-standee" + (head ? " is-head " : " ") + className}>
      <img src={`/assets/mobile/${failed === id ? "" : "standee/"}portrait_${id}.webp`} alt={actorName(id)} draggable={false} onError={() => setFailed(id)} />
    </span>
  );
}
