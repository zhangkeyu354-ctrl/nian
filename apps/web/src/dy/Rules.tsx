import { useState, type ReactNode } from "react";
import { ANIMALS, CHAM, CRAB, CROC, HERMIT, LION, MONKEY, OCTO, PARROT } from "../../../../packages/collect/src/data.ts";
import { Card, Head } from "./bits.tsx";
import { Sheet } from "./parts.tsx";

const TABS = ["怎么玩", "十种动物", "玩法"] as const;
const Demo = ({ kinds, children }: { kinds: number[]; children: ReactNode }) => <div className="dy-demo"><span>{kinds.map((k, i) => <Card key={i} c={k * 8 + i % 8}/>)}</span><p>{children}</p></div>;
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState(0);
  return <Sheet title="规则" close={close}><div className="dy-seg" role="group" aria-label="规则分类">{TABS.map((t, i) => <button type="button" key={t} aria-pressed={tab === i} onClick={() => setTab(i)}>{t}</button>)}</div>
    {tab === 0 && <div className="dy-rules"><h3>三种凑法，成一种就赢这一轮</h3>
      <Demo kinds={[PARROT, PARROT, PARROT, PARROT]}><b>四连。</b>四张一样的动物挨在一起。</Demo>
      <Demo kinds={[LION, CROC, PARROT, CRAB, MONKEY, HERMIT, OCTO]}><b>狮子七种。</b>有狮子，再凑齐七种动物，不用挨着。</Demo>
      <Demo kinds={[OCTO, CRAB, CRAB, MONKEY, MONKEY, HERMIT, HERMIT]}><b>章鱼三对。</b>有章鱼，又有三对挨着的，三对各不相同。</Demo>
      <h3>轮到你时</h3><ol><li><b>翻一张。</b>两摞随便挑，翻开大家都看得见。</li><li><b>收下，或者放回去。</b>收下就放到自己那列的最左边或最右边。不要就放回任意一摞的顶上，改翻另一摞，第二张必须收下。</li><li><b>用本事。</b>收下的动物有本事就能马上用，也可以不用。螳螂除外，它必须用。</li><li><b>回合结束时看自己凑成没有。</b>别人帮你凑成的不能马上赢，要等到你自己的回合结束时还在才算。</li></ol>
      <h3>怎么赢下全场</h3><p>每轮赢家拿一枚半冠，先攒到两枚的人赢。三枚半冠都发完了还没分出胜负，再打一轮，赢的人拿整冠，直接获胜。</p>
      <h3>牌翻完了</h3><p>一摞空了，从另一摞的底下分一半过来。两摞都翻完还没人凑成，这一轮没人赢，重新来一轮。</p></div>}
    {tab === 1 && <div className="dy-rules"><p>每局八种动物，每种 8 张。孔雀和螳螂要在开局前打开。</p><ul className="dy-zoo">{ANIMALS.map((x, k) => <li key={x.id}><Head k={k}/><p><b>{x.name}</b><em>{x.when}</em><br/>{x.power}</p></li>)}</ul>
      <h3>容易弄混的</h3><ul className="dy-dots"><li>百搭只当动物用，学不来别人的本事。{ANIMALS[HERMIT].name}认百搭当螃蟹。</li><li>两只{ANIMALS[CHAM].name}到了同一列，马上都要走，不管是谁弄过去的。</li><li>鹦鹉翻出百搭，也算猜中。</li></ul></div>}
    {tab === 2 && <div className="dy-rules"><h3>各玩各的</h3><p>2 到 5 人，谁先拿够谁赢。</p><h3>两两一队</h3><p>正好 4 人，对家是队友。两个人各摆各的牌列，半冠也各攒各的，其中一个拿够就一起赢。</p><h3>扩展动物</h3><p>孔雀替掉鳄鱼，螳螂替掉变色龙，可以只换一种，也可以都换。</p></div>}
  </Sheet>;
}
