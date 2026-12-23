/** 赛场上的演出：亮相、倒数、骰子、技能、冲线、领奖台、数据榜、总冠军。所有人同时看到，点一下跳过当前这段。 */
import React, { useEffect, useRef, useState } from "react";
import { RACER_BY_ID, racerName, TRACKS, type MAView, type TrackId } from "../../../../packages/magical-athlete/src/index.ts";
import { racerArtId } from "../../../../packages/magical-athlete/src/second-wind-preview.ts";
import { PLAYER_COLORS } from "./Track.tsx";
import { useWindowFade } from "./LiteMotion.tsx";
import { TWIST_CARDS, type TwistCardInfo } from "./twist-cards.ts";
import type { Show } from "./playback.ts";

const ART = "/assets/magical-athlete";
const token = (id: string) => `${ART}/tokens/${id}.webp`;
const portrait = (id: string) => `${ART}/portraits/${id}.webp`;
const TRACK_HINT: Record<string, string> = {
  mild: "普通赛道，前两个冲线的拿奖牌。",
  wild: "特殊赛道：停在星星上得 1 分，停在石头上摔倒，停在箭头上再前进或后退几格。",
  "twisty-twirl": "首名选手跨过 TWIST 格时抽一张事件卡，这一场就按卡上说的来。",
  "whirly-world": "停在彩色管道口会传送到配对的另一端；只是经过不会触发。",
};

/** 奖牌、奖杯、皇冠：平涂小图，不用 emoji */
export function Medal({ kind, size = 22 }: { kind: "gold" | "silver" | "bronze" | "cup" | "crown"; size?: number }) {
  if (kind === "crown") return <svg width={size} height={size * 0.7} viewBox="0 0 40 28" aria-hidden="true"><path d="M4 25 2 6l10 8L20 2l8 12 10-8-2 19Z" fill="#ffbd2e" stroke="#15121c" strokeWidth="3" strokeLinejoin="round" /></svg>;
  if (kind === "cup") return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true"><g stroke="#15121c" strokeWidth="3" strokeLinejoin="round"><path d="M12 9H4c0 9 4 14 11 14M36 9h8c0 9-4 14-11 14" fill="none" /><path d="M11 5h26c0 15-4 24-13 24S11 20 11 5Z" fill="#ffbd2e" /><path d="M21 29h6v7h-6zM13 36h22v7H13z" fill="#f04e23" /></g></svg>;
  const c = { gold: "#ffbd2e", silver: "#d9e0ea", bronze: "#d8925a" }[kind];
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill={c} stroke="#15121c" strokeWidth="2.4" /><path d="m12 6 1.8 3.8 4.2.5-3.1 2.9.8 4.1-3.7-2-3.7 2 .8-4.1L6 10.300l4.200-.5Z" fill="#fff8e8" /></svg>;
}

/** 彩带：位置和颜色固定（不用随机数，重渲染不跳） */
function Confetti({ n }: { n: number }) {
  const colors = ["#f04e23", "#5b9bd5", "#ffbd2e", "#8a4fd6", "#4ca145", "#d881b4", "#fff8e8"];
  return <div className="mg-paper" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 11) % 100}%`, background: colors[i % colors.length], animationDelay: `${((i * 53) % 100) / 60}s`, animationDuration: `${2.2 + ((i * 29) % 100) / 70}s`, width: i % 3 ? 8 : 12, height: i % 3 ? 14 : 8 }} />)}</div>;
}

/** 平面骰子：转动时每 90ms 换一面，落定后显示服务器给的真实点数 */
export function Die({ seat, value, rolling, i = 0 }: { seat: number; value: number; rolling: boolean; i?: number }) {
  const [face, setFace] = useState(1);
  useEffect(() => { if (!rolling) return; const id = setInterval(() => setFace((f) => (f % 6) + 1), 90); return () => clearInterval(id); }, [rolling]);
  return <span className={"mg-die" + (rolling ? " rolling" : " landed") + (!rolling && value === 6 ? " six" : "")} style={{ "--i": i } as React.CSSProperties}><i /><img src={`${ART}/dice/player-${seat}-${rolling ? face : value}.svg`} alt={rolling ? "骰子转动中" : `${value} 点`} /></span>;
}

export function TwistCardFace({ c }: { c: TwistCardInfo }) {
  return <div className="mg-twist"><small>TWIST 事件卡 {String(c.id).padStart(2, "0")}</small><b>{c.zh}</b><i>{c.en}</i><p>{c.text}</p>{c.lasting && <em>持续到本场结束</em>}</div>;
}
/** 翻开事件卡：留在自己屏幕上，点「知道了」才消失（不影响别人） */
export function TwistReveal({ card, racer, onDone }: { card: number; racer: string; onDone: () => void }) {
  const c = TWIST_CARDS[card] ?? { id: card, zh: `事件 ${card}`, en: "", text: "详见比赛记录。" };
  return (
    <div className="mg-modal" role="dialog" aria-modal="true" aria-label={`事件卡：${c.zh}`} data-testid="ma-twist-reveal">
      <div className="mg-twist-pop"><p>{racerName(racer)} 冲过 TWIST，翻开事件卡</p><TwistCardFace c={c} /><button type="button" className="mg-go" data-testid="ma-twist-ok" onClick={onDone} autoFocus>知道了</button></div>
    </div>
  );
}

export function Overlay({ show, view, name, colorOf, me, onSkip, team }: { show: Show; view: Pick<MAView, "race" | "seats">; name: (id: string) => string; colorOf: (id: string) => string; me: string | null; onSkip: () => void; team?: (id: string) => string[] }) {
  const owner = (racer: string) => view.race?.tokens.find((t) => t.racer === racer)?.owner ?? "";
  const art = (racer: string) => racerArtId(view.race?.tokens.find((t) => t.racer === racer) ?? { racer });
  const who = (id: string) => (id === me ? "你" : name(id));
  const seat = (id: string) => (Math.max(0, view.seats.indexOf(id)) % PLAYER_COLORS.length) + 1;
  const ref = useRef<HTMLDivElement>(null);
  useWindowFade(ref, ["finish", "podium", "stats", "champion"].includes(show.kind) ? show.duration ?? 0 : 0);
  const pc = (id: string) => ({ "--pc": colorOf(id) }) as React.CSSProperties;
  let body: React.ReactNode, full = false;
  if (show.kind === "roll") {
    body = <div className={"mg-throw" + (show.player === me ? "" : " theirs")} style={pc(show.player)}>
      <p className="mg-tag">{who(show.player)} · {racerName(show.racer)}{show.reroll ? " 重掷" : ""}</p>
      <Die seat={seat(show.player)} value={show.value} rolling={show.rolling} />
      <strong className={show.rolling ? "wait" : ""}>{show.rolling ? "" : `掷出 ${show.value}`}</strong>
    </div>;
  } else if (show.kind === "monster_roll") {
    body = <div className="mg-throw" data-testid="ma-monster-roll" style={{ "--pc": "#e8443a" } as React.CSSProperties}>
      <p className="mg-tag">巨口怪物掷骰</p><Die seat={1} value={show.value} rolling={show.rolling} />
      <strong className={show.rolling ? "wait" : ""}>{show.rolling ? "" : `掷出 ${show.value}，追上来了！`}</strong>
    </div>;
  } else if (show.kind === "duel") {
    body = <div className="mg-duel">
      {[show.a, show.b].map((d, i) => <div key={i} className={!show.rolling && d.value < (i ? show.a : show.b).value ? "lose" : ""} style={pc(owner(d.racer))}><img src={token(art(d.racer))} alt="" /><Die seat={seat(owner(d.racer))} value={d.value} rolling={show.rolling} i={i} /><small>{racerName(d.racer)}</small></div>)}
      <b>{show.rolling ? "决斗！" : `${show.a.value} : ${show.b.value}`}</b>
    </div>;
  } else if (show.kind === "power") {
    const r = RACER_BY_ID.get(show.power), pid = owner(show.racer), mine = pid === me;
    body = <div className={"mg-cutin" + (mine ? " mine" : "")} style={pc(pid)}>
      <span className="mg-cut-bg" /><img src={token(art(show.racer))} alt="" />
      <div><small>{mine ? "你的" : `${name(pid)} 的 `}{racerName(show.racer)}</small><b>{r?.powerZh ?? show.power}</b><p>{show.text.replace(/^[^】]*】：?/, "")}</p></div>
    </div>;
  } else if (show.kind === "twist_card") {
    const card = TWIST_CARDS[show.card];
    body = <div className="mg-twist-pop" data-testid="ma-twist-card-overlay"><p>{racerName(show.racer)} 首次跨过 TWIST</p><div className="mg-twist"><small>事件卡 {String(show.card).padStart(2, "0")}</small><b>{card?.zh}</b><p>{card?.text}</p></div></div>;
  } else if (show.kind === "curse_wand") {
    body = <div className="mg-curse" data-testid="ma-curse-wand-overlay">
      <h2>人人诅咒魔杖</h2><p>{who(show.player)} 的回合结束</p><Die seat={seat(show.player)} value={show.value} rolling={show.rolling} />
      {!show.rolling && <><strong>掷出 {show.value} · 跳过 {show.skipped.length} 个行动顺位</strong>
        <ol aria-label="被跳过的行动顺位">{show.skipped.map((t, i) => <li key={`${i}-${t.racer}`} style={pc(t.owner)}><span>{name(t.owner)} · {racerName(t.racer)}</span>{t.status && <small>{t.status === "out" ? "已淘汰" : "已冲线"}</small>}</li>)}</ol>
        <p>{show.next ? `接下来：${name(show.next.owner)} · ${racerName(show.next.racer)}` : "接下来：本场没有可行动的选手"}</p></>}
    </div>;
  } else if (show.kind === "finish") {
    body = <div className={"mg-finish p" + show.place} style={pc(owner(show.racer))}>
      <i className="mg-tape" /><img src={token(art(show.racer))} alt="" />
      <div><small>{who(owner(show.racer))}</small><b>{racerName(show.racer)}</b><em>第 {show.place} 个冲线！</em></div>
    </div>;
  } else if (show.kind === "podium") {
    full = true;
    const cancelled = view.race?.index === show.race && !!view.race.cancelledBy, first = show.places.find((x) => x.place === 1);
    body = <div className="mg-podium">
      {!cancelled && <Confetti n={36} />}
      <h2>第 {show.race + 1} 场{cancelled ? "取消，不发奖牌" : " · 颁奖"}</h2>
      {!cancelled && <div className="mg-steps">{[2, 1, 3].map((n) => {
        const list = show.places.filter((x) => x.place === n), pl = list[0];
        return <div key={n} className={"mg-step p" + n + (pl ? "" : " empty")}>
          <div className={"mg-step-who" + (list.length > 1 ? " many" : "")}>{list.map((x) => <figure key={x.racer} style={pc(x.owner)}>{n === 1 && <Medal kind="crown" size={42} />}<img src={token(art(x.racer))} alt="" /><figcaption><b>{racerName(x.racer)}</b><small>{who(x.owner)}</small>{n === 2 && first?.racer === x.racer && <small>军师猜中，再拿亚军</small>}</figcaption></figure>)}</div>
          <div className="mg-block"><span>{n}</span>{pl && <em>{pl.points ? `${list.length > 1 ? "每人 " : ""}+${pl.points} 分` : "不计分"}</em>}</div>
        </div>;
      })}</div>}
    </div>;
  } else if (show.kind === "stats") {
    full = true;
    const awards = [["跑得最远", "格", "forward"], ["技能王", "次", "powers"], ["倒退王", "格", "back"], ["摔跤王", "次", "trips"]] as const;
    body = <div className="mg-stats ma-ov-stats">
      <small className="mg-stats-h">第 {show.race + 1} 场 · 本场数据</small>
      {awards.map(([title, unit, k], i) => {
        const max = Math.max(0, ...show.rows.map((r) => r[k])), top = max > 0 ? show.rows.filter((r) => r[k] === max) : [];
        return <div key={k} className="mg-stat" style={{ "--i": i } as React.CSSProperties}>
          <b>{title}</b>
          <span className="mg-stat-who">{top.length ? top.map((r) => <span key={r.racer} style={pc(r.owner)}><img src={token(art(r.racer))} alt="" /><span>{racerName(r.racer)}<small>{who(r.owner)}</small></span></span>) : <span className="none">本场没有人</span>}</span>
          {!!top.length && <em>{max}<small>{unit}</small></em>}
        </div>;
      })}
    </div>;
  } else if (show.kind === "champion") {
    full = true;
    const rows = [...show.totals].sort((a, b) => b.total - a.total);
    body = <div className="mg-champ">
      <Confetti n={70} /><Medal kind="cup" size={96} /><small>四场比赛全部结束 · 总冠军</small>
      <h2 className="mg-names">{show.winners.map((id) => <span key={id} style={pc(id)}>{id === me && show.winners.length === 1 ? "你夺冠了！" : who(id)}</span>)}</h2>
      <div className={"mg-squad n" + show.winners.length} style={pc(show.winners[0])}>{show.winners.slice(0, 2).flatMap((id) => team?.(id) ?? []).map((r, i) => <img key={r} src={token(r)} alt={racerName(r)} style={{ "--i": i } as React.CSSProperties} />)}</div>
      <ol>{rows.map((r) => <li key={r.player} className={show.winners.includes(r.player) ? "win" : ""} style={pc(r.player)}><i>{1 + rows.filter((x) => x.total > r.total).length}</i><span>{name(r.player)}{r.player === me && "（你）"}</span><b>{r.total} 分</b></li>)}</ol>
    </div>;
  } else if (show.kind === "count") {
    body = <div key={show.n} className={"mg-count" + (show.n === 0 ? " go" : "")}>{show.n === 0 ? "开跑！" : show.n}</div>;
  } else if (show.kind === "start") {
    const cast = view.race?.tokens ?? [];
    body = <div className="mg-start">
      <small>第 {show.race + 1} 场{show.finale ? " · 附加决赛" : ""}</small><b>{TRACKS[show.track as TrackId]?.zh ?? show.track}</b>
      <p>{show.finale ? "两名冲线选手从第二弯道再赛一场，胜者获得金银奖池。" : TRACK_HINT[show.track]}</p>
      <ul className={"n" + cast.length}>{cast.map((t, i) => <li key={t.racer} style={{ ...pc(t.owner), "--i": i } as React.CSSProperties}><img src={token(racerArtId(t))} alt="" /><span><b>{racerName(t.racer)}</b><small>{who(t.owner)}</small></span></li>)}</ul>
    </div>;
  } else {
    body = <div className="mg-cutin" style={pc(owner(show.racer))}><span className="mg-cut-bg" /><img src={token(art(show.racer))} alt="" /><div><b>{racerName(show.racer)}</b><p>{show.text}</p></div></div>;
  }
  return <div ref={ref} className={"mg-show ma-overlay ov-" + show.kind + (full ? " full" : "")} onClick={onSkip} role="status" aria-live="polite">{body}{full && <span className="mg-skip">{show.kind === "champion" ? "点屏幕看成绩" : "点屏幕继续"}</span>}</div>;
}
