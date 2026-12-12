export type Mood = "idle" | "think" | "smug" | "shock" | "dead" | "win";
export const PATRONS = [
  { id: "cat", name: "猫" }, { id: "panda", name: "熊猫" }, { id: "monkey", name: "猴子" }, { id: "tiger", name: "老虎" },
  { id: "lion", name: "狮子" }, { id: "rooster", name: "公鸡" }, { id: "sheep", name: "羊" }, { id: "bear", name: "熊" },
] as const;


export function Patron({ who, mood = "idle", size = 72 }: { who: number; mood?: Mood; size?: number }) {
  const k = who % PATRONS.length;
  return <span role="img" aria-label={PATRONS[k].name} className={"lt-patron m-"+mood}
    style={{width:"var(--lt-bust, "+size+"px)"}}>
    <span className="lt-skull" style={{backgroundPosition:(k%4)*100/3+"% "+Math.floor(k/4)*100+"%",animationDelay:(-k*.31)+"s"}}/>
  </span>;
}
