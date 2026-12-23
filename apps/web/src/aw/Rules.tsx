import { COPIES, ROLES } from "../../../../packages/abraca/src/who.ts";
import { Card } from "./art.tsx";
import { ROLE } from "./text.ts";

export const Rules = () => <div className="ab-rules">
  <p>每人一张身份牌，背对着自己，只有别人看得见。看看别人是谁、桌上翻过什么，推出自己是谁。先拿到 7 颗宝石的人赢。</p>
  <h3>轮到你，二选一</h3><ul><li><b>猜自己是谁</b>：翻开看。猜中就用这个身份的本事，猜错掉 1 点生命。</li><li><b>找人决斗</b>：对方可以应战，也可以不打。不打的话，他要马上猜自己是谁。</li></ul><p>翻开的牌放到桌上，再补一张新的。</p>
  <h3>决斗</h3><ul><li>两个人都翻牌，号码小的掉血，差几点掉几点。一样大就各掉 1 点。</li><li><b>清洁工克幽灵，厨师克吸血鬼</b>：大的反而马上倒下，赢的人拿 1 颗宝石。</li></ul>
  <h3>六种身份</h3><p>后面的数字是一共几张。</p><ul className="ab-spells">{ROLES.map(n => <li key={n}><Card n={n}/><span><b>{ROLE[n]!.name}，{COPIES[n]} 张</b>{ROLE[n]!.full}</span></li>)}</ul>
  <p>身份钮上的圆点就是这几张牌，你看见过的会变空。</p>
  <h3>一轮结束</h3><ul><li>只剩 1 个人站着：他拿 3 颗宝石。</li><li>最后两个人决斗，一起倒下：各拿 1 颗。</li><li>牌堆抽完：还站着的人各拿 1 颗。</li></ul><p>生命补满、牌重发，宝石留着。有人够 7 颗就马上结束，同时到就多的赢，一样多就一起赢。</p>
</div>;
