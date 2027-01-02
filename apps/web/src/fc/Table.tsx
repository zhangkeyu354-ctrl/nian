import type React from "react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { COLORS, ITEMS, WORDS, type Color } from "../../../../packages/first-contact/src/data.ts";
import { type Move, type Sign, type View } from "../../../../packages/first-contact/src/engine.ts";
import { answerOf, learnOf, paceOf, revealOf } from "../../../../packages/first-contact/src/pace.ts";
import { Glyph } from "./glyphs.tsx";
import { A, Alien, face, Human, pic, Scene, type Mood, type Time } from "./Stage.tsx";
import { buzz, cue, voice } from "./sfx.ts";
import { alien, color, item, list, meaning } from "./words.ts";

export type TableProps = { view: View; names: string[]; /** 这一步还剩多少毫秒 */ left: number | null; act: (m: Move) => Promise<boolean> | boolean; offline?: boolean[]; menu?: () => void };
/** 这一步演到第几拍了。拍子写在 marks 里，单位毫秒 */
function useBeat(key: string, marks: number[]) {
  const [b, set] = useState({ key, n: 0 }), list = marks.join();
  useEffect(() => { set({ key, n: 0 }); const ts = list ? list.split(",").map((t, i) => setTimeout(() => set({ key, n: i + 1 }), +t)) : []; return () => ts.forEach(clearTimeout); }, [key, list]);
  return b.key === key ? b.n : 0;
}
/** 说一个字要多久 */
const SIGN_MS = 560;

function Slab({ v, s, i, write, faces, pick, held }: { v: View; s: Sign; i: number; write?: boolean; faces?: Color[]; pick?: () => void; held?: boolean }) {
  const m = meaning(v, s);
  return <button type="button" className="fc-slab" data-alt={i % 2 || undefined} data-held={held || undefined} disabled={!pick} onClick={pick} style={{ "--i": i } as CSSProperties} aria-label={m ?? "还不认识的字"}>
    <Glyph id={s.glyph} not={s.not} write={write} delay={write ? 120 + i * SIGN_MS : 0}/><span className="sub" key={m ?? "?"} data-known={m ? true : undefined}>{m ?? "？"}</span>{faces && <span className="by">{faces.map(c => <img key={c} src={face(c)} alt=""/>)}</span>}</button>;
}

export function Table({ view: real, names, left, act, offline, menu }: TableProps) {
  // 揭开之前，分数、天色、盖章都先按没揭开的样子放着，不提前漏底
  const gifts = real.phase === "reveal" ? real.gifts : [], order = gifts.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b); function rank(i: number) { const g = gifts[i]; return g.hit ? 2 : real.paid && real.goal?.[g.cell] === "K" ? 1 : 0; }
  const beatOf = revealOf(real), OPEN = (i: number) => beatOf.hold + i * beatOf.each, giveMs = 700 + real.signs.length * SIGN_MS, marks = real.phase === "learn" ? [learnOf(real).big] : real.phase === "answer" ? [answerOf(real).big] : real.phase === "give" && !real.tries ? [giveMs] : real.phase === "deal" ? [900, 1700] : real.phase === "reveal" ? [...gifts.map((_, i) => OPEN(i)), OPEN(gifts.length)] : [];
  const [skip, setSkip] = useState(""), at = real.step + real.phase, skipped = skip === at, beat0 = useBeat(at, marks), beat = skipped ? marks.length : beat0, now = real.phase === "reveal" ? beat - 1 : -1, v = useMemo(() => { const shut = order.slice(now + 1).map(i => gifts[i]).filter(g => g.hit); if (!shut.length) return real; const cells = new Set(shut.map(g => g.cell)); order.slice(0, now + 1).forEach(i => cells.delete(gifts[i].cell)); return { ...real, taken: real.taken.map((t, c) => cells.has(c) ? null : t), points: real.points.map((n, p) => n - shut.filter(g => g.who === p).length) }; }, [real, now]);
  const me = v.me, human = v.side === "human", isAlien = v.side === "alien", key = v.step + v.phase, wait = useMemo(() => actorsOf(v), [v]), mine = wait.includes(me);
  const [cells, setCells] = useState<number[]>([]), [say, setSay] = useState<{ word: number; not?: boolean }[]>([]), [target, setTarget] = useState<number | null>(null), [want, setWant] = useState<number | null>(null), [held, setHeld] = useState<number | null>(null), [edit, setEdit] = useState<number | null>(null), [book, setBook] = useState<boolean | null>(null), [past, setPast] = useState(false), [busy, setBusy] = useState(false);
  const clock = useMemo(() => left === null ? null : { all: Math.max(left, paceOf(real, real.rules) ?? left), left }, [key]);
  const last = v.log.at(-1), who = v.phase === "say" || v.phase === "give" || v.phase === "reveal" ? v.aliens[v.turn] : -1, asker = ["zero", "answer", "teach", "reply", "learn"].includes(v.phase) ? v.humans[v.turn] : -1;
  // 舞台放大演一段，演完收回
  const big = v.phase === "deal" || v.phase === "reveal" || (v.phase === "learn" || v.phase === "answer" || v.phase === "give" && !v.tries) && beat === 0;
  const cur: typeof gifts[number] | undefined = gifts[order[now]], landed = v.phase === "reveal" && beat > gifts.length;

  useEffect(() => { setCells([]); setBusy(false); setBook(null); if (v.phase !== "give") setEdit(null); if (v.phase === "tidy" && v.rules.tidy === "erase") setHeld(null); if (v.phase === "teach" && mine) setWant(null); if (v.phase === "say") { setSay([]); setTarget(null); } }, [key]);
  // 新听到的字自动拿在手里，点一个词就记下
  useEffect(() => { if (human && v.phase === "learn" && last?.kind === "teach" && last.replies[0] && !v.mine!.some(g => g.includes(last.replies[0].sign.glyph))) setHeld(last.replies[0].sign.glyph); }, [key]);
  // 声音
  useEffect(() => {
    if (v.phase === "deal") { cue("land"); cue("pop", 1500); } if (v.phase === "answer" || v.phase === "learn") { const e = last; if (e?.kind === "teach") e.replies.forEach((r, i) => voice(color(v, r.aliens[0]), 2, 150 + i * SIGN_MS)); else voice(color(v, v.aliens[0]), 2, 150); cue("write", 200); }
    if (v.phase === "give" && !v.tries) v.signs.forEach((_, i) => { voice(color(v, who), 1, 120 + i * SIGN_MS); cue("write", 160 + i * SIGN_MS); }); if (v.phase === "reply") cue("ask"); if (v.phase === "reveal") { cue("drum"); order.forEach((k, i) => { const g = gifts[k]; cue("lid", OPEN(i) - 60); cue(g.hit ? "yes" : v.paid ? "eek" : "no", OPEN(i) + 260); if (g.hit) cue("point", OPEN(i) + 620); voice(color(v, who), g.hit ? 3 : 4, OPEN(i) + 300); }); if (gifts.some(g => g.hit)) cue("hooray", OPEN(gifts.length) + 60); }
    if (mine) { cue("turn"); buzz(18); }
  }, [key]);

  const send = async (m: Move) => { setBusy(true); const ok = await act(m); setBusy(false); return ok; };
  const write = (word: number) => {
    if (held === null) return; const on = !v.mine![word].includes(held); void act({ type: "NOTE", word, glyph: held, on }); cue(on ? "learn" : "tap"); if (on) { setHeld(null); if (word === want) setWant(null); }
  };
  const onWord = (w: number) => {
    cue("tap");
    if (human) { if (v.phase === "zero" && mine) { setWant(w === want ? null : w); return; } if (held !== null) { write(w); return; } if (v.mine![w].length) { setEdit(edit === w ? null : w); return; } if (v.phase === "teach" && mine || asker === me) setWant(w === want ? null : w); return; }
    if (!mine && !(v.phase === "reply" && isAlien)) return;
    if (v.phase === "reply") { void send({ type: "REPLY", word: w }); return; }
    if (v.phase === "say") setSay(a => { const x = a.find(y => y.word === w); return !x ? a.length < 6 ? [...a, { word: w }] : a : x.not ? a.filter(y => y !== x) : a.map(y => y === x ? { word: w, not: true } : y); });
  };
  const [lo, hi] = v.rules.span === "2-4" ? [2, 4] : [1, 5];
  const can = (c: number) => v.phase === "teach" ? v.rules.reuse || !v.taken[c] : !v.taken[c];
  const onCell = (c: number) => {
    if (!mine || !can(c)) return; cue("pick");
    if (v.phase === "teach") setCells(a => a.includes(c) ? a.filter(x => x !== c) : a.length < hi ? [...a, c] : a); else if (v.phase === "give") setCells(a => a[0] === c ? [] : [c]); else if (v.phase === "say" && wants(v, me, c)) setTarget(target === c ? null : c);
  };
  const nm = (p: number) => p === me ? "你" : names[p].replace(/^电脑·/, ""), speaker = who >= 0 ? alien(v, who) : "";

  /* ---------- 台上 ---------- */
  const time: Time = (() => { const k = Math.max(0, ...COLORS.map(c => v.taken.filter(t => t === c).length)) / v.need, r = v.coop ? Math.max(k, 1 - v.chips / 9) : k; return r < .2 ? "day" : r < .6 ? "dusk" : "night"; })();
  const replies = (v.phase === "learn" || v.phase === "answer") && last ? last.kind === "teach" ? last.replies : last.kind === "zero" ? [{ aliens: v.aliens, sign: { glyph: last.glyph } as Sign }] : [] : [];
  const draft: Sign[] = v.phase === "say" && mine ? say.map(x => x.not ? { glyph: v.tongue![x.word], not: true } : { glyph: v.tongue![x.word] }) : [];
  const slabs: { s: Sign; faces?: Color[] }[] = replies.length ? replies.map(r => ({ s: r.sign, faces: v.aliens.length > 1 && replies.length > 1 ? r.aliens.map(a => color(v, a)) : undefined })) : v.phase === "give" || v.phase === "reveal" ? v.signs.map(s => ({ s })) : draft.map(s => ({ s }));
  const mood = (p: number): Mood => {
    if (v.phase === "deal") return beat < 2 ? "idle" : "win"; if (v.phase === "reply") return v.replied[p] ? "idle" : "think"; if (v.phase === "answer" || v.phase === "learn") return beat === 0 && replies.some(r => r.aliens.includes(p)) ? "talk" : "idle"; if (v.phase === "say") return p === who ? "think" : "idle"; if (v.phase === "give") return p === who && beat === 0 && !v.tries ? "talk" : "idle";
    if (v.phase === "reveal" && p === who) { if (landed) return gifts.some(g => g.hit) ? "love" : v.paid ? "eek" : "no"; return !cur ? "think" : cur.hit ? "yes" : v.paid ? "eek" : "no"; } return "idle";
  };
  const lone = who >= 0 ? who : v.aliens.length === 1 ? v.aliens[0] : -1, side = v.aliens.filter(a => a !== lone);
  const spot = (a: number) => a === lone ? "main" : lone >= 0 ? side.indexOf(a) ? "far-r" : "far-l" : ["l", "m", "r"][v.aliens.length === 2 ? v.aliens.indexOf(a) * 2 : v.aliens.indexOf(a)];
  const got = landed ? gifts[order.at(-1)!] : cur, held1 = got?.hit ? got : undefined;
  const solo = v.aliens.length === 1, they = isAlien ? solo ? "你" : "你们" : solo ? "外星人" : "他们";
  const line = (() => {
    const last1 = gifts.filter(g => g.hit), one = [...new Set(last1.map(g => g.cell))];
    switch (v.phase) {
      case "deal": return "飞船来了"; case "zero": return mine ? `先当面问一个词，${they}会写给大家看` : `${nm(asker)}在想先问哪个词`; case "answer": return last?.kind === "zero" ? `“${WORDS[last.word]}”，${they}这样写` : "";
      case "teach": return mine ? `挑几件有共同点的东西，问${they}怎么说` : `${nm(asker)}在挑东西提问`;
      case "reply": return isAlien ? v.replied[me] ? "等同伴写好" : `${nm(asker)}指着这${v.cells.length > 1 ? "几" : ""}件东西，你觉得在问哪个词？` : `外星人在猜${asker === me ? "你" : nm(asker)}想问什么`;
      case "learn": return replies.length ? replies.length > 1 ? `${they}想的不一样，各写各的` : `${they}写下了这个字` : `${they}没有回答`;
      case "say": return mine ? target === null ? "挑一件你想要的东西" : `用${solo ? "你" : "你们"}的字说出${item(v, target)}，别说得太明白` : `${speaker}在想怎么开口`;
      case "give": return human ? v.vote !== null && v.vote >= 0 ? `等${list(wait.map(nm))}选好` : v.tries ? `不是这件。还能再送一次` : `${speaker}想要什么？挑一件送上去` : who === me ? "地球人在猜你要什么" : `地球人在猜${speaker}要什么`;
      case "reveal": return landed ? one.length ? `${speaker}收下了${list(one.map(c => item(v, c)))}` : gifts.length ? v.paid ? `没人要这个，多扣 ${v.paid} 次机会` : `${speaker}都不要` : "这次没有人送" : !cur ? "一起揭开……" : cur.hit ? `${nm(cur.who)}送对了` : `${nm(cur.who)}送的${item(v, cur.cell)}，${speaker}不要`;
      case "tidy": return "分数一样，比谁的笔记对得多"; default: return "";
    }
  })();
  const stage = <section className="fc-stage" data-big={big || undefined} data-time={time} data-phase={v.phase} aria-live="polite">
    <Scene time={time} over={gifts.length > 0 && <div className="fc-gifts" style={{ "--n": gifts.length } as CSSProperties}><div className="fc-bench"/>{gifts.map((g, i) => { const open = order.indexOf(i) <= now; return <div key={i} className="fc-gift" data-open={open || undefined} data-hit={open ? String(g.hit) : undefined} data-danger={open && !g.hit && !!v.paid || undefined} style={{ "--i": i, "--dx": gifts.length === 1 ? 1.15 : (gifts.length - 1) / 2 - i } as CSSProperties}><Human who={humanFace(v, g.who)} mood={!open ? 0 : g.hit ? 1 : 2}/><img className="thing" src={pic(v.items[g.cell])} alt=""/><img className="lid" src={A + "lid.webp"} alt=""/>{open && g.hit && <b className="plus">+1</b>}<em>{nm(g.who)}</em></div>; })}</div>}>
      <img className="fc-ufo" src={A + "ufo.webp"} alt="" hidden/><div className="fc-ship" data-in={v.phase === "deal" || undefined}><i style={{ backgroundImage: `url(${A}ufo.webp)` }}/><span/></div>
      {v.aliens.map((a, i) => <Alien key={a} c={color(v, a)} mood={mood(a)} spot={slabs.length && !big && a === lone ? "aside" : spot(a)} lag={i * 210} hold={held1 && a === who ? v.items[held1.cell] : null}/>)}
      {asker >= 0 && !(v.phase === "learn" && beat) && <Human who={humanFace(v, asker)} className="asker" mood={v.phase === "learn" || v.phase === "answer" ? 1 : 0}/>}
    </Scene>
    {(v.phase === "learn" || v.phase === "reply") && v.cells.length > 0 && <div className="fc-asked" key={v.step > 0 ? "a" + v.round + asker : "a"}>{v.cells.map((c, i) => <img key={c} src={pic(v.items[c])} alt={item(v, c)} style={{ "--i": i } as CSSProperties}/>)}</div>}
    {slabs.length > 0 && !(v.phase === "reveal") && <div className="fc-slabs" key={v.phase === "say" ? "draft" : v.phase === "give" ? "g" + v.round + who : key} style={{ "--n": Math.max(slabs.length, 3) } as CSSProperties}>{slabs.map((x, i) => <Slab key={i + "-" + x.s.glyph} v={v} s={x.s} i={i} faces={x.faces} write={v.phase !== "say" && !v.tries} held={human && held === x.s.glyph} pick={human ? () => { cue("tap"); setHeld(held === x.s.glyph ? null : x.s.glyph); } : undefined}/>)}</div>}
    <p className="fc-cap" key={line} data-big={big || undefined}>{line}</p>
  </section>;

  /* ---------- 二十五件东西 ---------- */
  const sel = v.phase === "reply" || v.phase === "learn" && beat === 0 ? v.cells : cells;
  const grid = <section className="fc-grid" aria-label="二十五件东西" data-pick={mine && ["teach", "give", "say"].includes(v.phase) || undefined}>{v.items.map((it, c) => {
    const t = v.taken[c], g = v.goal?.[c], own = isAlien && wants(v, me, c), other = isAlien && !t && g && g !== "K" && !own && !v.coop && v.aliens.some(a => color(v, a) === g.toLowerCase()) ? g.toLowerCase() as Color : null;
    return <button type="button" key={c} className="fc-tile" data-testid={"fc-cell-" + c} disabled={!mine || !["teach", "give", "say"].includes(v.phase) || !can(c)} aria-pressed={sel.includes(c)} data-sel={sel.includes(c) || undefined} data-vote={v.vote === c && v.phase === "give" || undefined} data-own={own || undefined} data-bad={isAlien && v.coop && g === "K" && !t || undefined} data-target={target === c && !t || undefined} data-taken={t || undefined} onClick={() => onCell(c)} style={{ backgroundImage: `url(${A}t${(c * 7 + 2) % 3}.webp)` }}>
      <img src={pic(it)} alt="" draggable={false}/><b>{ITEMS[it].name}</b>{own && <i className="star" aria-label="你想要"/>}{other && <img className="mate" src={face(other)} alt="同伴想要"/>}{isAlien && v.coop && g === "K" && !t && <i className="bad">别送</i>}{t && <img className="seal" src={face(t)} alt="已经收下"/>}</button>;
  })}</section>;

  /* ---------- 笔记或语言表 ---------- */
  const known = v.mine?.filter(g => g.length).length ?? 0, sayOn = new Map(say.map(x => [x.word, x.not ? "not" : "yes"])), showing = new Set(slabs.map(x => x.s.glyph));
  const tip = isAlien ? v.phase === "reply" && !v.replied[me] ? "点一个字回答" : v.phase === "say" && mine ? target === null ? v.coop ? "先挑带星星的。“别送”是危险物，送来多扣一次机会" : "先挑一件带星星的，那是你想要的" : "点字开口，再点一次变成“不是”" : "你们的字" : v.phase === "tidy" && v.tied.includes(me) && (held === null || v.rules.tidy === "erase") ? "点开一个词，把拿不准的字划掉。一个词只剩一个对的字才算" : held !== null ? <>手里拿着<Glyph id={held}/>，点一个词记下来</> : v.phase === "zero" && mine ? "点一个词" : v.phase === "teach" && mine ? want === null ? "可以先点一个想学的词，只有你看得到" : `你想学“${WORDS[want]}”` : "点上面的字，再点一个词，就记下来";
  const words = <div className="fc-words" data-side={v.side ?? "watch"} data-held={held !== null || undefined}>{WORDS.map((w, i) => { const gs = v.tongue ? [v.tongue[i]] : v.mine?.[i] ?? [], mate = isAlien && v.picks ? v.aliens.filter(a => a !== me && v.picks![a] && v.picks![a]!.glyph === v.tongue![i]) : []; return <button type="button" key={w} className="fc-word" data-testid={"fc-word-" + i} data-on={sayOn.get(i) ?? (v.phase === "reply" && isAlien && v.picks?.[me]?.glyph === v.tongue?.[i] ? "yes" : undefined)} data-want={want === i || undefined} data-lit={gs.some(g => showing.has(g)) || undefined} data-many={gs.length > 1 || undefined} onClick={() => onWord(i)}><span>{w}</span><em>{gs.length ? gs.map(g => <Glyph key={g} id={g} not={sayOn.get(i) === "not"}/>) : <i/>}</em>{mate.map(a => <img key={a} src={face(color(v, a))} alt=""/>)}</button>; })}</div>;
  const btn = (text: string, on: boolean, f: () => void) => <button type="button" className="fc-btn main" data-testid="fc-go" disabled={!on || busy} onClick={f}>{text}</button>;
  const action = !mine ? null : v.phase === "zero" ? btn(want === null ? "先点一个词" : `问“${WORDS[want]}”怎么写`, want !== null, () => void send({ type: "ASK", word: want! })) : v.phase === "teach" ? btn(cells.length < lo ? `先挑${lo > 1 ? " " + lo + " " : ""}件东西` : `就问这${cells.length > 1 ? " " + cells.length + " " : ""}件`, cells.length >= lo, () => void send({ type: "TEACH", cells })) : v.phase === "say" ? btn(target === null ? "先挑一件想要的" : !say.length ? "先点一个字" : "说出去", target !== null && say.length > 0, () => void send({ type: "SAY", words: say, cell: target! })) : v.phase === "give" ? btn(cells.length ? `送出${item(v, cells[0])}` : "先挑一件", cells.length === 1, () => void send({ type: "GIVE", cell: cells[0] })) : v.phase === "tidy" ? btn("笔记交上去", true, () => void send({ type: "READY" })) : null;
  const dock = <section className="fc-dock" data-book={book === null ? "auto" : book ? "open" : "shut"} data-need={isAlien && mine && (v.phase !== "say" || target !== null) || v.phase === "learn" || v.phase === "zero" && mine || held !== null || undefined}>
    {clock && mine && <i className="fc-time" key={key} style={{ animationDuration: clock.all + "ms", animationDelay: clock.left - clock.all + "ms" }}/>}
    <header><p>{tip}</p>{human && held === null && <small>听懂 {known}／25</small>}{held !== null && <button type="button" className="fc-link" onClick={() => setHeld(null)}>先不记</button>}</header>
    {words}
    {edit !== null && v.mine && <div className="fc-edit"><span>“{WORDS[edit]}”下面记着</span>{v.mine[edit].map(g => <button type="button" key={g} className="fc-btn" onClick={() => { cue("tap"); void act({ type: "NOTE", word: edit, glyph: g, on: false }); if (v.mine![edit].length < 2) setEdit(null); }}><Glyph id={g}/>划掉</button>)}<button type="button" className="fc-link" onClick={() => setEdit(null)}>留着</button></div>}
    <footer><button type="button" className="fc-btn" data-testid="fc-past" onClick={() => { cue("tap"); setPast(true); }}>说过的话</button><button type="button" className="fc-btn short" onClick={() => setBook(!(book ?? false))}>{isAlien ? "语言表" : "笔记"}</button>{v.phase === "give" && mine && v.tries > 0 && <button type="button" className="fc-btn" onClick={() => void send({ type: "STOP" })}>不送了</button>}{action ?? <p className="fc-wait">{v.phase === "give" && v.vote !== null && v.vote >= 0 ? `你送的是${item(v, v.vote)}` : wait.length ? `等${list(wait.slice(0, 3).map(nm))}` : ""}</p>}</footer>
  </section>;
  // 舞台盖住桌面的时候，点哪儿都先收回来；点舞台算看完了
  const look = (e: React.PointerEvent) => { if (!big || v.phase === "reveal" && beat > gifts.length) return; const on = (e.target as Element).closest(".fc-stage"); if (on) { setSkip(at); void act({ type: "READY" }); } else if (v.phase !== "reveal" && v.phase !== "deal") setSkip(at); };
  return <div className="fc-table" data-testid="fc-table" data-n={v.n} onPointerDownCapture={look} data-side={v.side ?? "watch"} data-phase={v.phase} data-time={time}>
    <header className="fc-players">{[...v.aliens, ...[...v.humans].sort((a, b) => a - b)].map(p => { const r = v.roles[p], n = r.side === "alien" ? v.taken.filter(t => t === r.color).length : v.points[p]; return <div key={p} className="fc-p" data-me={p === me || undefined} data-wait={wait.includes(p) || undefined} data-off={offline?.[p] || undefined} data-c={r.side === "alien" ? r.color : undefined}>{r.side === "alien" ? <img src={face(r.color)} alt=""/> : <Human who={humanFace(v, p)}/>}<span>{nm(p)}</span>{r.side === "alien" ? v.need > 5 ? <b>{n}／{v.need}</b> : <u>{Array.from({ length: v.need }, (_, i) => <i key={i} data-on={i < n || undefined}/>)}</u> : <b key={n}>{n}<em> 分</em></b>}</div>; })}{v.coop && <div className="fc-chips" data-low={v.chips < 3 || undefined}><span>还剩</span><b key={v.chips}>{v.chips}<em> 次</em></b></div>}{menu && <button type="button" className="fc-dots" aria-label="菜单" data-testid="fc-menu" onClick={menu}><i/><i/><i/></button>}</header>
    {stage}{grid}{dock}
    {past && <Past v={v} nm={nm} close={() => setPast(false)} pick={human ? g => { setHeld(g); setPast(false); cue("tap"); } : undefined}/>}
  </div>;
}
/** 说过的话：哪几件东西换来哪个字，谁要礼物时说了什么 */
function Past({ v, nm, close, pick }: { v: View; nm: (p: number) => string; close: () => void; pick?: (g: number) => void }) {
  const chip = (s: Sign, k: number) => { const m = meaning(v, s); return <button type="button" key={k} className="fc-chip" disabled={!pick} onClick={() => pick?.(s.glyph)}><Glyph id={s.glyph} not={s.not}/><span data-known={m ? true : undefined}>{m ?? "？"}</span></button>; };
  return <div className="fc-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="fc-sheet" role="dialog" aria-modal="true" aria-label="说过的话"><header><h2>说过的话</h2><button type="button" className="fc-btn" onClick={close}>关闭</button></header><ol>{[...v.log].reverse().map((e, i) => <li key={v.log.length - i}>{e.kind === "zero" ? <><p>{nm(e.who)}问“{WORDS[e.word]}”</p><div>{chip({ glyph: e.glyph }, 0)}</div></> : e.kind === "teach" ? <><p>{nm(e.who)}指着</p><div>{e.cells.map(c => <img key={c} src={pic(v.items[c])} alt={item(v, c)}/>)}<i className="to"/>{e.replies.map((r, k) => chip(r.sign, k))}</div></> : <><p>{alien(v, e.who)}想要礼物</p><div>{e.signs.map(chip)}</div><div className="res">{e.gifts.filter((g, k) => e.gifts.findIndex(x => x.cell === g.cell) === k).map(g => <span key={g.cell} data-hit={g.hit || undefined}><img src={pic(v.items[g.cell])} alt=""/>{item(v, g.cell)}{g.hit ? "，收下了" : "，不要"}</span>)}</div></>}</li>)}{!v.log.length && <li><p>还没有人说话</p></li>}</ol></div></div>;
}
function actorsOf(v: View): number[] {
  switch (v.phase) { case "zero": case "teach": return [v.humans[v.turn]]; case "reply": return v.aliens.filter(a => !v.replied[a]); case "say": return [v.aliens[v.turn]]; case "give": return v.humans.filter(h => !v.voted[h]); case "tidy": return v.tied.filter(h => !v.ready[h]); default: return []; }
}
function wants(v: View, p: number, c: number) { if (!v.goal || v.taken[c] || v.side !== "alien") return false; const g = v.goal[c]; return v.coop ? v.rules.coop === "five" ? g !== "K" : g === "G" : g === color(v, p).toUpperCase(); }
/** 四个地球人的长相按座位顺序发 */
export const humanFace = (v: View, p: number) => [...v.humans].sort((a, b) => a - b).indexOf(p) % 4;
