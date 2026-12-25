import { useState, type ReactNode } from "react";
import { parse } from "../../../../packages/petiquette/src/engine.ts";
import { Card } from "./Card.tsx";
import { Sheet } from "./parts.tsx";

const LINE = ["cat-yellow-2", "cat-blue-3", "bird-red-3", null, "bird-blue-4", "dog-yellow-4"], id = (s: string | null) => s === null ? null : parse(s);
const Step = ({ n, name, children }: { n: number; name: string; children: ReactNode }) => <section className="pq-step"><h3><i>{n}</i>{name}</h3>{children}</section>;
export function Rules({ close, coop }: { close: () => void; coop?: boolean }) {
  const [tab, setTab] = useState(coop ? 1 : 0), [put, setPut] = useState<string | null>(null);
  return <Sheet title="怎么玩" close={close}><div className="pq-seg" role="tablist">{["各选各的", "一起猜"].map((t, i) => <button type="button" role="tab" key={t} aria-selected={tab === i} aria-pressed={tab === i} onClick={() => setTab(i)}><b>{t}</b><small>{i ? "2–6 人合作" : "3–6 人比分"}</small></button>)}</div>
    <div className="pq-rules"><Step n={1} name="墙上挂出一排"><p>五张肖像加一个问号，位置随机。每张都有三样东西：动物、帽子、数字。</p><div className="pq-long" data-mini="">{LINE.map((c, i) => <span key={i} data-put={c === null && put !== null || undefined}><Card card={id(c ?? put)} small/></span>)}</div>
      <p>点一张试试，两种都说得通：</p><div className="pq-try">{[["dog-red-2", "每一样都是两两成对"], ["bird-yellow-4", "每一样都是一个、两个、三个"]].map(([c, t]) => <button type="button" key={c} aria-pressed={put === c} onClick={() => setPut(put === c ? null : c)}><Card card={id(c)} small/><span>{t}</span></button>)}</div><p>没有标准答案，挑你觉得最合适的。墙上已经有的那张不能再选。</p></Step>
      {tab === 0 ? <><Step n={2} name="各自悄悄挂一张"><p>选好动物、帽子和数字就交，别人只看得到你交了没有。大家都交了才一起亮牌，亮之前还能拿下来改。</p></Step><Step n={3} name="和别人一模一样就得分"><p>三样全都相同才算对上。只要有另外一个人和你一样，你们就都得分。三个人一样，也还是各得这么多。</p><table><tbody><tr><th>第几轮</th>{[1, 2, 3, 4, 5].map(n => <td key={n}>{n}</td>)}</tr><tr><th>得分</th>{[1, 1, 1, 2, 2].map((n, i) => <td key={i}>{n}</td>)}</tr></tbody></table></Step><Step n={4} name="五轮以后分最高的赢"><p>一样高就一起赢。亮牌以后可以说说为什么这么挂，说得再好也不加分。</p></Step></>
        : <><Step n={2} name="一个人主答"><p>主答的人先悄悄选一张。选完以后不能说话提示，也不能使眼色。</p></Step><Step n={3} name="其他人商量，只交一张"><p>大家可以各自挂出建议，点别人的建议就能照着选。最后由拿到「交牌」的人交一张，他也能把这件事交给别人。</p></Step><Step n={4} name="三样全对才算成功"><p>错了也接着玩下一轮，换下一个人主答。看看这桌人能对上几轮，全部对上最好。</p></Step></>}
      <p className="pq-tip">原作 Petiquette，Oink Games 出版，Thomas Sellner 设计。肖像取自三本 19 世纪的动物书：《British Dogs》《Our Cats》《A History of British Birds》，帽子和画廊是本站做的。</p></div></Sheet>;
}
