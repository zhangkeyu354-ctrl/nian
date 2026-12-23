import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { BOARDS } from "../../../../packages/grand-hotel/src/cards.ts";
import { EMPEROR_VP, REHEARSALS, ROOM_VP } from "../../../../packages/grand-hotel/src/boards.ts";
import {
  colorAt, COLOR_NAME, danced, danceSeats, guest, hall, isRival, hireCost, ITEM_NAME, ITEMS, missing, objective, staff, tables, tile, total, complete, turnNumbers, type Seat, type State, type Table as Cafe,
} from "../../../../packages/grand-hotel/src/engine.ts";
import { fxLine, staffText, WHEN } from "../../../../packages/grand-hotel/src/text.ts";
import type { GhSnapshot } from "../../../../packages/grand-hotel/src/protocol.ts";
import { Chips, EmptyTable, Face, Icon, ItemToken, orderText, Plaque, Roof, RoomArt, SEAT_COLOR } from "./art.tsx";
import { Num } from "./num.tsx";
import { Gear } from "./Solo.tsx";

export function Sheet({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="gh-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="gh-sheet" data-wide={wide || undefined} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
      <header><h2>{title}</h2><button type="button" className="gh-btn quiet" onClick={close}>关闭</button></header>
      <div className="gh-sheet-body">{children}</div>
    </div>
  </div>;
}
export const minus = (n: number) => String(n).replace("-", "−");
export const seatStyle = (i: number) => ({ "--seat": SEAT_COLOR[i] }) as CSSProperties;

/** 排队的客人。 */
export function GuestCard({ id, price, picked, onClick, slot, disabled, geared }: { id: number; geared?: boolean; price?: number; picked?: boolean; onClick?: () => void; slot?: number; disabled?: boolean }) {
  const g = guest(id);
  return <button type="button" className="gh-guest" data-color={g.color} data-picked={picked || undefined} data-slot={slot} data-guest={id} data-off={disabled || undefined} onClick={onClick}
    aria-label={`${g.name}，${COLOR_NAME[g.color]}色，点了${orderText(g.order)}，${g.vp} 分，${fxLine(g.fx)}${price === undefined ? "" : price ? `，接待要 ${price} 克朗` : "，免费接待"}`}>
    <Face kind="guest" id={id}/><Plaque n={g.vp}/>{geared && <span className="gh-geared" title="多付 1 克朗"><Gear size={24}/></span>}
    <span className="gh-order">{[...g.order].map((k, i) => <ItemToken key={i} k={k as "S"} size={18}/>)}</span>
    <span className="gh-cloth">{g.fx.length ? <Chips fx={g.fx}/> : <small>没有奖励</small>}</span>
    {price !== undefined && <span className="gh-price" data-free={!price || undefined}>{price ? <><Icon k="coin" size={14}/>{price}</> : "免费"}</span>}
  </button>;
}

/** 咖啡厅的一桌。plan = 正准备端上去、还没确认的餐饮。 */
export function CafeTable({ s, who, t, i, plan = [], picked, hot, onClick, onTake }: { s: State; who: number; t: Cafe | undefined; i: number; plan?: string[]; picked?: boolean; hot?: boolean; onClick?: () => void; onTake?: (item: "S" | "C" | "W" | "K" | "H") => void }) {
  if (!t) return <div className="gh-table empty" data-table={i}><EmptyTable/><span>空桌</span></div>;
  const g = guest(t.id), left = { ...t.got }, extra = [...plan], done = complete(s, who, t), miss = total(missing(t));
  return <div className="gh-table" role="button" tabIndex={0} data-table={i} data-color={g.color} data-done={done || undefined} data-picked={picked || undefined} data-hot={hot || undefined} onClick={onClick} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick?.(); } }}
    aria-label={`${g.name}，${done ? "点单已上齐，可以送走" : "还差 " + miss + " 份"}，${g.vp} 分，${fxLine(g.fx)}`}>
    <Face kind="guest" id={t.id}/>
    <div className="gh-table-main">
      <span className="gh-slots">{[...g.order].map((k, n) => {
        const item = k as "S"; if (left[item] > 0) { left[item]--; return <i key={n} data-full><ItemToken k={item} size={22}/></i>; }
        const at = extra.indexOf(k); if (at >= 0) { extra.splice(at, 1); return <i key={n} data-plan role="button" aria-label={"拿回" + ITEM_NAME[item]} onClick={e => { if (onTake) { e.stopPropagation(); onTake(item); } }}><ItemToken k={item} size={22}/></i>; }
        return <i key={n}><ItemToken k={item} size={22} dim/></i>;
      })}</span>
      <Chips fx={g.fx} size={15}/>
    </div>
    <Plaque n={g.vp}/>{done && <em>可送走</em>}
  </div>;
}

/** 酒店四层二十间。marks 里有的格子可以点，值是格子上的小字。 */
export function Hotel({ s, who, marks, onCell, small }: { s: State; who: number; marks?: Map<number, string>; onCell?: (cell: number) => void; small?: boolean }) {
  const p = s.players[who], home = new Map(p.sent.map(x => [x.cell, x.id])), groups = BOARDS[p.board].groups, at = (c: number) => groups.findIndex(g => g.includes(c));
  return <div className="gh-hotel" data-small={small || undefined} data-asking={marks?.size ? "" : undefined} data-hotel={who} style={seatStyle(who)}>
    <Roof/><i className="gh-flag" aria-hidden="true"/>
    {[3, 2, 1, 0].map(f => <div className="gh-floor" key={f}>
      <span className="gh-floor-no" title={`${f + 1} 楼`}>{f + 1}楼</span>
      {[0, 1, 2, 3, 4].map(x => {
        const c = f * 5 + x, r = p.rooms[c], g = at(c), mark = marks?.get(c), color = colorAt(p, c);
        const join = [f < 3 && at(c + 5) === g && "t", f > 0 && at(c - 5) === g && "b", x < 4 && at(c + 1) === g && "r", x > 0 && at(c - 1) === g && "l"].filter(Boolean).join(" ");
        const full = groups[g].every(k => p.rooms[k] === 2);
        return <button type="button" key={c} className="gh-room" data-cell={c} data-color={color} data-room={r} data-join={join} data-group-full={full || undefined} data-mark={mark !== undefined || undefined} disabled={mark === undefined} onClick={() => onCell?.(c)}
          aria-label={`${f + 1} 楼第 ${x + 1} 间，${COLOR_NAME[color]}色，${["还没准备", "空房", "已住客"][r]}${mark ? "，" + mark : ""}`}>
          <RoomArt state={r} guestId={home.get(c)}/>
          {isRival(s, who) && s.solo!.cells.includes(c) && <span className="gh-geared"><Gear size={18}/></span>}
          {mark ? <b>{mark}</b> : !r && ROOM_VP[c] ? <small>{ROOM_VP[c]}</small> : null}
        </button>;
      })}
    </div>)}
  </div>;
}

export function StaffCard({ id, disc, note, onClick, off, used, flipped, picked }: { id: number; picked?: boolean; disc?: number; note?: string; onClick?: () => void; off?: string; used?: boolean; flipped?: boolean }) {
  const c = staff(id), cost = disc === undefined ? c.cost : hireCost(id, disc);
  return <button type="button" className="gh-staff" data-staff={id} data-when={c.when} data-off={!!off || undefined} data-used={used || flipped || undefined} data-picked={picked || undefined} aria-pressed={picked} disabled={!onClick} onClick={onClick}>
    <Face kind="staff" id={id}/>
    <span className="gh-staff-main"><strong>{c.name}</strong><i>{WHEN[c.when]}</i><span>{staffText(id)}</span>{(off || note) && <em>{off || note}</em>}</span>
    <span className="gh-cost"><Icon k="coin" size={18}/>{cost !== c.cost && <s>{c.cost}</s>}<b>{cost || "免费"}</b></span>
  </button>;
}

/** 别人行动时，看着他的酒店：客人、厨房、房间都是活的。 */
export function Watch({ s, who }: { s: State; who: number }) {
  const p = s.players[who];
  return <div className="gh-watch" data-who={who} style={seatStyle(who)}><Hotel s={s} who={who} small/>
    <div className="gh-watch-side"><div className="gh-minis">{Array.from({ length: tables(p) }, (_, i) => { const t = p.cafe[i]; if (!t) return <span key={i} className="gh-mini none" data-table={i}/>; const g = guest(t.id), left = { ...t.got };
      return <span key={i} className="gh-mini" data-table={i} data-color={g.color}><Face kind="guest" id={t.id}/><i>{[...g.order].map((k, n) => { const item = k as "S", full = left[item] > 0; if (full) left[item]--; return <ItemToken key={n} k={item} size={13} dim={!full}/>; })}</i></span>; })}</div>
      <p>{ITEMS.filter(k => k !== "H" || s.opts.m1).map(k => <span key={k} data-res={k}><ItemToken k={k} size={17}/><Num v={p.kitchen[k]} k={who + ":" + k}/></span>)}</p></div></div>;
}

/** 皇帝轨道 0–13。 */
export function EmperorTrack({ s, names }: { s: State; names: string[] }) {
  return <div className="gh-track" role="img" aria-label={s.players.map((p, i) => `${names[i]}在第 ${p.emperor} 格`).join("，")}>
    {EMPEROR_VP.map((vp, i) => <div key={i} data-safe={i >= 3 || undefined}><small>{i}</small><b>{vp}分</b><span>{s.players.map((p, w) => p.emperor === i ? <i key={w} style={seatStyle(w)}/> : null)}</span></div>)}
  </div>;
}
export function EmperorTiles({ s }: { s: State }) {
  return <ol className="gh-tiles">{s.tiles.map((id, i) => { const t = tile(id), r = [3, 5, 7][i], now = s.round <= r && (i === 0 || s.round > [3, 5, 7][i - 1]); return <li key={id} data-now={now || undefined} data-past={s.round > r || undefined}>
    <b>第 {r} 轮后</b><small>先按格子得分，再退 {r} 格</small><p data-good>还剩 3 格以上：{t.goodText}</p><p data-bad>退到 0 格：{t.badText}</p></li>; })}</ol>;
}
export function Goals({ s, names, me, claim, busy }: { s: State; names: string[]; me: number; claim?: (slot: number, own: boolean) => void; busy?: boolean }) {
  return <ul className="gh-goals">{s.objectives.map((o, i) => <li key={o.id}><b>{objective(o.id).text}</b>
    <span>{[15, 10, 5].map((vp, k) => <i key={vp} data-taken={o.marks[k] !== undefined || undefined} style={o.marks[k] === undefined ? undefined : seatStyle(o.marks[k])}>{o.marks[k] === undefined ? vp + " 分" : names[o.marks[k]]}</i>)}</span></li>)}
    {me >= 0 && s.players[me].own.map((o, i) => <li key={"own" + o.id} data-own><b>我的目标：{objective(o.id).text}</b><span><i data-taken={o.done || undefined}>{o.done ? "已完成" : "1–3 轮 15 分，4–5 轮 10 分，6–7 轮 5 分"}</i></span></li>)}
  </ul>;
}
/** 一座舞厅：上排在最上面。 */
export function HallView({ s, i, seats, onSeat, recall, names }: { s: State; i: number; seats?: Seat[]; onSeat?: (row: number) => void; recall?: number[]; names: string[] }) {
  const h = s.halls[i], info = hall(h.id), size = Math.max(2, Math.min(4, s.n)) as 2 | 3 | 4;
  return <section className="gh-hall"><header><b>{["左", "中", "右"][i]} · {info.name}</b><small>第 {[3, 5, 7][i]} 轮后计分</small></header><p>{info.text}。没有舞者扣 5 分</p>
    {[2, 1, 0].map(row => {
      const seat = seats?.find(x => x.row === row && x.hall === i), can = !!seat || !!recall?.includes(row), people = h.rows[row], balcony = i === 2 && row === 2 ? s.balcony : [];
      return <button type="button" key={row} className="gh-row" data-can={can || undefined} disabled={!can} onClick={() => onSeat?.(row)}>
        <span>{["下排", "中排", "上排"][row]}<small><ItemToken k="H" size={15}/>{row + 1}</small></span>
        <span className="gh-places">{Array.from({ length: Math.max(info.slots[size][row], people.length) }, (_, k) => people[k] === undefined ? <i key={k}/> : <i key={k} data-on style={seatStyle(people[k])} title={names[people[k]]}/>)}{balcony.map((w, k) => <i key={"b" + k} data-on data-balcony style={seatStyle(w)} title={names[w] + "（阳台）"}/>)}</span>
        <Chips fx={info.bonus[row]} size={15}/>
        {can && <em>{recall ? "撤走 1 名" : seat!.balcony ? "站阳台" : `付 ${seat!.cost} 瓶`}</em>}
      </button>;
    })}
  </section>;
}
export function Rehearsal({ board, rest, pick, onPick }: { board: number; rest: number[]; pick?: number; onPick?: (i: number) => void }) {
  return <div className="gh-rehearsal">{rest.map((n, i) => <button type="button" key={i} data-pick={pick === i || undefined} data-empty={!n || undefined} disabled={!onPick || !n} onClick={() => onPick?.(i)}>
    <span>{Array.from({ length: i + 1 }, (_, k) => <i key={k} data-on={k < n || undefined}/>)}</span><small>{n ? "清空得" : "已清空"}</small><Chips fx={REHEARSALS[board][i]} size={15}/></button>)}</div>;
}
export function DancePicker({ s, who, disc, go, names, section, setSection }: { s: State; who: number; disc: number; go: (hall: number, row: number, section: number) => void; names: string[]; section: number; setSection: (n: number) => void }) {
  const p = s.players[who], seats = danceSeats(s, who, disc), at = p.rest[section] ? section : p.rest.findIndex(Boolean);
  return <><p className="gh-tip">先选从排练室哪一格派人，再点要去的那一排。厨房有 {p.kitchen.H} 瓶香槟。</p><Rehearsal board={p.rehearsal} rest={p.rest} pick={at} onPick={setSection}/>
    <div className="gh-halls">{s.halls.map((_, i) => <HallView key={i} s={s} i={i} seats={seats} names={names} onSeat={row => go(i, row, at)}/>)}</div></>;
}

/** 别人（或自己）的酒店详情。 */
export function PlayerView({ snap, who, me }: { snap: GhSnapshot; who: number; me: number }) {
  const s = snap.view!, p = s.players[who];
  return <div className="gh-player">
    <p className="gh-facts"><span><Icon k="vp"/>{minus(p.vp)} 分</span><span><Icon k="coin"/>{p.money}</span><span><Icon k="emperor"/>{p.emperor}</span><span><Icon k="card"/>手牌 {p.hand.length}</span><span>顺位 {turnNumbers(s, p).join("、")}</span></p>
    <p className="gh-facts">{ITEMS.filter(k => k !== "H" || s.opts.m1).map(k => <span key={k}><ItemToken k={k}/>{p.kitchen[k]}</span>)}{s.opts.m1 && <span><Icon k="dance"/>{danced(s, who)} 名舞者</span>}</p>
    <Hotel s={s} who={who}/>
    <h3>咖啡厅</h3>{p.cafe.length ? <div className="gh-tables">{p.cafe.map((t, i) => <CafeTable key={t.id} s={s} who={who} t={t} i={i}/>)}</div> : <p className="gh-tip">现在没有客人</p>}
    {s.opts.m1 && p.rehearsal >= 0 && <><h3>排练室</h3><Rehearsal board={p.rehearsal} rest={p.rest}/></>}
    <h3>员工（{p.staff.length}）</h3>{p.staff.length ? p.staff.map(id => <StaffCard key={id} id={id} used={p.used.includes(id)} flipped={p.spent.includes(id)}/>) : <p className="gh-tip">还没有雇员工</p>}
    {who === me && <><h3>已送走 {p.sent.length} 位客人</h3><p className="gh-tip">{p.sent.map(x => guest(x.id).name).join("、") || "还没有"}</p></>}
  </div>;
}
