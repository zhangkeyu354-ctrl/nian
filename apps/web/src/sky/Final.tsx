import { useEffect, useState } from "react";
import { nextRoute, ROLE, scenario, stops, COLOURS } from "../../../../packages/sky-team/src/engine.ts";
import { EMOTES, type SkyAction, type SkySnapshot } from "../../../../packages/sky-team/src/protocol.ts";
import { land, short, stageOf } from "./art.tsx";
import { Icon } from "./parts.tsx";
import { cabin } from "./sfx.ts";
import { CHECK, LOSS, spotName, tilt } from "./words.ts";
/** 结算：落没落地、差在哪 */
export function Final({ snap, me, host, party, go, busy, openLog, menu }: { snap: SkySnapshot; me: number; host: boolean; party: boolean; go: (a: SkyAction) => Promise<boolean>; busy: boolean; openLog: () => void; menu: () => void }) {
  const v = snap.view!, r = v.result!, S = scenario(v.cfg.id), win = r.win, [sent, setSent] = useState(true), next = scenario(nextRoute(S.id)), n = snap.tries[S.id] ?? 1, stop = stops(v), why = r.why ? LOSS[r.why] : null;
  // 手指可能还在点仪表盘，先停一下再接受按键
  useEffect(() => { cabin(false); const t = setTimeout(() => setSent(false), 800); return () => clearTimeout(t); }, []);
  const press = async (type: "NEXT" | "START" | "RESTART") => { setSent(true); if (!await go({ type })) setSent(false); };
  const fix = r.why === "empty" ? `${r.late ? "时间到了，" : ""}空着的是${(r.miss ?? []).map(x => ROLE[Number(x.slice(-1))] + "的" + spotName(x)).join("、")}` : r.why === "speed" ? `落地速度 ${v.speed?.sum ?? 0}，刹车${stop ? `只能停住 ${stop}` : "还没打开"}` : r.why === "landing" ? (r.checks ?? []).filter(c => !c.ok).map(c => c.k === "level" ? `轴线${tilt(v.axis)}，要放平` : c.k === "clear" ? `航线上还有 ${v.planes.reduce((a, b) => a + b, 0)} 架飞机` : c.k === "switches" ? `起落架和襟翼还有 ${[...v.gear, ...v.flaps].filter(x => !x).length} 个没放下` : c.k === "intern" ? `实习生还有 ${v.interns.filter(Boolean).length} 枚标记没用` : `没做到：${CHECK[c.k]}`).join("；") : r.why === "short" ? `还差 ${S.track.length - 1 - v.pos} 格` : r.why === "quit" ? "" : `第 ${r.round} 轮，${v.alt < 6 ? `${[6000, 5000, 4000, 3000, 2000, 1000][v.alt]} 英尺` : "正在落地"}`;
  return <section className="sky-final" data-win={win || undefined} data-testid="sky-final"><div className="sky-final-pic"><img src={land(S.air, win ? 7 : stageOf(S.id, v.pos))} alt=""/></div><header className="sky-bar"><button type="button" className="sky-round" aria-label="记录" onClick={openLog}><Icon k="log"/></button><h1/><button type="button" className="sky-round" aria-label="菜单" onClick={menu}><Icon k="menu"/></button></header>
    <div className="sky-pass"><header><span>{S.air}</span><i data-c={S.color}>{COLOURS[S.color]}</i></header><h2>{win ? "安全落地" : why?.[0]}</h2><p className="sky-pass-why">{win ? `${S.zh}，${n > 1 ? `第 ${n} 次飞成了` : "一次就飞成了"}` : why?.[1]}</p>{!win && fix && <p className="sky-pass-fix">{fix}</p>}
      {(win || r.checks) && <ul>{(r.checks ?? []).map(c => <li key={c.k} data-ok={c.ok || undefined}><Icon k={c.ok ? "check" : "close"}/>{CHECK[c.k]}</li>)}</ul>}
      <dl><div><dt>机长</dt><dd>{short(snap.players.find(p => p.seat === 0)?.name ?? "")}</dd></div><div><dt>副机长</dt><dd>{short(snap.players.find(p => p.seat === 1)?.name ?? "")}</dd></div><div><dt>剩下</dt><dd>{v.coffee} 杯咖啡，{v.rerolls} 次重掷</dd></div></dl>{snap.saveCode && <small>进度存好了，下次开房间能接着飞</small>}</div>
    {me >= 0 && <div className="sky-emotes">{EMOTES.map(k => <button type="button" key={k} disabled={busy} onClick={() => void go({ type: "EMOTE", emote: k })}>{k}</button>)}</div>}<div className="sky-emoted">{snap.players.filter(p => p.emote).map(p => <p key={p.id + p.emote!.at}>{short(p.name)}：{p.emote!.k}</p>)}</div>
    <footer className="sky-dock">{party ? <p>{win ? "回到房间再开一局，就能接着飞下一条" : "回到房间再开一局，就能重飞这一条"}</p> : host ? <>{win && next.id !== S.id ? <button type="button" className="sky-go" data-testid="sky-next" disabled={busy || sent} onClick={() => void press("NEXT")}>下一站，{next.zh}</button> : <button type="button" className="sky-go" data-testid="sky-again" disabled={busy || sent} onClick={() => void press("START")}>再飞一次</button>}<button type="button" className="sky-side" data-word data-testid="sky-lobby" disabled={busy || sent} onClick={() => void press("RESTART")}>选航线</button></> : <p>{win ? "等房主开下一条航线" : "等房主重飞一次"}</p>}</footer></section>;
}
