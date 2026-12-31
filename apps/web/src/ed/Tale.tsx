import { useEffect, useState } from "react";
import { DISC_USES, discKnown, discWhy, GOLEMS, golemScore, hexLeft, INFO, family, keptNumber, LEVELS, STAGES, TALE, taleFamilies, tally, tipOn, tipWhy, verdict, type DiscUse, type Eid, type Family, type Hex, type State, type Tale, type Tip } from "../../../../packages/eternal-decks/src/engine.ts";
import type { EdAction, EdSnapshot } from "../../../../packages/eternal-decks/src/protocol.ts";
import { Card, Img } from "./art.tsx";
import { Icon, Sheet } from "./parts.tsx";
import { cue } from "./sfx.ts";
type Go = (a: EdAction) => Promise<boolean>;
/** 这个魔像现在能不能多学点什么 */
export const canGrow = (t: Tale, g: number) => hexLeft(t, g) > 0 || GOLEMS[g].tips.some(x => !tipWhy(t, g, x.k));
const Dia = ({ n, of }: { n: number; of: number }) => <span className="ed-dia" aria-hidden="true">{Array.from({ length: Math.max(1, of) }, (_, i) => <i key={i} data-on={!of || i < n || undefined}/>)}</span>;
/** 规则书第 30 页那张记录纸：五章的分、三个魔像学会的本事、收藏的牌 */
export function Paper({ t, go, busy, at = 0 }: { t: Tale; go: Go; busy: boolean; at?: number }) {
  const [g, setG] = useState(at), [pick, setPick] = useState<{ tip: Tip } | { hex: Hex } | null>(null), G = GOLEMS[g], mine = t.golems[g], left = hexLeft(t, g), sum = tally(t), n = keptNumber(t, g);
  const tip = pick && "tip" in pick ? G.tips.find(x => x.k === pick.tip) : undefined, hex = pick && "hex" in pick ? G.hexes.find(x => x.k === pick.hex) : undefined, has = tip ? mine.dia[tip.k] ?? 0 : 0;
  const done = async (a: EdAction) => { cue("press"); if (await go(a)) { cue("star"); setPick(null); } };
  const outs = mine.hex.includes("pick") && t.at < 5 ? [...new Set(taleFamilies(TALE[t.at], t.level))].filter(f => f !== "B") : [];
  return <div className="ed-paper" data-testid="ed-paper"><ol className="ed-five">{TALE.map((k, i) => { const m = t.marks[i]; return <li key={k} data-now={i === t.at || undefined} data-done={!!m || undefined}><b>{STAGES[k].name}</b><em>{m ? m.total : "–"}</em><small>{m ? m.lost > 1 ? "没过" : "满 8 分" : i === t.at ? t.lost ? "输过一次" : "现在" : "还没到"}</small></li>; })}</ol>
    <p className="ed-pool"><Img s="t/star-on"/><b>{t.stars}</b><span>{t.at >= 5 ? `颗星星没花，换 ${sum.stars} 分` : "颗星星没花。能强化魔像，留到最后一颗换 1 分，最多 15 分"}</span></p>
    <div className="ed-trio" role="tablist">{GOLEMS.map((x, i) => <button type="button" role="tab" key={x.sign} data-testid={"ed-golem-" + i} aria-selected={g === i} data-col={x.col} onClick={() => { cue("tap"); setG(i); setPick(null); }}><Img s={`e/F${i + 1}-s`}/><span><b>{x.name}</b><small>{golemScore(t, i)} / 15 分</small></span>{t.at < 5 && canGrow(t, i) && <i aria-label="能强化"/>}</button>)}</div>
    <div className="ed-pages"><div><h3>圆片能做的事<small>每章两枚{mine.hex.includes("disc") && "，多一枚"}</small></h3>
    <div className="ed-tips">{G.tips.map(x => { const on = tipOn(t, g, x.k), why = tipWhy(t, g, x.k); return <button type="button" key={x.k} data-testid={"ed-tip-" + x.k} data-on={on || undefined} data-sub={x.need ? "" : undefined} aria-pressed={tip === x} disabled={on || !!why || t.at >= 5} onClick={() => { cue("pick"); setPick(tip === x ? null : { tip: x.k }); }}><Dia n={mine.dia[x.k] ?? 0} of={x.cost}/><span><b>{x.name}</b>{!on && x.need && !tipOn(t, g, x.need) && <small>{why}</small>}</span></button>; })}</div>
    </div><div><h3>收藏的牌{n !== undefined && <small>只能再收 {n} 和稀有牌</small>}</h3>
    <ol className="ed-kept">{TALE.map((k, i) => { const c = mine.kept.find(x => x.at === i)?.card; return <li key={k}>{c ? <Card c={c}/> : <i/>}<small>{c ? `${2 + (c.k === "r" ? i === 2 ? 3 : i === 3 ? 2 : 0 : 0)} 分` : STAGES[k].name.slice(0, 2)}</small></li>; })}</ol>
    <h3>收藏换来的本事<small>{left > 0 ? `现在能学 ${left} 样` : t.at < 2 ? "前两章收藏一张牌，各能学一样" : mine.hex.length ? "" : "前两章没有收藏牌"}</small></h3>
    <div className="ed-tips">{G.hexes.map(x => { const on = mine.hex.includes(x.k); return <button type="button" key={x.k} data-testid={"ed-hex-" + x.k} data-hex="" data-on={on || undefined} aria-pressed={hex === x} disabled={on || left < 1 || t.at >= 5} onClick={() => { cue("pick"); setPick(hex === x ? null : { hex: x.k }); }}><Dia n={0} of={on ? 0 : 1}/><span><b>{x.name}</b></span></button>; })}</div>
    {g === 2 && outs.map(f => <OutPick key={f} f={f} t={t} go={go} busy={busy}/>)}</div></div>
    {(tip || hex) && <button type="button" className="ed-go" data-testid="ed-learn" disabled={busy} onClick={() => void done(tip ? { type: "LIGHT", golem: g, tip: tip.k } : { type: "OPEN", golem: g, hex: hex!.k })}>{tip ? tip.cost - has > 1 ? `填一颗星星，还差 ${tip.cost - has - 1} 颗学会` : "花一颗星星学会" : "学会这一样，不能换"}</button>}</div>;
}
/** 伽马自己选族：每一族四个来三个，点掉不来的那个 */
function OutPick({ f, t, go, busy }: { f: Family; t: Tale; go: Go; busy: boolean }) {
  return <><h3>{f} 族来哪三个<small>{t.out[f] ? `${INFO[t.out[f]!].name}不来` : "没选就随机来三个"}</small></h3><div className="ed-out">{family(f).map((e: Eid) => <button type="button" key={e} disabled={busy} aria-pressed={t.out[f] === e} onClick={() => { cue("tap"); void go({ type: "OUT", family: f as "A", e: t.out[f] === e ? null : e }); }}><Img s={`e/${e}-s`}/><small>{INFO[e].name}</small></button>)}</div></>;
}
export const PaperSheet = ({ t, go, busy, close, at }: { t: Tale; go: Go; busy: boolean; close: () => void; at?: number }) => <Sheet title="记录纸" close={close} wide><Paper t={t} go={go} busy={busy} at={at}/></Sheet>;
export const discWord = (s: State, g: number, u: DiscUse): string => {
  const t = s.tale!; if (u === "four") return "用两枚圆片，这一章都补到 4 张"; if (u !== "draw") return u === "give" && tipOn(t, g, "any") ? "送任意几张手牌给另一个魔像" : GOLEMS[g].tips.find(x => x.k === u)!.name;
  const two = g !== 2 && tipOn(t, g, "draw2") ? 2 : 1; return g === 2 ? "从随机牌堆抽 1 张" : `从${tipOn(t, g, "rand") ? "自己的牌库或随机牌堆" : "自己的牌库"}抽 ${two} 张`;
};
/** 用圆片做什么 */
export function Discs({ v, me, name, busy, go, close, choose, paper }: { v: State; me: number; name: string; busy: boolean; go: Go; close: () => void; choose: (u: DiscUse) => void; paper: () => void }) {
  const p = v.seats[me], l = DISC_USES.filter(u => discKnown(v, me, u)), t = v.tale!;
  return <Sheet title={`${name}的圆片，还有 ${p.discs} 枚`} close={close}><div className="ed-stack"><p>圆片只能在自己的回合用，补牌以前都行，不占这回合要做的事</p><div className="ed-uses">{l.map(u => { const why = discWhy(v, me, u); return <button type="button" key={u} data-testid={"ed-use-" + u} disabled={!!why || busy} onClick={() => { cue("pick"); choose(u); }}><Img s={"t/disc-" + p.col}/><span><b>{discWord(v, me, u)}</b>{why && <small>{why}</small>}</span></button>; })}</div>
    <button type="button" className="ed-alt" data-testid="ed-paper-open" onClick={() => { cue("flip"); paper(); }}><Img s="t/star-on"/>记录纸，强化魔像{t.stars > 0 && `（${t.stars} 颗星星）`}</button>
    <button type="button" role="switch" aria-checked={v.hold !== false} className="ed-switch" data-testid="ed-hold" disabled={busy} onClick={() => { cue("tap"); void go({ type: "HOLD", on: v.hold === false }); }}><span><b>出完牌停一下</b><small>停下来还能用圆片，再按结束回合。关掉就直接补牌</small></span><i aria-hidden="true"/></button></div></Sheet>;
}
/** 故事模式的结算：这一章的分、记录纸，最后一章打完是总分 */
export function TaleFinal({ snap, go, busy, party, openLog, menu }: { snap: EdSnapshot; go: Go; busy: boolean; party: boolean; openLog: () => void; menu: () => void }) {
  const v = snap.view!, t = snap.tale ?? v.tale!, win = v.result!.win, st = STAGES[v.cfg.stage], m = v.mark, end = t.at >= 5, sum = tally(t), [sent, setSent] = useState(true), [from, setFrom] = useState(false), next = end ? null : STAGES[TALE[t.at]];
  useEffect(() => { cue(win || end ? "win" : "lose"); const x = setTimeout(() => setSent(false), 800); return () => clearTimeout(x); }, []);
  const press = async (type: "NEXT" | "START" | "RESTART") => { cue("press"); setSent(true); if (!await go({ type })) setSent(false); }, off = busy || sent;
  const last = [...v.awake, ...(v.town ? [v.town] : [])].at(-1)?.e;
  return <section className="ed-final" data-win={win || end || undefined} data-tale="" data-testid="ed-final"><header className="ed-bar"><button type="button" className="ed-round" aria-label="记录" onClick={openLog}><Icon k="log"/></button><h1>{end ? "炼金术士和猫" : st.name}<small>{end ? `${LEVELS[t.level].name}，五章打完` : `故事第 ${(win || m ? t.at : t.at + 1)} 章，${LEVELS[t.level].name}`}</small></h1><button type="button" className="ed-round" aria-label="菜单" onClick={menu}><Icon k="menu"/></button></header>
    <div className="ed-final-in"><div className="ed-banner"><div className="ed-verdict"><Img s="snake" className="ed-snake"/><Img s={end || win && v.cfg.stage === "B" ? "e/cat" : win ? `e/${last ?? "A1"}` : v.cfg.stage === "D" ? "e/keeper" : `e/${v.rows.find(r => r.sleep.length)?.sleep[0] ?? "C1"}`}/></div>
      {end ? <><h2 className="ed-total"><em>{sum.total}</em><small>满分 100</small></h2><p className="ed-why">{verdict(sum.total)}</p><p className="ed-by">五章 {sum.stages} 分，星星 {sum.stars} 分，收藏 {sum.golems.reduce((a, b) => a + b, 0)} 分</p></>
        : <><h2>{win ? "过关了" : "这次没过"}</h2><p className="ed-why">{v.result!.why}</p>{win && m ? <p className="ed-score"><em>{m.total}</em><span>星星 {m.star} 分，爱心 {m.heart} 分，稀有牌 {m.rare} 分{m.lost > 0 && `，输过一次扣 ${m.lost} 分`}</span></p> : <p className="ed-by">{m ? "输了两次，这一章记 0 分，故事接着往下走" : "再试一次，过关时会扣 1 分。再输就记 0 分，往下一章走"}</p>}</>}</div>
      {end && <p className="ed-ending">炼金术士解开了宝石的秘密。往后就算没有魔像帮忙，永恒世界里也能做出宝石了。她最后的任务，是把这些研究带回原来的世界。</p>}
      <Paper t={t} go={go} busy={busy}/></div>
    <footer>{party ? <p>{end ? "故事打完了" : "回到房间再开一局永恒牌，就能接着打"}</p> : <><button type="button" className="ed-go" data-testid={end || win ? "ed-next" : "ed-again"} disabled={off} onClick={() => { if (end) setFrom(true); else void press("START"); }}>{end ? "从头再来一趟" : win || m ? `去下一章：${next!.name}` : "再试一次"}</button><button type="button" className="ed-alt" data-testid="ed-lobby" disabled={off} onClick={() => void press("RESTART")}>回到房间</button></>}</footer>
    {from && <Sheet title="从头再来一趟？" close={() => setFrom(false)}><div className="ed-stack"><p>这一趟的 {sum.total} 分会被新的记录盖掉，魔像学会的本事也重新开始</p><div className="ed-two"><button type="button" className="ed-alt" onClick={() => setFrom(false)}>先不要</button><button type="button" className="ed-go" onClick={() => { setFrom(false); void press("START"); }}>重新开始</button></div></div></Sheet>}</section>;
}
