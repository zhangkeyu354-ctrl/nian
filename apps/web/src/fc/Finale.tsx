import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { WORDS } from "../../../../packages/first-contact/src/data.ts";
import type { Gift, Sign, View } from "../../../../packages/first-contact/src/engine.ts";
import { Glyph } from "./glyphs.tsx";
import { A, Alien, Human, pic, Scene } from "./Stage.tsx";
import { buzz, cue, voice } from "./sfx.ts";
import { alien, color, item, list } from "./words.ts";
import { humanFace } from "./Table.tsx";

const SHOW = 5600, HEAR = 1900, FLIP = 4000, EACH = 7200;
type Line = { round: number; who: number; signs: Sign[]; gifts: Gift[]; aim: number[]; /** 放谁的误会 */ h: number; heard: number[][]; fun: number };
/** 把外星人说过的每句话，和某个地球人当时听成的意思放在一起 */
function truths(v: View): Line[] {
  const out: Line[] = [];
  for (const e of v.log) {
    if (e.kind !== "gift") continue;
    const old = out.find(x => x.round === e.round && x.who === e.who), heardAll = e.heard ?? v.roles.map((r, i) => r.side === "human" && v.notes ? e.signs.map(s => v.notes![i].flatMap((g, w) => g.includes(s.glyph) ? [w] : [])) : []);
    if (old) { old.gifts = [...old.gifts, ...e.gifts]; if (!old.aim.length) old.aim = [...new Set(e.gifts.filter(g => g.hit).map(g => g.cell))]; continue; }
    // 错得越离谱越靠前：听错的字多、又真的送错了东西
    const fun = (h: number) => { const wrong = heardAll[h].filter((w, i) => w.length > 0 && !w.includes(v.tongue!.indexOf(e.signs[i].glyph))).length, g = e.gifts.find(x => x.who === h); return wrong ? wrong * 3 + (g && !g.hit ? 4 : 0) : 0; };
    const best = [...v.humans].sort((a, b) => fun(b) - fun(a))[0], h = v.side === "human" ? v.me : best;
    out.push({ round: e.round, who: e.who, signs: e.signs, gifts: e.gifts, aim: e.aim != null ? [e.aim] : [...new Set(e.gifts.filter(g => g.hit).map(g => g.cell))], h, heard: heardAll[h], fun: fun(h) });
    if (v.side === "human" && fun(best) > fun(h) + 3) Object.assign(out.at(-1)!, { alt: { h: best, heard: heardAll[best], fun: fun(best) } });
  }
  return out;
}
/** 结尾：赢的人先一起站到台前，再把最好笑的一两次误会演一遍 */
export function Finale({ view: v, names, children }: { view: View; names: string[]; children?: React.ReactNode }) {
  const o = v.over!, me = v.me, nm = (p: number) => p === me ? "你" : names[p].replace(/^电脑·/, ""), good = o.aliens.length > 0;
  const lines = useMemo(() => truths(v), [v.log]);
  /** 最好笑的，别人的误会比自己的好笑就放别人的 */
  const jokes = useMemo(() => lines.map((x, i) => { const alt = (x as Line & { alt?: Pick<Line, "h" | "heard" | "fun"> }).alt; return { i, line: alt ? { ...x, ...alt } : x }; }).filter(x => x.line.fun > 0).sort((a, b) => b.line.fun - a.line.fun).slice(0, 2), [lines]);
  const [list1, setList] = useState<{ line: Line; joke: boolean; i: number }[]>(() => (jokes.length ? jokes.map(x => ({ ...x, joke: true })) : lines.slice(0, 1).map((line, i) => ({ line, i, joke: false })))), [at, setAt] = useState(-1), [auto, setAuto] = useState(true), [beat, setBeat] = useState(0);
  const now = list1[at], line = now?.line;
  useEffect(() => { if (good) { cue("yes"); cue("hooray", 500); cue("land", 1300); cue("hooray", 2300); o.aliens.forEach((a, i) => voice(color(v, a), 3, 700 + i * 300)); buzz([40, 60, 120]); } else { cue("no"); v.aliens.forEach(a => voice(color(v, a), 4, 500)); } }, []);
  useEffect(() => { if (!auto || !list1.length) return; const t = setTimeout(() => { if (at + 1 < list1.length) setAt(at + 1); else { setAuto(false); setAt(-1); } }, at < 0 ? SHOW : EACH); return () => clearTimeout(t); }, [at, auto, list1]);
  useEffect(() => { setBeat(0); if (!line) return; line.signs.forEach((_, i) => voice(color(v, line.who), 1, 100 + i * 260)); cue("write", 120); const a = setTimeout(() => { setBeat(1); cue("pop"); }, HEAR), b = setTimeout(() => { setBeat(2); cue("learn"); cue(missed(line) ? "no" : "yes", 260); }, FLIP); return () => { clearTimeout(a); clearTimeout(b); }; }, [at, list1]);
  const word = (s: Sign, w: number[]) => w.length ? (s.not ? "不是" : "") + w.slice(0, 2).map(i => WORDS[i]).join("／") : "", truth = (s: Sign) => (s.not ? "不是" : "") + WORDS[v.tongue!.indexOf(s.glyph)], ok = (x: Line, i: number) => x.heard[i].includes(v.tongue!.indexOf(x.signs[i].glyph)), gave = (x: Line) => x.gifts.filter(g => g.who === x.h).at(-1), missed = (x: Line) => !gave(x)?.hit;
  const play = (i: number) => { cue("tap"); setAuto(false); setList([{ line: lines[i], joke: false, i }]); setAt(0); }, all1 = () => { cue("tap"); setList(lines.map((line, i) => ({ line, i, joke: false }))); setAuto(true); setAt(0); };
  /** 点舞台就往下走 */ const hurry = () => { if (at < 0 ? auto && list1.length : auto) { if (at + 1 < list1.length) setAt(at + 1); else { setAuto(false); setAt(-1); } } };
  const win = (p: number) => o.winners.includes(p), ranked = v.roles.map((_, p) => p).sort((a, b) => Number(win(b)) - Number(win(a)) || Number(v.roles[a].side === "human") - Number(v.roles[b].side === "human") || v.points[b] - v.points[a]);
  /* 外星人没收齐，大家就没过关；地球人谁送对最多另外说 */ const top = !good && o.humans.length > 0 && o.winners.length > 0 ? `${list(o.humans.map(nm))}送对最多` : "";
  const title = good ? `${list(o.winners.map(nm))}赢了` : o.why === "chips" ? "机会用完了，飞船飞走了" : "飞船飞走了", heroes = good ? [...o.winners].sort((a, b) => Number(v.roles[a].side === "human") - Number(v.roles[b].side === "human")) : ranked, crowd = ranked.filter(p => !heroes.includes(p));
  const learned = (h: number) => v.notes ? v.notes[h].filter((g, w) => g.length === 1 && g[0] === v.tongue![w]).length : 0;
  const body = (p: number, lag: number, big: boolean) => { const r = v.roles[p]; return r.side === "alien" ? <Alien c={r.color} mood={win(p) ? "win" : "no"} spot="hero" lag={lag}/> : <Human who={humanFace(v, p)} mood={good && win(p) ? 1 : big || lag % 400 ? 2 : 0}/>; };
  const g = line && gave(line);
  return <section className="fc-finale" data-testid="fc-finale" data-good={good || undefined} data-show={at < 0 && auto || undefined}>
    <div className="fc-stage" onClick={hurry} data-big data-time={good ? "night" : "dusk"} data-phase={line ? "truth" : "over"}>
      <Scene time={good ? "night" : "dusk"} over={line ? undefined : <>{good && !line && <div className="fc-rain" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => { const t = v.items.filter((_, c) => v.taken[c]); return <img key={i} src={pic(t[i % t.length] ?? 0)} alt="" style={{ left: `${(i * 37) % 96}%`, animationDelay: `${(i * .37) % 3.2}s`, width: 22 + i % 3 * 8 }}/>; })}</div>}<div className="fc-heroes" style={{ "--n": heroes.length } as CSSProperties}>{heroes.map((p, i) => <figure key={p} data-side={v.roles[p].side} data-sad={!good || undefined} style={{ "--i": i } as CSSProperties}>{body(p, i * 210, true)}<figcaption>{nm(p)}</figcaption></figure>)}</div>
        {crowd.length > 0 && <div className="fc-crowd">{crowd.map((p, i) => <figure key={p} data-side={v.roles[p].side} style={{ "--i": i } as CSSProperties}>{body(p, i * 200, false)}<figcaption>{nm(p)}</figcaption></figure>)}</div>}</>}>
        <div className="fc-ship" data-away={!good || undefined}><i style={{ backgroundImage: `url(${A}ufo.webp)` }}/><span/></div>
        {line && <><Alien key={at + "a"} c={color(v, line.who)} mood={beat < 2 ? "talk" : missed(line) ? "no" : "love"} spot="tell"/><div className="fc-hear" key={at + "h"} data-beat={beat}><Human who={humanFace(v, line.h)} mood={beat < 2 ? 0 : missed(line) ? 2 : 1}/>{g && beat > 0 && <img className="gift" src={pic(v.items[g.cell])} alt=""/>}<em>{nm(line.h)}</em></div>{beat > 1 && line.aim[0] != null && <div className="fc-dream" key={at + "d"}><img src={pic(v.items[line.aim[0]])} alt=""/></div>}</>}
      </Scene>
      {!line && <p className="fc-banner">{title}</p>}
      {line && <>{now.joke && <b className="fc-tag">最好笑的误会</b>}<div className="fc-slabs" key={at} style={{ "--n": Math.max(line.signs.length, 3) } as CSSProperties}>{line.signs.map((s, i) => { const w = word(s, line.heard[i]), right = ok(line, i) && line.heard[i].length === 1; return <div className="fc-slab" key={i} data-alt={i % 2 || undefined} style={{ "--i": i } as CSSProperties}><Glyph id={s.glyph} not={s.not} write delay={100 + i * 200}/>{beat > 0 && <span className="sub" data-known={w ? true : undefined} data-wrong={beat > 1 && !right && !!w || undefined}>{w || "没听懂"}</span>}{beat > 1 && !right && <span className="sub real">{truth(s)}</span>}</div>; })}</div></>}
      {line && <p className="fc-cap" data-big key={at + "-" + beat}>{beat === 0 ? `第 ${line.round} 轮，${alien(v, line.who)}说` : beat === 1 ? g ? `${nm(line.h)}这样听，送了${item(v, g.cell)}` : `${nm(line.h)}这样听，没有送` : line.aim.length ? missed(line) ? `其实想要的是${list(line.aim.map(c => item(v, c)))}` : `没错，想要的就是${list(line.aim.map(c => item(v, c)))}` : "真正的意思是这样"}</p>}
    </div>
    <div className="fc-end">
      <h2>{title}</h2>
      <p>{good ? `${list(o.aliens.map(a => alien(v, a)))}收齐了 ${v.need} 件` : `要收 ${v.need} 件，只收到 ${v.taken.filter(Boolean).length} 件`}{o.score && v.tied.length > 1 ? `。${good ? "" : "地球人里，"}${list(v.tied.map(nm))}送对一样多，${o.humans.length === v.tied.length ? "笔记也对得一样多" : `${list(o.humans.map(nm))}的笔记对得多`}` : top && `。地球人里，${top}`}</p>
      <ol className="fc-rank">{ranked.map(p => { const r = v.roles[p]; return <li key={p} data-win={good && win(p) || undefined}>{r.side === "alien" ? <img src={`${A}face_${r.color}.webp`} alt=""/> : <Human who={humanFace(v, p)} mood={good && win(p) ? 1 : 0}/>}<b>{nm(p)}</b><span>{r.side === "alien" ? `收到 ${v.taken.filter(t => t === r.color).length} 件` : `${v.points[p]} 分，记对 ${learned(p)} 个词`}</span></li>; })}</ol>
      {lines.length > 0 && <><h3>真相字幕<button type="button" className="fc-link" onClick={all1}>从头放一遍</button></h3>
      <ul className="fc-truth">{lines.map((e, i) => { const y = gave(e); return <li key={i}><button type="button" aria-pressed={now?.i === i && at >= 0} onClick={() => play(i)}><small>第 {e.round} 轮，{alien(v, e.who)}{jokes.some(x => x.i === i) && <mark>好笑</mark>}</small>
        <span>{e.signs.map((s, k) => { const w = word(s, e.heard[k]), right = ok(e, k) && e.heard[k].length === 1; return <i key={k}><Glyph id={s.glyph} not={s.not}/><u>{right ? <b>{w}</b> : <>{w ? <s>{w}</s> : <small>没听懂</small>}<b>{truth(s)}</b></>}</u></i>; })}</span>
        <em data-hit={y?.hit || undefined}>{y ? <><img src={pic(v.items[y.cell])} alt=""/>{nm(e.h)}送了{item(v, y.cell)}</> : `${nm(e.h)}没有送`}</em>{e.aim.length > 0 && !y?.hit && <em data-hit><img src={pic(v.items[e.aim[0]])} alt=""/>想要{list(e.aim.map(c => item(v, c)))}</em>}</button></li>; })}</ul></>}
    </div>
    {children && <footer>{children}</footer>}
  </section>;
}
