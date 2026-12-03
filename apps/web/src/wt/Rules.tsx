import React, { useState } from "react";
import { CARDS, CHARACTERS, PLAYER_CONFIGS } from "../../../../packages/witch-town/src/data.ts";

/** 女巫镇规则说明（开局前、房间里、游戏中都能打开；反馈：开局前看不到规则） */
const COLOR: Record<string, string> = { red: "红牌 · 指控", green: "绿牌 · 行动", blue: "蓝牌 · 放在面前持续生效", black: "黑牌 · 抽到立即结算" };
const TABS = [["basic", "怎么玩"], ["cards", "卡牌"], ["people", "人物"]] as const;

export function WtRulesButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={`wt-rules-btn ${className}`} data-testid="wt-rules" onClick={() => setOpen(true)}>📖 规则说明</button>
    {open && <WtRules onClose={() => setOpen(false)}/>}
  </>;
}

export function WtRules({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("basic");
  const colors = ["red", "green", "blue", "black"];
  return <div className="wt-modal-backdrop" onClick={onClose}>
    <section className="wt-modal wt-rules" role="dialog" aria-modal="true" aria-label="女巫镇规则" onClick={e => e.stopPropagation()}>
      <button className="wt-rules-x" aria-label="关闭" onClick={onClose}>×</button>
      <span className="wt-kicker">规则依据《Salem 1692》官方规则书</span>
      <h2>女巫镇 · 规则说明</h2>
      <div className="wt-rules-tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="wt-rules-body">
        {tab === "basic" && <>
          <h3>两个阵营</h3>
          <p><b>镇民</b>：找出并揭开<b>所有女巫牌</b>，小镇就赢。</p>
          <p><b>女巫</b>：让镇民一个个死去，场上只剩女巫阵营时女巫赢。</p>
          <h3>开局</h3>
          <p>每人随机得到一个<b>人物</b>（有特殊能力，公开）和几张面朝下的<b>审判牌</b>（身份，只有自己能看）。审判牌里有<b>女巫</b>、<b>警长</b>和<b>不是女巫</b>。只要你手上曾经有过女巫牌，你就属于女巫阵营。</p>
          <table className="wt-rules-table"><thead><tr><th>人数</th><th>每人审判牌</th><th>女巫牌</th></tr></thead><tbody>
            {PLAYER_CONFIGS.map((c: any) => <tr key={c.players}><td>{c.players}</td><td>{c.tryalsPerPlayer}</td><td>{c.witch}</td></tr>)}
          </tbody></table>
          <h3>第一个夜晚（黎明）</h3>
          <p>大家闭眼，女巫睁眼，悄悄选一个人把<b>黑猫</b>放到他面前。之后轮流行动。</p>
          <h3>你的回合（二选一）</h3>
          <p>① <b>抽 2 张牌</b>；或 ② <b>打出任意张手牌</b>。</p>
          <p>红牌打在某人面前，给他加<b>指控点</b>。一个人面前的指控点达到 <b>7 点</b>（部分人物、蓝牌会改变），立刻<b>审判</b>：他必须翻开一张自己的审判牌。</p>
          <ul>
            <li>翻出<b>女巫</b>：他死亡出局（女巫牌公开）。</li>
            <li>翻出<b>不是女巫</b>或<b>警长</b>：只是公开，清掉他面前的红牌。</li>
            <li>审判牌全部翻开的人死亡出局。</li>
          </ul>
          <h3>黑牌：夜晚和阴谋</h3>
          <p><b>夜晚</b>：女巫选一人袭击；警长选一人保护（不能保护自己）；其他人可以<b>自白</b>——主动翻开自己一张审判牌，来躲过今晚的袭击。</p>
          <p><b>阴谋</b>：黑猫面前的人先翻开一张审判牌，然后每人同时从左边的人那里随机拿一张审判牌——身份会在大家手里流动，女巫可能变多。</p>
          <h3>小技巧</h3>
          <p>说话就是武器：讨论、怀疑、结盟都可以，但不能直接给别人看你的审判牌。</p>
        </>}
        {tab === "cards" && colors.map(col => <React.Fragment key={col}>
          <h3>{COLOR[col]}</h3>
          {CARDS.filter((c: any) => c.color === col).map((c: any) => <p key={c.id ?? c.nameZh}><b>{c.nameZh}</b>　{c.effectZh}</p>)}
        </React.Fragment>)}
        {tab === "people" && <>
          <p className="wt-rules-note">开局每人随机分到一个人物，能力对所有人公开。</p>
          {CHARACTERS.map((c: any) => <p key={c.id ?? c.nameZh}><b>{c.nameZh}</b>　{c.abilityZh}</p>)}
        </>}
      </div>
    </section>
  </div>;
}
