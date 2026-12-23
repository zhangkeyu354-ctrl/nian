/** 桌上的证物：全桌一屏看全，或者一个人一页放大看。 */
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { Card, Face, pc, stage, useBox, useCardHand } from "./parts.tsx";
import { noteId } from "./notes.ts";
import { isWrong, type Draft, type Kind, type PlayerCards, type Snapshot, type View } from "./types.ts";

export type Hand = ReturnType<typeof useCardHand>;
/** n 个人、每人两类各 k 张，放进 W×H：挑几列、每人一行还是两行，让牌最大。放不下就让整块能上下滑 */
export function packTable(n: number, k: number, W: number, H: number, floor = 28) {
  const gap = 7, head = 25, pad = 12; let best = { cols: 1, per: k, w: 40, h: floor, score: -1e9, scroll: true };
  for (let cols = 1; cols <= n; cols++) for (const lines of [1, 2]) {
    const rows = Math.ceil(n / cols), per = lines === 2 ? k : k * 2;
    const w = ((W - (cols - 1) * gap) / cols - pad - (per - 1) * 4) / per, full = ((H - (rows - 1) * gap) / rows - head - pad + 4 - (lines - 1) * 4) / lines;
    if (w < 28 && cols > 1) continue;
    const h = Math.min(full, w * 1.48), scroll = full < floor, score = scroll ? -rows * (head + pad + lines * floor) : Math.min(w, h * 0.95) + w * 0.06;
    if (score > best.score) best = { cols, per, w, h: Math.max(floor, h), score, scroll };
  }
  return best;
}
interface Props { s: Snapshot; v: View; list: PlayerCards[]; hand: Hand; draft: Draft; notes: string[]; truth: boolean; bubble: Record<number, string>; onSeat: (seat: number) => void }
const speaking = (v: View, seat: number) => v.phase.endsWith("_brief") && v.board?.speaker === seat;
const wrongs = (v: View, seat: number) => v.log.filter((e) => isWrong(e) && e.guess!.owner === seat);

function Cards({ p, v, hand, draft, notes, truth, kinds = ["means", "clue"], me }: Pick<Props, "v" | "hand" | "draft" | "notes" | "truth"> & { p: PlayerCards; kinds?: Kind[]; me: number }) {
  return <>{kinds.map((kind) => (kind === "means" ? p.means : p.clues).map((name) => <Card key={kind + name} name={name} kind={kind} owner={p.seat} hand={hand({ owner: p.seat, kind, name })}
    picked={draft.owner === p.seat && draft[kind] === name} key_={truth && v.answer?.owner === p.seat && v.answer[kind] === name && me !== p.seat} out={kind === "clue" && p.excludedClues.includes(name)} crossed={notes.includes(noteId(p.seat, kind, name))} />))}</>;
}
function SeatHead({ s, v, seat, bubble, onClick }: { s: Snapshot; v: View; seat: number; bubble?: string; onClick?: () => void }) {
  const name = s.players[seat]?.name ?? "", bad = wrongs(v, seat).length;
  const body: ReactNode = <><Face seat={seat} name={name} /><b>{name}</b>{seat === s.mySeat && <em>你</em>}{speaking(v, seat) && <em className="talk">发言中</em>}{!s.players[seat]?.connected && <em className="off">离线</em>}{bad > 0 && <em className="bad">错过 {bad} 次</em>}
    <img className={"cs-chip-badge" + (v.badges[seat] ? "" : " used")} src={stage("badge")} alt={v.badges[seat] ? "徽章还在" : "徽章已用"} />{bubble && <q className="cs-bubble">{bubble}</q>}</>;
  return onClick ? <button type="button" className="cs-seat-head" onClick={onClick} aria-label={`放大看${name}的证物`}>{body}</button> : <div className="cs-seat-head">{body}</div>;
}

export function AllSeats(p: Props) {
  const [ref, box] = useBox<HTMLDivElement>(), k = p.list[0]?.means.length ?? 4;
  const g = useMemo(() => packTable(p.list.length, k, box.w, box.h), [p.list.length, k, box.w, box.h]);
  return <div ref={ref} className={"cs-all" + (g.scroll ? " scroll" : "") + (g.h < 50 ? " tiny" : "")} style={{ "--cols": g.cols, "--per": g.per, "--cw": g.w + "px", "--ch": g.h + "px" } as CSSProperties}>
    {box.w > 0 && p.list.map((c, i) => <article key={c.seat} className={"cs-seat" + (speaking(p.v, c.seat) ? " talking" : "") + (p.draft.owner === c.seat ? " aimed" : "")} style={{ ...pc(c.seat), "--i": i } as CSSProperties}>
      <SeatHead s={p.s} v={p.v} seat={c.seat} bubble={p.bubble[c.seat]} onClick={() => p.onSeat(c.seat)} />
      <div className="cs-cards"><Cards {...p} p={c} me={p.s.mySeat} /></div>
    </article>)}
  </div>;
}
export function OneSeat({ seat, onAll, ...p }: Props & { seat: number; onAll: () => void }) {
  const [ref, box] = useBox<HTMLDivElement>(), c = p.list.find((x) => x.seat === seat) ?? p.list[0], k = c.means.length, one = box.w > box.h * 2.2, bad = wrongs(p.v, c.seat);
  const tall = one ? box.h - 4 : (box.h - 8) / 2, w = Math.min((box.w - (one ? 20 : 0)) / (one ? 2 * k : k) - 7, tall / 1.5, 220), h = Math.min(w * 1.7, tall);
  return <div className="cs-one">
    <nav className="cs-tabs" aria-label="换人看"><button type="button" onClick={onAll}>全桌</button>{p.list.map((x) => <button type="button" key={x.seat} aria-pressed={x.seat === c.seat} className={(x.seat === c.seat ? "on" : "") + (speaking(p.v, x.seat) ? " talk" : "")} onClick={() => p.onSeat(x.seat)} style={pc(x.seat)}>{p.s.players[x.seat]?.name}</button>)}</nav>
    <SeatHead s={p.s} v={p.v} seat={c.seat} bubble={p.bubble[c.seat]} />
    <div ref={ref} className={"cs-one-cards" + (one ? " row" : "")} key={c.seat}>{box.w > 0 && (["means", "clue"] as const).map((kind) => <div key={kind} className="cs-cards" style={{ "--per": k, "--cw": w + "px", "--ch": h + "px" } as CSSProperties}><Cards {...p} p={c} kinds={[kind]} me={p.s.mySeat} /></div>)}</div>
    {bad.length > 0 && <div className="cs-bad-list"><small>已经被否定的组合</small>{bad.map((e) => <span key={e.at}><s>{e.guess!.means} + {e.guess!.clue}</s> {p.s.players[e.seat ?? -1]?.name}</span>)}</div>}
  </div>;
}
