/** 骰子、骨头、狗卡、把戏板、院子：牌桌上的实物 */
import React from "react";
import { RollingNumber } from "../feel/index.ts";
import { nameInitial } from "../nickname.ts";
import { dog, trick, BUST_OVER, type Dog, type TrickId } from "../../../../packages/spots/src/index.ts";

export const SEAT_COLORS = ["#e8623c", "#3d8fd8", "#8b5cc8", "#3ea35a"];
const ART = "/assets/spots/";
export const dogArt = (card: number) => `${ART}cut-dog-${card}.webp`;
export const trickArt = (id: TrickId) => `${ART}cut-trick-${id}.webp`;
export const art = (name: string) => `${ART}${name}.webp`;

/* ---------- 骰子：白底、黑色「斑点」点数（不规则圆斑，像狗身上的花纹） ---------- */
const PIPS: Record<number, [number, number, number][]> = {
  1: [[50, 50, 15]],
  2: [[30, 30, 11], [70, 70, 12]],
  3: [[27, 27, 10], [51, 52, 11], [74, 74, 10]],
  4: [[29, 29, 10], [71, 29, 10], [29, 71, 10], [71, 71, 10]],
  5: [[27, 27, 9], [73, 27, 9], [50, 50, 10], [27, 73, 9], [73, 73, 9]],
  6: [[29, 24, 8.5], [71, 24, 8.5], [29, 50, 8.5], [71, 50, 8.5], [29, 76, 8.5], [71, 76, 8.5]],
};
/** 控制点画成不规则的圆，种子固定，所以同一点数永远长一样 */
function blob(cx: number, cy: number, r: number, seed: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + seed;
    const k = 0.82 + 0.3 * Math.abs(Math.sin(seed * 7.3 + i * 2.1));
    pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
  }
  let d = "";
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length];
    const m1 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], m2 = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    d += (i ? "" : `M${m1[0].toFixed(1)},${m1[1].toFixed(1)}`) + `Q${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${m2[0].toFixed(1)},${m2[1].toFixed(1)}`;
  }
  return d + "Z";
}
const BLOBS = Object.fromEntries(Object.entries(PIPS).map(([v, ps]) => [v, ps.map(([x, y, r], i) => blob(x, y, r * 1.08, +v * 1.7 + i * 0.9))]));
const Face = ({ v }: { v: number }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="4" y="4" width="92" height="92" rx="20" className="sp-die-body" />
    <path d="M8 74Q50 86 92 74V78Q92 92 78 92H22Q8 92 8 78Z" className="sp-die-shade" />
    {BLOBS[v].map((d, i) => <path key={i} d={d} className="sp-pip" />)}
  </svg>
);
type DieProps = { v: number; ghost?: boolean; className?: string; style?: React.CSSProperties } & Omit<React.HTMLAttributes<HTMLSpanElement>, "className" | "style">;
export const Die = React.forwardRef<HTMLSpanElement, DieProps>(function Die({ v, ghost, className, ...rest }, ref) {
  return (
    <span ref={ref} className={"sp-die" + (ghost ? " ghost" : "") + (className ? " " + className : "")} data-v={v} aria-label={`${v} 点`} {...rest}>
      <Face v={v} />
    </span>
  );
});
/** 滚着落下来的骰子。朝向一开始就按结果定好，转动时不换图，所以不会先显示别的点数 */
export function RollDie({ v, i, n }: { v: number; i: number; n: number }) {
  const others = [1, 2, 3, 4, 5, 6].filter((x) => x !== v && x !== 7 - v);
  const faces = [v, 7 - v, others[0], others[1], others[2], others[3]];
  const r = (k: number) => Math.abs(Math.sin(i * 12.9 + v * 3.1 + k * 7.7));
  return (
    <span className="sp-toss" style={{ "--i": i, "--dx": `${((n - 1) / 2 - i) * 22 + (r(1) - 0.5) * 40}px`, "--rx": `${(r(2) > 0.5 ? 1 : -1) * (540 + 180 * Math.round(r(3)))}deg`, "--ry": `${(r(4) > 0.5 ? 1 : -1) * 720}deg`, "--rz": `${(r(5) - 0.5) * 260}deg` } as React.CSSProperties} data-v={v} aria-label={`${v} 点`}>
      <i className="sp-toss-shadow" />
      <span className="sp-toss-hop">
        <span className="sp-cube">{faces.map((x, k) => <span key={k} className={"f" + k}><Face v={x} /></span>)}</span>
      </span>
    </span>
  );
}

export const Bone = ({ n, className }: { n?: number; className?: string }) => (
  <span className={"sp-bone" + (className ? " " + className : "")}>
    <img src={art("icon-bone")} alt={n === undefined ? "骨头" : ""} />
    {n !== undefined && <b><RollingNumber value={n} /></b>}
  </span>
);
export const Paw = () => <img className="sp-paw" src={art("icon-paw")} alt="爪印" />;
export const Tag = ({ name, seat, small }: { name: string; seat: number; small?: boolean }) => (
  <span className={"sp-tag" + (small ? " small" : "")} style={{ background: seat < 0 ? "#4b4650" : SEAT_COLORS[seat] }}>{nameInitial(name.replace(/^人机/, ""))}</span>
);
/** 六个狗窝：完成一只坐进去一只 */
export const Seats = ({ cards, seat }: { cards: number[]; seat: number }) => (
  <span className="sp-seats6" data-seats={seat} aria-label={`完成 ${cards.length} 只`}>
    {Array.from({ length: 6 }, (_, i) => (
      <i key={i} className={cards[i] ? "on" : ""}>{cards[i] ? <img src={dogArt(cards[i])} alt="" /> : null}</i>
    ))}
  </span>
);

/* ---------- 狗卡 ---------- */
export function DogCard({ d, i, hl, pend, picked, near, onDie, onTap, onSlot, renderDie, testid }: {
  d: Dog; i?: number;
  /** 发光的格子 */
  hl?: Set<number>;
  /** 正摆着还没确认的骰子：格子 → 第几颗 */
  pend?: Map<number, number>;
  picked?: number;
  near?: boolean;
  onDie?: (slot: number) => void;
  onTap?: () => void;
  onSlot?: (slot: number) => void;
  renderDie?: (index: number) => React.ReactNode;
  testid?: string;
}) {
  const c = dog(d.card);
  const done = !d.scored && d.dice.every((x, k) => x !== null || pend?.has(k));
  return (
    <div className={"sp-dog" + (d.scored ? " scored" : "") + (done ? " done" : "") + (near ? " near" : "") + (hl?.size ? " can" : "")} style={{ "--n": Math.max(3, c.slots.length) } as React.CSSProperties}
      data-card={d.card} data-dog={i} data-drop={i === undefined ? undefined : "dog:" + i} data-testid={testid} onClick={hl?.size && onTap ? onTap : undefined}>
      <div className="sp-dog-art"><img src={dogArt(c.id)} alt={c.zh} draggable={false} /></div>
      <div className="sp-dog-top">
        <span className="sp-dog-name">{c.zh}</span>
        {c.paws > 0 && <span className="sp-dog-paws">{Array.from({ length: c.paws }, (_, k) => <Paw key={k} />)}</span>}
      </div>
      {done && <span className="sp-dog-done">填满了</span>}
      {!d.scored && (
        <div className="sp-slots">
          {c.slots.map((v, k) => {
            const filled = d.dice[k], p = pend?.get(k), can = hl?.has(k);
            return (
              <span key={k} className={"sp-slot" + (filled ? " full" : "") + (p !== undefined ? " pend" : "") + (can ? " can" : "") + (picked === k ? " picked" : "")}
                onClick={onSlot && can ? (e) => { e.stopPropagation(); onSlot(k); } : onDie && filled ? (e) => { e.stopPropagation(); onDie(k); } : undefined} data-testid={testid ? `${testid}-slot-${k}` : undefined}>
                {p !== undefined ? renderDie?.(p) : filled ? <Die v={filled} className={onDie ? "tapme" : ""} /> : <Die v={v} ghost />}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- 把戏板：正反两面，翻回来时真的翻 ---------- */
export function TrickTile({ id, up, treats, active, live, i = 0, onClick, testid }: { id: TrickId; up: boolean; treats: number; active?: boolean; live?: boolean; i?: number; onClick?: () => void; testid?: string }) {
  const t = trick(id);
  return (
    <button type="button" className={`sp-trick c-${t.color}${up ? "" : " down"}${active ? " active" : ""}${live ? " live" : ""}`} style={{ "--i": i } as React.CSSProperties} onClick={onClick} disabled={!onClick} data-testid={testid} data-trick={id} aria-label={t.zh + (up ? "" : "（已用过）")}>
      <span className="sp-trick-in">
        <span className="sp-trick-front">
          <img src={trickArt(id)} alt="" draggable={false} />
          <b>{t.zh}</b>
          <small>{t.short}</small>
        </span>
        <span className="sp-trick-back"><Paw /><small>{t.zh} · 用过了</small></span>
      </span>
      {treats > 0 && <span className="sp-trick-treats" key={treats}><Bone n={treats} /></span>}
    </button>
  );
}
export function TrickText({ id }: { id: TrickId }) {
  return (
    <span className="sp-trick-full">
      {trick(id).text.map((x, i) => (x === "THEN" ? <i key={i}>然后</i> : <span key={i}>{x}</span>))}
    </span>
  );
}

/* ---------- 院子：草皮下面的一段泥土 ---------- */
export function Meter({ total, sure }: { total: number; sure: number }) {
  return (
    <span className={"sp-meter" + (total > BUST_OVER ? " over" : total >= 6 ? " warn" : "")}>
      <span className="sp-meter-cells" aria-hidden="true">{Array.from({ length: 7 }, (_, k) => <i key={k} className={k < sure ? "on" : k < total ? "soon" : ""} />)}</span>
      <b><RollingNumber value={total} /><small>/7</small></b>
    </span>
  );
}
export function Yard({ yard, pend = [], can, picked, onTap, onDie, renderDie, testid }: { yard: number[]; pend?: { i: number; v: number }[]; can?: boolean; picked?: number; onTap?: () => void; onDie?: (i: number) => void; renderDie?: (index: number) => React.ReactNode; testid?: string }) {
  const sure = yard.reduce((a, b) => a + b, 0), total = sure + pend.reduce((a, b) => a + b.v, 0);
  return (
    <div className={"sp-yard" + (can ? " can" : "") + (total > BUST_OVER ? " danger" : "")} data-drop="yard" data-testid={testid} onClick={can ? onTap : undefined}>
      <div className="sp-yard-sign"><span>院子</span><Meter total={total} sure={sure} /></div>
      <div className="sp-yard-dirt">
        {yard.map((v, i) => <span key={"y" + i} className={"sp-hole" + (picked === i ? " picked" : "")} onClick={onDie ? () => onDie(i) : undefined} data-testid={testid && onDie ? `sp-src-yard-${i}` : undefined}><Die v={v} className={onDie ? "tapme" : ""} /></span>)}
        {pend.map((p) => <span key={"p" + p.i} className="sp-hole pend">{renderDie?.(p.i)}</span>)}
        {!yard.length && !pend.length && <span className="sp-yard-empty">{can ? "点这里埋下" : "放不下的骰子埋这里，超过 7 点就爆"}</span>}
      </div>
    </div>
  );
}
