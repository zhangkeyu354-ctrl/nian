import { type CSSProperties } from "react";
import { hagUp, hasShield, on, type Board } from "../../../../packages/wandering-towers/src/board.ts";
import { MAGIC } from "../../../../packages/wandering-towers/src/data.ts";
import { A } from "./cards.tsx";
import { spotKey, TINT, type Spot } from "./scene.ts";

interface Props {
  board: Board; names: string[]; tintOf: (seat: number) => number;
  spots: [Spot, () => void][]; picked: Spot | null; landing: number | null;
}

/** 不依赖 GPU、模型或贴图。仅展示当前座位收到的可见棋子；所有选择使用与立体桌相同的合法目标和确认步骤。 */
export function FlatBoard({ board: b, names, tintOf, spots, picked, landing }: Props) {
  const targets = new Map(spots.map(([spot, choose]) => [spotKey(spot), choose]));
  const part = (spot: Spot, label: string, short: string, color?: string, art?: string) => {
    const key = spotKey(spot), act = targets.get(key);
    const style = color ? { "--token": color } as CSSProperties : undefined;
    const content = <>{art && <img src={`${A}i-${art}.webp`} alt="" loading="lazy" onError={e => { e.currentTarget.hidden = true; }}/>}<span>{short}</span></>;
    return act ? <button key={key} type="button" className="wft-piece" style={style} data-kind={spot.k}
      data-target={key} aria-label={label} aria-pressed={!!picked && spotKey(picked) === key} onClick={act}>{content}</button>
      : <span key={key} className="wft-piece" data-kind={spot.k} style={style} aria-label={label} title={label}>{content}</span>;
  };
  return <section className="wft-flat" aria-label="平面棋盘">
    <div className="wft-flat-title"><b>✧ 平面棋盘</b><small>{targets.size ? "点亮起的棋子或格子" : "按编号顺行 · 向下滑动查看全盘"}</small></div>
    <ol>{b.towers.map((layers, s) => {
      const where = `第 ${s + 1} 格`, wizards = on(b, s);
      const features = [s === b.keep && (b.shut ? "乌鸦堡·关门" : "乌鸦堡"), hasShield(b, s) && "盾徽", b.springs.includes(s) && "喷泉",
        b.webs.includes(s) && (b.black.includes(s) ? "黑蛛网" : "蛛网"), hagUp(b) === s && "女巫", b.raven === s && "渡鸦"].filter(Boolean).join(" · ");
      return <li key={s} data-destination={s === landing || undefined} aria-label={where}>
        <div className="wft-flat-cell">{part({ k: "s", s }, where, String(s + 1).padStart(2, "0"), undefined, s === b.keep ? "keep" : undefined)}<small>{features || "草地"}</small></div>
        <div className="wft-flat-stack">{layers.map((id, c) => part({ k: "t", s, c }, `${where}，从下数第 ${c + 1} 层${id === MAGIC ? "魔法塔" : "塔"}`, id === MAGIC ? `魔塔 ${c + 1}` : `塔 ${c + 1}`, undefined, "t" + id))}
        {wizards.map(w => { const name = names[b.own[w]] || "巫师", color = TINT[tintOf(b.own[w])];
          return part({ k: "w", w }, `${where}，${name}的巫师 ${w + 1}`, name, color, "w" + tintOf(b.own[w]));
        })}</div></li>;
    })}</ol>
  </section>;
}
