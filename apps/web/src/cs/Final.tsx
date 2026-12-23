/** 结案：盖章、亮出真相、一个个翻开身份，然后是指认经过和逐轮线索。 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Fx } from "../dd/fx.ts";
import RoleEmblem from "./RoleEmblem.tsx";
import { Card, Face, calm } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { ROLE, TILE, isEvil, isWrong, type Snapshot, type View } from "./types.ts";
import { optionOf } from "./Board.tsx";

export function Final({ s, v, live, children }: { s: Snapshot; v: View; live: boolean; children: ReactNode }) {
  const name = (i: number) => s.players[i]?.name ?? "", good = v.winner === "good", roles = v.roles ?? [], mine = isEvil(v.myRole) !== good;
  const solved = v.log.find((e) => e.guess && !isWrong(e)), guesses = v.log.filter((e) => e.guess);
  const [step, setStep] = useState(live && !calm() ? 0 : 99), canvas = useRef<HTMLCanvasElement>(null), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // 坏人放最后翻，凶手压轴
  const order = roles.map((_, i) => i).sort((a, b) => rank(roles[a]) - rank(roles[b]) || a - b);
  const gap = Math.min(330, 2600 / Math.max(1, roles.length));
  useEffect(() => {
    if (step === 99) return;
    const fx = canvas.current && new Fx(canvas.current), at = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
    at(250, () => { setStep(1); cue("stamp"); buzz(40); }); at(1100, () => { setStep(2); cue("reveal", 0); });
    order.forEach((_, i) => at(1900 + i * gap, () => { setStep(3 + i); cue("reveal", i + 1); }));
    at(2100 + order.length * gap, () => {
      setStep(99); cue(good ? "win" : "evil"); if (mine) buzz([30, 50, 30, 50, 60]);
      const c = canvas.current; if (!fx || !c) return; const w = c.clientWidth, h = c.clientHeight;
      if (good) for (const x of [0.2, 0.5, 0.8]) fx.burst("paper", w * x, h * 0.25, { count: 34, colors: ["#ffd977", "#fff1cf", "#c8402f", "#5b9bd0", "#55a878"], speed: 520, size: 9, life: 2600 });
      else fx.burst("dust", w / 2, h * 0.3, { count: 50, colors: ["#5a1712", "#8b2a20", "#2a0f0d"], speed: 320, size: 16, life: 2200, width: w * 0.7 });
    });
    return () => { timers.current.forEach(clearTimeout); timers.current = []; fx?.stop(); };
  }, []);
  const why = good ? (roles.includes("witness") && solved ? `${name(solved.seat!)} 找到了真相，凶手也没认出目击者` : solved ? `${name(solved.seat!)} 找到了真相` : "")
    : solved ? "真相被找到了，但凶手认出了目击者" : v.resultReason === "all_good_badges" ? "好人的徽章都用完了，没人指对" : v.resultReason === "countdown" ? "倒数计时走完，没人指对" : "三轮都结束了，没人指对";
  const skip = () => { if (step < 99) { timers.current.forEach(clearTimeout); timers.current = []; setStep(99); } };
  return <section className={`cs-final ${good ? "good" : "evil"}${step < 99 ? " playing" : ""}`} onClick={skip}>
    <canvas ref={canvas} aria-hidden="true" />
    <div className="cs-final-in">
      <header className={step >= 1 ? "in" : ""}><div><h2>{good ? "案件侦破" : "凶手逍遥法外"}</h2><p>{why}</p><p className={mine ? "mine" : "mine lost"}>{mine ? "你赢了" : "你输了"}</p></div><strong className="cs-stamp" aria-hidden="true">{good ? "已侦破" : "未侦破"}</strong></header>
      {v.answer && <div className={"cs-truth" + (step >= 2 ? " in" : "")}><Card name={v.answer.means} kind="means" /><Card name={v.answer.clue} kind="clue" /><p><small>真相</small>{name(v.answer.owner)} 用<b>{v.answer.means}</b>作案，现场留下了<b>{v.answer.clue}</b></p></div>}
      <ul className="cs-roles">{order.map((seat, i) => <li key={seat} className={(isEvil(roles[seat]) ? "evil" : "good") + (step >= 3 + i ? " in" : "")} style={{ "--role-art": `url(/assets/crime-scene/roles/role-${roles[seat]}.webp)` } as CSSProperties}><RoleEmblem role={roles[seat]} /><span><b>{name(seat)}{seat === s.mySeat ? "（你）" : ""}</b><small>{ROLE[roles[seat]]}</small></span></li>)}</ul>
      <div className={"cs-final-more" + (step >= 99 ? " in" : "")}>
        {children}
        {guesses.length > 0 && <><h3>指认经过</h3><ol className="cs-guesses">{guesses.map((e) => <li key={e.at} className={isWrong(e) ? "" : "right"}><Face seat={e.seat ?? 0} name={name(e.seat ?? -1)} /><span><b>{name(e.seat ?? -1)}</b> 指认 <b>{name(e.guess!.owner)}</b><small>{e.guess!.means} + {e.guess!.clue}</small></span><i>{isWrong(e) ? "错" : "对"}</i></li>)}</ol></>}
        {!!v.records?.length && <><h3>逐轮线索</h3><div className="cs-records">{v.records.map((r) => <section key={r.round}><h4>第 {r.round} 轮</h4><ul>{r.tiles.map((id) => <li key={id}><span>{TILE.get(id)?.title}</span><b>{optionOf(id, r.markers[id]) ?? "没标"}</b></li>)}</ul></section>)}</div></>}
      </div>
    </div>
  </section>;
}
const rank = (r?: string) => ["forensic", "investigator", "witness", "accomplice", "killer"].indexOf(r ?? "");
