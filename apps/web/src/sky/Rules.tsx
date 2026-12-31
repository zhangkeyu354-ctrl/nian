import { useState } from "react";
import { PERK_KEYS, PERKS } from "../../../../packages/sky-team/src/engine.ts";
import { Img } from "./art.tsx";
import { Seg, Sheet } from "./parts.tsx";
import { MOD } from "./words.ts";
type Tab = "how" | "panel" | "extra";
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<Tab>("how"), P = ({ s, h, children }: { s: string; h: string; children: React.ReactNode }) => <div className="sky-item"><Img s={s}/><p><b>{h}</b>{children}</p></div>;
  return <Sheet title="怎么玩" close={close} wide><div className="sky-stack"><Seg label="规则" list={[["how", "一轮怎么飞"], ["panel", "仪表盘"], ["extra", "能力和难题"]] as [Tab, string][]} on={tab} set={setTab}/>
    {tab === "how" ? <div className="sky-rules"><p>两个人一起把客机降落到机场。一个当机长，用蓝骰子；一个当副机长，用橙骰子。一共 7 轮，每轮飞机下降一格。</p>
      <h3>每一轮</h3><P s="die-k3" h="先商量">掷骰以前可以随便商量这一轮怎么飞。</P><P s="die-b0" h="一起掷骰">每人 4 颗，只看得到自己的。从这时起，不能再说和骰子有关的话。</P><P s="die-o4" h="轮流放骰子">一次放一颗，放下立刻生效。每轮每人都必须放满轴线和引擎，空着就输。</P>
      <h3>要做到这些才算落地</h3><p>高度到底的最后一轮，飞机正好停在机场那一格。航线上没有别的飞机，起落架和襟翼全部打开，轴线放平，落地速度没超过刹车。</p>
      <h3>这样马上就输</h3><p>轴线偏到 3 格。往前飞时眼前那格还有飞机。飞过了机场。高度到底还没飞到机场。</p></div>
    : tab === "panel" ? <div className="sky-rules"><P s="die-b2" h="轴线">两人各放一颗。差几点，飞机就往点数大的那边偏几格，要一直记着往回扳。</P><P s="die-o5" h="引擎">两颗加起来就是速度。没超过蓝色标记，飞机不动；超过蓝色没超过橙色，走 1 格；超过橙色，走 2 格。最后一轮不前进，改成比刹车。</P><P s="mark-blue" h="起落架">机长放。可以不按顺序，每放下一个，蓝色标记往后挪一格。</P><P s="mark-orange" h="襟翼">副机长放。要从上往下依次放，每放下一个，橙色标记往后挪一格。</P><P s="mark-red" h="刹车">机长放。要从左往右放 2、4、6，落地速度不能超过打开的最大那个数。</P><P s="plane" h="无线电">放几点，就请走从眼前数第几格的一架飞机。1 点是眼前这一格。</P><P s="coffee" h="专注">放任意一颗，得一杯咖啡，最多存 3 杯。放骰子时，每杯能把点数加 1 或减 1，两人都能用。</P><P s="reroll" h="重掷标记">轮到自己时可以用掉一枚。两个人都能挑手里的骰子重掷一次。</P></div>
    : <div className="sky-rules"><h3>能力</h3>{PERK_KEYS.map(k => <p key={k}><b>{PERKS[k].name}</b>{PERKS[k].text}</p>)}<h3>航线上的难题</h3>{Object.values(MOD).map(([h, t]) => <p key={h}><b>{h}</b>{t}</p>)}</div>}</div></Sheet>;
}
