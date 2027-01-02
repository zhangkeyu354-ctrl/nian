import { EDITION, ORDER, ROLES, TARGETS, UNCLEAR, DEFAULT, crew, type Edition } from "../../../../packages/millions/src/data.ts";
import { useState } from "react";
import { Card, Chip, scene, skill } from "./Face.tsx";
import { BG } from "./colors.ts";
import { Sheet } from "./parts.tsx";
export function Rules({ close, edition }: { close: () => void; edition?: Edition }) {
  const [e, set] = useState<Edition>(edition ?? "new"), x = EDITION[e], old = e === "old";
  return <Sheet title="规则" close={close}><div className="bw-rules">
    <div className="bw-seg" role="group" aria-label="看哪一版">{(["new", "old"] as Edition[]).map(k => <button type="button" key={k} aria-pressed={e === k} onClick={() => set(k)}>{EDITION[k].label}</button>)}</div>
    <h3>谁赢</h3><p>{old ? "分到战利品以后有 20M，就收工，这些人里钱最多的赢。没人到 20M，打完 8 轮比钱。一样多就一起赢。" : "分完赃有人到 50M 就收工，钱最多的赢。没人到 50M，打完 5 轮比钱。一样多，离领队最近的赢。"}</p>
    <h3>一轮怎么打</h3><ol className="bw-steps">
      <li>翻开一个目标。{old ? "战利品先不拿出来。" : "面值那么多钱先堆在桌上，叫赃款。"}</li>
      <li>每人暗中选一个身份，每份交{old ? "牌上写的 1M 或 2M 入场金。钱不够，公款垫。" : " 2M 入场费，也放进赃款。"}3 个人玩，每人选两个。</li>
      <li>所有身份洗混，翻开给大家看，只留一张盖着。谁选了谁，不公布。</li>
      {!old && <li>从领队开始，每人报一次自己是谁。可以说谎。</li>}
      <li>谈判。身份一样的都留下，就一起出局。所以可以出钱请别人走，也可以收钱走人。走的人拿回入场的钱，不用亮身份{old ? "，这轮不能再说话" : "，还能接着说话"}。</li>
      <li>按顺序叫身份，叫到的亮出来。只有一个人，就用本事。两个以上，一起出局。</li>
      <li>{old ? "留下的每个身份平分战利品，除不尽的归公。先分钱，再算司机、骗子和奖励。" : "留下的每个身份平分赃款，除不尽就往上取整，差的银行补。"}</li></ol>
    <h3>身份，按叫的顺序</h3><ul className="bw-cards">{ORDER[e].map(r => <li key={r}><Card role={r}/><p><b>{ROLES[r].name}</b>{skill(r, e)}</p></li>)}</ul>
    {old && <p>被告密者点名的身份，留到最后才亮。威吓卡从下一轮起，谈判时能用一次，偷看一个人的身份。</p>}
    <p>{old ? "" : "领队可以提议结束谈判，一半人同意就亮牌，每轮最多提三次。下一轮由钱最少的人当领队。"}</p>
    <h3>几个人用哪些身份</h3><ul className="bw-sizes">{Array.from({ length: x.max - x.min + 1 }, (_, i) => x.min + i).map(n => <li key={n}><b>{n} 人</b><span>{crew(e, n).map(r => <Chip key={r} role={r}/>)}</span></li>)}</ul>
    <h3>十个目标</h3><p>每局随机用 {x.rounds} 个。{old ? "写着的身份留到最后，本人多拿 1M。" : "写着的身份留到最后，赃款先加上这些钱再分。"}</p><ul className="bw-marks">{TARGETS[e].map(t => <li key={t.id}><img src={scene(t.id)} alt="" style={{ background: BG[t.id] }}/><b>{t.name}</b><span>{t.face}M{old ? `，入场 ${t.ante}M` : ""}</span><span>{Object.entries(t.bonus).map(([r, n]) => <Chip key={r} role={r as never}>{ROLES[r as "brute"].name} +{n}M</Chip>)}</span></li>)}</ul>
    <h3>说明书没写清的</h3><p>房主开局前能改，没改就是下面这样。</p><ul className="bw-house">{UNCLEAR.filter(u => u.on.includes(e)).map(u => <li key={u.key}>{u.ask}：{u.options.find(o => o[0] === DEFAULT[u.key])![1]}</li>)}</ul>
    <h3>本站定的</h3><ul className="bw-house"><li>每个人有多少钱，大家都看得到。</li><li>别人答应的钱先记着，你点「收下」才真的付，付完你就退出。你开了价，几个人凑够就成交。</li><li>要罚钱、被偷时钱不够，有多少付多少，不会欠钱。</li>{old ? <><li>公款垫的入场金，退回时归那个人。</li><li>骗子收钱时，打手要还留在场上。</li></> : <><li>几个人同时到 50M，钱最多的赢。</li><li>精神师只能偷还留在场上的人。</li></>}<li>所有留下的人都点「我谈完了」，谈判就结束。</li><li>到时间没选，随机替你选。掉线 45 秒后电脑代打，回来马上还给你。</li></ul>
    <h3>原作</h3><p>Millions of Dollars，Jérémie Kletzkine 设计。旧版 Matagot 2016 年出版，新版 Grail Games 和 Matagot 2024 年出版。画面和声音都是本站自己做的。</p>
  </div></Sheet>;
}
