import { CATS, CAT_NAME, DISH_PRICES, type Card } from "../../../../packages/la-cuenta/src/index.ts";
import { CardFace } from "./cards.tsx";
import { Sheet } from "./Sheet.tsx";

export const EFFECT: Record<Exclude<Card["k"], "dish">, string> = {
  wine: "随时能上，越喝越贵：1 到 5 瓶合计 30、60、120、180、240",
  burnt: "选一类菜停售，这顿不能再点，账单还打折",
  upgrade: "和菜或「烧焦了」一起出，数字翻倍",
  reverse: "这顿的出牌方向反过来",
  wc: "躲到下次轮到你，谁也不能找你付钱",
  coffee: "三类菜都上过才能喝，之后只能出咖啡或上厕所",
  cake: "账单加 40，这顿可以不出牌，也不用付钱",
  half: "你自己买单时用，找一个人各付一半",
  split: "你自己买单时用，在座的人平摊",
  tip: "别人买单时用，账单加上最便宜那道菜的价",
};
const SPECIAL: [Exclude<Card["k"], "dish">, number][] = [["wine", 10], ["burnt", 8], ["upgrade", 4], ["reverse", 4], ["wc", 5], ["coffee", 10], ["cake", 1], ["half", 3], ["split", 1], ["tip", 6]];

/** ownTurn：这桌选了哪种买单时机；还没进桌时不传，两种都写 */
export function RulesSheet({ onClose, ownTurn }: { onClose: () => void; ownTurn?: boolean }) {
  return (
    <Sheet title="怎么玩" onClose={onClose} className="lc-rules">
      <ol className="lc-steps">
        <li><div className="lc-demo"><CardFace card={{ k: "dish", c: 1, p: 30 }} /><b>→</b><CardFace card={{ k: "dish", c: 1, p: 50 }} /></div>
          <p><b>轮流出一张牌点菜</b>同一类菜只能越点越贵，价格一样也行。三类菜各算各的，红酒随时能上。出完不补牌。</p></li>
        <li><div className="lc-demo"><span className="lc-demo-bill">€240</span></div>
          <p><b>接不上的人买单</b>轮到你，手里却一张都出不了，这桌的钱全归你付。</p></li>
        <li><div className="lc-demo"><CardFace card={{ k: "dish", c: 0, p: 10 }} /><span className="lc-demo-plus">手牌 +1</span></div>
          <p><b>{ownTurn ? "也可以主动买单" : "也可以抢着买单"}</b>桌上的牌数够玩家人数后，{ownTurn ? "轮到你时可以不出牌，直接买单" : "谁都能随时喊买单"}{ownTurn === undefined ? "（房主也可以设成只能在自己回合买）" : ""}。趁便宜付掉，可以换掉不想要的牌，手牌上限还多 1 张，最多 10 张。</p></li>
        <li><div className="lc-demo"><CardFace card={{ k: "tip" }} /><CardFace card={{ k: "half" }} /></div>
          <p><b>喊完还没完</b>别人可以给你加小费，你也能拿出分账牌拉人一起付。付完由你先点下一顿。</p></li>
        <li><div className="lc-demo"><span className="lc-demo-bill zero">€0</span></div>
          <p><b>有人钱花光就结束</b>剩钱最多的人赢。</p></li>
      </ol>
      <h3>特殊牌</h3>
      <ul className="lc-kinds">
        {SPECIAL.map(([k, n]) => <li key={k}><CardFace card={k === "burnt" ? { k, p: -40 } : { k }} /><p><b>{n} 张</b>{EFFECT[k]}</p></li>)}
      </ul>
      <h3>48 张菜，每种 2 张</h3>
      <div className="lc-menu">
        {CATS.map((c) => <div key={c}><b>{CAT_NAME[c]}</b><div>{DISH_PRICES.map((p) => <CardFace key={p} card={{ k: "dish", c, p }} />)}</div></div>)}
      </div>
      <h3>容易弄错的地方</h3>
      <ul className="lc-notes">
        <li>牌数没够人数就被迫买单，手牌要全部扔掉重抽，也没有多 1 张的奖励。</li>
        <li>「升级」按翻倍后的价算：桌上要 50，30 的菜配一张升级算 60，就能出。下一张要不低于翻倍后的价。</li>
        <li>「烧焦了」不算上过菜，喝咖啡还是要三类菜各有一道。</li>
        <li>在厕所里不能买单、不能加小费，也不会被拉去分账。</li>
        <li>过生日的人轮到时想出就出，也可以跳过；不能买单，也不会被拉去分账，但能加小费。</li>
        <li>平摊除不尽时每人向上取整到 1 块。</li>
        <li>亮出分账牌后，别人还能再加一次小费。一顿只能用一张分账牌。</li>
        <li>剩钱一样多就并列获胜。</li>
        <li>账单是负数时不用付，也不会倒找钱。</li>
      </ul>
    </Sheet>
  );
}

const GUIDE = [
  { title: "点菜只能越点越贵", text: "点一张牌先看清楚，再按「上菜」。每摞顶上写着最低要多少钱。", cards: [{ k: "dish", c: 0, p: 20 }, { k: "dish", c: 0, p: 40 }] },
  { title: "出不了牌，这顿你请", text: "最大的那个数字就是这桌的钱。轮到你却一张都出不了，就得全付。", cards: [{ k: "burnt", p: -30 }, { k: "wine" }] },
  { title: "便宜的时候抢着买", text: "桌上的牌够人数后，左下角「我买单」会亮。早点付小钱，能换手牌，还多 1 张手牌。", cards: [{ k: "half" }, { k: "tip" }] },
] as const;
export function Guide({ step, onNext, onSkip, ownTurn }: { step: number; ownTurn?: boolean; onNext: () => void; onSkip: () => void }) {
  const g = step === 2 && ownTurn ? { ...GUIDE[2], title: "便宜的时候主动买", text: "桌上的牌够人数后，轮到你时左下角「我买单」会亮。早点付小钱，能换手牌，还多 1 张手牌。" } : GUIDE[step];
  return (
    <Sheet title="第一次来？" onClose={onSkip} className="lc-guide">
      <div className="lc-demo big" key={step}>{g.cards.map((c, i) => <CardFace key={i} card={c as Card} />)}</div>
      <h3>{g.title}</h3><p>{g.text}</p>
      <button type="button" className="lc-btn gold" data-testid="lc-guide-next" onClick={onNext}>{step < GUIDE.length - 1 ? `下一条（${step + 1}/${GUIDE.length}）` : "开吃"}</button>
    </Sheet>
  );
}
export const GUIDE_STEPS = GUIDE.length;
