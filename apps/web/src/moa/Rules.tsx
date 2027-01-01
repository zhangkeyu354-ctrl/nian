import { useState } from "react";
import { ARTISTS, MATRIX, TYPE_NAME, TYPES } from "../../../../packages/modern-art/src/data.ts";
import { Art, HOW, Icon, Sheet, tint } from "./bits.tsx";
const TABS = ["怎么玩", "五种卖法", "画家", "选项"] as const;
export function Rules({ close }: { close: () => void }) {
  const [tab, set] = useState(0);
  return <Sheet title="规则" close={close}><div className="moa-seg" role="group" aria-label="规则分类">{TABS.map((t, i) => <button type="button" key={t} aria-pressed={tab === i} onClick={() => set(i)}>{t}</button>)}</div>
    {tab === 0 && <div className="moa-rules"><p>你既是画商，也是买家。每人开局有 100 万，四季以后钱最多的人赢。</p>
      <h3>轮到你时</h3><p>从手里拿一幅画出来卖，卖法看画上的标记。别人买走，钱归你。你自己买下，钱付给银行。没轮到你也能一直出价。</p>
      <h3>什么时候收场</h3><p>同一位画家挂出第五幅，这一季马上收场。第五幅不卖，但是算张数。</p>
      <h3>画值多少钱</h3><p>收场时数每位画家挂了几幅。最多的每幅加 30 万，第二加 20 万，第三加 10 万。一样多时，全副牌里更少的那位排前面。</p><p>加的钱会一季一季攒着。画家这一季进了前三，每幅画就值攒下的全部，没进前三就一分不值。大家把这季买的画全部卖给银行，再开下一季。</p>
      <div className="moa-demo"><p><b>举个例子</b>宋弦第一季第一，每幅 30 万。第二季没进前三，宋弦的画不值钱。第三季又拿了第二，每幅就是 30 加 20，值 50 万。</p></div>
      <h3>发牌</h3><p>3 人局每季发 10、6、6、0 张，4 人局 9、4、4、0 张，5 人局 8、3、3、0 张。第四季不发，所以要留几张好画。没卖掉的手牌会留到下一季。</p></div>}
    {tab === 1 && <div className="moa-rules"><ul className="moa-how">{(["open", "once", "sealed", "fixed", "double"] as const).map(t => <li key={t}><Icon t={t}/><p><b>{TYPE_NAME[t]}</b>{HOW[t]}。{{ open: "卖家自己也能出价。", once: "价钱要比前面的高。", sealed: "一样高时卖家优先，再从卖家左边数起。都写 0 就归卖家。", fixed: "都不要的话，卖家要照这个价自己买下。", double: "第二幅不能也是双拍。自己没有就问左边的人，谁配上谁就成了卖家，卖法看第二幅。没人配，先拿画的人白拿这一幅。" }[t]}</p></li>)}</ul><p>公开、一轮、暗标都没人出价时，卖家不花钱拿走这幅画。</p></div>}
    {tab === 2 && <div className="moa-rules"><p>一共 70 幅，每幅都不一样。名单从少到多排，张数一样时上面的优先。</p><div className="moa-scroll"><table><thead><tr><th>画家</th><th>共</th>{TYPES.map(t => <th key={t}>{TYPE_NAME[t]}</th>)}</tr></thead><tbody>{ARTISTS.map((x, a) => <tr key={x.id} style={tint(a)}><th><i/>{x.name}</th><td>{x.size}</td>{MATRIX[a].map((n, i) => <td key={i}>{n}</td>)}</tr>)}</tbody></table></div><div className="moa-row">{[2, 13, 25, 41, 64].map((id, a) => <div key={id}><Art id={id}/><span>{ARTISTS[a].name}</span></div>)}</div></div>}
    {tab === 3 && <div className="moa-rules"><p>各版说明书有几处写法不同，也有几处没写清，都做成了开房时的选项。</p><h3>各版写法不同</h3><ul className="moa-dots"><li>两个人合起来卖双拍，钱全归后配画的人，或者两人平分。</li><li>所有人手牌打光的最后一张，不拍直接收场，或者照常拍。</li><li>三人局可以加一份没人的牌，由卖家或者买到的人决定翻不翻。</li></ul><h3>说明书没写，本站定的</h3><ul className="moa-dots"><li>只剩 0 万又轮到定价时，可以标 0 万，也可以让画直接归自己。</li><li>没人出价白拿、双拍没配上以后，能不能翻没人的牌。</li><li>双拍问谁有画可配时，大家同时悄悄交，再按座位顺序算。别人看不出你有没有。</li><li>公开拍卖有人加价后等 8 秒，没人再加就落槌。</li></ul><h3>两个人玩</h3><p>这是玩家想出来的玩法，DiceTree 版的说明书收录过。桌上多两个没人的席位，和两个人轮流，轮到时自动翻一张，只算张数。双拍只能自己配自己的，手里没有能配的就先不能卖。</p></div>}
  </Sheet>;
}
