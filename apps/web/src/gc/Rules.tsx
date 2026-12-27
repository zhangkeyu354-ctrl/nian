import { useState, type ReactNode } from "react";
import { COVER_IDS, COVERS, deckOf, EQUIP_IDS, EQUIPS, MIX, MODULE_IDS, MODULES, PROMO_IDS, PROMOS, type Module } from "../../../../packages/good-cop/src/engine.ts";
import { Id, item, person, Pic } from "./art.tsx";
import { Sheet } from "./parts.tsx";

const Step = ({ n, name, children }: { n: number; name: string; children: ReactNode }) => <section className="gc-step"><h3><i>{n}</i>{name}</h3>{children}</section>;
const TABS = ["怎么玩", "装备", "三种扩展"] as const, WHEN = { any: "随时能用", shot: "有人开枪时用", turn: "自己回合用", auto: "拿在手里生效" };
const List = ({ m }: { m: Module }) => <dl className="gc-dict">{EQUIP_IDS.filter(id => EQUIPS[id].module === m).map(id => <div key={id}><Pic src={item(id)}/><dt>{EQUIPS[id].name}<small>{WHEN[EQUIPS[id].when]}{EQUIPS[id].copies > 1 ? `，${EQUIPS[id].copies} 张` : ""}</small></dt><dd>{EQUIPS[id].text}</dd></div>)}</dl>;
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("怎么玩");
  return <Sheet title="规则" close={close}><div className="gc-seg" role="tablist">{TABS.map(t => <button type="button" role="tab" key={t} aria-pressed={t === tab} aria-selected={t === tab} onClick={() => setTab(t)}><b>{t}</b></button>)}</div><div className="gc-rules">{tab === "怎么玩" ? <>
    <p className="gc-goalrow"><span><Id c={{ up: true, k: "agent" }} big/><Id c={{ up: true, k: "kingpin" }} big/></span>忠诚方要打倒黑帮头目，变节方要打倒探长。先做到的一方全体赢，出局的队友也算赢。</p>
    <Step n={1} name="看底细，知道自己是哪边"><p>每人三张底细，只有自己能看。</p><p className="gc-show"><Id c={{ up: true, k: "honest" }} big/><Id c={{ up: true, k: "honest" }} big/><Id c={{ up: true, k: "crooked" }} big/><span>忠诚多，你是忠诚方。变节多，就是变节方。</span></p><p className="gc-show"><Id c={{ up: true, k: "agent" }} big/><Id c={{ up: true, k: "crooked" }} big/><Id c={{ up: true, k: "crooked" }} big/><span>有探长或黑帮头目，就跟着首领走，另外两张不用管。</span></p></Step>
    <Step n={2} name="轮到你，做一件事"><ul className="gc-four"><li><Pic src={item("lens")}/><b>调查</b>看别人一张盖着的底细</li><li><Pic src="/assets/gc/gun.webp"/><b>拿枪</b>翻开自己一张底细，拿一把枪</li><li><Pic src={item("WeaponsCrate")}/><b>拿装备</b>翻开自己一张底细，摸一张装备，手里只能留一张</li><li><Pic src={item("target")}/><b>开枪</b>打你正瞄准的人</li></ul><p>底细已经全翻开时，拿枪和拿装备就不用再翻。</p><p>默认依照官方第四版：共 8 把枪。房主可在开局前开启「经典限枪」，4 人 2 把、5–6 人 3 把、7–8 人 4 把；仅改变枪的总数。</p></Step>
    <Step n={3} name="有枪就要瞄准"><p>回合结束时，手里有枪就得瞄准一个人。下回合开枪，只能打你瞄准的那位，所以大家都看得到谁有危险。</p></Step>
    <Step n={4} name="中枪以后"><p>中枪的人翻开全部底细，开枪的人把枪放回桌上。</p><p>普通人出局。首领第一次中枪只是受伤，还会摸一张装备；再中一枪，这局就结束。</p></Step>
    <Step n={5} name="装备随时能打断"><p>别人做事时，能用的装备下方「使用」按钮会亮起。不用装备可点继续，或等倒计时结束；开枪时会保留较长的响应时间。</p></Step>
    <Step n={6} name="可以说话，也可以骗人"><p>点一个人的头像，就能说他的第几张是什么。真话假话都行，但出局的人不能透露自己知道的事。</p></Step>
    <Step n={7} name="很少见，但会发生"><p>两张首领都到了一个人手里，他一个人赢。</p></Step>
    <h3>按人数用几张</h3><table><thead><tr><th>人数</th><th>忠诚</th><th>变节</th><th>首领</th><th>没人看的</th></tr></thead><tbody>{Object.entries(MIX).map(([n, k]) => <tr key={n}><td>{n}</td><td>{k}</td><td>{k}</td><td>2</td><td>{k * 2 + 2 - Number(n) * 3}</td></tr>)}</tbody></table></> : tab === "装备" ? <>
    <p>每种玩法都用基础装备，扩展会再加自己的一套，不会混在一起。</p>{MODULE_IDS.map(m => <section key={m}><h3>{m === "base" ? "基础装备" : `${MODULES[m].name}加的装备`}<small>{m === "base" ? "19 张" : `${deckOf(m).length - 19} 张`}</small></h3><List m={m}/></section>)}</> : <>
    <section><h3>潜伏战线</h3><p>每人多一张卧底身份，一直朝上，盖住自己一张底细。被盖住的那张不能调查。</p><p>你被调查以后，卧底牌挪去盖住刚被看过的那张。盖着的底细一翻开，卧底牌就要挪走；三张全翻开，卧底身份就没了。</p><dl className="gc-dict">{COVER_IDS.map(id => <div key={id}><Pic className="who" src={person(id)}/><dt>{COVERS[id].name}{COVERS[id].promo && <small>房主可加</small>}</dt><dd>{COVERS[id].text}</dd></div>)}</dl></section>
    <section><h3>晋升</h3><p>每人开局有一枚勋章。赢的一方每人再得一枚，活着的赢家首领还要再颁一枚给别人。攒到两枚，换一张晋升牌，最多留两张。</p><p>晋升牌当作你这回合的行动来用，用了不会消失，能带到下一局。</p><dl className="gc-dict">{PROMO_IDS.map(id => <div key={id}><Pic className="who" src={person(id)}/><dt>{PROMOS[id].name}</dt><dd>{PROMOS[id].text}</dd></div>)}</dl></section>
    <section><h3>僵尸</h3><p>普通人中枪不出局，变成僵尸：放下枪，伸出一只手指着自己，不再属于原来那边。</p><p>僵尸每回合只能咬手指着的人，或者拿装备。被咬等于中枪，咬完要换一个目标。</p><p>有首领受了伤，又被僵尸咬到，僵尸就赢。朝僵尸开枪，他的手转回去指着自己，你的枪还能留着。</p></section></>}
    <p className="gc-tip">原作 Good Cop Bad Cop，Overworld Games 出版。画面是本站重新画的。</p></div></Sheet>;
}
