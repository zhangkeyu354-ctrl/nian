import type { CSSProperties, ReactNode } from "react";
import { home, type View } from "../../../../packages/wandering-towers/src/engine.ts";
import { alone, RATING } from "../../../../packages/wandering-towers/src/data.ts";
import { TINT } from "./scene.ts";
import { A } from "./cards.tsx";

/** 结算：名次、进城几个、装满几瓶。背后烟花还在放，所以只占下面一块 */
export function Over({ view: v, me, names, tintOf, again }: { view: View; me: number; names: string[]; tintOf: (i: number) => number; again?: ReactNode }) {
  const r = v.result!, solo = alone(v.mode), won = r.win.length > 0, all = (i: number) => v.board.own.filter(o => o === i).length, filled = (i: number) => { const p = v.pots[i]; return p.full + p.spent + p.hagFull; }, size = (i: number) => filled(i) + v.pots[i].empty + v.pots[i].hagEmpty, title = (i: number) => i === me ? "你" : names[i];
  const head = solo ? won ? "全员到家" : "差一点就到家了" : !won ? "谁也没能完成" : r.win.includes(me) ? v.mode === "team" ? "你们赢了" : r.win.length > 1 ? "你并列第一" : "你赢了" : `${r.win.map(title).join("和")}赢了`, why = { goal: "", stuck: "谁都动不了了，按进度算", cards: "牌用完了", cap: "打满了 60 轮，按进度算" }[r.why], list = solo ? [0] : r.rank;
  return <div className="wft-over" role="dialog" aria-label="结算" data-testid="wft-over"><h2>{head}</h2>{solo && won ? <p>用了 {r.used} 张牌，{RATING.find(x => (r.used ?? 99) <= x[0])?.[1] ?? "塔底常客"}</p> : why && <p>{why}</p>}
    <ol>{list.map((i, k) => <li key={i} data-win={r.win.includes(i) || undefined} style={{ "--c": TINT[tintOf(i)], "--i": k } as CSSProperties}><img src={`${A}i-w${tintOf(i)}.webp`} alt=""/><b>{solo ? names.length > 1 ? "大家一起" : "你" : title(i)}</b><span>进城 <em>{home(v.board, i)}</em>/{all(i)}</span><span>药水 <em>{filled(i)}</em>/{size(i)}</span></li>)}</ol><footer>{again}</footer></div>;
}
