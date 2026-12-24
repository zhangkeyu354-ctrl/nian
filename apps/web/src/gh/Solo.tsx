import type { ReactNode } from "react";
import { danced, guest, missing, objective, RIVAL, total, type State } from "../../../../packages/grand-hotel/src/engine.ts";
import { soloCard, soloHotel, SOLO_CARDS, SOLO_LEVEL } from "../../../../packages/grand-hotel/src/solo-cards.ts";
import { Die, Face, Icon, ItemToken } from "./art.tsx";
import { Hotel, minus, seatStyle, StaffCard } from "./parts.tsx";

const INK = "#3a2a1c", TONE: Record<string, string> = { B: "#3c74b8", R: "#cc4a35", Y: "#e4b92f", G: "#5f9b48", "?": "#fffaf0" };

/** 两位对手：打领结的管家利奥波德，盘发戴眼镜的伊丽莎白。 */
export function Portrait({ foe, size = 56 }: { foe: string; size?: number }) {
  return <svg className="gh-portrait" width={size} height={size} viewBox="0 0 64 64" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <circle cx="32" cy="32" r="30" fill={foe === "利奥波德" ? "#c9b27c" : "#c9a596"}/>
    {foe === "利奥波德" ? <>
      <path d="M8 62c1-13 8-18 24-18s23 5 24 18z" fill="#2f2b30"/><path d="M24 44l8 14 8-14z" fill="#fffaf0"/><path d="M32 48l-8-4v8zM32 48l8-4v8z" fill="#8c2f34"/>
      <path d="M21 24c0-10 4-14 11-14s11 4 11 14c0 11-4 19-11 19s-11-8-11-19z" fill="#f0cda2"/><path d="M20 25C18 11 24 6 33 6c9 0 13 6 11 19-2-3-2-7-4-10-6 3-12 1-16 0-2 3-2 7-4 10z" fill="#5a3b25"/>
      <path d="M25 24.500h4M35 24.500h4" strokeWidth="1.6"/><path d="M27 28.500v.2M37 28.500v.2" strokeWidth="3"/><path d="M32 28l-1.500 5h2.500M28 38c2.500 1.500 5.500 1.500 8 0" fill="none" strokeWidth="1.5"/></> : <>
      <path d="M8 62c1-12 8-17 24-17s23 5 24 17z" fill="#6b5236"/><path d="M22 47c4 7 16 7 20 0l2 7c-6 6-18 6-24 0z" fill="#d9a520"/>
      <circle cx="32" cy="8.500" r="6" fill="#d8d4cc"/><path d="M19 28C16 13 23 9 32 9s16 4 13 19z" fill="#d8d4cc"/>
      <path d="M21 27c0-9 4-12 11-12s11 3 11 12c0 10-4 17-11 17s-11-7-11-17z" fill="#f0cda2"/><path d="M21 25c3-1 7-3 11-8 4 5 8 7 11 8-1-10-5-12-11-12s-10 2-11 12z" fill="#e6e2da"/>
      <circle cx="26.500" cy="29.500" r="4.500" fill="#eef4f2"/><circle cx="37.500" cy="29.500" r="4.500" fill="#eef4f2"/><path d="M31 29.500h2M26.500 29.700v.2M37.500 29.700v.2" strokeWidth="2.4"/><path d="M28 38.500c2.500 2 5.500 2 8 0" fill="none" strokeWidth="1.5"/></>}
  </svg>;
}
/** 收费牌、齿轮、星。 */
export const Gear = ({ size = 18 }: { size?: number }) => <svg className="gh-gear" width={size} height={size} viewBox="0 0 24 24" stroke={INK} strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true"><path fillRule="evenodd" d="M10 1.500h4l.6 3 2 .9 2.600-1.700 2.800 2.800-1.700 2.600.9 2 3 .6v4l-3 .6-.9 2 1.700 2.600-2.800 2.800-2.600-1.700-2 .9-.6 3h-4l-.6-3-2-.9-2.600 1.700L2 18.900l1.700-2.600-.9-2-2-.6v-4l2-.6.9-2L2 4.500 4.800 1.700l2.600 1.700 2-.9zM12 8.300a3.700 3.700 0 1 0 0 7.400 3.700 3.700 0 0 0 0-7.400z" fill="#c9912f" transform="translate(.6 .6) scale(.95)"/></svg>;
export const Star = ({ off, size = 18 }: { off?: boolean; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.700 7.300.8-5.400 4.900 1.500 7.200L12 17.900l-6.400 3.700 1.500-7.200L1.700 9.500 9 8.700z" fill={off ? "none" : "#e2b044"} stroke={INK} strokeOpacity={off ? .35 : 1} strokeWidth="1.4" strokeLinejoin="round"/></svg>;

/** 指令卡上的客人：一顶颜色帽子加名牌；带舞者的多一对舞伴。 */
function Caller({ tone, far }: { tone: string; far: number }) {
  return <span className="gh-caller"><svg width="34" height="34" viewBox="0 0 34 34" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M5 32c0-8 5-11 12-11s12 3 12 11z" fill={TONE[tone]}/><circle cx="17" cy="13.500" r="7" fill="#f0cda2"/><path d="M8 10h18M11 10l1-7h10l1 7z" fill={TONE[tone]}/>{tone === "?" && <text x="17" y="31" textAnchor="middle" fontSize="13" fontWeight="700" fill={INK} stroke="none">?</text>}</svg>
    {far > 0 && <i><Icon k="dance" size={20}/>{far > 1 ? "再下一座" : "下一座"}</i>}</span>;
}
const NAME: Record<string, string> = { B: "蓝色客人", R: "红色客人", Y: "黄色客人", G: "绿色客人", "?": "分最高的客人" };
/** 一张指令卡。step 是正在做的那段，难度不够的符号会划掉。 */
export function OrderCard({ id, level, step, dances }: { id: number; level: number; step?: string; dances: boolean }) {
  const c = soloCard(id), guests = c.guests.match(/[BRYG?][12]?/g) ?? [], at = step === "die" ? 2 : step === "acts" ? 3 : step === "end" ? 4 : step === undefined ? 4 : 1;
  return <div className="gh-order-card" data-at={at} role="img" aria-label={`指令卡 ${id}：接${guests.map(g => NAME[g[0]]).join("，再接")}；拿${c.die === "color" ? "彩色骰子" : c.die.length ? c.die.join(" 点或 ") + " 点骰子" : "最多的那种骰子"}`}>
    <div data-part="1">{guests.map((g, i) => <Caller key={i} tone={g[0]} far={dances ? Number(g[1] ?? 0) : 0}/>)}</div>
    <div data-part="2">{c.die === "color" ? <span className="gh-rainbow">{[0, 1, 2].map(k => <Die key={k} v={[4, 3, 6][k]} c={k} size={20}/>)}</span> : c.die.length ? c.die.map(v => <Die key={v} v={v} size={26}/>) : <b className="gh-ask">?</b>}</div>
    <div data-part="3">{c.acts.split(" ").filter(a => dances || a[0] !== "d").map((raw, i) => { const [a, min] = raw.split("@"), k = a[0], off = level < Number(min ?? 1); return <span key={i} data-frame={min} data-off={off || undefined}>
      {k === "e" ? <><Icon k="emperor" size={19}/>+{a.slice(1)}</> : k === "s" ? <Icon k="hire" size={21}/> : k === "g" ? <><Icon k="vp" size={19}/>{a[1] === "?" ? "?" : 1 + "ABC".indexOf(a[1])}</> : <><Icon k="dance" size={20}/>{a[1] === "2" ? "→→" : "→"}</>}</span>; })}</div>
    <small aria-hidden="true"><svg width="24" height="13" viewBox="0 0 24 13" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" style={{ transform: c.hand === "L" ? "scaleX(-1)" : undefined }}><path d="M1 3h5v8H1zM6 3.500c3-2 5-2 8 0h8c2 0 2 3 0 3h-7c1 3 0 5-3 5H6z" fill="#fffaf0"/></svg>{id}</small>
  </div>;
}

/** 三个目标的进度：III、II、I，最后拿到分。 */
export function RivalGoals({ s }: { s: State }) {
  return <ul className="gh-march">{s.objectives.map((o, i) => { const n = s.solo!.goals[i]; return <li key={o.id} data-done={n >= 3 || undefined}><span>{i + 1}. {objective(o.id).text}</span><i aria-label={n >= 3 ? "已完成" : `还差 ${3 - n} 步`}>{["III", "II", "I"].map((t, k) => <b key={t} data-on={n > k || undefined}>{n >= 3 && k === 2 ? "✓" : t}</b>)}</i></li>; })}</ul>;
}
/** 对手行动时，下面同时看到对手的酒店和这张指令卡。 */
export function RivalWatch({ s }: { s: State }) {
  const x = s.solo!, id = x.seen.at(-1);
  return <div className="gh-watch solo" data-who={RIVAL} style={seatStyle(RIVAL)}><Hotel s={s} who={RIVAL} small/>{id && x.left.length ? <OrderCard key={id} id={id} level={x.level} step={x.left[0]} dances={s.opts.m1}/> : <div className="gh-order-back" aria-hidden="true"/>}</div>;
}
/** 点开对手名牌看到的全部信息。 */
export function RivalView({ s, name }: { s: State; name: string }) {
  const x = s.solo!, p = s.players[RIVAL], id = x.seen.at(-1);
  return <div className="gh-player">
    <div className="gh-rival-head"><Portrait foe={name} size={62}/><p><b>{SOLO_LEVEL[x.level]}难度</b>照指令卡行动，不花钱，也不用上菜。客房和员工照样算分，同分算对手赢</p></div>
    <p className="gh-facts"><span><Icon k="vp"/>{minus(p.vp)} 分</span><span><Icon k="emperor"/>{p.emperor}</span><span><Icon k="card"/>还没翻的员工 {x.pile.length}</span>{s.opts.m1 && <span><Icon k="dance"/>{danced(s, RIVAL)} 名舞者</span>}</p>
    {x.hotel && <div className="gh-note"><b>{soloHotel(x.hotel).name}</b>{soloHotel(x.hotel).text}<RivalPower s={s}/></div>}
    <Hotel s={s} who={RIVAL}/>
    <h3>目标进度</h3><p className="gh-tip">每次推进一步，走到第 3 步就拿走还剩的最高分</p><RivalGoals s={s}/>
    {id && <><h3>最近一张指令卡</h3><OrderCard id={id} level={x.level} dances={s.opts.m1}/><p className="gh-tip">上面是客人，中间是骰子，下面是额外的事。划掉的是这个难度不做的。手指方向是平手时从哪边挑</p></>}
    <h3>翻开的员工（{p.staff.length}）</h3>{p.staff.length ? p.staff.map(c => <StaffCard key={c} id={c}/>) : <p className="gh-tip">还没有翻开</p>}
  </div>;
}
/** 专属酒店现在的状态。 */
export function RivalPower({ s }: { s: State }) {
  const x = s.solo!;
  if (x.hotel === "stars") return <span className="gh-power" aria-label={`${x.stars} 颗星`}>{Array.from({ length: 9 }, (_, i) => <Star key={i} off={i >= x.stars}/>)}</span>;
  if (x.hotel === "toll") return <span className="gh-power">{[1, 2, 3, 4, 5, 6].map(v => <span key={v}><Die v={v} size={20}/>{x.tolls[v]}</span>)}</span>;
  if (x.hotel === "sushi") return <span className="gh-power"><Gear/>还有 {x.cells.length} 间带齿轮的房</span>;
  return <span className="gh-power">{s.players[RIVAL].cafe.map((t, i) => <VipTable key={i} s={s} i={i}/>)}{!s.players[RIVAL].cafe.length && "贵客都入住了"}</span>;
}
/** 高定酒店的贵客：谁、还差什么。 */
export function VipTable({ s, i, onClick, hot }: { s: State; i: number; onClick?: () => void; hot?: boolean }) {
  const t = s.players[RIVAL].cafe[i], g = guest(t.id), left = { ...t.got };
  const body: ReactNode = <><Face kind="guest" id={t.id}/><span><b>{g.name}，{g.vp} 分</b><i>{[...g.order].map((k, n) => { const item = k as "S", full = left[item] > 0; if (full) left[item]--; return <ItemToken key={n} k={item} size={20} dim={!full}/>; })}</i></span></>;
  return onClick ? <button type="button" className="gh-vip" data-hot={hot || undefined} onClick={onClick} aria-label={`端给${g.name}，还差 ${total(missing(t))} 份`}>{body}</button> : <span className="gh-vip">{body}</span>;
}
export const soloNote = `40 张指令卡的内容来自网上转录，其中 ${SOLO_CARDS.filter(c => c.seen).length} 张对过原图，其余 ${SOLO_CARDS.filter(c => !c.seen).length} 张还没有原图可对，以后找到原图会再核对。`;
