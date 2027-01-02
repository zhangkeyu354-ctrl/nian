import { useState } from "react";
import { PACKS, SPELL_IDS, spell } from "../../../../packages/wandering-towers/src/data.ts";
import { Sheet } from "./bits.tsx";
import { A, SpellCard } from "./cards.tsx";

const TABS = ["怎么玩", "法术", "扩展", "选项"] as const;
const Pic = ({ src, children }: { src: string; children: string }) => <figure><img src={A + src} alt=""/><figcaption>{children}</figcaption></figure>;
export function Rules({ close }: { close: () => void }) {
  const [tab, set] = useState(0);
  return <Sheet title="规则" close={close}><div className="wft-seg" role="group" aria-label="规则分类">{TABS.map((t, i) => <button type="button" key={t} aria-pressed={tab === i} onClick={() => set(i)}><b>{t}</b></button>)}</div>
    {tab === 0 && <div className="wft-rules"><p>塔会走路，还会一座叠一座。把自己的巫师全部送进乌鸦堡，再把自己的药水瓶全部装满，两件都做到就触发最后一轮。</p>
      <div className="wft-pics"><Pic src="i-stack.webp">塔能叠塔</Pic><Pic src="i-keep.webp">乌鸦堡</Pic><Pic src="p0.webp">装满的药水</Pic></div>
      <h3>轮到你时</h3><p>一张一张地出 2 张牌，每张牌走完再出下一张。牌上写着塔或巫师走几步，只能顺时针走，步数要正好。</p><ul><li>紫色那半是巫师，只能走自己看得见的。</li><li>蓝色那半是塔，哪座都能走。点一层塔，这一层和上面的全部一起走，站在上面的人也跟着。</li><li>画着骰子的牌要先掷。画几颗骰子就最多掷几次，只算最后一次。</li></ul>
      <h3>进城</h3><p>巫师的步数正好落在乌鸦堡上，才能进城。多了就走过去。进城以后这回合马上结束，城堡往前挪到下一处有乌鸦盾、没站人的地方。</p>
      <h3>装药水</h3><p>塔落下来盖住了巫师，不管是谁的，自己都能装满 1 瓶，一次最多 1 瓶。被盖住的巫师看不见也不能动，要等上面的塔走开，所以要记得压在哪。</p>
      <h3>施法</h3><p>每回合能用满的药水施 1 次法术，出牌前后都行。用掉的药水仍然算装满过。</p>
      <h3>别的</h3><ul><li>一格最上面最多站 6 个巫师。塔不能停在城堡上，能跨过去。</li><li>不想出牌，可以整手换掉：换 3 张新牌，再推一座塔 1 步。</li><li>回合结束手牌补到 3 张。</li></ul>
      <h3>谁赢</h3><p>有人两件都做到以后，打完这一轮。都做到的人里，剩下的满药水最多的赢，一样多就并列。</p></div>}
    {tab === 1 && <div className="wft-rules"><p>开局摆出来的法术大家都能用。右上角是要用掉几瓶药水。</p>{PACKS.map(([p, t]) => <section key={p}><h3>{t}</h3><div className="wft-grid">{SPELL_IDS.filter(id => spell(id).pack === p).map(id => <SpellCard key={id} id={id} tint={0} big/>)}</div></section>)}</div>}
    {tab === 2 && <div className="wft-rules"><div className="wft-pics"><Pic src="i-spring.webp">喷泉</Pic><Pic src="i-hag.webp">女巫</Pic><Pic src="i-raven.webp">渡鸦</Pic><Pic src="i-t9.webp">魔法塔</Pic></div><h3>喷泉</h3><p>自己的巫师停在露天的喷泉上，装满 1 瓶，用掉的瓶子也能重新装满。</p><h3>蛛网</h3><p>谁正好落在蛛网上，就照刚才走过的步数再往前走一次；只是路过没事。再走一次会停到塔不能停的地方，这步就不能走。黑色的网改成往回退 1 格。</p><h3>女巫</h3><p>打出带女巫页的牌，先让她走 1 步。她碰到谁，谁就倒掉 1 瓶满药水；瓶子已经全部用光的人，会多拿到 1 个空瓶要装；手里只剩空瓶的人没事。每人每回合最多倒 1 次。她被压住时要先猜在哪一层，猜错回合结束。</p><h3>渡鸦</h3><p>掷了骰子，渡鸦也飞同样的步数。它和巫师碰到一起，每种颜色各得 1 根羽毛，最多 3 根。羽毛每回合能用一次：1 根多出 1 张牌，2 根免费施法，3 根让一个巫师走 1 到 6 步。另外随时能用 1 根挡住女巫。</p><h3>魔法塔</h3><p>自己的巫师走上魔法塔，免费施 1 个法术。</p></div>}
    {tab === 3 && <div className="wft-rules"><p>各版说明书有几处写法不同，也有几处没写清，能选的都做成了开房时的选项。</p><h3>大师玩法</h3><p>别人出牌之前和之后，你也能用药水插手。大家同时决定，离出牌的人近的先放。</p><h3>组队</h3><p>4 个人或 6 个人时两人一队，和搭档对着坐。每回合能和搭档换 1 张牌。自己的巫师全进城以后能走搭档的，两个人都做到才算完成。</p><h3>单人和合作</h3><p>整副牌用完之前，把所有巫师送进城、把药水装满。每回合出 1 张牌。带药水时会从基础法术里抽 3 个，走过以后才能施法。</p>
      <h3>说明书没写，本站定的</h3><ul><li>组队时两个人的满瓶可以合着用。</li><li>猜错女巫或解救法术猜错，那一层底下是谁会给大家看一眼。</li><li>用法术挪过去的女巫、被请出城的巫师，不触发那一格的效果。</li><li>别人插手送人进城，不会结束你的回合。</li><li>塔人同走时先走的进了城，另一样默认也走完。</li><li>打满 60 轮还没分出胜负，就按进度算。</li><li>扩展模块只在竞争和组队里用，单人和合作只用基础法术。</li></ul></div>}
  </Sheet>;
}
