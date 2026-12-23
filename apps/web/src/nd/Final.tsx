/** 结算：灯泡、评价、称号、五轮成绩 */
import { useEffect, useState } from "react";
import { calm, Face, hue, Vial } from "./parts.tsx";
import { Bulbs } from "./Scene.tsx";
import { buzz, cue } from "./sfx.ts";
import type { View } from "./Table.tsx";
import { entertainmentTitles, recapRounds } from "./ui-model.ts";

const LEVEL = { champions: ["一盏没灭", "五轮零失误，你们是同一个脑子"], professionals: ["灯火通明", "灭过几盏，大局很稳"], honorable: ["勉强没黑", "摸着黑也走到了终点"], flop: ["实验室停电了", "脑洞太大，量表没跟上"] } as const;
export function Final({ v, me }: { v: View; me: number }) {
  const ok = !!v.result?.success, [title, line] = LEVEL[v.result?.level ?? "flop"], [on, setOn] = useState(calm() ? 99 : 0);
  // 灯一盏一盏亮起来
  useEffect(() => {
    if (calm()) return;
    const t = Array.from({ length: ok ? v.unicorns : 0 }, (_, i) => setTimeout(() => { setOn(i + 1); cue("fill", Math.min(10, i + 3)); }, 500 + i * 170));
    t.push(setTimeout(() => { setOn(99); cue(ok ? "win" : "lose"); buzz(ok ? [30, 50, 30, 50, 60] : 60); }, 500 + (ok ? v.unicorns : 0) * 170 + 120));
    return () => t.forEach(clearTimeout);
  }, []);
  const rounds = recapRounds(v.history).filter((r) => r.reveals.length);
  return (
    <div className={"nd-final" + (ok ? " win" : " lose") + (on === 99 ? " on" : "")}>
      {ok && on === 99 && !calm() && <div className="nd-fizz" aria-hidden="true">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ ...hue((i % 10) + 1), left: `${(i * 29 + 3) % 98}%`, "--s": `${10 + ((i * 7) % 18)}px`, animationDelay: `${(i % 12) * 0.16}s`, animationDuration: `${2.4 + (i % 5) * 0.4}s` } as React.CSSProperties} />)}</div>}
      <Bulbs big lit={Math.min(on, v.unicorns)} total={v.tokenTotal} />
      <h1>{title}</h1>
      <p className="nd-final-line">{line}。{ok ? `五轮闯完，还亮着 ${v.unicorns} 盏灯。` : `停在第 ${v.round} 轮。`}</p>
      <div className="nd-marks">{[1, 2, 3, 4, 5].map((n) => { const r = rounds.find((x) => x.round === n); return <div key={n} className={!r ? "none" : r.mistakes ? "bad" : "good"}><small>第 {n} 轮</small><Vial n={r ? Math.max(1, 10 - r.mistakes * 3) : 0} /><b>{!r ? "没打到" : r.mistakes ? `错 ${r.mistakes} 次` : "全对"}</b></div>; })}</div>
      <ul className="nd-titles">{entertainmentTitles(v.history).map((t) => <li key={t.title} className={t.seat === me ? "me" : ""}><Face i={t.seat} name={v.players[t.seat].name} /><span><b>{t.title}</b><small>{v.players[t.seat].name}，{t.detail}</small></span></li>)}</ul>
    </div>
  );
}
