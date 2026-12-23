import React from "react";
import { XB_RULES, HOUSE_RULES } from "../../../../packages/xiabaiwang/src/rules.ts";
const ROLES: Record<string, string> = XB_RULES.roles;
export function Rules() {
  return (
    <>
      <h2>玩法规则</h2>
      <p>
        词条带分类提示。已认识词条可申请换词，由房主确认；身份、轮次和分数不变，重新闭眼9秒。旧词不再抽到；已使用「你在放屁！」后不能换词。
      </p>
      <p>
        每轮一位{ROLES.guesser}公开主持，一位{ROLES.truth}
        秘密看答案，其余为{ROLES.bluffer}
        。题卡只有一个冷门词。同步闭眼9秒，只有老实人看到真实解释；之后按座位轮流解释，跳过想想。老实人照实说，瞎掰人现编，想想可点头像追问，不用交文字稿。指认后逐个翻牌，被指认的人和老实人留到最后。
      </p>
      <article
        className="xb-score-reference"
        data-testid="xb-scoring-reference"
      >
        <h3>计分速查</h3>
        <p>
          每人初始 {XB_RULES.initialScore} 分。本题分值 D ={" "}
          {Object.entries(XB_RULES.difficultyPoints)
            .map(
              ([level, points]) =>
                `${XB_RULES.difficultyNames[Number(level) as 1 | 2 | 3]} ${points} 分`,
            )
            .join("／")}
          。
        </p>
        <p>
          指中老实人：{ROLES.guesser} +D、老实人
          +D。指中瞎掰人：只有被指中的瞎掰人 +D。
        </p>
        <p>
          「你在放屁！」：每轮最多 {XB_RULES.challengesPerRound}{" "}
          次。命中瞎掰人，
          {ROLES.guesser} +{XB_RULES.challengeBlufferReward}、目标 −
          {XB_RULES.challengeBlufferPenalty}；误中老实人，
          {ROLES.guesser} −{XB_RULES.challengeTruthPenalty}
          。质疑与指认分叠加。
        </p>
        <p>
          质疑在讨论阶段使用，不揭身份；被禁言者仍可被指认、仍可扔粑粑。使用后不可撤销。
        </p>
        <p>
          默认 {XB_RULES.defaultCycles} 圈，房主可选{" "}
          {XB_RULES.cycleOptions.join("／")}{" "}
          圈；按座位向左依次传给下一位{ROLES.guesser}
          。最高分获胜，同分共同获胜、共享同一级领奖台。
        </p>
        <ul>
          {HOUSE_RULES.map((rule) => (
            <li key={rule.id}>
              {rule.text}
            </li>
          ))}
        </ul>
      </article>
      <p>
        参考计时180秒，时间到仍能继续讨论，不自动结束或扣分。粑粑不限次数、2秒冷却、不能扔自己，只做娱乐。禁言依赖外部语音约定，网站不碰麦克风。
      </p>
      <p>
        题目与释义原创编写，难度为编辑分级；事实来源在揭晓后可核对。
      </p>
    </>
  );
}
