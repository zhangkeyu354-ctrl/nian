import { useEffect, useRef, useState, type CSSProperties } from "react";
import { coop, other, party, RANK, usesDoubleAmulets, waiting, wordError, type View } from "../../../../packages/landmarks/src/engine.ts";
import type { LdAction, LdSnapshot } from "../../../../packages/landmarks/src/protocol.ts";
import { Item, isItem, NAMES, TEAMS, useSeconds } from "./parts.tsx";
import { cue } from "./sfx.ts";
import { Word } from "./Island.tsx";

export type Go = (a: LdAction) => Promise<boolean>;
interface Props { snap: LdSnapshot; me: number; go: Go; busy: boolean; pick: number | null; host: boolean; party: boolean; again: () => void; /** 向导标的目标挨着哪些词；没标是 null */ aim: string[] | null }
/** 屏幕下方的操作台：每一步该谁做什么。 */
export function Dock(p: Props) {
  const { snap, me, go, busy, pick } = p, v = snap.view!, who = (i: number) => i === me ? "你" : snap.players[i]?.name ?? "有人", name = (i: number) => snap.players[i]?.name ?? "向导", nav = v.navs[v.turn], lead = v.leads[v.turn], mine = v.teams[me] === v.turn, versus = !coop(v), team = versus ? TEAMS[v.turn] : "";
  if (v.phase === "over") return <Final {...p}/>;
  let body;
  if (v.objection !== null) body = me === nav
    ? <><h2>{who(v.objection)}觉得「{v.clue}」犯规</h2><p>方位、字形、谐音、字数都不能拿来暗示。</p><div className="ld-row"><button type="button" className="ld-btn" disabled={busy} data-testid="ld-keep" onClick={() => void go({ type: "ANSWER", redo: false })}>不犯规，继续</button><button type="button" className="ld-btn main" disabled={busy} data-testid="ld-redo" onClick={() => void go({ type: "ANSWER", redo: true })}>收回，换一个词</button></div></>
    : <><h2>「{v.clue}」算不算犯规？</h2><p>等{name(nav)}答复。收回的话会换一个词，不多扣水。</p></>;
  else if (v.phase === "write") body = me === nav ? <Write key={v.steps.length} v={v} go={go} busy={busy} aim={p.aim}/>
    : <div className="ld-place"><span className="ld-plank" data-team={versus ? v.turn : undefined} aria-hidden="true">{[0, 1, 2].map(n => <i key={n} style={{ "--n": n } as CSSProperties}/>)}</span><div><h2>{name(nav)}正在想词</h2><p>{versus && !v.steps.length ? usesDoubleAmulets(v) ? "双枚在岛（自定义变体）：两枚都藏在岛上，两队开局均无。" : `护身符一共两枚：岛上藏着一枚，后出手的${TEAMS[other(v.first)]}手里先有一枚。` : versus && !mine ? `轮到${team}。他们放下的词，你们之后也能接着用。` : v.steps.length ? "先看看岛上有哪些词，等会儿一起猜他指哪里。" : v.map ? "你看过地图，这局不能再选位置。" : "向导看得到整张地图。他给一个词，你们把它放到意思相关的旧词旁边。"}</p></div></div>;
  else {
    const can = mine && !v.knows[me] && me >= 0, others = Object.entries(v.marks).filter(([i]) => +i !== me), agree = pick !== null ? others.filter(([, c]) => c === pick).length : 0, team_ = party(v, v.turn).length;
    body = <div className="ld-place"><span className="ld-plank" key={v.clue} data-new data-team={versus ? v.turn : undefined}><Word w={v.clue!}/></span><div>
      <h2>{can ? me === lead ? pick === null ? "放在哪个旧词旁边？" : "就放这里？" : pick === null ? "你觉得在哪？" : "记下了" : me === nav ? "他们在商量" : `${team || "大家"}在商量`}</h2>
      <p>{can ? me === lead ? pick === null ? team_ > 1 ? "点一格。这一步由你拍板，下一步换人。" : "点一格亮着的，翻开才知道是什么。" : agree ? `${agree} 个人也选了这格` : others.length ? "还有人选了别的格，再商量一下？" : "点别的格可以改" : `点一格告诉大家，由${name(lead)}拍板` : me === nav ? p.aim ? "亮着白圈的是你标的目标，只有你看得到。别出声提示。" : "别出声提示，他们放好就会翻开。" : v.map && me >= 0 && mine ? "你看过地图，这局只能旁观。" : `由${name(lead)}拍板`}</p></div></div>;
    body = <>{body}{can && <div className="ld-row"><button type="button" className="ld-btn quiet" disabled={busy} data-testid="ld-object" onClick={() => void go({ type: "OBJECT" })}>这词犯规</button>{me === lead && <button type="button" className="ld-btn main" data-testid="ld-place" disabled={busy || pick === null} onClick={() => void go({ type: "PLACE", cell: pick!, clue: v.clue! })}>{pick === null ? "先选一格" : "放这里，翻开"}</button>}</div>}{!can && versus && me >= 0 && me !== nav && !v.knows[me] && <div className="ld-row"><button type="button" className="ld-btn quiet" disabled={busy} data-testid="ld-object" onClick={() => void go({ type: "OBJECT" })}>这词犯规</button></div>}</>;
  }
  return <section className="ld-dock" data-hot={me >= 0 && waiting(v).includes(me) || undefined} data-phase={v.phase}>{body}<Stuck {...p}/></section>;
}

function Write({ v, go, busy, aim }: { v: View; go: Go; busy: boolean; aim: string[] | null }) {
  const [text, setText] = useState(""), [typing, setTyping] = useState(false), input = useRef<HTMLInputElement>(null), bad = text.trim() && !typing ? wordError(v, text) : "", ok = !!text.trim() && !bad && !typing;
  const send = () => { if (!ok || busy) return; input.current?.blur(); cue("word"); void go({ type: "CLUE", word: text }); };
  useEffect(() => { if (matchMedia("(hover: hover)").matches) input.current?.focus(); }, []);
  return <form className="ld-write" onSubmit={e => { e.preventDefault(); if (!typing) send(); }}><h2>给一个词，带他们去下一格</h2>
    <div className="ld-row"><input ref={input} data-testid="ld-word" value={text} maxLength={14} autoComplete="off" enterKeyHint="send" placeholder="写一个词" aria-label="线索词" onChange={e => setText(e.target.value)} onCompositionStart={() => setTyping(true)} onCompositionEnd={e => { setTyping(false); setText(e.currentTarget.value); }} onKeyDown={e => { if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault(); }}/><button className="ld-btn main" data-testid="ld-send" disabled={busy || !ok}>{busy ? "正在给出" : "给出这个词"}</button></div>
    <p data-bad={!!bad || undefined} role={bad ? "alert" : undefined}>{bad || (aim ? `去这格，词要让人想到「${aim.join("」「")}」` : v.steps.length ? "点一个亮着的格子标成目标。不能暗示方位、字形和字数" : "先点一个想去的格子，看看它挨着哪些旧词")}</p></form>;
}

/** 在等的人掉线或太久没动，同伴可以替他，或者不等了。 */
function Stuck({ snap, me, go, busy }: Props) {
  const v = snap.view!, w = snap.wait, left = useSeconds(w?.seconds, w ? `${w.seat}:${w.offline}:${snap.version}` : ""); if (!w || w.seat === me || !w.offline && w.seconds > 0) return null;
  const who = snap.players[w.seat]?.name, nav = v.navs[v.turn] === w.seat, mine = me >= 0 && v.teams[me] === v.turn && !v.knows[me], pair = party(v, v.turn).length > 1;
  if (w.seconds > 0) return <p className="ld-stuck" role="status">{who}掉线了，{left ? `再等 ${left} 秒` : "可以不等了"}</p>;
  return <div className="ld-stuck"><p>{who}{w.offline ? "掉线了" : "很久没动了"}</p>{me >= 0 && <div className="ld-row">{mine && pair && <button type="button" className="ld-btn" disabled={busy} data-testid="ld-take" onClick={() => void go({ type: nav ? "TAKE_MAP" : "PASS_LEAD" })}>{nav ? "我来当向导" : "换个人拍板"}</button>}<button type="button" className="ld-btn quiet" disabled={busy} data-testid="ld-quit" onClick={() => void go({ type: "QUIT" })}>不等了，结束这局</button></div>}</div>;
}

export function ending(v: View, me: number): { title: string; text: string; won: boolean | null } {
  const g = v.got[0], mine = v.teams[me];
  if (v.reason === "quit") return { title: "这局提前结束", text: "没有输赢。看看宝藏都藏在哪。", won: null };
  if (coop(v)) { const text = { dry: "水喝完了，没能走到出口。", curse2: "碰上第二个诅咒，护身符也救不了。", "cursed-exit": "带着诅咒走到出口，船不肯开。", "empty-exit": "到了出口，可是一份宝藏都没找到。", escape: g.gold === (v.mode === "easy" ? 3 : 4) ? "宝藏全带走了，一份不剩。" : `带着 ${g.gold} 份宝藏坐船离岛。` } as Record<string, string>; return { title: v.winner === 0 ? RANK[g.gold] : "留在了岛上", text: text[v.reason!], won: v.winner === 0 }; }
  const w = v.winner!, lost = TEAMS[other(w)], text = v.reason === "fourth" ? `先拿到 4 份宝藏，诅咒也都解掉了。` : v.reason === "cursed-fourth" ? `${lost}拿到第 4 份宝藏时还带着诅咒。` : `${lost}的诅咒没有护身符能解了。`;
  return { title: `${TEAMS[w]}赢了`, text, won: me >= 0 ? w === mine : null };
}
function Final({ snap, me, busy, host, party: inParty, again }: Props) {
  const v = snap.view!, e = ending(v, me);
  return <section className="ld-dock ld-final" data-won={e.won === null ? undefined : e.won ? "yes" : "no"}><header><div><h2>{e.title}</h2><p>{e.text}</p></div>{coop(v) && <span className="ld-loot">{Array.from({ length: v.mode === "easy" ? 3 : 4 }, (_, i) => <Item key={i} id="treasure" className={i < v.got[0].gold ? "won" : "want"}/>)}</span>}</header>
    <ol className="ld-trail" aria-label="这一路的词">{v.steps.map((s, i) => <li key={i} data-team={coop(v) ? undefined : s.team}><small>{i + 1}</small><b>{s.word}</b>{isItem(s.kind) ? <Item id={s.kind} size={24} title={NAMES[s.kind]}/> : <span>空</span>}</li>)}{!v.steps.length && <li>还没放下词就结束了</li>}</ol>
    {inParty ? <p role="status">{host ? "屏幕上方出现「这局结束了」后，点开就能再来一局" : "等房主再开一局"}</p> : host ? <button type="button" className="ld-btn main" data-testid="ld-again" disabled={busy} onClick={again}>再来一局，换人当向导</button> : <p role="status">等房主开下一局</p>}</section>;
}
