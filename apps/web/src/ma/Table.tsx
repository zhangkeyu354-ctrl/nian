/** 比赛画面：一屏放下。上面玩家条，中间立体赛道，下面是自己的选手和操作。 */
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RACER_BY_ID, racerName, total, TRACKS, type MAView } from "../../../../packages/magical-athlete/src/index.ts";
import type { Decision } from "../../../../packages/magical-athlete/src/types.ts";
import type { MARoomSnapshot } from "../../../../packages/shared/src/ma-protocol.ts";
import { racerArtId } from "../../../../packages/magical-athlete/src/second-wind-preview.ts";
import { Arena, tokenUrl } from "./Arena.tsx";
import { Track, PLAYER_COLORS } from "./Track.tsx";
import { DieFace } from "./Die.tsx";
import { RollingScore } from "./LiteMotion.tsx";
import { TwistCardFace } from "./Show.tsx";
import { TWIST_CARDS } from "./twist-cards.ts";
import { sfxShake, vibrate } from "./sfx.ts";
import type { usePlayback } from "./playback.ts";

const ART = "/assets/magical-athlete";
export const portraitUrl = (id: string) => `${ART}/portraits/${id}.webp`;
export type Playback = ReturnType<typeof usePlayback>;
/** 名字大约占几个汉字宽：太长就缩小字号、排成两行，不截断 */
const nameLen = (n: string) => [...n].reduce((a, c) => a + (c.charCodeAt(0) > 0xff ? 1 : 0.58), 0);
export const nameSize = (n: string) => (nameLen(n) > 8 ? "xs" : nameLen(n) > 4.6 ? "sm" : "");
export const flatBoard = () => { try { return localStorage.getItem("ma-board-layout") === "flat"; } catch { return false; } };
export const setFlatBoard = (on: boolean) => { try { localStorage.setItem("ma-board-layout", on ? "flat" : "stage"); } catch { /* 隐私模式 */ } };

/* ---------- 玩家条 ---------- */
export function Players({ view, race, me, colorOf, scores, active, busy, roomPlayers, onTap }: { view: MAView; race: MAView["race"]; me: string | null; colorOf: (id: string) => string; scores: Map<string, number> | null; active: string | null; busy: boolean; roomPlayers: MARoomSnapshot["players"]; onTap: (id: string) => void }) {
  const score = (id: string) => scores?.get(id) ?? total(view.players.find((p) => p.id === id)!.chips);
  const prev = useRef<Map<string, number> | null>(null);
  const [bump, setBump] = useState<Map<string, number>>(new Map());
  const key = view.players.map((p) => score(p.id)).join();
  useEffect(() => {
    const now = new Map(view.players.map((p) => [p.id, score(p.id)])), d = new Map<string, number>();
    if (prev.current) for (const [id, v] of now) if (v !== (prev.current.get(id) ?? v)) d.set(id, v - prev.current.get(id)!);
    prev.current = now;
    if (!d.size) return;
    setBump(d);
    const t = setTimeout(() => setBump(new Map()), 1700);
    return () => clearTimeout(t);
  }, [key]);
  return (
    <ul className={"mg-players n" + view.players.length} aria-label="玩家和比分">
      {view.players.map((p) => {
        const rp = roomPlayers.find((x) => x.playerId === p.id), t = race ? race.tokens.find((x) => x.owner === p.id) : undefined, d = bump.get(p.id);
        const taken = !!rp?.bot && !rp.name.startsWith("人机"), off = !!rp && !rp.bot && !rp.connected;
        const sub = taken ? "托管中" : off ? "离线" : t ? racerName(t.racer) : view.phase === "choose" ? (p.choices.length ? "已选好" : "选择中") : view.phase === "draft" ? `${p.hand.length}/4 名` : "";
        return (
          <li key={p.id} data-seat={p.id} style={{ "--pc": colorOf(p.id) } as React.CSSProperties} className={[p.id === me && "me", active === p.id && "on", t?.out && !busy && "out"].filter(Boolean).join(" ")}>
            <button type="button" onClick={() => onTap(p.id)} aria-label={`${p.name}，${score(p.id)} 分${sub ? "，" + sub : ""}`}>
              {t ? <img src={portraitUrl(racerArtId(t))} alt="" /> : <i className="mg-dot" />}
              <span className="mg-who"><b className={nameSize(p.name)}>{p.name}</b><small className={off || taken ? "warn" : ""}>{sub}</small></span>
              <strong className={d ? "bump" : ""}><RollingScore value={score(p.id)} /></strong>
              {!!d && <em className="mg-plus">{d > 0 ? "+" : ""}{d}</em>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- 掷骰：按住能摇，往上一甩就出去；轻点也行 ---------- */
function ThrowDie({ seat, label, onRoll, disabled }: { seat: number; label: string; onRoll: () => void; disabled: boolean }) {
  const el = useRef<HTMLButtonElement>(null);
  const st = useRef<{ id: number; x: number; y: number; timer: ReturnType<typeof setInterval> } | null>(null);
  const [face, setFace] = useState(5);
  const [hold, setHold] = useState(false);
  const [gone, setGone] = useState(false);
  const fly = () => { setGone(true); vibrate(12); onRoll(); setTimeout(() => { setGone(false); if (el.current) el.current.style.transform = ""; }, 1600); };
  const stop = () => { if (st.current) clearInterval(st.current.timer); st.current = null; setHold(false); };
  useEffect(() => stop, []);
  return (
    <div className={"mg-throwpad" + (hold ? " hold" : "")}>
      <button ref={el} type="button" className={"mg-throwdie" + (gone ? " gone" : "")} disabled={disabled} data-testid="ma-roll" aria-label={label}
        onPointerDown={(e) => { if (disabled || e.button) return; e.currentTarget.setPointerCapture?.(e.pointerId); setHold(true); sfxShake(); st.current = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: setInterval(() => { sfxShake(); setFace((f) => (f % 6) + 1); }, 110) }; }}
        onPointerMove={(e) => { const s = st.current; if (s?.id === e.pointerId) e.currentTarget.style.transform = `translate(${(e.clientX - s.x) * 0.85}px,${Math.min(24, e.clientY - s.y)}px)`; }}
        onPointerUp={(e) => { const s = st.current; if (!s) return; const dy = e.clientY - s.y; stop(); if (dy > 40) { e.currentTarget.style.transform = ""; e.currentTarget.dataset.no = "1"; } }}
        onPointerCancel={(e) => { stop(); e.currentTarget.style.transform = ""; }}
        onClick={(e) => { if (e.currentTarget.dataset.no) { delete e.currentTarget.dataset.no; return; } fly(); }}>
        <DieFace seat={seat} n={face} />
      </button>
      <span><b>{label}</b><small>{hold ? "往上甩，松手就掷" : "点一下，或按住往上甩"}</small></span>
    </div>
  );
}

const clean = (s: string) => s.replace(/🎲\s*/gu, "");
/** 选项指向哪名场上选手（换位、催眠、预测冠军……） */
export function optionRacer(value: string, tokens: string[]) {
  const id = value.includes(":") ? value.slice(value.indexOf(":") + 1) : value;
  return tokens.includes(id) ? id : null;
}
function Options({ p, seat, tokens, picked, disabled, answer }: { p: Decision; seat: number; tokens: string[]; picked: string | null; disabled: boolean; answer: (v: string) => void }) {
  const roll = p.options.find((o) => o.value === "roll" && o.label !== "秘密设骰"), rest = p.options.filter((o) => o !== roll);
  const targets = rest.filter((o) => optionRacer(o.value, tokens) || RACER_BY_ID.has(o.value)), plain = rest.filter((o) => !targets.includes(o));
  const nums = plain.filter((o) => /^[1-6] 点$/.test(o.label)), words = plain.filter((o) => !nums.includes(o));
  const fresh = targets.length > 0 && targets.every((o) => !optionRacer(o.value, tokens));
  return (
    <div className="mg-options">
      {roll && <ThrowDie seat={seat} label={clean(roll.label) || "掷骰"} onRoll={() => answer("roll")} disabled={disabled} />}
      {!!nums.length && <div className="mg-faces">{nums.map((o) => <button key={o.value} type="button" disabled={disabled} aria-label={o.label} onClick={() => answer(o.value)}><DieFace seat={seat} n={+o.label[0]} /><small>{o.label}</small></button>)}</div>}
      {fresh ? <div className="mg-newbies">{targets.map((o) => { const r = RACER_BY_ID.get(o.value)!; return <button key={o.value} type="button" disabled={disabled} data-racer={r.id} onClick={() => answer(o.value)}><img src={portraitUrl(r.id)} alt="" /><span><b>{r.zh}<em>{r.powerZh}</em></b><small>{r.text}</small></span></button>; })}</div>
        : !!targets.length && <div className="mg-targets">{targets.map((o) => { const id = optionRacer(o.value, tokens) ?? o.value; const note = /第 \d+ 格/.exec(o.label)?.[0]; return <button key={o.value} type="button" disabled={disabled} className={picked === id ? "picked" : ""} aria-label={clean(o.label)} onClick={() => answer(o.value)}><img src={tokenUrl(id)} alt="" /><small>{o.value.startsWith("flip:") ? "换 " : ""}{racerName(id)}{note && <i>{note}</i>}</small></button>; })}</div>}
      {!!words.length && <div className={"mg-words" + (words.some((o) => clean(o.label).length > 9) ? " long" : "")}>{words.map((o) => { const no = /^(no|keep|stop)$/.test(o.value); return <button key={o.value} type="button" disabled={disabled} className={no ? "mg-quiet" : "mg-go"} onClick={() => answer(o.value)}>{clean(o.label).replace(/^【(.+?)】/, "$1：")}</button>; })}</div>}
    </div>
  );
}

/** 正在演的那一段用一句话说清楚 */
function caption(pb: Playback, who: (racer: string) => string) {
  const s = pb.show;
  if (pb.moving.length) return `${pb.moving.map(racerName).join("、")} 正在移动${pb.target !== null ? `，要停在第 ${pb.target} 格` : ""}`;
  if (s?.kind === "roll") return `${who(s.racer)} 掷骰`;
  if (s?.kind === "power") return `${who(s.racer)} 发动 ${RACER_BY_ID.get(s.power)?.powerZh ?? "技能"}`;
  if (s?.kind === "start") return "选手亮相";
  if (s?.kind === "count") return "各就各位";
  if (s?.kind === "stalled") return "本场提前结束";
  if (s?.kind === "finish") return `${racerName(s.racer)} 冲线了`;
  if (pb.hit?.kind === "trip") return `${racerName(pb.hit.racer)} 摔倒了，下回合爬起来`;
  if (pb.hit?.kind === "out") return `${racerName(pb.hit.racer)} 被淘汰`;
  return "比赛进行中";
}

export function RaceTable({ view, race, me, name, colorOf, act, sending, pb, openCard, flat, overlay }: { view: MAView; race: NonNullable<MAView["race"]>; me: string | null; name: (id: string) => string; colorOf: (id: string) => string; act: (v: string) => void; sending: boolean; pb: Playback; openCard: (id: string) => void; flat: boolean; overlay: React.ReactNode }) {
  const p = !race.over && view.race === race ? view.pending : null, mineTurn = !!p && p.player === me && !pb.busy;
  const ids = race.tokens.map((t) => t.racer), mine = race.tokens.find((t) => t.owner === me);
  const targets = mineTurn ? p!.options.flatMap((o) => { const id = optionRacer(o.value, ids); return id ? [{ id, value: o.value }] : []; }) : [];
  const [picked, setPicked] = useState<string | null>(null);
  const pkey = `${view.version}:${mineTurn}`;
  useEffect(() => setPicked(null), [pkey]);
  const [cast, setCast] = useState(false);
  const tap = (id: string) => { const t = targets.find((x) => x.id === id); if (!t) return openCard(id); setPicked(id); vibrate(8); };
  const chosen = targets.find((t) => t.id === picked);
  const racing = new Set(ids), fans = view.players.flatMap((q) => q.hand.filter((h) => !racing.has(h)));
  const seat = (Math.max(0, view.seats.indexOf(me ?? "")) % PLAYER_COLORS.length) + 1;
  const power = mine && RACER_BY_ID.get(mine.base);
  const whoOf = (racer: string) => { const o = race.tokens.find((t) => t.racer === racer)?.owner; return `${o === me ? "你" : o ? name(o) : ""}的${racerName(racer)}`; };
  const rollOnly = !!p && p.options.length === 1 && p.options[0].value === "roll" && p.options[0].label !== "秘密设骰";
  const ask = p?.prompt.replace(/^.*?【(.+?)】：?/, "$1：") ?? "";
  return (
    <section className={"mg-race" + (mineTurn ? " yours" : "")}>
      <div className="mg-view">
        {flat ? <div className="mg-flat" data-testid="ma-flat"><Track race={race} colorOf={colorOf} me={me} shown={pb.shown} monsterView={pb.monsterShown} moving={pb.moving} travel={pb.travel} onPawn={tap} fit layout={typeof innerWidth === "number" && innerWidth < innerHeight ? "grid" : "art"} floats={pb.floats} link={pb.link} spot={pb.spot} hit={pb.hit} target={pb.target} raceFx={pb.raceFx} /></div>
          : <Arena race={race} pb={pb} colorOf={colorOf} me={me} picks={targets.length ? targets.map((t) => t.id) : null} picked={picked} onPawn={tap} spectators={fans} focus={p?.racer ?? null} />}
        {race.twist?.reversed && <span className="mg-reverse" role="status">镜像世界：往起点跑，第 0 格冲线</span>}
        <div className="mg-corner">
          {race.track === "twisty-twirl" && race.twist && <TwistDeck drawn={race.twist.drawn.filter((c) => !pb.twistHidden.includes(c))} />}
          <button type="button" className="mg-chip" data-testid="ma-cast" onClick={() => setCast(true)}>选手技能</button>
        </div>
        {overlay}
      </div>
      <div className={"mg-dock ma-decide" + (mineTurn ? " you" : " waiting")} data-testid="ma-decide" style={mine ? ({ "--pc": colorOf(mine.owner) } as React.CSSProperties) : undefined}>
        {mine && power && (
          <button type="button" className={"mg-mine" + (mineTurn && !rollOnly ? " slim" : "")} data-testid="ma-mine" onClick={() => openCard(mine.racer)}>
            <img src={tokenUrl(racerArtId(mine))} alt="" />
            <span><b>{racerName(mine.racer)}<em>{power.powerZh}</em></b><small>{power.text}{mine.base !== mine.racer && `（来自${racerName(mine.base)}）`}</small></span>
          </button>
        )}
        {mineTurn ? (
          <>
            {!rollOnly && !/的主移动$/.test(p!.prompt) && <p className="mg-ask ma-prompt">{ask}</p>}
            {chosen ? <div className="mg-options"><div className="mg-words"><button type="button" className="mg-quiet" onClick={() => setPicked(null)}>重选</button><button type="button" className="mg-go" disabled={sending} data-testid="ma-target-go" onClick={() => act(chosen.value)}>就选{racerName(chosen.id)}</button></div></div>
              : <Options p={p!} seat={seat} tokens={ids} picked={picked} disabled={sending} answer={act} />}
          </>
        ) : (
          <div className="mg-wait" role="status">
            <p>{pb.busy ? caption(pb, whoOf) : p ? <><i className="mg-dots" />等 {name(p.player)}{p.racer && `（${racerName(p.racer)}）`}决定</> : "等待下一步"}</p>
            {pb.busy && pb.backlog > 5 && <button type="button" className="mg-chip" data-testid="ma-rush" onClick={pb.rush}>快进</button>}
          </div>
        )}
      </div>
      {cast && <CastSheet race={race} me={me} name={name} colorOf={colorOf} shown={pb.shown} onPick={(id) => { setCast(false); openCard(id); }} onClose={() => setCast(false)} />}
    </section>
  );
}

/* ---------- 弹出的几页 ---------- */
export function Sheet({ title, onClose, children, testid }: { title: string; onClose: () => void; children: React.ReactNode; testid?: string }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const close = (e: React.MouseEvent) => { e.stopPropagation(); onClose(); };
  return createPortal(<div className="ma-app ma-lightbox-root"><div className="mg-modal sheet" role="dialog" aria-modal="true" aria-label={title} data-testid={testid} onClick={close}><div className="mg-sheet" onClick={(e) => e.stopPropagation()}><header><h2>{title}</h2><button type="button" className="mg-x" onClick={close}>关闭</button></header><div className="mg-sheet-body">{children}</div></div></div></div>, document.body);
}
function CastSheet({ race, me, name, colorOf, shown, onPick, onClose }: { race: NonNullable<MAView["race"]>; me: string | null; name: (id: string) => string; colorOf: (id: string) => string; shown: Playback["shown"]; onPick: (id: string) => void; onClose: () => void }) {
  const list = race.tokens.map((t) => ({ ...t, ...(shown?.get(t.racer) ?? {}) }));
  return <Sheet title="场上选手" onClose={onClose} testid="ma-cast-sheet"><ul className="mg-cast">{list.map((t) => { const r = RACER_BY_ID.get(t.base) ?? RACER_BY_ID.get(t.racer)!; return <li key={t.racer} style={{ "--pc": colorOf(t.owner) } as React.CSSProperties}><button type="button" onClick={() => onPick(t.racer)}><img src={tokenUrl(racerArtId(t))} alt="" /><span><b>{racerName(t.racer)}<em>{r.powerZh}</em></b><small>{t.owner === me ? "你" : name(t.owner)} · {t.place ? `第 ${t.place} 名` : t.out ? "已淘汰" : `第 ${t.pos} 格${t.tripped ? "，摔倒" : ""}`}</small><p>{r.text}{t.base !== t.racer && `（来自${racerName(t.base)}）`}</p></span></button></li>; })}</ul></Sheet>;
}
export function CardSheet({ id, onClose, children }: { id: string; onClose: () => void; children?: React.ReactNode }) {
  const r = RACER_BY_ID.get(id);
  if (!r) return null;
  return <Sheet title={r.zh} onClose={onClose} testid="ma-card"><div className="mg-card-big"><img src={`${ART}/cards/zh/${id}.webp`} alt="" /><div><b>{r.powerZh}</b><p>{r.text}</p>{r.notes && <p className="note">{r.notes}</p>}{children}</div></div></Sheet>;
}
/** 本场已翻开的事件卡：随时点开再看 */
function TwistDeck({ drawn }: { drawn: number[] }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={"mg-chip" + (drawn.length ? " has" : "")} data-testid="ma-twist-deck" onClick={() => setOpen(true)}>事件卡{drawn.length ? ` ${drawn.length}` : ""}</button>
    {open && <Sheet title="本场事件卡" onClose={() => setOpen(false)} testid="ma-twist-list">{drawn.length ? <div className="mg-twists">{drawn.map((id) => TWIST_CARDS[id] && <TwistCardFace key={id} c={TWIST_CARDS[id]} />)}</div> : <p className="mg-note">还没翻开。第一次有人冲过 TWIST 格时会翻开一张事件卡（每场最多一次，「观众渴求混乱」会再连抽两张）。</p>}</Sheet>}
  </>;
}
export function LogSheet({ view, onClose }: { view: MAView; onClose: () => void }) {
  const list = view.log.filter((l) => l.text).slice(-60).reverse();
  return <Sheet title="比赛记录" onClose={onClose} testid="ma-log"><ol className="mg-log">{list.map((l, i) => <li key={view.log.length - i}>{l.text.replace(/🏆\s*/u, "")}</li>)}</ol></Sheet>;
}
