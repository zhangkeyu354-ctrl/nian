/** 揭晓：先白队后黑队，密码一位一位翻过来，再盖章、亮灯。时长在 packages/decrypto/src/show.ts。 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Team } from "../../../../packages/decrypto/src/index.ts";
import { revealSteps, type RevealKey } from "../../../../packages/decrypto/src/show.ts";
import { Agent } from "./Art.tsx";
import { Fit, NO_CLUE, TC, calm, other, type View } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";

export type Reveal = ReturnType<typeof useReveal>;
export function useReveal(v: View) {
  const on = v.phase === "RESULT", boot = useRef(on ? v.round : 0), [step, setStep] = useState({ round: on ? v.round : 0, n: on ? 99 : 0 });
  const plan = useMemo(() => revealSteps(!!v.teams[0].log.at(-1)?.intercept), [v.round, on]), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useLayoutEffect(() => {
    if (!on || boot.current === v.round) return;
    boot.current = v.round;
    if (calm()) { setStep({ round: v.round, n: 99 }); return; }
    setStep({ round: v.round, n: 0 });
    plan.forEach((s, i) => timers.current.push(setTimeout(() => {
      setStep({ round: v.round, n: i + 1 });
      const r = v.teams[s.team].log.at(-1)!, mine = s.team === v.myTeam;
      if (s.key === "decode") { cue(r.decodeOk ? "ok" : "miss"); if (!r.decodeOk && mine) buzz([60, 40, 60]); }
      else if (s.key === "intercept") { cue(r.interceptOk ? "steal" : "safe"); if (r.interceptOk) buzz(mine ? [80, 40, 80] : [30, 40, 30]); }
      else cue("flap");
    }, s.at)));
    timers.current.push(setTimeout(() => setStep({ round: v.round, n: 99 }), plan[plan.length - 1].at + 700));
  }, [on, v.round]);
  useEffect(() => { if (!on) clear(); }, [on]);
  useEffect(() => clear, []);
  const n = step.round === v.round ? step.n : 0; // 刚进来的第一帧还没开始演，先盖着
  const passed = (team: Team, key: RevealKey) => !on || plan.slice(0, n).some((s) => s.team === team && s.key === key);
  return {
    over: n >= 99, passed,
    active: plan[Math.min(n, plan.length - 1)].team,
    skip: () => { clear(); setStep({ round: v.round, n: 99 }); },
    /** 还没演到的那盏灯先不亮 */
    score: (k: Team) => {
      const T = v.teams[k], r = T.log.at(-1), opp = v.teams[other(k)].log.at(-1);
      return { misses: T.misses - (on && r && !r.decodeOk && !passed(k, "decode") ? 1 : 0), intercepts: T.intercepts - (on && opp?.interceptOk && !passed(other(k), "intercept") ? 1 : 0) };
    },
  };
}

export function Verdicts({ v, reveal, side, only }: { v: View; reveal: Reveal; side: boolean; only: Team | null }) {
  return <div className={"dc-verdicts" + (only !== null ? " one" : side ? " side" : "")}>{([0, 1] as Team[]).filter((k) => only === null || only === k).map((k) => <Verdict key={k} v={v} k={k} reveal={reveal} />)}</div>;
}
function Verdict({ v, k, reveal }: { v: View; k: Team; reveal: Reveal }) {
  const r = v.teams[k].log.at(-1)!, mine = k === v.myTeam, us = mine ? "我队" : "对手", them = mine ? "对手" : "我队";
  const dec = reveal.passed(k, "decode"), int = reveal.passed(k, "intercept"), idle = !reveal.over && reveal.active !== k;
  const row = (label: string, g: number[] | null, shown: boolean, stamp: string, tone: string) => (
    <>
      <span className="lab">{label}</span>
      {[0, 1, 2].map((i) => {
        const d = g?.[i] ?? 0, open = reveal.passed(k, `d${i}` as RevealKey);
        return <span key={i} className={"try dc-digits" + (open && d ? (d === r.code[i] ? " hit" : " off") : "")}>{d || "–"}</span>;
      })}
      <span className="seal">{shown && <b className={tone}>{stamp}</b>}</span>
    </>
  );
  return (
    <section className={`dc-verdict ${TC[k]}${idle ? " idle" : ""}${reveal.over ? " over" : ""}`} data-team={k}>
      <h3><Agent i={r.encryptor} team={k} /><span>{us}的密码，{v.players[r.encryptor]?.name}写的</span></h3>
      <div className={"grid" + (r.intercept ? "" : " three")}>
        <span className="lab">线索</span>
        {r.clues.map((c, i) => <span key={i} className={"clip" + (c.trim() ? "" : " blank")}><Fit text={c.trim() || NO_CLUE} max={innerWidth >= 760 && innerHeight >= 700 ? 28 : 18} min={9} /></span>)}
        <span className="seal" />
        <span className="lab">密码</span>
        {r.code.map((d, i) => { const open = reveal.passed(k, `d${i}` as RevealKey); return <span key={i} className={"flap" + (open ? " open" : "")} style={{ "--i": i } as CSSProperties}>{open ? <><b className="dc-digits">{d}</b>{mine && <small>{v.myWords[d - 1]}</small>}</> : <b className="dc-digits">·</b>}</span>; })}
        <span className="seal" />
        {row(us + "解码", r.decodeTimeout ? null : r.decode, dec, r.decodeOk ? "解对了" : "失误", r.decodeOk ? "good" : "bad")}
        {r.intercept && row(them + "截获", r.interceptTimeout ? null : r.intercept, int, r.interceptOk ? "截获" : "没截到", !r.interceptOk ? "mild" : mine ? "bad" : "good")}
      </div>
    </section>
  );
}
