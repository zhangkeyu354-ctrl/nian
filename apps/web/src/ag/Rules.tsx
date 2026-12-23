import { useState } from "react";
import { CardBook } from "./Book.tsx";
import { Sheet } from "./parts.tsx";
import { cue } from "./sfx.ts";

const HOW: [string, string[]][] = [
  ["一局怎么走", ["一共 14 轮。每轮翻开一格新行动，补上货物，然后从起始玩家起，轮流派一个人去一格行动。一格只能站一个人", "所有人派完就回家，进入下一轮。第 4、7、9、11、13、14 轮结束时收获"]],
  ["收获", ["先收庄稼：每块种着的田拿走 1 个", "再吃饭：每个大人 2 食物，这一轮刚出生的 1 食物。谷物和蔬菜能直接当 1 食物。缺 1 食物就拿 1 张乞讨牌，最后每张扣 3 分", "最后生崽：同一种牲口有 2 只以上，而且有地方住，就多 1 只"]],
  ["田地", ["新田要挨着旧田", "播种时每块田放 1 个谷物，再补 2 个；或者放 1 个蔬菜，再补 1 个"]],
  ["牧场和牲口", ["围栏每段 1 木材，牧场要全部围住，几块牧场要连在一起。每人最多 15 段", "一块牧场只住一种牲口，每格 2 只。牧场里每有 1 个畜栏，整块能住的数量翻倍", "没围起来的畜栏住 1 只，屋里能养 1 只"]],
  ["房子和人", ["新房间要挨着旧房间。翻修一次翻整座房子：木屋变砖屋，砖屋变石屋。每间 1 份材料，另外付 1 芦苇", "有空房才能添人，最多 5 口"]],
];
const SCORE: [string, string[]][] = [["", ["−1", "1", "2", "3", "4"]], ["田地", ["0–1", "2", "3", "4", "5+"]], ["牧场", ["0", "1", "2", "3", "4+"]], ["谷物", ["0", "1–3", "4–5", "6–7", "8+"]], ["蔬菜", ["0", "1", "2", "3", "4+"]], ["羊", ["0", "1–3", "4–5", "6–7", "8+"]], ["野猪", ["0", "1–2", "3–4", "5–6", "7+"]], ["牛", ["0", "1", "2–3", "4–5", "6+"]]];
const PLUS: [string, string[]][] = [
  ["沼泽农夫", ["农场上有林地和沼泽，不能盖东西，只能用特别行动清掉", "收获吃饭时还要取暖：每间房 1 燃料，砖屋总共少付 1，石屋总共少付 2。1 木材随时能换 1 燃料。每缺 1 燃料就有 1 人生病，下一轮只能去医务室", "轮到你时，可以不派人，改拿一张特别行动牌做一件事。家里至少要还有一个人没派出去。牌拿走后面朝上，别人付 2 食物还能再用一次"]],
  ["父母", ["每家一位母亲、一位父亲，各有开局的好处。父亲的三档奖励要满足条件才能拿"]],
  ["两人一队", ["4 个人时能开，对坐的两人是队友。犁田、建房、建畜栏、围栏时，都可以改在队友的农场上弄", "替队友盖房每间要 6 份材料和 3 芦苇，畜栏每个 3 木材。围栏用队友的，每 3 段多付 1 木材，不满 3 段也算", "多一格「集市」：派人去，就能和队友换东西，动到的每种货物付 1 个给公家", "两人打出的减费牌，盖房、畜栏、围栏时都算", "每一项计分只取两人里低的那个，加起来是队分"]],
  ["四季", ["春夏秋冬轮流来，当季的规则写在画面上，还多一格当季的行动"]],
];
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<"how" | "book" | "by">("how"), go = (t: typeof tab) => { cue("card"); setTab(t); };
  return <Sheet title="规则" wide close={close}><div className="ag-seg" role="tablist">{([["how", "玩法"], ["book", "全部卡牌"], ["by", "作者"]] as const).map(([k, t]) => <button type="button" role="tab" key={k} aria-selected={tab === k} aria-pressed={tab === k} onClick={() => go(k)}>{t}</button>)}</div>
    {tab === "how" && <div className="ag-rules">{HOW.map(([t, list]) => <section key={t}><h3>{t}</h3>{list.map(x => <p key={x}>{x}</p>)}</section>)}
      <h3>计分</h3><div className="ag-score"><table><tbody>{SCORE.map(([t, row], i) => <tr key={i}><th>{t || "得分"}</th>{row.map((x, j) => i ? <td key={j}>{x}</td> : <th key={j}>{x}</th>)}</tr>)}</tbody></table></div>
      <p>空着的地每格扣 1 分。围在牧场里的畜栏每个 1 分。砖屋每间 1 分，石屋每间 2 分。每口人 3 分。再加上牌上的分</p>{PLUS.map(([t, list]) => <section key={t}><h3>{t}</h3>{list.map(x => <p key={x}>{x}</p>)}</section>)}</div>}
    {tab === "book" && <CardBook/>}
    {tab === "by" && <div className="ag-rules"><h3>桌游</h3><p>设计：Uwe Rosenberg。插画：Klemens Franz。发行：Lookout Games</p><h3>规则程序</h3><p>Open Agricola，作者 titanxxh 和各位贡献者。按 Apache-2.0 许可使用，本站做了改动。<a href="https://github.com/titanxxh/open-agricola" target="_blank" rel="noreferrer">项目主页</a></p><h3>中文卡文</h3><p>来自 Open Agricola 的中文语言包，本站改写了行动格和提示</p></div>}
  </Sheet>;
}
