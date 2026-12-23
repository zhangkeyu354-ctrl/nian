import React, { useEffect, useState } from "react";
import type { View } from "../../../../packages/xiabaiwang/src/engine.ts";
import { XB_RULES, topicPoints } from "../../../../packages/xiabaiwang/src/rules.ts";
import { Icon } from "./Art.tsx";
export const ROLES: Record<string, string> = XB_RULES.roles;
const JOBS: Record<string, string> = {
  guesser: "听每个人讲一遍，追问，再指出谁是真正的老实人。",
  truth: "只有你知道真解释。照实说，但要说得让人相信。",
  bluffer: `你不知道答案。现场编一个，让${XB_RULES.roles.guesser}相信你。`,
};
const THEMES: Record<string, string> = { 冷门汉字或词语: "词语", 奇怪的动植物: "自然", 世界各地的怪习俗: "习俗", 历史冷知识: "历史", 奇葩发明或专利: "科技", 方言和俗语: "方言", 体育或游戏规则的冷知识: "体育游戏", 身体与心理学小现象: "身心", 职业黑话: "职业", 自然现象与地貌: "自然", 食物的由来: "饮食" };
/** 词卡：正面是今晚的词，翻过来是只给自己看的身份和（老实人的）真解释。所有人都能翻，看不出谁在看答案。 */
export function WordCard({ view, role, eyes, left, onFlip, children }: { view: View; role: string; eyes: boolean; left: number; onFlip: () => void; children?: React.ReactNode }) {
  const [back, setBack] = useState(false);
  useEffect(() => setBack(false), [view.round, view.question, eyes]);
  const flip = () => { setBack(!back); onFlip(); };
  return (
    <article className={"xb-word " + (back ? "is-back" : "") + (eyes ? " is-eyes" : "")} data-long={view.question.length > 6}>
      <div className="xb-word-inner">
        <div className="xb-word-front" aria-hidden={back} inert={back}>
          <p className="xb-word-meta"><span data-testid="xb-topic-category">{THEMES[view.theme ?? ""] ?? view.theme ?? "冷知识"}</span><span>{XB_RULES.difficultyNames[view.difficulty as 1 | 2 | 3]} · {topicPoints(view.difficulty)} 分</span></p>
          <h1>{view.question}</h1>
          <div className="xb-word-foot">
            {eyes
              ? <button type="button" className="xb-btn is-hot" data-testid="xb-eyes-open" onClick={flip}><Icon name="eye" />翻过来看身份</button>
              : <button type="button" className="xb-btn is-paper" data-testid="xb-role" onClick={flip}><Icon name="swap" />{role === "truth" ? "再看答案" : "看我的身份"}</button>}
            {children}
          </div>
        </div>
        <div className={"xb-word-back " + role} aria-hidden={!back} inert={!back} data-testid="xb-private-reading">
          {back && <>
            <p className="xb-word-meta"><span>只有你看得到</span></p>
            <h2>{ROLES[role]}</h2>
            <p>{JOBS[role]}</p>
            {role === "truth" && <p className="xb-secret">{view.answer}</p>}
            <div className="xb-word-foot"><button type="button" className="xb-btn is-paper" data-testid="xb-flip-back" onClick={flip}><Icon name="swap" />翻回去</button></div>
          </>}
        </div>
      </div>
      {eyes && <span className="xb-count" data-testid="xb-eyes-count" style={{ "--p": left / 9 } as React.CSSProperties}><b>{Math.ceil(left)}</b></span>}
    </article>
  );
}
