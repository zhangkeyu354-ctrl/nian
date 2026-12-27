import { CARDS, ROLES } from "../../../../packages/mascarade/src/data.ts";
import { Card } from "./Face.tsx";
import { Sheet } from "./parts.tsx";
import { RoleGrid } from "./Table.tsx";
export function Rules({ close }: { close: () => void }) {
  return <Sheet title="规则" close={close}><div className="mq-rules">
    <h3>谁赢</h3><p>先攒到 13 枚金币就赢。有人一枚都不剩时，马上结束，最有钱的赢。同时到、一样多，就一起赢。</p>
    <h3>开局</h3><p>每人 6 枚金币、一张面具。先把所有面具亮出来给大家记，再全部盖上。前四个回合只能换面具，换完谁是谁就乱了。</p>
    <h3>轮到你，三件事选一件</h3>
    <div className="mq-three"><p><b>换面具</b>拿自己的和另一个人的，在手帕底下真换，或者假装换。只有你知道换没换。桌子中间有面具时，也能和中间的换。</p><p><b>看自己的</b>偷偷看一眼自己现在是谁。</p><p><b>我是……</b>说一个角色。不用真的是，也不用知道自己是谁。没人反对，就直接用它的本事，面具不翻开。</p></div>
    <h3>有人反对</h3><div className="mq-duel"><Card role="king"/><Card role="fool"/><p>从左边的人开始，一个个问。觉得自己才是的，就说「我才是」。说过的人一起亮面具：真的那个用本事，哪怕不是他的回合；说错的各罚 1 枚，放进法院。</p></div>
    <p>先用本事，再交罚款。面具刚在上一回合亮过的人，这回合不能说「我是……」。</p>
    <h3>十七张面具</h3><RoleGrid roles={ROLES}/>
    <h3>人数和配置</h3><p>4 到 12 人。每种人数有官方的 A、B 两套，第一次玩选 A。4、5 个人用 6 张面具，多的放在桌子中间。</p>
    <p>自选时一定要有法官，至少三分之一的面具能从银行拿钱（{ROLES.filter(r => CARDS[r].star).map(r => CARDS[r].name).join("、")}）。6 个人以上可以多放一两张在桌子中间。</p>
    <h3>本站定的</h3><ul className="mq-own"><li>一个回合 45 秒，到点算和左边的人假装换。表态 15 秒，到点算让过。房主可以关掉限时。</li><li>还没问到你时，可以先选好，别人看不到。</li><li>没人反对的自称，到结束也不告诉大家是真是假，只亮最后各人的面具。</li><li>公开记录默认不写亮出来的是什么，要自己记。房主可以打开。</li><li>掉线 45 秒后电脑代打，回来马上还给你。</li></ul>
    <h3>原作</h3><p>Mascarade，Bruno Faidutti 设计，Repos Production 出版。规则照 2021 年新版英文规则书。面具、客人、声音都是本站自己做的。</p>
  </div></Sheet>;
}
