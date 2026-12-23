/** 终局：门打开，赢的队走出来；八个关键词和全部线索摊开，看看自己猜中几个。 */
import { useEffect, useRef, type CSSProperties } from "react";
import { Fx } from "../dd/fx.ts";
import { TEAM_NAMES, norm, type Team } from "../../../../packages/decrypto/src/index.ts";
import { Agent, Gate, Scene } from "./Art.tsx";
import { Lamps } from "./Table.tsx";
import { RoundTable } from "./Notes.tsx";
import { TC, calm, notesFor, other, useBox, type Room, type View } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";

/** 从每轮记录里算出来的称号；没人够格就不发 */
function awards(v: View) {
  const all = ([0, 1] as Team[]).flatMap((k) => v.teams[k].log.map((r) => ({ ...r, k })));
  const best = (test: (r: (typeof all)[number]) => boolean) => {
    const n = v.players.map((_, i) => all.filter((r) => r.encryptor === i && test(r)).length), m = Math.max(...n);
    return { m, who: n.flatMap((x, i) => (x === m && m > 0 ? [i] : [])) };
  };
  return [
    { t: "滴水不漏", ...best((r) => r.decodeOk && !!r.intercept && !r.interceptOk), d: "次线索只有队友懂" },
    { t: "漏了风声", ...best((r) => r.interceptOk), d: "次线索被对手截走" },
    { t: "天书作者", ...best((r) => !r.decodeOk && !r.decodeTimeout), d: "次线索把队友难倒" },
  ].filter((a) => a.who.length && a.who.length <= Math.max(1, Math.floor(v.players.length / 3)));
}

export function Final({ room, v, me, host, guesses, live }: { room: Room; v: View; me: number; host: boolean; guesses: string[]; live: boolean }) {
  const [root, box] = useBox<HTMLElement>(), wide = box.w > box.h * 1.05 && box.w >= 560, canvas = useRef<HTMLCanvasElement>(null), hero = useRef<HTMLDivElement>(null);
  const t = v.myTeam, o = other(t), won = v.winner === t, draw = v.winner === null, show = useRef(live && !calm()).current;
  const stars = draw ? v.players.map((_, i) => i) : v.teams[v.winner!].members, name = (i: number) => (i === me ? "你" : v.players[i].name);
  const words = v.allWords!, hits = guesses.filter((g, i) => g.trim() && norm(g) === norm(words[o][i])).length, wrote = guesses.some((g) => g.trim());
  useEffect(() => {
    if (!show) return;
    cue("door");
    const f = canvas.current && new Fx(canvas.current), ts = [setTimeout(() => {
      cue(won || draw ? "win" : "lose"); if (won) buzz([30, 50, 30, 50, 60]);
      if (!f || draw) return;
      const p = f.at(hero.current, 0.5, 0.45), colors = v.winner ? ["#f2a22c", "#ffd891", "#f6efdf"] : ["#2cc4a4", "#a9e3d4", "#f3ecdc"];
      for (const dx of [-0.3, 0, 0.3]) f.burst("paper", p.x + dx * p.w, p.y, { count: 38, colors, speed: 560, size: 10, life: 2600 });
    }, 900)];
    return () => { ts.forEach(clearTimeout); f?.stop(); };
  }, []);
  return (
    <main ref={root} className={`dc-app dc-final team-${TC[t]}${show ? " show" : ""}${wide ? " wide" : ""}`}>
      <Scene />
      <canvas ref={canvas} className="dc-fx" aria-hidden="true" />
      <header className="dc-top"><a className="dc-chip" href="/">‹ 大厅</a></header>
      <div className="dc-final-cols">
        <div>
          <div ref={hero} className={"dc-hero " + (draw ? "draw" : TC[v.winner!])}>
            <div className="l"><Gate t={0} /></div><div className="r"><Gate t={1} /></div>
            <ul className={stars.length > 5 ? "many" : ""}>{stars.map((i, k) => <li key={i} style={{ "--k": k } as CSSProperties}><Agent i={i} team={v.players[i].team} /><span>{name(i)}</span></li>)}</ul>
          </div>
          <h2 className="dc-champ">{draw ? "平局" : `${TEAM_NAMES[v.winner!]}赢了`}</h2>
          <p className="dc-why">{draw ? "" : won ? "你们赢了，" : "你们输了，"}{v.endReason}</p>
          <div className="dc-tally">{([t, o] as Team[]).map((k) => <span key={k} className={TC[k]}><b>{k === t ? "我队" : "对手"}</b><Lamps got={v.teams[k]} /></span>)}</div>
          {awards(v).length > 0 && <ul className="dc-awards">{awards(v).map((a) => <li key={a.t}><b>{a.t}</b><span>{a.who.map(name).join("、")}</span><small>{a.m} {a.d}</small></li>)}</ul>}
        </div>
        <div>
          {([o, t] as Team[]).map((k) => (
            <section key={k} className={"dc-open " + TC[k]}>
              <h3>{k === t ? "我队" : "对手"}的词{k === o && wrote && <small>你猜中 {hits} 个</small>}</h3>
              <ul className={"dc-cols " + TC[k]}>
                {notesFor(v, k).map((c, i) => {
                  const g = k === o ? guesses[i].trim() : "", ok = !!g && norm(g) === norm(words[k][i]), tie = v.tiebreak?.[other(k)]?.[i]?.trim();
                  return <li key={i}><span className="n dc-digits">{i + 1}</span><div><b>{words[k][i]}</b>{g && <em className={ok ? "good" : ""}>{ok ? "你猜中了" : `你猜的是${g}`}</em>}{tie && <em className={norm(tie) === norm(words[k][i]) ? "good" : ""}>决胜时{k === t ? "对手" : "我队"}写了{tie}</em>}<p className="dc-chips">{c.length ? c.map((x, j) => <i key={j}>{x}</i>) : <small>没给过线索</small>}</p></div></li>;
                })}
              </ul>
              <RoundTable v={v} team={k} />
            </section>
          ))}
        </div>
      </div>
      <div className="dc-dock">
        {host ? <button type="button" className="dc-primary" disabled={room.pending} onClick={() => void room.act({ type: "REMATCH" })}>再来一局</button> : <p className="dc-wait">等房主开下一局</p>}
        <a className="dc-second" href="/">回大厅</a>
      </div>
    </main>
  );
}
