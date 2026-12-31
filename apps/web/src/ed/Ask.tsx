import { useEffect, useState, type ReactNode } from "react";
import { boardsLeft, campRows, COLNAME, FIELDS, INFO, RIVERS, SEATS, targets, TASKS, type Ask as Q, type Card as C, type Move } from "../../../../packages/eternal-decks/src/engine.ts";
import type { View } from "../../../../packages/eternal-decks/src/view.ts";
import { Card, cardName, Img } from "./art.tsx";
import { Seg } from "./parts.tsx";
import { cue } from "./sfx.ts";
import type { Name } from "./words.ts";
type Pick = { k: string; pic?: ReactNode; t: string; s?: string; m: Extract<Move, { type: "ANSWER" }> };
const uniq = (l: C[]) => l.filter((c, i) => l.findIndex(x => x.k === c.k && x.n === c.n && x.c === c.c) === i), pic = (c: C) => <Card c={c} big/>, em = (e: string) => <Img s={`e/${e}-s`}/>;
export const askTitle = (a: Q, v: View): string => ({ revive: "这一行放满了，叫醒谁？", camp: "营地牌放到哪一行？", star: "拿哪张星星奖励？", take: "拿哪张河边的牌？", kappa: "河童要弃掉一张，弃哪张？", mummy: `从谁的牌库抽？还能抽 ${a.k === "mummy" ? a.left : 0} 张`, river: "河里能换东西，换哪样？", jewel: "把宝石送给谁？", disc: "补上哪种颜色？", bonus: "钥匙的奖励选哪个？", task: "多做哪个任务？" })[a.k] + (a.k === "star" && a.to === "dragon" ? "（和龙一起洗进牌库）" : "") + (v ? "" : "");
function options(a: Q, v: View, name: Name, own: boolean): Pick[] {
  const A = { type: "ANSWER" } as const;
  switch (a.k) {
    case "revive": { const l = v.rows[a.row].sleep, more = boardsLeft(v, a.seat); return l.map(e => ({ k: e, pic: em(e), t: INFO[e].name, s: INFO[e].curse, m: { ...A, e, ...(more && own ? { own: true } : {}) } })); }
    case "camp": return campRows(v).map(row => ({ k: "" + row, pic: <Img s={"m/f-" + v.rows[row].fields[0]}/>, t: ["上面", "中间", "下面"][row] + "一行", s: `${FIELDS[v.rows[row].fields[0]].name}。放好以后右边只看通用规则`, m: { ...A, row } }));
    case "star": return uniq(v.stock).map(c => ({ k: "" + c.id, pic: pic(c), t: cardName(c).replace(/^能力牌「(.*)」$/, "$1"), m: { ...A, card: c.id } }));
    case "take": case "kappa": return uniq(v.bonus).map(c => ({ k: "" + c.id, pic: pic(c), t: cardName(c).replace(/^能力牌「(.*)」$/, "$1"), m: { ...A, card: c.id } }));
    case "mummy": return v.seats.flatMap((p, i) => p.deck.length ? [{ k: "" + i, pic: pic(p.deck[0]), t: name(i), s: `牌库 ${p.deck.length} 张`, m: { ...A, from: i } }] : []);
    case "river": return [...a.opts.map(r => ({ k: r, pic: <Img s={RIVERS[r].gain === "key" ? "t/key-Y" : RIVERS[r].gain === "star" ? "t/star" : RIVERS[r].gain === "disc" ? "t/disc-R" : "t/gem"}/>, t: RIVERS[r].gain === "key" ? "一把钥匙" : RIVERS[r].gain === "star" ? "一颗星星" : RIVERS[r].gain === "disc" ? "一块个人复苏区" : "一颗宝石", s: RIVERS[r].name, m: { ...A, recipe: r } })), { k: "no", t: "都不换", s: "直接冲走", m: { ...A, recipe: null } }];
    case "jewel": return targets(v).map(e => ({ k: e, pic: em(e), t: INFO[e].name, s: "解除：" + INFO[e].curse, m: { ...A, e } }));
    case "disc": return SEATS.filter(c => !v.discsOn[c]).map(c => ({ k: c, pic: <Img s={"t/disc-" + c}/>, t: COLNAME[c] + "色", m: { ...A, c } }));
    case "bonus": return ([["rare", "m/r", "河里留一张稀有牌", "以后每次凑河都能用它，不会冲走"], ["heart", "t/heart", "一张爱心回满", "打出去恢复全部爱心"], ["camp", "m/camp", "一张营地牌", "马上插进任意一行"], ["river", "m/b-v", "河边多一张稀有牌", "下次河满时可以拿"]] as const).filter(b => v.bonuses.includes(b[0])).map(([b, p, t, s]) => ({ k: b, pic: <Img s={p}/>, t, s, m: { ...A, b } }));
    case "task": return v.tasks.map(t => ({ k: "" + t.id, t: TASKS[t.k].name, s: TASKS[t.k].text, m: { ...A, task: t.id } }));
  }
}
/** 轮到我做的选择：先点一样，再按确认。桌面一直看得见 */
export function Ask({ a, v, name, busy, send }: { a: Q; v: View; name: Name; busy: boolean; send: (m: Move) => Promise<boolean> }) {
  const [own, setOwn] = useState(false), l = options(a, v, name, own), mine = a.k === "revive" && boardsLeft(v, a.seat), [on, setOn] = useState<string | null>(l.length === 1 ? l[0].k : null), cur = l.find(x => x.k === on), cards = a.k === "star" || a.k === "take" || a.k === "kappa"; useEffect(() => { cue("wait"); }, []);
  return <section className="ed-ask" data-testid="ed-ask" data-k={a.k}><h2>{askTitle(a, v)}</h2>{mine && <Seg label="放到哪里" list={[["all", "放进大家的复苏区"], ["own", "放进我自己的"]]} on={own ? "own" : "all"} set={k => { cue("tap"); setOwn(k === "own"); }}/>}{own && mine && <p className="ed-dim">诅咒只对你有效，还能补一块个人复苏区</p>}<div className="ed-opts" data-cards={cards || undefined}>{l.map(x => <button type="button" key={x.k} data-testid="ed-opt" data-opt={x.k} aria-pressed={on === x.k} onClick={() => { cue("pick"); setOn(x.k); }}>{x.pic && <i>{x.pic}</i>}<span><b>{x.t}</b>{x.s && <small>{x.s}</small>}</span></button>)}</div><button type="button" className="ed-go" data-testid="ed-answer" disabled={!cur || busy} onClick={() => { cue("press"); if (cur) void send(cur.m); }}>{cur ? `就选${cur.t}` : "先点一个"}</button></section>;
}
