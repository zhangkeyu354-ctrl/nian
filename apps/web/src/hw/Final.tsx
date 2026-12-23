/** 画物语结算：月亮圆了。领奖台、称号、每个人的成绩，和这一局讲过的画册。 */
import { useEffect, useMemo, useRef, useState } from "react";
import { RollingNumber } from "../feel/index.ts";
import { Fx } from "../dd/fx.ts";
import type { HWRound } from "../../../../packages/hua-wu-yu/src/index.ts";
import { starSlot } from "../../../../packages/hua-wu-yu/src/show.ts";
import { Card, Face, Preview, calm, pc } from "./parts.tsx";
import { Scene } from "./Scene.tsx";
import { buzz, cue } from "./sfx.ts";
import type { NameOf, Room, View } from "./Table.tsx";

export function Final({ room, v, me, host, name, live }: { room: Room; v: View; me: number; host: boolean; name: NameOf; live: boolean }) {
  const order = v.players.map((_, i) => i).sort((a, b) => v.score[b] - v.score[a] || a - b);
  const top = v.score[order[0]], winners = order.filter((i) => v.score[i] === top), won = winners.includes(me);
  const rank = (i: number) => 1 + order.filter((j) => v.score[j] > v.score[i]).length;
  const show = useRef(live && !calm()).current;
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!show) return;
    const f = canvas.current && new Fx(canvas.current), ts: ReturnType<typeof setTimeout>[] = [];
    [500, 1000, 1500].forEach((ms, i) => ts.push(setTimeout(() => cue("podium", i), ms)));
    ts.push(setTimeout(() => {
      cue("win"); if (won) buzz([30, 50, 30, 50, 60]);
      if (!f || !canvas.current) return;
      const w = canvas.current.clientWidth, h = canvas.current.clientHeight;
      for (const x of [0.2, 0.5, 0.8]) f.burst("paper", w * x, h * 0.3, { count: 40, colors: ["#ffd35c", "#f3ae1b", "#fff0c4", "#d8431f", "#7c93e0"], speed: 520, size: 9, life: 2600 });
      f.burst("star", w / 2, h * 0.28, { count: 30, colors: ["#ffe79c", "#fff"], speed: 460, size: 11, life: 1500 });
    }, 2000));
    return () => { ts.forEach(clearTimeout); f?.stop(); };
  }, []);
  const best = (f: (i: number) => number) => { const all = v.players.map((_, i) => i), m = Math.max(...all.map(f)); return m > 0 ? all.filter((i) => f(i) === m) : []; };
  const titles = useMemo(() => [
    { t: "知音", d: "猜中说书人最多", who: best((i) => v.stats[i].found) },
    { t: "迷魂画师", d: "骗到的票最多", who: best((i) => v.stats[i].fooled) },
    { t: "好故事", d: "说书拿分最多", who: best((i) => v.stats[i].asTeller) },
    { t: "谜语人", d: "全中或全不中最多", who: best((i) => v.stats[i].riddles) },
  ].filter((x) => x.who.length && x.who.length <= Math.max(1, v.players.length >> 1)), [v]); // 一大半人并列的称号没意义，不显示
  const podium = [order[1], order[0], order[2]].filter((x) => x !== undefined);
  // 赢家身后的画：他讲过的、交过的，按那一轮得分排
  const hero = useMemo(() => v.log.flatMap((l) => l.table.filter((t) => winners.includes(t.owner)).map((t) => ({ card: t.card, g: l.gains[t.owner] + (t.owner === l.storyteller ? 1 : 0) }))).sort((a, b) => b.g - a.g).slice(0, 3).map((x) => x.card), [v]);
  return (
    <main className={"hw-app hw-final" + (show ? " show" : "")}>
      <Scene mood="gold" moon={1} />
      <canvas ref={canvas} className="hw-fx" aria-hidden="true" />
      <header className="hw-top"><a className="hw-back inline" href="/">‹ 大厅</a><div className="hw-status"><b>最终结算</b><span>{v.endReason === "deck" ? "牌不够补了" : `有人到了 ${v.target} 分`}，共 {v.log.length} 轮</span></div></header>
      <div className="hw-final-cols">
        <div className="hw-stagecol">
          <section className="hw-crown">
            {hero.length > 0 && <div className={"hw-hero n" + hero.length} aria-hidden="true">{hero.map((id) => <Card key={id} id={id} />)}</div>}
            <p>{won ? "这一本故事，你讲得最好" : "这一本故事，讲得最好的是"}</p>
            <h2>{winners.map(name).join("、")}</h2>
          </section>
          <section className="hw-podium">
            {podium.map((i) => (
              <div key={i} className={"hw-pod r" + rank(i) + (i === me ? " me" : "")} style={pc(i)}>
                <Face i={i} name={name(i)} />
                <b className="hw-pod-name">{i === me ? "我" : name(i)}</b>
                <div className="hw-pod-step"><span>{v.score[i]}<small>分</small></span><em>{rank(i)}</em></div>
              </div>
            ))}
          </section>
        </div>
        <div className="hw-datacol">
          {titles.length > 0 && <ul className="hw-titles">{titles.map((x) => <li key={x.t}><b>{x.t}</b><span>{x.who.map(name).join("、")}</span><small>{x.d}</small></li>)}</ul>}
          <table className="hw-table">
            <thead><tr><th>玩家</th><th>说书得分</th><th>猜中</th><th>骗到票</th><th>总分</th></tr></thead>
            <tbody>{order.map((i) => (
              <tr key={i} className={i === me ? "me" : ""}>
                <td><span className="hw-rank">{rank(i)}</span><Face i={i} name={name(i)} small />{name(i)}</td>
                <td>{v.stats[i].asTeller}</td><td>{v.stats[i].found}</td><td>{v.stats[i].fooled}</td><td><b><RollingNumber value={v.score[i]} /></b></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      <Album log={v.log} name={name} me={me} />
      <div className="hw-dock row">
        {host && <button className="hw-primary ready" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>}
        <a className="hw-secondary as-btn" href="/">回大厅</a>
        {!host && <p className="hw-waiting">等房主开下一局</p>}
      </div>
    </main>
  );
}

/** 这一局的画册：每轮说书人的图（派对玩法取得票最多的）和那句线索 */
function Album({ log, name, me }: { log: HWRound[]; name: NameOf; me: number }) {
  const rounds = log.map((l, i) => ({ l, i, card: l.table[starSlot(l)]?.card })).filter((x) => x.l.kind !== "void" && x.card);
  const [open, setOpen] = useState<number | null>(null);
  if (!rounds.length) return null;
  const ids = rounds.map((x) => x.card!);
  return (
    <section className="hw-story">
      <h2 className="hw-h">这一局的画册</h2>
      <div className="hw-story-row">
        {rounds.map(({ l, i }, k) => (
          <figure key={i}>
            <Card id={ids[k]} onClick={() => setOpen(k)} />
            <figcaption><q>{l.clue || "（语音线索）"}</q>第 {i + 1} 轮，{l.storyteller === me ? "我" : name(l.storyteller)}</figcaption>
          </figure>
        ))}
      </div>
      {open !== null && <Preview ids={ids} index={open} onIndex={setOpen} onClose={() => setOpen(null)} clue={rounds[open].l.clue} tags={(k) => `第 ${rounds[k].i + 1} 轮`} />}
    </section>
  );
}
