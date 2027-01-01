import { useEffect, type CSSProperties } from "react";
import { ROLES, type Role } from "../../../../packages/millions/src/data.ts";
import { CALL } from "../../../../packages/millions/src/pace.ts";
import type { View } from "../../../../packages/millions/src/engine.ts";
import { A, art, gang, scene } from "./Face.tsx";
import { COLOR } from "./colors.ts";
import { buzz, cue, type Cue } from "./sfx.ts";

const SOUND: Record<Role, Cue> = { driver: "engine", acrobat: "rope", brute: "punch", mentalist: "hypno", snitch: "siren", tech: "dial", brain: "plan", mastermind: "plan", crook: "fan" };
/** 每个身份的道具。都用现成的图和形状搭，换了美术不用改这里 */
function Prop({ role, v }: { role: Role; v: View }) {
  const c = v.call!, wads = (n: number) => Array.from({ length: n }, (_, i) => <img key={i} className="wad" style={{ "--i": i } as CSSProperties} src={A + "wad.webp"} alt=""/>);
  switch (role) {
    case "driver": return <><i className="road"/><img className="car" src={A + "target-car.webp"} alt=""/><i className="speed"/></>;
    case "acrobat": return <>{wads(3)}</>;
    case "brute": return <><svg className="burst" viewBox="-100 -100 200 200"><polygon points={Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, r = i % 2 ? 58 : 96; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; }).join(" ")}/></svg><img className="fist" src={art("brute")} alt=""/></>;
    case "mentalist": return <><svg className="spiral" viewBox="-100 -100 200 200"><path d={"M0 0" + Array.from({ length: 150 }, (_, i) => { const a = i * .25, r = i * .66; return `L${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; }).join("")}/></svg><span className="watch"><img src={A + "watch.webp"} alt=""/></span>{c.at !== undefined && <span className="victim"><img src={gang(v.slots[c.at].who, true)} alt=""/></span>}{c.at !== undefined && wads(2)}</>;
    case "tech": return <><svg className="dial" viewBox="-100 -100 200 200"><circle r="92"/><circle r="66"/>{Array.from({ length: 24 }, (_, i) => <path key={i} d="M0 -88V-72" transform={`rotate(${i * 15})`}/>)}<path d="M0 0V-58"/></svg></>;
    case "snitch": return <><i className="beam a"/><i className="beam b"/></>;
    case "brain": case "mastermind": return <><i className="grid"/><svg className="route" viewBox="0 0 300 200"><path d="M20 180 C60 90 120 170 150 100 S240 90 275 25"/></svg><img className="planner" src={art(role)} alt=""/><img className="goal" src={scene(v.target)} alt=""/></>;
    case "crook": return <span className="fan">{[0, 1, 2, 3, 4].map(i => <img key={i} style={{ "--i": i } as CSSProperties} src={i === 2 ? art("crook") : A + "back.webp"} alt=""/>)}</span>;
  }
}
/** 亮身份时的满屏演出：谁来了、他干了什么、撞了怎么倒霉 */
export function Show({ v, line, sub, names, step }: { v: View; line: string; sub?: string; names: string[]; step: number }) {
  const c = v.call!, kind = c.kind === "alone" ? "act" : c.kind, who = [...new Set((kind === "act" && c.named ? v.slots.flatMap((x, i) => c.slots.includes(i) ? [x.who] : []) : c.slots.map(i => v.slots[i].who)))].slice(0, 5), shot = c.named;
  useEffect(() => {
    if (kind === "act") { cue(SOUND[c.role], 250); cue("act", 900); if (c.role === "brute") buzz(40); }
    else { cue(kind === "clash" ? "clash" : "siren", 520); cue("fall", 1350); buzz([30, 400, 60]); }
  }, [step]);
  return <div className="bw-act" data-kind={kind} data-role={c.role} data-count={who.length} data-testid="bw-act" aria-hidden="true" style={{ "--c": COLOR[c.role], "--total": CALL[c.kind] + "ms" } as CSSProperties}>
    <i className="slab"/>{kind === "act" ? <div className="prop"><Prop role={c.role} v={v}/></div> : <i className="crash"/>}
    <div className="heroes">{who.map((p, i) => <span key={p} style={{ "--i": i, "--s": who.length < 2 ? 0 : i / (who.length - 1) * 2 - 1, "--n": who.length } as CSSProperties}><img src={gang(p, kind !== "act")} alt=""/></span>)}</div>
    {shot && <span className="aim"><img src={art(shot)} alt=""/><i/></span>}{kind === "named" && <i className="aimed"/>}
    <div className="words"><b>{kind !== "clash" && who.slice(0, 2).map(p => <span key={p} className="bw-nm">{names[p]}</span>)}<span>{kind === "clash" ? line : kind === "named" ? "被点名了" : shot ? `点掉${ROLES[shot].name}` : ROLES[c.role].name}</span></b>{sub && <small>{sub}</small>}</div>
    {kind !== "act" && <em className="out">{kind === "clash" ? "撞了" : "出局"}</em>}
    <i className="bar top"/><i className="bar bottom"/>
  </div>;
}
/** 落下来的钞票。sides 只走左右两边，让开中间的字 */
export const Rain = ({ n = 26, sides }: { n?: number; sides?: boolean }) => <div className="bw-rain" data-sides={sides || undefined} aria-hidden="true">{Array.from({ length: n }, (_, i) => <img key={i} src={A + "wad.webp"} alt="" style={{ [sides && i % 2 ? "right" : "left"]: sides ? `calc(${(i * 37 % 100) / 100} * var(--lane))` : (i * 37 % 100) + "%", "--d": `${(i * 53 % 100) / 40}s`, "--t": `${2.4 + (i * 29 % 100) / 60}s`, "--r": `${(i * 71 % 90) - 45}deg`, "--z": .5 + (i * 17 % 60) / 100 } as CSSProperties}/>)}</div>;
