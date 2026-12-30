import { CARDS, COLORS } from "../../../../packages/muffin-time/src/cards.ts";
import { whyNeed, type Params, type State, type View } from "../../../../packages/muffin-time/src/engine.ts";
import { Card } from "./Card.tsx";
import { Icon, Puff, Seg } from "./parts.tsx";
import { ARM } from "./words.ts";

const SYNC = CARDS.findIndex(c => c.id === "BASE-046");
/** 最后照哪张牌的效果选目标：坏果酱看搭的那张，同步看上一张 */
export const effective = (v: View, c: number, x: Params): number => { const w = CARDS[c].need === "with" ? x.with ?? c : c; return w === SYNC && v.last !== null ? v.last : w; };
/** 引擎检查目标时要的那几样，用自己看得到的拼出来 */
const facade = (v: View) => ({ n: v.n, hands: v.hands.map(h => h ?? []), heap: v.heap, last: v.last, traps: v.traps.map(t => t.map(() => ({}))), used: Object.fromEntries(v.used.map(c => [c, 0])) }) as unknown as State;
export const lacking = (v: View, me: number, c: number, x: Params): string | null => { const s = facade(v); for (const k of Object.keys(s.used)) s.used[+k] = me; return whyNeed(s, me, c, x); };
/** 这张牌要不要在自己手里再点几张；返回最多几张 */
export const marks = (v: View, me: number, c: number, x: Params): number => { if (CARDS[c].need === "with" && x.with === undefined) return 1; const n = CARDS[effective(v, c, x)].need; return n === "mine2" || n === "mine1" ? Math.min(2, v.sizes[me] - 1) : n === "mineAny" ? 99 : 0; };
export const People = ({ v, me, names, on, pick, self, max = 1 }: { v: View; me: number; names: string[]; on: (number | undefined)[]; pick: (i: number) => void; self?: boolean; max?: number }) => <div className="mt-people" role="group" aria-label="选人">{v.sizes.map((n, i) => i === me && !self ? null : <button type="button" key={i} aria-pressed={on.includes(i)} onClick={() => pick(i)}><Puff i={i} n={n}/><b>{i === me ? "自己" : names[i]}</b>{max > 1 && on.includes(i) && <u>{on.indexOf(i) + 1}</u>}</button>)}</div>;
const Step = ({ v, lo, hi, set, unit }: { v: number; lo: number; hi: number; set: (n: number) => void; unit: string }) => <span className="mt-step"><button type="button" className="mt-round" aria-label="少一点" disabled={v <= lo} onClick={() => set(v - 1)}><Icon k="minus"/></button><b>{v}</b><small>{unit}</small><button type="button" className="mt-round" aria-label="多一点" disabled={v >= hi} onClick={() => set(v + 1)}><Icon k="plus"/></button></span>;

/** 打牌前要选的东西：选谁、几张、哪一种 */
export function Plan({ v, me, names, c, x, set }: { v: View; me: number; names: string[]; c: number; x: Params; set: (x: Params) => void }) {
  const d = CARDS[effective(v, c, x)], need = d.need, put = (y: Params) => set({ ...x, ...y }), foe = v.n === 2 ? null : <People v={v} me={me} names={names} on={[x.to]} pick={to => put({ to })}/>;
  if (CARDS[c].need === "with" && x.with === undefined) return <p className="mt-hint">再点一张手里的行动牌，跟它一起打</p>;
  switch (need) {
    case "foe": return foe;
    case "any": return <People v={v} me={me} names={names} on={[x.to]} pick={to => put({ to })} self/>;
    case "two": return <><p className="mt-hint">先点谁来抽，再点抽谁的</p><People v={v} me={me} names={names} on={[x.to, x.to2]} max={2} self pick={i => x.to === i ? put({ to: x.to2, to2: undefined }) : x.to2 === i ? put({ to2: undefined }) : x.to === undefined ? put({ to: i }) : put({ to2: i })}/></>;
    case "opt2": return <><Seg label="二选一" list={[[0, "抽一个人 4 张"], [1, "自己摸 4 张"]]} on={x.v} set={n => put({ v: n })}/>{x.v === 0 && foe}</>;
    case "mine1": case "mine2": return <><p className="mt-hint">{v.n === 2 ? "点两张手牌送出去" : "点两张手牌，再选送给谁"}</p>{foe}</>;
    case "mineAny": return <><p className="mt-hint">{d.id === "RAINBOW-020" ? v.n === 2 ? "点要送的手牌" : "点要送的手牌，再选送给谁" : "点要弃的手牌，弃几张都行"}{x.cs?.length ? `，选了 ${x.cs.length} 张` : ""}</p>{d.id === "RAINBOW-020" && foe}</>;
    case "used": case "last10": { const l = need === "used" ? v.used : v.heap.slice(-10).reverse(); return l.length ? <div className="mt-shelf">{l.map(y => <button type="button" key={y} aria-pressed={x.cs?.[0] === y} onClick={() => put({ cs: [y] })}><Card c={y} on={x.cs?.[0] === y}/></button>)}</div> : <p className="mt-hint">弃牌堆里还没有能拿的，打出去什么也不会发生</p>; }
    case "goal": return <Step v={x.v ?? v.goal} lo={1} hi={20} unit="张就能赢" set={n => put({ v: n })}/>;
    case "traps3": case "trap1": { const one = need === "trap1", all = v.traps.map((t, i) => ({ t, i })).filter(y => y.t.length && !(one && y.i === me)), on = x.cs ?? []; return all.length ? <><p className="mt-hint">{one ? "点一张别人的陷阱" : "点最多 3 张陷阱"}</p><div className="mt-lines">{all.map(({ t, i }) => <span key={i}><b>{i === me ? "自己" : names[i]}</b>{t.map((y, k) => { const id = i * 100 + k; return <button type="button" key={k} aria-label={`${i === me ? "自己" : names[i]}的第 ${k + 1} 张陷阱`} aria-pressed={on.includes(id)} onClick={() => put(one ? { cs: [id], to: i } : { cs: on.includes(id) ? on.filter(z => z !== id) : [...on, id].slice(-3) })}>{y ? <Card c={y.c} on={on.includes(id)}/> : <span className="mt-card mt-back" data-on={on.includes(id) || undefined}><img src="/assets/mt/back.webp" alt=""/></span>}</button>; })}</span>)}</div></> : <p className="mt-hint">现在没有布下的陷阱，打出去什么也不会发生</p>; }
    case "map": { const m = x.m ?? v.sizes.map(() => 0); return <div className="mt-rows">{v.sizes.map((n, i) => i === me ? null : <div key={i}><b>{names[i]}</b><Step v={m[i]} lo={0} hi={n} unit={`/ ${n} 张`} set={k => put({ m: m.map((y, j) => j === i ? k : y) })}/></div>)}</div>; }
    case "count": return d.id === "KS-025" ? <Step v={x.v ?? 0} lo={0} hi={40} unit="张" set={n => put({ v: n })}/> : d.id === "RAINBOW-023" ? <><Seg label="要哪一种" list={ARM.map((t, i) => [i, t] as [number, string])} on={x.v} set={n => put({ v: n })}/>{foe}</> : <>{foe}{(v.n === 2 || x.to !== undefined) && <Step v={x.v ?? 0} lo={0} hi={v.sizes[x.to ?? 1 - me]} unit="张行动牌" set={n => put({ v: n })}/>}</>;
    case "color": return <Seg label="颜色" list={COLORS.map((t, i) => [i, t] as [number, string])} on={x.v} set={n => put({ v: n })}/>;
    case "again": return <p className="mt-hint">还没人打过行动牌，打出去什么也不会发生</p>;
    default: return null;
  }
}
/** 手里只剩这一张时没有牌可挑，也算挑好了；步进器上显示着默认数，没动过也算选了；两个人玩时对手只有一个，不用选 */
const ONE = ["foe", "opt2", "mine1", "mine2", "mineAny", "count"];
export const fill = (v: View, me: number, c: number, x0: Params): Params => { const d = CARDS[effective(v, c, x0)], bare = ["mine1", "mine2", "mineAny"].includes(d.need ?? "") && !(v.hands[me] ?? []).some(y => y !== c && y !== x0.with) ? { cs: [] } : {}, x = v.n === 2 && ONE.includes(d.need ?? "") ? { to: 1 - me, ...bare, ...x0 } : { ...bare, ...x0 }; return d.need === "goal" ? { v: v.goal, ...x } : d.need === "map" ? { m: v.sizes.map(() => 0), ...x } : d.need === "count" && d.id !== "RAINBOW-023" ? { v: 0, ...x } : x; };
