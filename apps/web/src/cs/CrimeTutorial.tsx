/** 新手教学：三页，按身份讲。 */
import { useState, type ReactNode } from "react";
import { Card, stage } from "./parts.tsx";

type Step = { title: string; text: string; art: ReactNode };
const Note = ({ t, o, k }: { t: string; o: string; k: string }) => <span className={"cs-note " + k}><small>{t}</small><b>{o}</b><img src={stage("marker")} alt="" /></span>;
const pair = (cls: { picked?: boolean; key_?: boolean }) => <><Card name="匕首" kind="means" {...cls} /><Card name="手套" kind="clue" {...cls} /></>;
const notes = <><Note t="死因" o="失血" k="death" /><Note t="死者表情" o="恐惧" k="scene" /></>;
const player: Step[] = [
  { title: "按住才看得到身份", text: "按住身份牌翻开，松手就盖回去。凶手和帮凶互相认得；目击者认得两个坏人，但分不清谁是凶手。", art: <div className="cs-role"><div className="cs-role-in"><div className="cs-role-back"><b>按住看身份</b><small>松手就盖回去</small></div></div></div> },
  { title: "读懂专家的标记", text: "鉴证专家知道真相，但不能说话，只能在每块板上放一枚标记。看看谁面前的手段和线索最对得上。", art: notes },
  { title: "点两张牌，按住指认", text: "点一个人面前的一张手段和一张线索，也可以拖到下面的格子里，再按住红色按钮。每人只有一枚徽章，指错就没了。长按牌能放大，拿不准的用红笔划掉。", art: pair({ picked: true }) },
];
const expert: Step[] = [
  { title: "天亮后你知道真相", text: "凶手夜里挑的两张牌会亮红框，只有你、凶手和帮凶看得到。", art: pair({ key_: true }) },
  { title: "每块板标一个选项", text: "点最贴近真相的选项，或者把弹壳拖上去。没放下之前可以随便改，放下就不能动了。第二、三轮要换掉一块橙色板，再标一枚。", art: notes },
  { title: "全程不能暗示", text: "不能说话、比划、使眼色。大家发言时，你点「下一位」来推进。", art: <Note t="你能用的" o="只有标记" k="location" /> },
];
export default function CrimeTutorial({ role, close }: { role: string; close: () => void }) {
  const steps = role === "forensic" ? expert : player, [i, setI] = useState(0), last = i === steps.length - 1;
  return <div className="cs-dialog-backdrop"><div className="cs-dialog cs-tutorial" role="dialog" aria-modal="true" aria-label="新手教学">
    <button type="button" className="cs-close" onClick={close} aria-label="跳过教学">×</button>
    <small className="cs-tut-kicker">新手教学 {i + 1}/{steps.length}</small><h2>{steps[i].title}</h2><div className="cs-tut-art">{steps[i].art}</div><p>{steps[i].text}</p>
    <div className="cs-tut-dots" aria-hidden="true">{steps.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
    <div className="cs-tut-go">{i > 0 && <button type="button" className="cs-btn" onClick={() => setI(i - 1)}>上一步</button>}<button type="button" className="cs-primary" onClick={() => (last ? close() : setI(i + 1))}>{last ? "开始" : "下一步"}</button></div>
  </div></div>;
}
