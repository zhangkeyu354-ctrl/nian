import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { WORDS } from "../../../../packages/first-contact/src/data.ts";
import type { Sign, View } from "../../../../packages/first-contact/src/engine.ts";
import { Glyph } from "./glyphs.tsx";
import { A, Alien, Human, pic, Scene } from "./Stage.tsx";
import { buzz, cue, voice } from "./sfx.ts";
import { alien, color, item, list, meaning } from "./words.ts";
import { humanFace } from "./Table.tsx";

const SHOW = 4200, EACH = 4600;
/** 结尾：先庆祝，再把外星人说过的话一句句放出来，把当时的字幕翻成真正的意思 */
export function Finale({ view: v, names, children }: { view: View; names: string[]; children?: React.ReactNode }) {
  const o = v.over!, me = v.me, nm = (p: number) => p === me ? "你" : names[p].replace(/^电脑·/, ""), good = o.aliens.length > 0;
  const lines = useMemo(() => v.log.flatMap(e => e.kind === "gift" ? [e] : []).filter((e, i, a) => !a.slice(0, i).some(x => x.round === e.round && x.who === e.who)), [v.log]);
  const [at, setAt] = useState(-1), [auto, setAuto] = useState(true), [flip, setFlip] = useState(false), line = lines[at];
  useEffect(() => { if (good) { cue("yes"); cue("hooray", 500); cue("land", 1500); o.aliens.forEach((a, i) => voice(color(v, a), 3, 700 + i * 300)); buzz([40, 60, 120]); } else { cue("no"); v.aliens.forEach(a => voice(color(v, a), 4, 500)); } }, []);
  useEffect(() => { if (!auto || !lines.length) return; const t = setTimeout(() => { if (at + 1 < lines.length) setAt(at + 1); else { setAuto(false); setAt(-1); } }, at < 0 ? SHOW : EACH); return () => clearTimeout(t); }, [at, auto]);
  /** 庆祝占满屏幕的时候点一下就往下 */ const hurry = () => { if (at < 0 && auto && lines.length) setAt(0); };
  useEffect(() => { setFlip(false); if (!line) return; line.signs.forEach((_, i) => voice(color(v, line.who), 1, 100 + i * 260)); cue("write", 120); const t = setTimeout(() => { setFlip(true); cue("learn"); }, 1700); return () => clearTimeout(t); }, [at]);
  const real = (s: Sign) => (s.not ? "不是" : "") + WORDS[v.tongue!.indexOf(s.glyph)], mine = (s: Sign) => meaning({ ...v, tongue: null }, s), play = (i: number) => { cue("tap"); setAuto(false); setAt(i); };
  const all = v.roles.map((_, p) => p).sort((a, b) => Number(o.winners.includes(b)) - Number(o.winners.includes(a)) || Number(v.roles[a].side === "human") - Number(v.roles[b].side === "human") || v.points[b] - v.points[a]);
  const title = o.winners.length ? `${list(o.winners.map(nm))}赢了` : o.why === "chips" ? "红筹用完了，飞船飞走了" : "飞船飞走了", heads = o.humans.length ? o.humans : [];
  const learned = v.notes ? v.humans.map(h => ({ h, n: v.notes![h].filter((g, w) => g.length === 1 && g[0] === v.tongue![w]).length })).sort((a, b) => b.n - a.n) : [], got = line?.gifts.filter(g => g.hit) ?? [];
  return <section className="fc-finale" data-testid="fc-finale" data-good={good || undefined} data-show={at < 0 && auto || undefined}>
    <div className="fc-stage" onClick={hurry} data-big data-time={good ? "night" : "dusk"} data-phase={line ? "give" : "over"}>
      <Scene time={good ? "night" : "dusk"} over={!line && heads.length > 0 ? <div className="fc-gifts"><div className="fc-bench"/>{heads.map((h, i) => <div key={h} className="fc-gift" data-hit="true" style={{ "--i": i, "--dx": heads.length === 1 ? -1.05 : (heads.length - 1) / 2 - i } as CSSProperties}><Human who={humanFace(v, h)} mood={1}/><em>{nm(h)}</em></div>)}</div> : undefined}>
        <div className="fc-ship" data-away={!good || undefined}><i style={{ backgroundImage: `url(${A}ufo.webp)` }}/><span/></div>
        {line ? <Alien key={line.who} c={color(v, line.who)} mood={flip ? "love" : "talk"} spot="main" hold={flip && got[0] ? v.items[got[0].cell] : null}/>
          : v.aliens.map((a, i) => <Alien key={"w" + a} c={color(v, a)} mood={o.aliens.includes(a) ? "win" : good ? "idle" : "no"} spot={v.aliens.length === 1 || o.aliens[0] === a ? "main" : i === 0 || v.aliens.indexOf(o.aliens[0]) === 0 && i === 1 ? "far-l" : "far-r"} lag={i * 210}/>)}
      </Scene>
      {good && !line && <div className="fc-rain" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => { const t = v.items.filter((_, c) => v.taken[c]); return <img key={i} src={pic(t[i % t.length] ?? 0)} alt="" style={{ left: `${(i * 37) % 96}%`, animationDelay: `${(i * .37) % 3.2}s`, width: 22 + i % 3 * 8 }}/>; })}</div>}
      {line && <div className="fc-slabs" key={at} style={{ "--n": Math.max(line.signs.length, 3) } as CSSProperties}>{line.signs.map((s, i) => <div className="fc-slab" key={i} data-alt={i % 2 || undefined} style={{ "--i": i } as CSSProperties}><Glyph id={s.glyph} not={s.not} write delay={100 + i * 200}/><span className="sub" key={String(flip)} data-known={flip || undefined}>{flip ? real(s) : v.side === "human" ? mine(s) ?? "？" : "？"}</span></div>)}</div>}
      <p className="fc-cap" data-big key={at + String(flip)}>{line ? flip ? got.length ? `原来想要${list([...new Set(got.map(g => item(v, g.cell)))])}` : "真正的意思是这样，没有人送对" : `第 ${line.round} 轮，${alien(v, line.who)}说` : title}</p>
    </div>
    <div className="fc-end">
      <h2>{title}</h2>
      <p>{good ? `${list(o.aliens.map(a => alien(v, a)))}收齐了 ${v.need} 件` : `要收 ${v.need} 件，只收到 ${v.taken.filter(Boolean).length} 件`}{o.score && v.tied.length > 1 ? `。分数一样，${list(o.humans.map(nm))}的笔记对得多` : ""}</p>
      <ol className="fc-rank">{all.map(p => { const r = v.roles[p]; return <li key={p} data-win={o.winners.includes(p) || undefined}>{r.side === "alien" ? <img src={`${A}face_${r.color}.webp`} alt=""/> : <Human who={humanFace(v, p)} mood={o.winners.includes(p) ? 1 : 0}/>}<b>{nm(p)}</b><span>{r.side === "alien" ? `收到 ${v.taken.filter(t => t === r.color).length} 件` : `${v.points[p]} 分，记对 ${learned.find(x => x.h === p)?.n ?? 0} 个词`}</span></li>; })}</ol>
      {lines.length > 0 && <><h3>真相字幕<button type="button" className="fc-link" onClick={() => { cue("tap"); setAuto(true); setAt(0); }}>从头放一遍</button></h3>
      <ul className="fc-truth">{lines.map((e, i) => <li key={i}><button type="button" aria-pressed={at === i} onClick={() => play(i)}><small>第 {e.round} 轮，{alien(v, e.who)}</small><span>{e.signs.map((s, k) => { const m = v.side === "human" ? mine(s) : null, t = real(s); return <i key={k}><Glyph id={s.glyph} not={s.not}/><b>{t}</b>{m && m !== t && <s>{m}</s>}</i>; })}</span>{e.gifts.some(g => g.hit) && <em>{[...new Set(e.gifts.filter(g => g.hit).map(g => g.cell))].map(c => <img key={c} src={pic(v.items[c])} alt={item(v, c)}/>)}</em>}</button></li>)}</ul></>}
    </div>
    {children && <footer>{children}</footer>}
  </section>;
}
