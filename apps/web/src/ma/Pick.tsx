/** 选秀和派选手：名字、技能直接用大字写出来。点一张看清楚，再点下面的按钮；或者按住往上甩出去。 */
import React, { useEffect, useRef, useState, type PointerEvent } from "react";
import { HIDDEN_CHOICE, RACER_BY_ID, racerName, TRACKS, type MAView } from "../../../../packages/magical-athlete/src/index.ts";
import { portraitUrl } from "./Table.tsx";
import { Medal } from "./Show.tsx";
import { propUrl, SCENE } from "./board3.ts";
import { sfxTap } from "./sfx.ts";

const REACH = 64;
/** 往上一甩＝选定；点一下＝先看看 */
function useFlick(onFlick: (id: string) => void, enabled: boolean) {
  const st = useRef<{ id: string; x: number; y: number; el: HTMLElement; on: boolean } | null>(null), skip = useRef(false);
  const end = (e: PointerEvent<HTMLElement>, cancel: boolean) => {
    const s = st.current; st.current = null; if (!s?.on) return;
    skip.current = true; setTimeout(() => (skip.current = false), 60);
    s.el.classList.remove("dragging", "armed");
    if (!cancel && e.clientY - s.y < -REACH) { onFlick(s.id); s.el.animate([{ transform: s.el.style.transform, opacity: 1 }, { transform: `translateY(-60vh) rotate(-8deg)`, opacity: 0 }], { duration: 320, easing: "ease-in" }); }
    else s.el.animate([{ transform: s.el.style.transform }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.5,.4,1)" });
    s.el.style.transform = "";
  };
  return {
    dragged: () => skip.current,
    bind: (id: string) => ({
      onPointerDown: (e: PointerEvent<HTMLElement>) => { if (enabled && e.button === 0) st.current = { id, x: e.clientX, y: e.clientY, el: e.currentTarget, on: false }; },
      onPointerMove: (e: PointerEvent<HTMLElement>) => { const s = st.current; if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (!s.on) { if (Math.hypot(dx, dy) < 10) return; s.on = true; try { s.el.setPointerCapture(e.pointerId); } catch { /* 指针已松开 */ } s.el.classList.add("dragging"); } s.el.style.transform = `translate(${dx * 0.8}px,${dy > 0 ? dy * 0.25 : dy}px) rotate(${dx * 0.04}deg)`; s.el.classList.toggle("armed", dy < -REACH); },
      onPointerUp: (e: PointerEvent<HTMLElement>) => end(e, false),
      onPointerCancel: (e: PointerEvent<HTMLElement>) => end(e, true),
    }),
  };
}
type Act = (c: { type: "DRAFT"; racer: string } | { type: "CHOOSE"; racer?: string; racers?: string[] }) => void;

function Tile({ id, state, dense, onTap, flick, testid }: { id: string; state: string; dense: boolean; onTap: () => void; flick?: object; testid?: string }) {
  const r = RACER_BY_ID.get(id)!;
  return <button type="button" className={"mg-tile " + state} data-testid={testid} onClick={onTap} aria-pressed={state.includes("sel")} aria-label={`${r.zh}，${r.powerZh}：${r.text}`} {...flick}>
    <img src={portraitUrl(id)} alt="" draggable={false} /><span className="mg-tile-name">{r.zh}</span>{!dense && <span className="mg-tile-text"><b>{r.powerZh}</b>{r.text}</span>}{state.includes("used") && <i>跑过了</i>}
  </button>;
}
function Detail({ id, empty, onZoom, children }: { id: string | null; empty: string; onZoom: (id: string) => void; children: React.ReactNode }) {
  const r = id ? RACER_BY_ID.get(id) : null;
  return <div className="mg-dock pick">{r ? <button type="button" className="mg-mine" onClick={() => onZoom(r.id)}><img src={`/assets/magical-athlete/tokens/${r.id}.webp`} alt="" /><span><b>{r.zh}<em>{r.powerZh}</em></b><small>{r.text}</small></span></button> : <p className="mg-empty">{empty}</p>}{children}</div>;
}

export function Draft({ view, me, name, colorOf, act, sending, onZoom }: { view: MAView; me: string | null; name: (id: string) => string; colorOf: (id: string) => string; act: Act; sending: boolean; onZoom: (id: string) => void }) {
  const d = view.draft!, turn = d.order[d.step], my = turn === me, mine = view.players.find((p) => p.id === me);
  const [sel, setSel] = useState<string | null>(null);
  const cur = sel && d.pool.includes(sel) ? sel : null;
  const flick = useFlick((id) => act({ type: "DRAFT", racer: id }), my && !sending);
  // 被挑走的牌留在原位，写上归谁，剩下的牌不会跳位
  const row = useRef<{ round: number; ids: string[] }>({ round: -1, ids: [] });
  if (row.current.round !== d.round || d.pool.some((id) => !row.current.ids.includes(id))) row.current = { round: d.round, ids: d.pool };
  const owner = (id: string) => view.players.find((p) => p.hand.includes(id));
  const wait = d.order.slice(d.step + 1).indexOf(me ?? "");
  return (
    <section className={"mg-pick" + (my ? " yours" : "")}>
      <header><h1>第 {d.round + 1} 轮选秀</h1><p>{my ? "轮到你挑一名" : `等 ${name(turn)} 挑选${wait > 0 ? `，你还要等 ${wait + 1} 人` : wait === 0 ? "，下一个是你" : ""}`}</p></header>
      <ol className="mg-order" aria-label="选秀顺序">{d.order.map((id, i) => <li key={i} className={i < d.step ? "done" : i === d.step ? "now" : ""} style={{ "--pc": colorOf(id) } as React.CSSProperties} title={name(id)}>{i === d.step ? name(id) : ""}</li>)}</ol>
      <div className={"mg-grid p" + d.order.length} data-testid="ma-pool">
        {row.current.ids.map((id) => !d.pool.includes(id) ? <div key={id} className="mg-gone" style={{ "--pc": colorOf(owner(id)?.id ?? "") } as React.CSSProperties}><b>{racerName(id)}</b><small>{owner(id) ? `${owner(id)!.name} 挑走了` : "没人要"}</small></div> : <Tile key={id} id={id} testid={my ? "pick-" + id : undefined} dense={d.order.length > 6} state={(cur === id ? "sel " : "") + (my ? "can" : "")} onTap={() => { if (flick.dragged()) return; sfxTap(); if (cur === id && my) act({ type: "DRAFT", racer: id }); else setSel(id); }} flick={flick.bind(id)} />)}
      </div>
      <div className="mg-team" aria-label="你的队伍">{mine && Array.from({ length: 4 }, (_, i) => mine.hand[i] ? <button key={mine.hand[i]} type="button" onClick={() => onZoom(mine.hand[i])} aria-label={racerName(mine.hand[i])}><img src={portraitUrl(mine.hand[i])} alt="" /><small>{racerName(mine.hand[i])}</small></button> : <span key={i} />)}</div>
      <Detail id={cur} empty={my ? "点一名选手看技能，再决定要不要" : "可以先点开看看技能"} onZoom={onZoom}>
        <button type="button" className="mg-go" data-testid="ma-confirm" disabled={!my || !cur || sending} onClick={() => cur && act({ type: "DRAFT", racer: cur })}>{!my ? "还没轮到你" : cur ? `选${racerName(cur)}` : "先点一名选手"}</button>
      </Detail>
    </section>
  );
}

export function Choose({ view, me, act, sending, onZoom }: { view: MAView; me: string | null; act: Act; sending: boolean; onZoom: (id: string) => void }) {
  const mine = view.players.find((p) => p.id === me), idx = view.race ? view.race.index + 1 : 0, trackId = view.settings.schedule[idx] ?? "mild", track = TRACKS[trackId], pts = view.settings.points[idx];
  const need = view.settings.variant === "double" ? 2 : 1;
  const [sel, setSel] = useState<string[]>([]);
  useEffect(() => setSel([]), [idx]);
  const sent = mine?.choices.filter((c) => c !== HIDDEN_CHOICE) ?? [], left = view.players.filter((p) => !p.choices.length).length;
  const send = (ids: string[]) => act(need === 1 ? { type: "CHOOSE", racer: ids[0] } : { type: "CHOOSE", racers: ids });
  const flick = useFlick((id) => (need === 1 ? send([id]) : setSel((v) => [...new Set([...v, id])].slice(-2))), !sending);
  const same = sel.length > 0 && sel.every((x) => sent.includes(x)), ready = sel.length === need && !same;
  const free = mine?.hand.filter((h) => !mine.used.includes(h)) ?? [];
  return (
    <section className={"mg-pick choose" + (mine && !sent.length ? " yours" : "")}>
      <header className="mg-next" style={{ background: SCENE[trackId].turf[0] }}><img src={propUrl(trackId, "b")} alt="" /><h1>第 {idx + 1} 场 · {track.zh}</h1><p><span><Medal kind="gold" />{pts.gold} 分</span><span><Medal kind="silver" />{pts.silver} 分</span></p></header>
      <p className="mg-lead">{!mine ? "观战中" : sent.length ? `已派出${sent.map(racerName).join("、")}，还有 ${left} 人在选${left ? "，可以改" : ""}` : `秘密选${need === 2 ? "两" : "一"}名选手上场，选好后一起公开`}</p>
      <div className="mg-grid hand">
        {mine?.hand.map((id) => { const used = mine.used.includes(id); return <Tile key={id} id={id} dense={false} testid={used ? undefined : "pick-" + id} state={(sel.includes(id) || (!sel.length && sent.includes(id)) ? "sel " : "") + (used ? "used" : "can")} flick={used ? undefined : flick.bind(id)}
          onTap={() => { if (flick.dragged()) return; sfxTap(); if (used) return onZoom(id); if (need === 1) { if (sel[0] === id && !sent.includes(id)) send([id]); else setSel([id]); } else setSel((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id].slice(-2))); }} />; })}
      </div>
      {mine && <div className="mg-dock pick slim"><button type="button" className="mg-go" data-testid={need === 2 ? "ma-choose-confirm" : "ma-confirm"} disabled={!ready || sending || !free.length} onClick={() => send(sel)}>{ready ? `派${sel.map(racerName).join("、")}上场` : sent.length ? "等其他人选好" : need === 2 ? `已选 ${sel.length}/2` : "先点一名选手"}</button></div>}
    </section>
  );
}
