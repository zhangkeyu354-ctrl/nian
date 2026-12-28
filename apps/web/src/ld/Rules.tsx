import type { AmuletMode } from "../../../../packages/landmarks/src/engine.ts";
import { Item, NAMES, Sheet, type ItemId } from "./parts.tsx";
const Row = ({ id, text }: { id: ItemId; text: string }) => <li><Item id={id} size={44}/><span><b>{NAMES[id as "water"]}</b>{text}</span></li>;
export function Rules({ close, versus, amuletMode }: { close: () => void; versus?: boolean; amuletMode?: AmuletMode }) {
  return <Sheet title="怎么玩" close={close}>
    <p>一个人当向导，只有他看得到整座岛。其他人是探险者，只看得到几个词。</p>
    <ol className="ld-steps"><li>向导想一个词，让它和目标格旁边的旧词有关。</li><li>探险者商量这个词该挨着谁，放在任意一个旧词旁边的空格上。</li><li>翻开那一格，有什么就结算什么。这个词留在岛上，下一轮也能接着用。</li></ol>
    <p>比如岛上有「雨伞」「钢琴」「沙滩」，向导想让大家去只挨着雨伞的那格，可以说「淋湿」。</p>
    <h3>{versus ? "合作玩法" : "岛上有什么"}</h3><p>每给一个词用掉 1 格水。至少找到 1 份宝藏，再走到出口，就算赢，宝藏越多越好。</p>
    <ul className="ld-things"><Row id="treasure" text="入门有 3 份，标准有 4 份"/><Row id="water" text="把水补满到现在的上限"/><Row id="trap" text="再丢 1 格水，上限也少 1 格"/><Row id="curse" text="要有护身符才能离岛。碰上第二个马上输"/><Row id="amulet" text="解掉一个诅咒，先拿后拿都行，全岛只有一枚"/><Row id="exit" text="走到就结束。手里没有宝藏，或者还带着诅咒，都算输"/></ul>
    <h3>双队对抗</h3><p>两队轮流，两位向导看同一张地图。先拿到 4 份宝藏的赢，但那一刻不能带着诅咒。</p>
    <ul className="ld-things"><Row id="green" text="永远归绿队，蓝队翻到也一样"/><Row id="blue" text="永远归蓝队，绿队翻到也一样"/><li><Item id="treasure" size={44}/><span><b>金色宝藏</b>谁翻到归谁，全岛 2 份</span></li></ul><p>护身符一共两枚，每枚只解一个诅咒，岛上剩余护身符不够解时马上输。</p>
    <p><b>官方规则（默认）：</b>岛上藏着一枚，后出手的队开局先有一枚。</p>
    <p><b>双枚在岛（自定义变体）：</b>两枚都藏在岛上，两队开局都没有。{versus && <b>{amuletMode === "double-on-island" ? "本桌使用自定义变体。" : "本桌使用官方规则。"}</b>}</p>
    <h3>给词的规矩</h3><ul className="ld-dots"><li>一次只给一个词，不解释，也不说「猜对了」或「猜错了」。</li><li>只能靠意思。谐音、字形、字数、方位、地图长什么样，都不能拿来暗示。</li><li>不能用岛上已经有的词，也不能和它们有相同的字。</li><li>探险者只能商量放哪，不能教向导下次给什么词。</li></ul>
    <h3>本站的做法</h3><ul className="ld-dots"><li>向导可以先点一格标成目标，看看它挨着哪些旧词。标记只有自己看得到。</li><li>每一步轮流由一名探险者拍板，其他人可以点格子标出自己的想法。</li><li>觉得词犯规，翻开之前可以提出来，由向导决定要不要换。</li><li>地图是照原版规则新编的，另有 54 张抄自原版公开照片。每局随机转方向，起始词另抽。</li></ul>
  </Sheet>;
}
