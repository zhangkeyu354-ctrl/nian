import { useEffect, useRef, useState } from "react";
import { hall, isRival, ranking, RIVAL, danced, tile } from "../../../../packages/grand-hotel/src/engine.ts";
import { SOLO_LEVEL } from "../../../../packages/grand-hotel/src/solo-cards.ts";
import type { GhAction, GhSnapshot } from "../../../../packages/grand-hotel/src/protocol.ts";
import { Icon, SEAT_COLOR } from "./art.tsx";
import { calm } from "./num.tsx";
import { CONFETTI, Particles } from "./particles.ts";
import { Hotel, minus, seatStyle } from "./parts.tsx";
import { Couple, Emperor, Guard, Scene } from "./Scene.tsx";
import { cue } from "./sfx.ts";
import type { Banner } from "./stage.ts";
import { OrderCard, Portrait, Star } from "./Solo.tsx";
import { Countdown } from "./Table.tsx";

type Go = (a: GhAction) => Promise<boolean>;

/** 大事件的横幅：住满一组、完成目标、请来名人、钥匙、舞会、接手酒店。 */
export function BannerView({ b }: { b: Banner }) {
  if (b.kind === "order") return <div className="gh-flip" aria-hidden="true"><div><div className="gh-order-back"/><OrderCard id={b.card!} level={b.level!} dances={!!b.dances}/></div></div>;
  return <div className="gh-banner" data-kind={b.kind} role="status" style={seatStyle(b.seat)}>
    {b.kind === "ball" ? <div className="gh-floorshow" aria-hidden="true"><Couple color="#f0e2c4" delay={300}/><Couple color={SEAT_COLOR[b.seat]}/><Couple color="#d9a520" delay={700}/></div>
      : b.kind === "goal" ? <svg className="gh-medal" viewBox="0 0 60 70" stroke="#3a2a1c" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M16 2h11l8 26-10 5zM44 2H33l-8 26 10 5z" fill="#8c2f34"/><circle cx="30" cy="47" r="20" fill="#e2b044"/><circle cx="30" cy="47" r="14" fill="#f3d58c"/><path d="M30 37l3 7 7 .6-5.4 4.8 1.7 7-6.3-3.7-6.3 3.7 1.7-7-5.4-4.8 7-.6z" fill="#8c2f34"/></svg>
      : b.kind === "key" ? <svg className="gh-medal" viewBox="0 0 90 44" stroke="#3a2a1c" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path fillRule="evenodd" d="M22 4a18 18 0 1 0 17 24h26v9h7v-9h5v7h7V18H39A18 18 0 0 0 22 4zm-1 10a8 8 0 1 1 0 16 8 8 0 0 1 0-16z" fill="#e2b044"/></svg>
      : b.kind === "group" ? <span className="gh-swatch" style={{ background: b.color }} aria-hidden="true"><Icon k="occ" size={30}/><Icon k="occ" size={30}/><Icon k="occ" size={30}/></span>
      : b.kind === "turn" ? null : b.kind === "hotel" ? <Icon k="room" size={44}/> : <Icon k="guest" size={44}/>}
    <strong>{b.title}</strong><span>{b.text}</span></div>;
}

/** 一步一步往下演；点一下直接看结果。减少动态时一开始就是最后一步。 */
function useSteps(marks: number[], sound: (step: number) => void) {
  const [step, setStep] = useState(() => calm() || document.hidden ? marks.length : 0), done = step >= marks.length, say = useRef(sound); say.current = sound;
  useEffect(() => { if (step >= marks.length) return; const t = setTimeout(() => { setStep(step + 1); say.current(step + 1); }, marks[step]); return () => clearTimeout(t); }, [step]);
  return { step, done, skip: () => setStep(marks.length) };
}
/** 从旧数滚到新数。 */
function Count({ to, ms = 420 }: { to: number; ms?: number }) {
  const [now, setNow] = useState(to), old = useRef(to);
  useEffect(() => { const from = old.current; old.current = to; if (from === to || calm()) { setNow(to); return; } let raf = 0; const t0 = performance.now(), f = (t: number) => { const p = Math.max(0, Math.min(1, (t - t0) / ms)); setNow(Math.round(from + (to - from) * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [to]);
  return <>{minus(now)}</>;
}

/** 第 3、5、7 轮后：皇帝来访。先按格子得分，再往回退，最后赏罚；有舞厅的接着算舞厅。 */
export function Review({ snap, me, go, busy }: { snap: GhSnapshot; me: number; go: Go; busy: boolean }) {
  const s = snap.view!, r = s.report!, k = [3, 5, 7].indexOf(r.round), t = tile(s.tiles[k]), ready = me >= 0 && s.players[me].ready, late = snap.players.filter((_, i) => !s.players[i].ready).map(p => p.name), ball = s.opts.m1;
  // 1 皇帝登场 2 得分 3 退格 4 赏罚 5 舞厅
  const { step, done, skip } = useSteps(ball ? [500, 1100, 1000, 1000, 1000] : [500, 1100, 1000, 1000], n => {
    if (n === 1) cue("royal"); else if (n === 2) cue("group"); else if (n === 3) for (let i = 0; i < r.round; i++) cue("step", i * 90, 6 - i); else if (n === 4) { cue("stamp"); if (r.rows[me]?.bad) cue("bad", 180); else if (r.rows[me]?.good) cue("fanfare", 180); } else cue("waltz");
  });
  return <section className="gh-review" data-step={step} onClick={done ? undefined : skip}>
    <Scene round={r.round} className="tall"><div className="gh-carpet" aria-hidden="true"/><Guard/><Guard className="right"/><Emperor/><div className="gh-proclaim"><h2>皇帝来访</h2><p>第 {r.round} 轮结束</p></div></Scene>
    <dl className="gh-decree"><div data-good><dt>退完还剩 3 格以上</dt><dd>{t.goodText}</dd></div><div data-bad><dt>退到 0 格</dt><dd>{t.badText}</dd></div></dl>
    <ul>{r.rows.map((x, i) => {
      const after = Math.max(0, x.before - r.round), at = step >= 3 ? after : x.before, from = x.from ?? s.players[i].vp, score = done ? s.players[i].vp : step >= 2 ? from + x.track : from;
      return <li key={i} style={seatStyle(i)} data-me={i === me || undefined}><header><b>{i === me ? "你" : snap.players[i].name}</b>{step >= 2 && <em className="gh-gain" key="track">皇帝轨道 +{x.track}</em>}<strong><Count to={score}/> 分</strong></header>
        <div className="gh-rail" role="img" aria-label={`皇帝轨道从第 ${x.before} 格退到第 ${after} 格`}>{Array.from({ length: 14 }, (_, c) => <i key={c} data-zero={!c || undefined} data-safe={c >= 3 || undefined}>{c === 0 || c === 3 || c === 13 ? c : ""}</i>)}<span style={{ transform: `translateX(${at * 100}%)` }}><Icon k="emperor" size={26}/></span></div>
        <p className="gh-verdict">{step >= 4 && (x.good ? <span className="gh-stamp" data-good>赏</span> : x.bad ? <span className="gh-stamp" data-bad>罚</span> : <span className="gh-stamp">免</span>)}<span>{step < 4 ? `退 ${r.round} 格` : x.good ? t.goodText : x.bad ? t.badText : isRival(s, i) ? "对手只算分，没有赏罚" : "剩 1–2 格，没有赏罚"}</span>{step >= 4 && !!x.star && <em className="gh-gain"><Star size={16}/>+{x.star}</em>}
          {ball && step >= 5 && <em className="gh-gain" data-neg={x.hall < 0 || undefined}><Icon k="dance" size={16}/>{x.hall > 0 ? "+" : ""}{minus(x.hall)}{x.ren > 0 ? `，雷恩 +${x.ren}` : ""}</em>}</p></li>;
    })}</ul>
    {ball && <p className="gh-tip">{["左", "中", "右"][k]}边舞厅「{hall(s.halls[k].id).name}」：{hall(s.halls[k].id).text}</p>}
    <footer>{me >= 0 && <button type="button" className="gh-btn main" data-testid="gh-ready" disabled={busy || ready} onClick={() => void go({ type: "READY" })}>{ready ? `等${late.join("、")}` : r.round === 7 ? "看总结算" : `进入第 ${r.round + 1} 轮`}</button>}{snap.wait?.kind === "review" && <small role="status"><Countdown key={snap.version} seconds={snap.wait.seconds} text={n => `${n} 秒后自动继续`}/></small>}</footer></section>;
}

/** 总结算：账单一行一行加上去，分数条赛跑，最后揭晓最好的大饭店。 */
export function Final({ snap, me, host, party, go, busy }: { snap: GhSnapshot; me: number; host: boolean; party: boolean; go: Go; busy: boolean }) {
  const s = snap.view!, order = ranking(s), final = s.final!, rows = Math.max(...final.map(l => l.length)), top = Math.max(1, ...s.players.map(p => p.vp), ...final.map(l => l[0].vp)), canvas = useRef<HTMLCanvasElement>(null), ref = useRef<HTMLElement>(null);
  const { step, done, skip } = useSteps([600, ...Array<number>(rows - 1).fill(780), 1000], n => { if (n > rows) cue("cheer"); else for (let i = 0; i < 4; i++) cue("point", i * 70, i); });
  const [who, setWho] = useState(order[0]), list = useRef(new Map<number, number>()), name = (i: number) => i === me ? "你" : snap.players[i].name, rank = (i: number) => 1 + order.filter(j => s.players[j].vp > s.players[i].vp).length, p = s.players[who];
  const gap = s.solo ? s.players[1].vp - s.players[0].vp : 0, upto = (i: number) => final[i].slice(0, step).reduce((n, l) => n + l.vp, 0), shown = done ? order : s.players.map((_, i) => i);
  // 揭晓时按名次换位置：先记住原来的高度，再滑过去
  useEffect(() => { ref.current?.querySelectorAll<HTMLElement>("[data-rank]").forEach(n => { const i = Number(n.dataset.rank), y = n.offsetTop, old = list.current.get(i); list.current.set(i, y); if (done && old !== undefined && old !== y && !calm()) n.animate([{ transform: `translateY(${old - y}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.3,1.3,.4,1)" }); }); }, [done]);
  useEffect(() => {
    if (!done || calm() || !canvas.current) return; const bits = new Particles(canvas.current), r = canvas.current.getBoundingClientRect(); for (const [d, x] of [[0, .15], [160, .85], [620, .5], [1200, .25], [1500, .75]]) bits.burst("paper", r.left + r.width * x, r.top + r.height * .42, { count: 38, colors: CONFETTI, speed: 460, angle: -1.57 + (.5 - x) * .9, spread: 1, size: 8, life: 1900, drag: 1.2, delay: d }); return () => bits.stop();
  }, [done]);
  const parts = Object.entries(p.stats).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  return <section className="gh-final" ref={ref} data-done={done || undefined} onClick={done ? undefined : skip}><canvas className="gh-bits" ref={canvas} aria-hidden="true"/>
    <Scene round={7} className="tall"><div className="gh-winner" style={seatStyle(s.winners[0])}>{done ? <><small>{s.solo ? s.winners[0] === me ? `赢了${SOLO_LEVEL[s.solo.level]}难度的${snap.players[RIVAL].name}` : gap ? `差 ${gap} 分` : "同分算对手赢" : "最好的大饭店"}</small><h2>{s.solo && s.winners[0] === me ? "你的酒店更好" : s.winners.map(name).join("、") + (s.solo ? "赢了" : "")}</h2><b>{s.solo ? `${s.players[0].vp} 比 ${s.players[1].vp}` : `${s.players[s.winners[0]].vp} 分`}</b>{s.solo && s.winners[0] === RIVAL && <Portrait foe={snap.players[RIVAL].name} size={44}/>}</> : <><small>打烊了</small><h2>结算账单</h2><b>点一下直接看结果</b></>}</div></Scene>
    <ol>{shown.map(i => <li key={i} data-rank={i}><button type="button" aria-pressed={done && who === i} disabled={!done} style={seatStyle(i)} onClick={() => { cue("card"); setWho(i); }}><i>{done ? rank(i) : ""}</i><b>{name(i)}</b>
      <small>{done || !step ? `${s.players[i].sent.length} 位客人，${s.players[i].staff.length} 名员工${s.opts.m1 ? `，${danced(s, i)} 名舞者` : ""}` : final[i][step - 1] ? <span key={step} className="gh-line">{final[i][step - 1].label} {final[i][step - 1].vp > 0 ? "+" : ""}{minus(final[i][step - 1].vp)}</span> : "算完了"}</small>
      <strong><Count to={done ? s.players[i].vp : upto(i)}/></strong><u aria-hidden="true"><span style={{ transform: `scaleX(${Math.max(0, done ? s.players[i].vp : upto(i)) / top})` }}/></u></button></li>)}</ol>
    {!done && <div className="gh-houses" aria-hidden="true">{s.players.map((_, i) => <figure key={i}><Hotel s={s} who={i} small/><figcaption style={seatStyle(i)}>{name(i)}</figcaption></figure>)}</div>}
    {done && <div className="gh-bill" key={who}><h3>{name(who)}的账单</h3><Hotel s={s} who={who} small/><table><tbody>{final[who].map((l, i) => <tr key={i}><td>{l.label}</td><td data-neg={l.vp < 0 || undefined}>{minus(l.vp)}</td></tr>)}<tr className="sum"><td>合计</td><td>{minus(p.vp)}</td></tr></tbody></table><p className="gh-tip">局中得分来自：{parts.map(([k, n]) => `${k} ${minus(n)}`).join("，") || "没有"}</p></div>}
    <footer>{host && !party && <button type="button" className="gh-btn main" data-testid="gh-again" disabled={busy || !done} onClick={() => void go({ type: "RESTART" })}>回到准备，再来一局</button>}{!host && !party && <p>等房主开下一局</p>}{party && <p>回到房间开下一局</p>}</footer></section>;
}
