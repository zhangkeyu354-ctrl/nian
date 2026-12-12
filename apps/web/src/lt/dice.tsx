import { tableSound } from "./table-audio.ts";
import { useState } from "react";

const dots = [[], [4], [0,8], [0,4,8], [0,2,6,8], [0,2,4,6,8], [0,2,3,5,6,8]];

export function Die({ face }: { face:number }) {
  return <span className="lt-cube" data-face={face} role="img" aria-label={face+"点"}>
    {dots[face].map(pos=><i key={pos} style={{gridRow:1+Math.floor(pos/3),gridColumn:pos%3+1}}/>)}
  </span>;
}

export function DiceTray({ dice, sound }: { dice:number[]; sound:boolean }) {
  const [focus,setFocus] = useState(0);
  return <div className="lt-tray">
    <div className="lt-tray-label" aria-live="polite">
      {focus ? "你有 "+dice.filter(d=>d===focus).length+" 个 "+focus+" 点" : "你的暗骰 · 轻点看同点"}
    </div>
    <div className="lt-dice-line">
      {dice.map((n,k)=><button key={k} className="lt-loose" type="button"
        aria-label={"第"+(k+1)+"颗，"+n+"点"} aria-pressed={focus===n}
        style={{animationDelay:k*48+"ms"}}
        onClick={()=>{setFocus(focus===n?0:n); if(sound) tableSound("tap");}}>
        <Die face={n}/>
      </button>)}
    </div>
  </div>;
}
