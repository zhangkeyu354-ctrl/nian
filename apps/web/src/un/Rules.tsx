import { MERCY_LIMIT, type UNRules } from "../../../../packages/uno/src/index.ts";

export function RulesModal({ rules, onClose }: { rules: UNRules; onClose: () => void }) {
  const mercy = rules.mode === "mercy";
  return (
    <div className="un-modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="un-modal-card un-rules" onClick={(e) => e.stopPropagation()}>
        <h3>{mercy ? "无情版规则" : rules.mode === "flip" ? "Flip 翻转版规则" : "经典版规则"}</h3>
        <ol>
          <li>每人 7 张。轮到你时，出一张和桌面<b>同色</b>、<b>同数字</b>或<b>同符号</b>的牌；万能牌任何时候都能出，并指定下一种颜色。</li>
          <li>{mercy || rules.drawUntil ? "不能出就一直摸，直到摸到能出的牌（可以出也可以留着）。" : "不能出就摸一张：摸到的这张能出可以马上出，否则轮到下家。"}</li>
          <li>功能牌：<b>跳过</b>下家停一轮；<b>反转</b>换方向（两人局等于跳过）；<b>+2</b>下家摸 2 张并停一轮；<b>万能+4</b>下家摸 4 张并停一轮。</li>
          {!mercy && rules.challenge && <li><b>+4 质疑</b>：万能+4 只能在手里没有当前颜色时出。被 +4 的人可以质疑：对方真违规就由对方摸 4 张；没违规质疑者摸 6 张。</li>}
          {(mercy || rules.stack) && <li><b>叠加</b>：被罚时可以用{mercy ? "相同或更大的罚牌" : "同样的罚牌"}接上，罚牌累加给下一个人，接不住的人摸全部。</li>}
          {(mercy || rules.sevenZero) && <li><b>7</b>：和任选一个人换手牌；<b>0</b>：所有人按出牌方向把手牌传给下一位。</li>}
          {rules.jumpIn && <li><b>抢出</b>：手里有和桌面完全一样的牌（同色同数字/符号），不轮到你也能抢着出，从你接着往下走。</li>}
          {mercy && <li>无情版新牌：<b>弃同色</b>把手里同色的牌全部扔掉；<b>全员跳过</b>你再出一张；<b>万能反转+4</b>先反转方向再让下家摸 4；<b>+6 / +10</b>；<b>颜色轮盘</b>下家选一种颜色，一直翻牌直到翻到这个颜色，全部收进手里。</li>}
          {rules.mode === "flip" && <li><b>双面牌</b>：每张牌都有亮面和暗面。你拿在手里看到的是自己这一面，<b>别人看得到你手牌朝外的另一面</b>（显示在每个人名字下面），摸牌堆顶上也露着另一面。</li>}
          {rules.mode === "flip" && <li><b>翻转</b>：打出后所有牌（手牌、牌堆、弃牌堆）一起翻面，之后按另一面继续。翻过来顶上是万能牌时，由出翻转的人选颜色。</li>}
          {rules.mode === "flip" && <li>亮面：<b>+1</b> 下家摸 1 张停一轮；<b>万能+2</b> 下家摸 2 张停一轮。暗面：<b>+5</b> 下家摸 5 张停一轮；<b>全员跳过</b> 你再出一张；<b>万能抽色</b> 你指定颜色，下家一直摸到这个颜色为止并停一轮。</li>}
          {mercy && <li><b>仁慈规则</b>：手牌达到 {MERCY_LIMIT} 张直接出局。只剩一个人时他赢。</li>}
          <li>剩 2 张出倒数第二张时要按 <b>UNO!</b>。没喊被别人抓到（在下家行动前），罚摸 2 张。</li>
          {rules.playOut && <li><b>全部打完才结束</b>：先出完的人记下名次退场，其余人接着打，只剩最后一个人时这一局才结束。最后一张是罚牌，下家照样要接。{rules.target > 0 && "每个出完的人都拿走那一刻其他人手里的牌分。"}</li>}
          <li>{rules.target ? (rules.mode === "flip" ? `出完的人拿走其他人手里的牌分（按当时朝上那一面：数字=面值，+1 10，+5/反转/跳过/翻转 20，全员跳过 30，万能 40，万能+2 50，万能抽色 60），先到 ${rules.target} 分赢。` : `出完的人拿走其他人手里的牌分（数字=面值，功能牌 20，万能 50${mercy ? "，每淘汰一人 250" : ""}），先到 ${rules.target} 分赢。`) : rules.playOut ? "名次按出完的先后排，第一个出完的人赢。" : "第一个出完手牌的人赢。"}</li>
        </ol>
        <button className="un-btn un-primary" onClick={onClose}>知道了</button>
      </div>
    </div>
  );
}
