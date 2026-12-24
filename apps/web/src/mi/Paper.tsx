import { memo } from "react";
import { HEART_MAX, nextCol, ROWS, SHEETS, times, type Fruit, type Player } from "../../../../packages/miams/src/engine.ts";
import type { Bonus } from "../../../../packages/miams/src/sheets.ts";
import { Icon, Need, Ring, Slash } from "./art.tsx";
import { Num } from "./num.tsx";

export const BONUS: Record<Bonus, { icon: "star" | "red" | "reroll"; n: number; name: string }> = { s: { icon: "star", n: 1, name: "1 颗星" }, S: { icon: "star", n: 3, name: "3 颗星" }, r: { icon: "red", n: 1, name: "1 枚红骰标记" }, o: { icon: "reroll", n: 1, name: "1 枚重掷标记" } };
export interface RowPick { row: number; col: number }
interface Props {
  p: Player; who: number; label: string;
  /** 现在能串的行 */ can?: number[]; /** 选中的行，和它用到的水果 */ on?: number[]; faces?: Record<number, Fruit[]>;
  /** 正在挑哪格划叉 */ crossing?: { any: boolean; rows: number[]; pick: RowPick | null };
  tap?: (row: number, col: number | null) => void;
}
export function Meter({ p, who }: { p: Player; who: number }) {
  return <div className="mi-meter"><span className="mi-bar" data-goal="hearts" aria-label={`${p.hearts} 颗爱心，满 ${HEART_MAX} 颗结束`}><em><Icon k="heart" size={18}/><Num v={p.hearts} k={who + ":hearts"}/><small>/{HEART_MAX}</small></em><u><i style={{ transform: `scaleX(${p.hearts / HEART_MAX})` }}/></u></span>
    <span className="mi-tok" data-goal="stars" aria-label={p.stars + " 颗星"}><Icon k="star"/><Num v={p.stars} k={who + ":stars"}/></span>
    <span className="mi-tok" data-goal="red" data-zero={!p.red || undefined} aria-label={p.red + " 枚红骰标记"}><Icon k="red"/><Num v={p.red} k={who + ":red"}/></span>
    <span className="mi-tok" data-goal="reroll" data-zero={!p.reroll || undefined} aria-label={p.reroll + " 枚重掷标记"}><Icon k="reroll"/><Num v={p.reroll} k={who + ":reroll"}/></span></div>;
}
/** 一张记分纸。自己的能点，别人的只看。 */
export const Paper = memo(function Paper({ p, who, label, can = [], on = [], faces = {}, crossing, tap }: Props) {
  const sheet = SHEETS[p.sheet];
  return <section className="mi-paper" data-who={who} data-crossing={!!crossing || undefined} data-picking={on.length > 0 || undefined} aria-label={label}><Meter p={p} who={who}/>
    <div className="mi-rows">{ROWS.map((r, i) => {
      const next = nextCol(p, i), able = can.includes(i), chosen = on.includes(i), open = !!crossing?.rows.includes(i), pick = crossing?.pick?.row === i ? crossing.pick.col : null, hearts = (next === 6 ? sheet[i].repeat : sheet[i].cells[next].hearts) * times(p, next);
      return <button type="button" className="mi-row" key={i} data-row={i} data-can={able || undefined} data-on={chosen || undefined} data-open={open || undefined} disabled={!tap || !(able || chosen || open)}
        aria-label={`${r.name}，${r.text}，下一格 ${hearts} 颗心${able ? "，现在能串" : ""}`} aria-pressed={chosen} onClick={e => { const c = (e.target as Element).closest<HTMLElement>("[data-col]")?.dataset.col; tap?.(i, c === undefined ? null : Number(c)); }}>
        <Need row={i} faces={faces[i]}/>
        {sheet[i].cells.map((c, k) => { const m = p.marks[i][k], b = c.bonus && BONUS[c.bonus]; return <span className="mi-cell" key={k} data-col={k} data-m={m || undefined} data-next={(able || chosen) && k === next || open && (crossing!.any ? !m : k === next) || undefined} data-pick={pick === k || undefined}>
          <b>{c.hearts}</b>{b && <i data-b={c.bonus}><Icon k={b.icon} size={13}/>{b.n > 1 && <u>{b.n}</u>}</i>}{m === 1 && <Slash/>}{m === 2 && <Ring/>}{pick === k && <Slash/>}</span>; })}
        <span className="mi-cell last" data-col={6} data-next={(able || chosen) && next === 6 || undefined}><b>{sheet[i].repeat}</b></span>
      </button>; })}</div>
    <div className="mi-foot"><span className="mi-catch" data-goal="catch">没串成时拿{(["star", "red", "reroll"] as const).map((k, i) => <i key={k} data-off={p.caught[i] || undefined}><Icon k={k} size={15}/>{p.caught[i] && <Slash/>}</i>)}</span><span className="mi-first" data-off={p.first || undefined}>首列标满 <Icon k="star" size={14}/>3</span><span>末格能反复串</span></div>
  </section>;
});
