import { memo } from "react";
import { CLOCK, worldOf, type Clock } from "../../../../packages/take-time/src/engine.ts";
import { Mark, Pic, useTurn } from "./bits.tsx";

const Face = memo(function Face({ clock }: { clock: Clock }) {
  return <><Pic n="dial" className="tt-dial-img"/><span className="tt-art"><Pic n={"art-" + clock.ch}/></span></>;
});
/** 合着的钟：表盘会转，指针、红针、沙影雀各走各的 */
export function Dial({ clock: id, rot, pointer, sweep, bird, birdDir, night, block, bad, good, dim }: { clock: string; rot: number; pointer: number; /** 揭晓时指针多走了几格 */ sweep: number; bird: number | null; birdDir: number; night: boolean | null; block: number | null; /** 揭晓时对了、错了的位置 */ bad: number[]; good: number[]; dim: boolean }) {
  const c = CLOCK[id], spin = useTurn(rot), hand = useTurn(pointer), fly = useTurn(bird ?? 0, birdDir), bar = useTurn(block ?? 0, 1);
  return <div className="tt-dial" data-dim={dim || undefined}><i className="tt-floor"/>
    <div className="tt-spin" style={{ transform: `rotate(${spin}deg)` }}><Face clock={c}/>
      {c.rules.map((rules, d) => { const at = worldOf(d, rot); return <span key={d} className="tt-sector" data-at={at} data-bad={bad.includes(at) || undefined} data-good={good.includes(at) || undefined} style={{ transform: `rotate(${d * 60}deg)` }}><span className="tt-glaze"/><span className="tt-print" data-plain={!rules.length || undefined} style={{ transform: `translate(-50%,-50%) rotate(${-d * 60 - spin}deg)` }}><em>{d + 1}</em>{rules.length > 0 && <span className="tt-marks">{rules.map((r, i) => <Mark key={i} r={r}/>)}</span>}</span></span>; })}
      {c.second !== undefined && <Pic n="second" className="tt-hand" style={{ transform: `rotate(${c.second * 60}deg)` }}/>}</div>
    {block !== null && <Pic n="bar" className="tt-bar" style={{ transform: `rotate(${bar}deg)` }}/>}
    <Pic n="hand" className="tt-hand main" style={{ transform: `rotate(${hand + sweep * 60}deg)` }}/>
    {bird !== null && <span className="tt-bird" style={{ transform: `rotate(${fly}deg)` }}><i/><Pic n="bird" key={bird + ":" + rot}/></span>}
    {night !== null && <span className="tt-hour" data-night={night || undefined}>{night ? "夜" : "昼"}</span>}
  </div>;
}
