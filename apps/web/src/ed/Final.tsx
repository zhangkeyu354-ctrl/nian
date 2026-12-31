import type { CSSProperties } from "react";
import { useEffect, useState } from "react";
import { FEATS, INFO, LEVELS, STAGES } from "../../../../packages/eternal-decks/src/engine.ts";
import type { EdAction, EdSnapshot } from "../../../../packages/eternal-decks/src/protocol.ts";
import { Img } from "./art.tsx";
import { Icon } from "./parts.tsx";
import { cue } from "./sfx.ts";
import type { Name } from "./words.ts";
/** 结算：过没过、差在哪、醒了哪些族、顺手做到了什么 */
export function Final({ snap, host, party, go, busy, name, openLog, menu }: { snap: EdSnapshot; host: boolean; party: boolean; go: (a: EdAction) => Promise<boolean>; busy: boolean; name: Name; openLog: () => void; menu: () => void }) {
  const v = snap.view!, win = v.result!.win, st = STAGES[v.cfg.stage], [sent, setSent] = useState(true), star = v.cfg.stage === "A", n = star ? v.cfg.goal ?? 4 : 4, got = star ? v.stars.length : v.keys.length, folk = [...v.awake, ...(v.town ? [v.town] : [])], best = Object.keys(FEATS).filter(k => snap.feats.includes(k));
  // 手指可能还在点出牌，先停一下再接受按键
  useEffect(() => { cue(win ? "win" : "lose"); const t = setTimeout(() => setSent(false), 800); return () => clearTimeout(t); }, []);
  const press = async (type: "NEXT" | "START" | "RESTART") => { cue("press"); setSent(true); if (!await go({ type })) setSent(false); };
  return <section className="ed-final" data-win={win || undefined} data-testid="ed-final"><header className="ed-bar"><button type="button" className="ed-round" aria-label="记录" onClick={openLog}><Icon k="log"/></button><h1>{st.name}{st.levels.length > 1 && <small>{LEVELS[v.cfg.level].name}</small>}</h1><button type="button" className="ed-round" aria-label="菜单" onClick={menu}><Icon k="menu"/></button></header>
    <div className="ed-final-in"><div className="ed-banner"><div className="ed-verdict"><Img s="snake" className="ed-snake"/><Img s={win ? `e/${folk.at(-1)?.e ?? "A1"}` : v.cfg.stage === "D" ? "e/keeper" : `e/${v.rows.find(r => r.sleep.length)?.sleep[0] ?? "E1"}`}/></div>
      <h2>{win ? "过关了" : "这次没过"}</h2><p className="ed-why">{v.result!.why}</p>
      {v.cfg.stage !== "P" && <p className="ed-goal" data-big>{Array.from({ length: n }, (_, i) => star ? <Img key={i} s={i < got ? "t/star-on" : "t/star"} className={i < got ? "" : "ed-off"}/> : <Img key={i} s={v.keys[i] ? "t/key-" + v.keys[i].c : "t/key-x"} className={v.keys[i] ? "" : "ed-off"}/>)}</p>}
      {(star ? v.stars : v.keys).length > 0 && <p className="ed-by">{v.seats.map((_, i) => ({ i, c: (star ? v.stars : v.keys).filter(x => x.seat === i).length })).filter(x => x.c).map(x => `${name(x.i)}拿了 ${x.c} ${star ? "颗" : "把"}`).join("，")}</p>}</div>
      <h3>醒来的族，{folk.length} 个</h3><ul className="ed-lineup" style={{ "--k": folk.length > 6 ? Math.ceil(folk.length / 2) : 6 } as CSSProperties}>{folk.map(a => <li key={a.e} data-gem={!!a.jewel || undefined}><Img s={`e/${a.e}-s`}/>{a.jewel && <Img s="t/gem" className="ed-gem"/>}<small>{INFO[a.e].name}</small></li>)}</ul>
      {best.length > 0 && <><h3>这一局还做到了</h3><ul className="ed-feats">{best.map(k => <li key={k}><b>{FEATS[k].name}</b><small>{FEATS[k].text}</small></li>)}</ul></>}
      <p className="ed-by">{win ? snap.tries > 1 ? `打到第 ${snap.tries} 次过的` : "一次就过了" : `打了 ${snap.tries} 次`}，一共走了 {v.acts} 步{snap.saveCode && "。已自动存档，下次开房间能接着打"}</p></div>
    <footer>{party ? <p>{win ? "回到房间再开一局永恒牌，就能接着打下一章" : "回到房间再开一局永恒牌，就能重来这一章"}</p> : host ? <>{win ? <button type="button" className="ed-go" data-testid="ed-next" disabled={busy || sent} onClick={() => void press("NEXT")}>打下一章</button> : <button type="button" className="ed-go" data-testid="ed-again" disabled={busy || sent} onClick={() => void press("START")}>再试一次</button>}<button type="button" className="ed-alt" data-testid="ed-lobby" disabled={busy || sent} onClick={() => void press("RESTART")}>回去选关</button></> : <p>{win ? "等房主开下一章" : "等房主重来一次"}</p>}</footer></section>;
}
