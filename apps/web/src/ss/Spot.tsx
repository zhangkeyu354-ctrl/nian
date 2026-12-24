/** 聚光演出：收贿赂、开箱、抓人。全桌一起看，时长在 packages/soda-smugglers/src/show.ts。 */
import { useEffect, useRef, useState } from "react";
import { ARREST, BRIBE, INSPECT, type Beat } from "../../../../packages/soda-smugglers/src/show.ts";
import { Counter } from "./Critter.tsx";
import { A, Case } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { flyCaps, type View } from "./stage.ts";
import { limitOf } from "./ui-model.ts";

export function Spot({ beat, v }: { beat: Beat; v: View }) {
  const root = useRef<HTMLDivElement>(null), last = beat.actions.at(-1)!, first = beat.actions[0], t = last.target ?? last.seat, p = v.players[t];
  const inspect = beat.kind === "inspect", arrest = beat.kind === "arrest", bottles = last.bottles ?? [], sum = bottles.reduce((a, b) => a + b, 0), smuggled = sum > limitOf(v.event);
  // open：打开了几只箱子；done：宣布结果
  const [open, setOpen] = useState(0), [done, setDone] = useState(false);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [], at = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
    const q = (x: string) => root.current?.querySelector(x) ?? null, boss = document.querySelector(".ss-booth-caps");
    if (inspect) {
      cue("scan");
      at(INSPECT.open, () => { setOpen(1); setDone(true); cue("open"); cue("pop", bottles[0]); buzz(16); });
    } else {
      const c = arrest ? ARREST : BRIBE;
      if (arrest) cue("whistle"); else { flyCaps(q(".ss-spot-hero"), boss, first.amount ?? 0, 120); at(650, () => cue("coin", first.amount)); }
      bottles.forEach((n, i) => at(c.open + i * c.each, () => { setOpen(i + 1); cue("open"); cue("pop", n); buzz(12); }));
      at(c.open + (bottles.length - 1) * c.each + c.verdict, () => {
        setDone(true);
        cue(last.type === "CONFISCATE" ? "caught" : last.type === "WRONGFUL" ? "wrong" : "clear");
        buzz(arrest ? [40, 40, 60] : 20);
        const cases = q(".ss-spot-cases"), hero = q(".ss-spot-hero");
        if (last.type === "CONFISCATE") flyCaps(cases, boss, last.amount ?? 0, 350);
        else { flyCaps(cases, hero, last.amount ?? 0, 350); if (last.penalty) flyCaps(boss, hero, last.penalty, 550); }
        at(900, () => cue("coin", last.amount));
      });
    }
    return () => timers.forEach(clearTimeout);
  }, []);
  const kinds = p.luggage.length, at = last.index ?? 0;
  const title = inspect ? (last.type === "DOG_REVEAL" ? "犬长闻一闻" : "打开看看") : arrest ? "站住！开箱检查" : `收下 ${first.amount ?? 0} 瓶盖，放行`;
  const stamp = !done || inspect ? null : last.type === "CONFISCATE" ? "人赃并获" : last.type === "WRONGFUL" ? "抓错人了" : smuggled ? "溜走了" : "放行";
  const verdict = !done ? "" : inspect ? (bottles[0] ? `这箱有 ${bottles[0]} 瓶` : "这箱是空的")
    : last.type === "CONFISCATE" ? `共 ${sum} 瓶走私，警长 +${last.amount ?? 0}`
    : last.type === "WRONGFUL" ? `只有 ${sum} 瓶。${p.name} +${(last.amount ?? 0) + (last.penalty ?? 0)}${last.penalty ? `，警长赔 ${last.penalty}` : "，警长不用赔"}`
    : `带走 ${sum} 瓶，${p.name} +${last.amount ?? 0}`;
  return <div ref={root} className={`ss-spot is-${beat.kind} ${done ? `is-done is-${last.type.toLowerCase()}` : ""}`} data-testid="ss-reveal" role="status">
    <h2>{title}</h2>
    <div className="ss-spot-hero"><Counter seat={t} mood={!done ? "sweat" : last.type === "CONFISCATE" ? "caught" : inspect ? (bottles[0] ? "sweat" : "smug") : "smug"}><b className="ss-name">{p.name}</b></Counter></div>
    <div className={`ss-spot-cases n${inspect ? kinds : bottles.length}`}>
      {inspect ? p.luggage.map((_, j) => <span key={j} className={j === at ? "is-hit" : "is-rest"}><Case open={j === at && open > 0} bottles={bottles[0]} />{j === at && !open && <img className="ss-lens" src={`${A}action-inspect.webp`} alt="" />}</span>)
        : bottles.map((n, j) => <span key={j}><Case open={open > j} bottles={n} />{open > j && <i className="ss-count">{n} 瓶</i>}</span>)}
    </div>
    {stamp && <strong className="ss-stamp" data-testid="ss-reveal-title">{stamp}</strong>}
    <p className="ss-verdict">{verdict || " "}</p>
  </div>;
}
