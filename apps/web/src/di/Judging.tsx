import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { InkAction } from "../../../../packages/drawing-impostor/src/ink.ts";
import type { MatchView } from "../../../../packages/drawing-impostor/src/rules.ts";
import { countAt, tallyBeats } from "../../../../packages/drawing-impostor/src/reveal.ts";
import { Avatar, Icon } from "./Art.tsx";
import { StillPaper } from "./Paper.tsx";
import { diSound } from "./sound.ts";
import "./judging.css";

type Actor = MatchView["actors"][number];
type CountState = { scope: string; shown: number; resolved: boolean; animated: boolean };
type Props = {
  view: MatchView;
  self: string | null;
  book: (id: string) => InkAction[];
  reading: TallyReading;
  connected: boolean;
  sendingVote: boolean;
  sound: boolean;
  lastLook?: string | null;
  onZoom: (id: string, trigger: HTMLButtonElement) => void;
  onPick: (id: string | null, lock: boolean) => void;
  onContinue: () => void;
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

function roleName(r: Actor["role"]) { return r === "impostor" ? "内鬼" : r === "crew" ? "船员" : ""; }

function VoteSeal({ method, role, animate }: { method: "vote" | "night"; role?: Actor["role"]; animate: boolean }) {
  return <div className={"di-paper-seal" + (animate ? " comes-down" : "")} data-testid="di-paper-seal">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M18 18c25 19 42 39 65 65M83 20C55 36 35 58 19 81"/></svg>
    <span><b>{method === "vote" ? "被投出" : "夜间出局"}</b>{role && <small>{roleName(role)}</small>}</span>
  </div>;
}

/** One clock gates both the public evidence desk and the just-eliminated player's own UI. */
export function useTallyReading({view:v,observedAt,serverNow,connected,sound}: {
  view: MatchView; observedAt:number; serverNow:number; connected:boolean; sound:boolean;
}) {
  const [progress, setProgress] = useState<CountState|null>(null);
  const reduceOnce = useRef<string|null>(null);
  const reduced = useReducedMotion(), lastPhase = useRef(v.phase), sweep = useRef({ count:0, seal:false });
  const timing = useRef({ serverNow, observedAt, sound });
  timing.current = { serverNow, observedAt, sound };
  const day = v.phase === "DAY";
  const counting = useMemo(() => tallyBeats(day ? v.day : null, v.actors), [day, v.day, v.actors]);
  // Stable count input across joins, messages and viewport changes within the same reading.
  const sequence = useRef(counting); sequence.current = counting;
  const elapsed = () => timing.current.serverNow + (performance.now() - timing.current.observedAt) - v.since;

  useLayoutEffect(() => {
    const fromVote = lastPhase.current === "VOTE";
    lastPhase.current = v.phase;
    if (v.phase !== "DAY") return;
    const n = sequence.current.length, totalWindow = (v.until ?? v.since) - v.since;
    let raf = 0, frozen = false;
    const commitStatic = () => {
      frozen = true; cancelAnimationFrame(raf);
      setProgress({ scope:v.scope, shown:n, resolved:true, animated:false });
    };
    // A fresh join, reconnect or hidden-tab catch-up shows the confirmed result, not an artificial delay.
    if (!fromVote || !connected || reduced || document.hidden || elapsed() > 920 || totalWindow <= 1000) { commitStatic(); return; }
    sweep.current = { count:0, seal:false };
    setProgress({ scope:v.scope, shown:0, resolved:false, animated:true });
    const tick = () => {
      if (frozen || reduceOnce.current === v.scope) return;
      const next = countAt(totalWindow, elapsed(), n);
      if (next.shown > sweep.current.count && next.shown <= n) {
        sweep.current.count = next.shown;
        diSound(timing.current.sound, "tally");
      }
      if (next.resolved) {
        if (!sweep.current.seal && v.day?.seat) diSound(timing.current.sound, "stamp");
        sweep.current.seal = true;
      }
      setProgress(old => old?.scope === v.scope && old.resolved && !old.animated ? old :
        old?.scope === v.scope && old.shown === next.shown && old.resolved === next.resolved ? old :
          { scope:v.scope, animated:true, ...next });
      if (!next.resolved) raf = requestAnimationFrame(tick);
    };
    const visibility = () => { if (document.hidden) commitStatic(); };
    document.addEventListener("visibilitychange", visibility);
    raf = requestAnimationFrame(tick);
    return () => { frozen = true; cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", visibility); };
  }, [v.scope, connected, reduced]);

  const activeProgress = progress?.scope === v.scope ? progress : null;
  const starting = day && !reduced && connected && !document.hidden && lastPhase.current === "VOTE" && elapsed() <= 920;
  const shown = activeProgress?.shown ?? (starting ? 0 : counting.length);
  const resolved = !day || (activeProgress?.resolved ?? !starting);
  return {
    counting, shown, resolved, reduced, animated: !!activeProgress?.animated,
    immediately: () => {
      reduceOnce.current = v.scope;
      setProgress({ scope:v.scope, shown:counting.length, resolved:true, animated:false });
    },
  };
}

export type TallyReading = ReturnType<typeof useTallyReading>;

export function Discussion({ view:v, self, book, reading, connected, sendingVote, sound, lastLook, onZoom, onPick, onContinue }: Props) {
  const [layout, setLayout] = useState<"pair"|"table">("pair");
  const [side, setSide] = useState<0|1>(1);
  const [pins, setPins] = useState<[string|null,string|null]>([null,null]);
  const day = v.phase === "DAY", night = v.phase === "DAWN", verdict = day ? v.day : night ? v.night : null;
  const { counting, shown, resolved, reduced, animated } = reading;
  const playing = day && !resolved;
  const stamped = day || night ? resolved ? verdict?.seat : null : null;
  const hot = playing ? counting[shown-1]?.seat : null;
  const vote = v.phase === "VOTE";
  const mayVote = vote && !v.spectator && !!self;
  const selected = v.selected;
  const mayPick = mayVote && connected && !sendingVote && !selected?.locked;
  const counts: Record<string,number> = {};
  let skips = 0;
  for (const mark of counting.slice(0,shown)) { if (mark.seat) counts[mark.seat] = (counts[mark.seat] ?? 0) + 1; else skips++; }

  const roster = v.actors;
  const by = (id?: string|null) => id ? roster.find(a=>a.id===id) : undefined;
  const available = roster.filter(a=>!a.out || a.out.round===v.round);
  const defaultFirst = by(self) && available.some(x=>x.id===self) ? by(self) : available[0] ?? roster[0];
  const fallback = (except?:string) => available.find(a=>a.id!==except && (book(a.id)?.length ?? 0)>0) ??
    available.find(a=>a.id!==except) ?? roster.find(a=>a.id!==except);
  let first = by(pins[0]) ?? defaultFirst;
  const looked = by(lastLook);
  let second = by(pins[1]) ?? (looked?.id !== first?.id ? looked : undefined) ?? fallback(first?.id);
  if (first?.id === second?.id) second = fallback(first?.id);
  if (stamped && by(stamped) && ![first?.id,second?.id].includes(stamped)) first = by(stamped);
  const candidate = by(verdict?.seat);
  const target = by(selected?.target);
  const isAlly = (id:string) => !v.spectator && v.team.includes(id);
  function pin(id: string) {
    const chosen: [string|null,string|null] = [first?.id ?? null,second?.id ?? null];
    if (chosen[1-side] === id) chosen[1-side] = chosen[side];
    chosen[side] = id;
    setPins(chosen);
    setLayout("pair");
    setSide(side===0?1:0);
    diSound(sound,"tap");
  }

  const ownOut = stamped === self;
  const status = vote ? "谁在装懂？" : playing ? "正在计票…" : candidate ?
    ownOut ? "你出局了" : candidate.name + " 出局" : night ? "平安天亮" : "本轮无人出局";
  const explain = vote
    ? v.spectator ? "你在观战，只能看画、比较和聊天。" : "比一比，再选嫌疑人。比较、放大都不会投票。"
    : playing ? "票数只在投票截止后公开。" : candidate
      ? (night ? "夜间淘汰" : "被投出") + (candidate.role ? " · " + roleName(candidate.role) : " · 身份留到终局") + (ownOut ? "。你仍可看画与观众聊天。" : "。")
      : night ? "今晚无人出局。" : verdict?.reason==="tie" ? "最高票打平，无人被投出。" :
        verdict?.reason==="threshold" ? "最高只有 1 票，未达到两票门槛。" : "未收到指向玩家的票。";

  const stampFor = (a: Actor) => stamped === a.id ?
    <VoteSeal method={night?"night":"vote"} role={a.role} animate={animated && !reduced}/> : null;
  const showOldOut = (a:Actor) => !!a.out && (a.out.round < v.round || ((day||night) && resolved));
  const voteButtonLabel = selected?.locked ? "已确认" : sendingVote ? "正在送票…" : "确认投票";
  return <section className={"di-judging di-voting " + (layout === "pair" ? "pair-mode" : "table-mode") + (playing ? " counting" : "")}
    data-view={layout} data-counting={playing?"yes":"no"} data-testid="di-discussion-bench">
    <div className={"di-judging-top" + (!vote ? " di-day-scene di-judging-report" : "")}>
      <div className="di-judging-title">
        <span className="di-eyebrow">{vote ? "现场画作 · 讨论" : night ? "窗边天亮 · 夜间结果" : "票数公布 · 本轮证据"}</span>
        <h1 data-testid={vote ? "di-discussion-title" : "di-reading-title"}>{status}
          {day && <span className="di-read-progress" data-testid="di-count-progress">{shown}/{counting.length}</span>}
        </h1>
      </div>
      <div className="di-evidence-tabs" role="group" aria-label="证据显示方式">
        <button type="button" aria-pressed={layout==="pair"} onClick={()=>setLayout("pair")}><Icon name="paper" size={15}/>两幅对照</button>
        <button type="button" aria-pressed={layout==="table"} onClick={()=>setLayout("table")}><Icon name="grid" size={15}/>全桌 {roster.length}</button>
      </div>
      <p className="di-judging-explain">{explain}</p>
    </div>
    {layout === "pair" && <div className="di-evidence-pair" aria-label="两幅并排的证据" data-testid="di-evidence-pair">
      {[first, second].map((a,i)=> a && <article className={"di-pinned-paper" + (stamped===a.id?" sealed":"")+(hot===a.id?" receiving":"")}
        key={"bench-"+i} data-seat={a.id}>
        <header>
          <Avatar style={a.style} size={24}/><strong title={a.name}>{a.name}</strong>
          {a.id===self && <small className="di-paper-you">你</small>}
          {isAlly(a.id) && <span className="di-mate">同伴</span>}
          <span className="di-pair-spacer"/>
          {vote && <button type="button" className="di-slot-select" aria-label={i===0?"换左幅":"换右幅"} aria-pressed={i===side} onClick={()=>setSide(i===0?0:1)}>
            {i===0?"左幅":"右幅"}<span> · 换图</span>
          </button>}
          <button type="button" className="di-mini-zoom" aria-label={(i===0?"放大左幅：":"放大右幅：")+a.name} onClick={e=>onZoom(a.id,e.currentTarget)}><Icon name="zoom" size={16}/></button>
        </header>
        <div className="di-evidence-paper">
          <StillPaper ops={book(a.id)} label={a.name+(i===0?" 的左幅证据":" 的右幅证据")}/>
          {stampFor(a)}
          {day && <b className="di-paper-count" aria-label={a.name+" "+(counts[a.id]??0)+"票"}>{counts[a.id]??0} 票</b>}
        </div>
      </article>)}
    </div>}
    <div className="di-evidence-rail-head">
      <div><b>全桌画作</b><small>{vote ? "点纸放大 · 图钉换到"+(side===0?"左":"右")+"幅" : "原来画作不收走"}</small></div>
      {vote ? <span className="di-vote-state">{v.voted??0}/{v.alive} 人已确认</span> :
        day && <span className="di-vote-state">跳过 / 未投 {skips}</span>}
    </div>
    <div className="di-evidence-tray" tabIndex={layout==="table"?0:undefined} aria-label="全桌证据与行动">
      <div className="di-gallery-vote di-evidence-rail" data-seat-count={roster.length}>
        {roster.map(a=>{
          const wasOut = showOldOut(a);
          const canVote = mayVote && !a.out && a.id!==self;
          const marker = a.id===first?.id?"左":a.id===second?.id?"右":null;
          return <article key={a.id} className={"di-gallery-card di-evidence-card"+(selected?.target===a.id?" picked":"")+
            (stamped===a.id?" sealed":"")+(hot===a.id?" receiving":"")+(wasOut && stamped!==a.id?" already-out":"")} data-seat={a.id}>
            <header>
              <Avatar style={a.style} size={20}/><strong title={a.name}>{a.name}{a.id===self?"（你）":""}</strong>
              {isAlly(a.id) && <span className="di-mate" aria-label="内鬼同伴">同伴</span>}
              {day && <b className="di-tile-count" data-testid="di-seat-vote-count">{counts[a.id]??0}</b>}
              {vote && marker && <small className="di-side-pin" aria-label={marker+"幅"}>{marker}</small>}
            </header>
            <button type="button" className="di-zoom-paper di-tile-paper" aria-label={"放大 "+a.name+" 的画"} onClick={e=>onZoom(a.id,e.currentTarget)}>
              <StillPaper ops={book(a.id)} label={a.name+" 的画纸"}/>
              <span className="di-mini-loupe" aria-hidden="true"><Icon name="zoom" size={12}/></span>
              {stampFor(a)}
            </button>
            {vote && <div className="di-evidence-actions">
              <button type="button" className="di-pin-action" aria-label={"比较 "+a.name+" 的画"} onClick={()=>pin(a.id)}><Icon name="grid" size={13}/>比较</button>
              {canVote ? <button type="button" aria-label={"选择 "+a.name+" 为嫌疑人"} aria-pressed={selected?.target===a.id}
                className="di-card-select" disabled={!mayPick} onClick={()=>onPick(a.id,false)}>{selected?.target===a.id?"已预选":"预选"}</button> :
                <small>{a.out?"已出局":a.id===self?"自己的画":""}</small>}
            </div>}
          </article>;
        })}
      </div>
    </div>
    {mayVote ? <footer className="di-vote-actions di-judge-dock">
      <div><small id="di-ballot-hint">{selected?.locked ? "已经锁票" : target ? "到时按当前预选计票" : "至少 2 票、唯一最高者出局"}</small>
        <strong data-testid="di-selected">{target ? (selected?.locked?"投给：":"预选：")+target.name : selected?.locked?"你选择跳过":"还没选嫌疑人"}</strong></div>
      <div><button type="button" disabled={!mayPick} onClick={()=>onPick(null,true)}>跳过投票</button>
        <button type="button" className="di-primary" aria-describedby="di-ballot-hint" disabled={!mayPick || !target} onClick={()=>onPick(selected?.target??null,true)}><Icon name="vote" size={16}/>{voteButtonLabel}</button></div>
    </footer> : vote ? <p className="di-evidence-observer">观战 · 选票由还在场的人决定。派对或微信语音不会自动分组，出局后不要给活人提示。</p> : <footer className="di-outcome-dock">
      <span>{night?"天亮后进入下一步":resolved?"计票结束":"按桌上顺序翻出已公开的票数"}</span>
      {playing && <button type="button" onClick={reading.immediately}>直接看结果</button>}
      {self && <button type="button" className="di-primary" onClick={onContinue} disabled={v.approved||!connected}>{v.approved?"已确认，等继续":"继续"}<Icon name="arrow" size={15}/></button>}
    </footer>}
  </section>;
}

export function NightWaiting({ view:v }: { view:MatchView }) {
  const lastOut = v.actors.find(a=>a.id===v.day?.seat);
  return <section className="di-night-watch" data-testid="di-night-waiting" aria-label="独立夜间等待">
    <div className="di-night-window" aria-hidden="true">
      <div className="di-night-orb"><Icon name="moon" size={60}/></div><i/><i/><i/>
    </div>
    <div className="di-night-watch-copy">
      <span className="di-eyebrow">第 {v.round} 轮 · 灯光熄灭</span>
      <h1>{v.spectator?"观众席也安静了":"保持警惕"}</h1>
      <p>{v.spectator?"夜间行动不向观众公开。派对或微信语音不会自动分组，出局后不要给活人提示。":"内鬼正在悄悄决定目标。等天亮，才知道这一晚发生了什么。"}</p>
      <div className="di-night-last"><Icon name="paper" size={16}/><span>白天回顾</span><strong>{lastOut ? lastOut.name+" 被投出" : "无人被投出"}</strong></div>
      <div className="di-night-roster" aria-label={v.alive+" 人仍在场"}>{v.actors.filter(a=>!a.out).map(a=><Avatar key={a.id} style={a.style} size={26}/>)}</div>
    </div>
  </section>;
}
