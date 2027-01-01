import { useEffect, useRef, useState } from "react";
import { end, fog, penguins, sc, type Ev, type State } from "../../../../packages/sky-team/src/engine.ts";
import { Img, land, stageOf } from "./art.tsx";
const L = "机长", R = "副机长";
/** 窗外：景色跟着航线往前换，机身歪了地平线就歪 */
export function Window({ s, e, over, children }: { s: State; e: Ev | null; over?: boolean; children?: React.ReactNode }) {
  const air = sc(s).air, want = stageOf(s.cfg.id, s.pos, over), [shown, setShown] = useState({ now: want, old: -1 }), prev = useRef(want), P = penguins(sc(s));
  useEffect(() => { if (prev.current === want) return; const old = prev.current; prev.current = want; setShown({ now: want, old }); const t = setTimeout(() => setShown(x => ({ ...x, old: -1 })), 1300); return () => clearTimeout(t); }, [want]);
  useEffect(() => { for (let i = want; i < 7; i++) { const m = new Image(); m.src = land(air, i); } const m = new Image(); m.src = land(air, 7); }, [air]);
  const near = s.planes[s.pos] ?? 0, next = s.planes[s.pos + 1] ?? 0;
  // 用无线电请走的那架侧身爬升飞开
  const was = useRef({ pos: s.pos, near, next }), [bye, setBye] = useState<{ k: string; n: number } | null>(null);
  useEffect(() => { const o = was.current; was.current = { pos: s.pos, near, next }; if (o.pos !== s.pos || P) return; if (near < o.near) setBye({ k: "n" + Math.min(2, near), n: s.seq + near }); else if (next < o.next) setBye({ k: "f" + Math.min(2, next), n: s.seq + next }); }, [s.pos, near, next]);
  useEffect(() => { if (!bye) return; const t = setTimeout(() => setBye(null), 1500); return () => clearTimeout(t); }, [bye]);
  return <div className="sky-out" data-e={e?.t}><div className="sky-tilt" style={{ transform: `rotate(${-s.axis * 5}deg)` }}><div className="sky-drift">{shown.old >= 0 && <img key={"o" + shown.old} src={land(air, shown.old)} alt="" data-old draggable={false}/>}<img key={shown.now} src={land(air, shown.now)} alt={`窗外是${sc(s).zh}`} data-new={shown.old >= 0 || undefined} draggable={false}/></div>
    {!P && !over && <div className="sky-others" aria-hidden="true">{Array.from({ length: Math.min(3, near) }, (_, i) => <Img key={"n" + i} s="jet" className={"sky-jet sky-jet-n" + i}/>)}{Array.from({ length: Math.min(3, next) }, (_, i) => <Img key={"f" + i} s="jet" className={"sky-jet sky-jet-f" + i}/>)}{bye && <Img key={"b" + bye.k + bye.n} s="jet" className={"sky-jet sky-bye sky-jet-" + bye.k}/>}</div>}</div>
    {fog(s) && !over && <div className="sky-fog"/>}{children}</div>;
}
/** 航线：最左边是现在的位置，最右边是机场 */
export function Track({ s, e, lit, tell }: { s: State; e: Ev | null; lit: number | null; tell: (t: string) => void }) {
  const S = sc(s), n = end(s), P = penguins(S), kind = P ? "企鹅" : "飞机";
  const words = (i: number) => { const [, dice = 0, tilt, alarm, mute] = S.track[i], l = [i === s.pos ? "现在在这一格" : i < s.pos ? "已经飞过" : i === n ? `机场，离这里还有 ${i - s.pos} 格` : `前面第 ${i - s.pos} 格`, s.planes[i] ? `有 ${s.planes[i]} 架${kind}，前进以前要用无线电请走` : `没有${kind}`]; if (dice) l.push(`每轮停在这里开始，要掷 ${dice} 颗交通骰，会多出飞机`); if (tilt) l.push(`离开这一格时，轴线要是${tilt.map(t => t === 0 ? "放平" : `偏${t < 0 ? L : R} ${Math.abs(t)} 格`).join("或")}`); if (alarm) l.push(`到这里会响 ${alarm} 个警报`); if (mute) l.push("在这里结束一轮，下一轮不能商量"); return l.join("。"); };
  return <ol className="sky-track" style={{ "--n": n + 1 } as React.CSSProperties}>{S.track.map(([, dice = 0, tilt, alarm, mute], i) => <li key={i}><button type="button" data-testid={"sky-cell-" + i} data-now={i === s.pos || undefined} data-past={i < s.pos || undefined} data-lit={lit === i || undefined} data-hit={e?.t === "traffic" && e.b && s.pos + e.v! - 1 === i || undefined} aria-label={words(i)} onClick={() => tell(words(i))}>
    <small>{i < s.pos ? "" : i === n ? "机场" : i - s.pos + 1}</small><span className="sky-craft" data-n={s.planes[i]}>{Array.from({ length: s.planes[i] }, (_, j) => <Img key={j} s={P ? "penguin" : "plane"}/>)}{!s.planes[i] && i === s.pos && <i className="sky-here"/>}</span>
    <span className="sky-tags">{dice > 0 && <i data-k="dice">{dice}</i>}{tilt && <i data-k="tilt" data-ok={i !== s.pos || tilt.includes(s.axis) || undefined}>{[-2, -1, 0, 1, 2].map(t => <u key={t} data-on={tilt.includes(t) || undefined}/>)}</i>}{!!alarm && <i data-k="alarm">{alarm > 1 ? alarm : ""}!</i>}{!!mute && <i data-k="mute"/>}</span></button></li>)}</ol>;
}
