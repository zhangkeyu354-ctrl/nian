import { puzzle, STAGES, ABILITY, COLNAME, FIELDS, INFO, PERKS, RECIPES, RIVERS, TASKS, type AnyRecipe, type Card as C, type Eid, type RiverRecipe } from "../../../../packages/eternal-decks/src/engine.ts";
import { EMOTES, type EdAction, type EdSnapshot } from "../../../../packages/eternal-decks/src/protocol.ts";
import type { View } from "../../../../packages/eternal-decks/src/view.ts";
import { Card, cardName, Img, seatStyle } from "./art.tsx";
import { Sheet } from "./parts.tsx";
import { neighbor, PLUS_HOW, STAGE_HOW, TALE_HOW, type Name } from "./words.ts";
import { Pattern } from "./Board.tsx";
/** 点桌上任何东西看大图和说明。at 是位置码：e:族 f行 v 河 x 弃牌 d席 j:配方 c牌 */
export function Info({ at, v, snap, me, name, close, go }: { at: string; v: View; snap: EdSnapshot; me: number; name: Name; close: () => void; go: (a: EdAction) => Promise<boolean> }) {
  const k = at[0], cards = (l: C[], key = "") => <div className="ed-cards">{l.map((c, i) => <Card key={key + i} c={c} big/>)}</div>;
  if (k === "g") {
    const st = v.cfg.stage, plus = v.cfg.level === "plus" ? PLUS_HOW[st] : undefined, lv = Math.min(3, v.level);
    return <Sheet title={STAGES[st].name} close={close}><div className="ed-how">{st === "C" && v.level < 4 && <div className="ed-now"><b>现在是第 {lv + 1} 层</b><span className="ed-puz"><Pattern p={puzzle(v, 0, lv)}/><em>{plus ? "和" : "或"}</em><Pattern p={puzzle(v, 1, lv)}/></span></div>}{STAGE_HOW[st].map(([h, t]) => <p key={h}><b>{h}</b>{t}</p>)}{plus && <p><b>进阶</b>{plus}</p>}{v.tale && <p><b>故事里多一条</b>{TALE_HOW(st)}</p>}</div></Sheet>;
  }
  if (k === "e") {
    const e = at.slice(2) as Eid, a = v.town?.e === e ? v.town : v.awake.find(x => x.e === e), x = INFO[e];
    return <Sheet title={x.name} close={close}><div className="ed-who"><Img s={"e/" + e}/><small>{e[0]} 族</small><p><b>{e[0] === "D" ? "本事" : "诅咒"}</b>{x.curse}</p>{x.ability && <p><b>它的能力牌</b>{x.ability}</p>}<p><b>现在</b>{!a ? "还在睡。它那一行放满，就会醒来" : a.jewel ? `醒着，戴着${a.jewel in RECIPES || a.jewel in RIVERS ? `「${(RECIPES as Record<string, { name: string }>)[a.jewel]?.name ?? RIVERS[a.jewel as RiverRecipe].name}」` : ""}宝石，诅咒已经解除` : e[0] === "E" || e[0] === "F" ? "醒着" : "醒着，还没有宝石，诅咒一直有效"}</p></div></Sheet>;
  }
  if (k === "f") { const r = v.rows[Number(at[1])], f = r.fields[0]; return <Sheet title={FIELDS[f].name} close={close}><div className="ed-who" data-field><Img s={"f/" + f}/><p><b>这一行的规则</b>{FIELDS[f].rule}</p>{r.camp >= 0 && <p><b>营地牌</b>营地牌右边的格子不看上面这条，只看通用规则</p>}<p><b>哪一行都一样</b>{neighbor(f)}。紫色也算一种颜色。稀有牌、能力牌、营地牌什么都不受限制</p><p><b>进度</b>{r.closed ? "这一行走完了" : `第 ${r.lap} 圈，放满 ${3 + Math.min(4, r.lap)} 张`}{!r.closed && r.fields.length > 1 && "，放满后会换一张场地"}</p></div></Sheet>; }
  if (k === "v") return <Sheet title="河和河边" close={close}><div className="ed-stack"><p>放不进场地的牌可以放进河里，做宝石用掉的牌也会进河。凑满 5 张就冲走，换一张河边的奖励牌到手里。河边已经空了还凑满，大家就输了。</p><h3>河里 {v.river.length} 张</h3>{cards(v.river)}<h3>河边 {v.bonus.length} 张</h3>{v.bonus.length ? cards(v.bonus) : <p>没有奖励牌了，千万别再放满</p>}</div></Sheet>;
  if (k === "x") return <Sheet title={`弃牌堆，${v.discard.length} 张`} close={close}>{v.discard.length ? cards([...v.discard].reverse()) : <p>还没有弃掉的牌</p>}</Sheet>;
  if (k === "j") { const r = at.slice(2) as AnyRecipe, river = RIVERS[r as RiverRecipe], own = [...v.awake, ...(v.town ? [v.town] : [])].find(a => a.jewel === r); return <Sheet title={river ? "河里的配方" : "宝石"} close={close}><div className="ed-who" data-gem><Img s={river ? "t/gem" : "t/r-" + r}/><p><b>{river ? "河里凑出" : "从手里打出"}</b>{river?.name ?? RECIPES[r as "one"].name}</p><p><b>{river ? "能换" : "做好以后"}</b>{!river || river.gain === "jewel" ? "送给一个醒着、还没有宝石的族，解除它的诅咒。用掉的牌放进河里" : river.gain === "key" ? "一把钥匙" : river.gain === "star" ? "一颗星星" : "补上一块还空着的个人复苏区"}</p><p><b>现在</b>{own ? `在${INFO[own.e].name}身上` : v.used.includes(r) ? "用过了" : "还没人做，整局只能做一次"}</p></div></Sheet>; }
  if (k === "c") { const c = v.seats.flatMap(p => p.hand).concat(v.rows.flatMap(r => r.cells.flatMap(x => [...x.under, ...(x.card ? [x.card] : [])])), v.river, v.bonus).find(x => x.id === Number(at.slice(1))); return c ? <Sheet title={cardName(c)} close={close}><div className="ed-who" data-card><Card c={c} big/><p>{c.k === "a" ? <><b>打出去</b>{c.a ? ABILITY[c.a].text : "没有效果"}</> : c.k === "r" ? <><b>稀有牌</b>什么颜色、什么数字都算，放进场地不受规则限制</> : c.k === "s" ? <><b>骷髅牌</b>要用{COLNAME[c.c!]}色的数字牌或稀有牌盖住，这一行才算放好{v.cfg.stage === "D" && "。用数字牌盖，牌上是几，守门人就掉几点体力。用稀有牌盖不掉体力"}</> : c.k === "w" ? <><b>白骷髅</b>盖在彩色骷髅上，之后什么颜色都能盖它</> : <><b>数字牌</b>{c.c!.length > 1 ? "左右两边颜色不同，放下前可以对调" : `${COLNAME[c.c!]}色，数字 ${c.n}`}</>}</p></div></Sheet> : null; }
  if (at === "cat") return null; const i = Number(at[1]), p = v.seats[i], x = snap.players[i], mine = i === me;
  return <Sheet title={mine && !v.cfg.solo ? "我" : name(i)} close={close}><div className="ed-stack" style={seatStyle(p.col)}>
    {mine && !v.cfg.solo && <><h3>说一句</h3><div className="ed-say">{EMOTES.map(m => <button type="button" key={m} className="ed-alt" onClick={() => { void go({ type: "EMOTE", emote: m }); close(); }}>{m}</button>)}</div></>}
    <h3>手牌 {p.hand.length} 张</h3>{cards(p.hand)}<p>牌库还有 {p.deck.length} 张。{p.col2 ? `代表${COLNAME[p.col]}色和${COLNAME[p.col2]}色。` : `代表${COLNAME[p.col]}色。`}{x?.auto && "现在由电脑代打。"}</p>{v.tale && <p>圆片还有 {p.discs} 枚。{v.tale.golems[i].kept.length ? "收藏的牌：" : "还没有收藏牌"}</p>}{v.tale && v.tale.golems[i].kept.length > 0 && cards(v.tale.golems[i].kept.map(k => k.card), "k")}{!mine && !v.cfg.solo && <p>只看得见牌背。牌背会告诉你这张牌从哪个族的牌库来。</p>}
    {p.perk && <p className="ed-note"><b>称号：{PERKS[p.perk].name}</b>{PERKS[p.perk].text}</p>}
    {p.tasks.length > 0 && <><h3>任务</h3>{p.tasks.map(t => <p className="ed-note" key={t.id} data-done={t.done || undefined}><b>{t.hidden ? "还看不见" : TASKS[t.k].name}</b>{t.hidden ? "拿到第二颗星星才会亮出来" : TASKS[t.k].text}{t.done && "。完成了"}</p>)}</>}</div></Sheet>;
}
