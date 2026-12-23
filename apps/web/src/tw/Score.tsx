/** 每轮结算和终局。大家怎么配的直接摆出来，点一对能看到谁也这么配。 */
import { useEffect, useMemo, useState } from "react";
import { RollingNumber } from "../feel/index.ts";
import type { Fx } from "../dd/fx.ts";
import type { TWSnapshot } from "../../../../packages/shared/src/tw-protocol.ts";
import { ROUNDS, pairKey } from "../../../../packages/twins/src/index.ts";
import { Duo, Face, Pic, YARN, art, css, type Answer, type Room, type View } from "./parts.tsx";
import { Countdown } from "./Table.tsx";
import { buzz, cue } from "./sfx.ts";

const appleKey = (a: number) => "apple" + a;
/** 这一轮每一对有几个人这么配 */
function tally(answers: Answer[]) {
  const m = new Map<string, number>(), add = (k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const a of answers) { new Set(a.pairs.map(([x, y]) => pairKey(x, y))).forEach(add); if (a.apple !== null) add(appleKey(a.apple)); }
  return m;
}
const ranked = (totals: number[]) => totals.map((_, i) => i).sort((a, b) => totals[b] - totals[a] || a - b);
const rankOf = (totals: number[], i: number) => 1 + totals.filter((x) => x > totals[i]).length;

/** 每人一行：名次、分数、五对和烂苹果 */
function Answers({ v, me, names, answers, slots, gains, totals }: { v: View; me: number; names: string[]; answers: Answer[]; slots: string[]; gains: number[]; totals?: number[] }) {
  const count = useMemo(() => tally(answers), [answers]), [focus, setFocus] = useState<string | null>(null);
  const one = (k: string, ids: string[], apple: boolean) => {
    const n = count.get(k) ?? 0, pts = n > 1 ? n * (apple ? 2 : 1) : 0;
    return (
      <button key={k} type="button" className={"tw-ans" + (apple ? " apple" : "") + (pts ? " hit" : "") + (focus === k ? " focus" : "")} aria-label={apple ? "烂苹果" : "一对"} onClick={() => { cue("page"); setFocus(focus === k ? null : k); }}>
        <Duo ids={ids} />{apple && <img src={art("apple")} alt="" />}<b>{pts ? "+" + pts : "0"}</b>
      </button>
    );
  };
  return (
    <ul className={"tw-answers" + (focus ? " focusing" : "")}>
      {ranked(totals ?? gains).map((i, k) => {
        const a = answers[i];
        return (
          <li key={i} className={i === me ? "me" : ""} style={css({ "--k": k })}>
            <div className="tw-ans-head">
              {totals && <span className="tw-rank">{rankOf(totals, i)}</span>}<Face i={i} name={v.players[i].name} small /><span className="tw-ans-name">{names[i]}</span>
              <em>+{gains[i]}</em>{totals && <b><RollingNumber value={totals[i]} /></b>}
            </div>
            <div className="tw-ans-row">
              {a.pairs.map(([x, y]) => one(pairKey(x, y), [slots[x], slots[y]], false))}
              {a.apple !== null && one(appleKey(a.apple), [slots[a.apple]], true)}
              {!a.pairs.length && <small>这轮没来得及系</small>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function RoundEnd({ room, v, me, s, names }: { room: Room; v: View; me: number; s: TWSnapshot; names: string[] }) {
  const ready = v.nextReady.includes(me), r = v.round - 1, rest = names.filter((_, i) => !v.nextReady.includes(i));
  const last = v.round >= ROUNDS;
  return (
    <section className="tw-stage tw-roundend">
      <div className="tw-main">
        <p className="tw-hint">点任意一对，看谁也这么系</p>
        <div className="tw-scroll">{v.allAnswers && <Answers v={v} me={me} names={names} answers={v.allAnswers} slots={v.history[r]} gains={v.scores[r]} totals={v.totals} />}</div>
      </div>
      <div className="tw-dock">
        <button className={ready ? "tw-secondary" : "tw-primary ready"} disabled={ready || room.pending} onClick={() => room.act({ type: "NEXT_ROUND" })}>{ready ? `等 ${rest.length > 2 ? rest.length + " 人" : rest.join("、")}看完` : last ? "看完了，去颁奖" : "看完了，下一轮"}</button>
        <Countdown deadline={s.deadline} offset={room.offset.current} total={60} />
      </div>
    </section>
  );
}

export function Final({ room, v, me, host, names, live, fx }: { room: Room; v: View; me: number; host: boolean; names: string[]; live: boolean; fx: React.RefObject<Fx | null> }) {
  const order = ranked(v.totals), best = v.totals[order[0]], winners = order.filter((i) => v.totals[i] === best), won = winners.includes(me);
  const [tab, setTab] = useState(ROUNDS - 1);
  useEffect(() => {
    if (!live) return;
    const ts = [450, 900, 1350].map((ms, i) => setTimeout(() => cue("podium", i), ms));
    ts.push(setTimeout(() => {
      cue("win"); if (won) buzz([30, 50, 30, 50, 60]);
      const c = document.querySelector(".tw-fx");
      if (c && fx.current) for (const x of [0.15, 0.5, 0.85]) fx.current.burst("paper", c.clientWidth * x, c.clientHeight * 0.28, { count: 36, colors: YARN, speed: 500, size: 10, life: 2600 });
    }, 1850));
    return () => ts.forEach(clearTimeout);
  }, []);
  // 只是好玩，不算分：最有默契的两个人、最多人想到的一对、一个人的脑洞最多
  const fun = useMemo(() => {
    const all = v.finalAnswers ?? [], n = v.players.length;
    let duo = { a: 0, b: 0, n: 0 }, hot = { ids: [] as string[], n: 1 };
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const c = all.reduce((t, r) => { const k = new Set(r[a].pairs.map(([x, y]) => pairKey(x, y))); return t + r[b].pairs.filter(([x, y]) => k.has(pairKey(x, y))).length + (r[a].apple !== null && r[a].apple === r[b].apple ? 1 : 0); }, 0);
      if (c > duo.n) duo = { a, b, n: c };
    }
    const solo = Array<number>(n).fill(0);
    all.forEach((r, q) => {
      const m = tally(r);
      m.forEach((c, k) => { if (c > hot.n && !k.startsWith("apple")) hot = { ids: k.split(":").map((x) => v.history[q][Number(x)]), n: c }; });
      r.forEach((x, i) => x.pairs.forEach(([a, b]) => { if (m.get(pairKey(a, b)) === 1) solo[i]++; }));
    });
    const wild = Math.max(...solo), who = solo.flatMap((x, i) => (x === wild ? [i] : []));
    return { duo, hot, wild: wild > 0 && who.length <= Math.max(1, n >> 1) ? { who, n: wild } : null };
  }, [v.finalAnswers]);
  const podium = [order[1], order[0], order[2]];
  return (
    <section className={"tw-stage tw-final" + (live ? " live" : "")}>
      <div className="tw-main tw-scroll">
        <div className="tw-final-cols">
          <div>
            <div className="tw-crown"><p>{won ? "你最懂大家的心思" : "最懂大家心思的是"}</p><h2>{winners.map((i) => v.players[i].name).join("、")}</h2></div>
            <div className="tw-podium">
              {podium.map((i) => <div key={i} className={"tw-pod r" + rankOf(v.totals, i)}><Face i={i} name={v.players[i].name} /><b>{names[i]}</b><div><span>{v.totals[i]} 分</span></div></div>)}
            </div>
          </div>
          <div className="tw-fun">
            {fun.duo.n > 0 && <div className="tw-card tw-buddy"><img src={art("mittens")} alt="" /><div><small>默契搭档</small><b>{names[fun.duo.a]} 和 {names[fun.duo.b]}</b><span>整局想到一起 {fun.duo.n} 次</span></div></div>}
            <div className="tw-fun-two">
              {fun.hot.ids.length > 0 && <div className="tw-card"><small>最多人想到的一对</small><Duo ids={fun.hot.ids} color="#e7a92f" className="big" /><span>{fun.hot.n} 人都这么系</span></div>}
              {fun.wild && <div className="tw-card"><small>脑洞最大</small><span className="tw-faces">{fun.wild.who.map((i) => <Face key={i} i={i} name={v.players[i].name} />)}</span><b>{fun.wild.who.map((i) => names[i]).join("、")}</b><span>{fun.wild.n} 对没人跟得上</span></div>}
            </div>
          </div>
        </div>
        <div className="tw-card tw-tablecard">
          <table>
            <thead><tr><th>玩家</th>{v.scores.map((_, r) => <th key={r}>第 {r + 1} 轮</th>)}<th>总分</th></tr></thead>
            <tbody>{order.map((i) => <tr key={i} className={i === me ? "me" : ""}><td><span className="tw-rank">{rankOf(v.totals, i)}</span><Face i={i} name={v.players[i].name} small /><span>{names[i]}</span></td>{v.scores.map((r, k) => <td key={k}>{r[i]}</td>)}<td><b>{v.totals[i]}</b></td></tr>)}</tbody>
          </table>
        </div>
        {v.finalAnswers && <>
          <div className="tw-tabs" role="tablist" aria-label="回看每一轮">{v.scores.map((_, r) => <button key={r} type="button" role="tab" aria-selected={tab === r} className={tab === r ? "on" : ""} onClick={() => { cue("page"); setTab(r); }}>第 {r + 1} 轮</button>)}</div>
          <div className="tw-strip">{v.history[tab].map((id) => <Pic key={id} id={id} />)}</div>
          <Answers key={tab} v={v} me={me} names={names} answers={v.finalAnswers[tab]} slots={v.history[tab]} gains={v.scores[tab]} />
        </>}
      </div>
      <div className="tw-dock">
        {host ? <button className="tw-primary ready" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button> : <p className="tw-wait">等房主开下一局</p>}
        <a className="tw-secondary" href="/">回大厅</a>
      </div>
    </section>
  );
}
