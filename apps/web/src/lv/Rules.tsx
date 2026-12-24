import { useState, type ReactNode } from "react";
import { ACTIONS, EDITIONS, MODS, MOD_IDS, TILE_IDS, TILES, type EditionId } from "../../../../packages/las-vegas/src/engine.ts";
import { Bill, Card, Chip, Dice } from "./art.tsx";
import { Sheet } from "./parts.tsx";

const Step = ({ n, name, children }: { n: number; name: string; children: ReactNode }) => <section className="lv-step"><h3><i>{n}</i>{name}</h3>{children}</section>;
const d = (o: number, f: number, big?: true) => <Dice key={o + "" + f + big} d={{ o, f, ...(big ? { big } : {}) }} f={f}/>;
const TABS = ["怎么玩", "特别玩法", "林荫大道", "三个版本"] as const;
/** 规则页。edition 是这一桌正在玩的版本。 */
export function Rules({ close, edition }: { close: () => void; edition?: EditionId }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("怎么玩");
  return <Sheet title="规则" close={close}><div className="lv-seg" role="tablist">{TABS.map(t => <button type="button" role="tab" key={t} aria-pressed={t === tab} aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div><div className="lv-rules">{tab === "怎么玩" ? <>
    <p className="lv-goal"><Bill v={10}/><span>打几轮，钱最多的赢。六家赌场各对应一个点数，谁的骰子多，谁先拿那家的钞票。</span></p>
    <Step n={1} name="掷骰子"><p className="lv-show">{[2, 2, 5, 5, 5, 6].map((f, i) => <Dice key={i} d={{ o: 0 }} f={f}/>)}</p><p>轮到你时，把手里剩下的骰子全部掷出去。</p></Step>
    <Step n={2} name="挑一个点数，全部放下"><p className="lv-show">{[5, 5, 5].map((f, i) => <Dice key={i} d={{ o: 0 }} f={f}/>)}<span>放到 5 点那家赌场</span></p><p>挑一个点数，把这个点数的骰子一颗不留地放进对应的赌场。然后换下一位。手里没骰子了就不再轮到你，别人接着放。</p><p>大骰子比多少时算 2 颗。</p><p>豪华版可以花 1 个筹码<Chip/>跳过，骰子留着下次再掷。</p></Step>
    <Step n={3} name="打平就都没有"><p className="lv-show">{[4, 4, 4].map((f, i) => <Dice key={i} d={{ o: 1 }} f={f}/>)}<u/>{[4, 4, 4].map((f, i) => <Dice key={i} d={{ o: 2 }} f={f}/>)}<u/>{d(0, 4)}<span>1 颗的反而赢</span></p><p>同一家里颗数一样多的人，全都不算。蓝色和绿色都是 3 颗，打平出局，只有 1 颗的红色成了第一名。</p></Step>
    <Step n={4} name="开奖"><p>所有骰子放完就开奖。每家第一名拿最大的钞票，第二名拿下一张，一直到钞票或人用完。没人拿的收回去。</p><p>钱默认扣着，打完才一起亮出来。总额一样，钞票多的赢，豪华版筹码也算一张。</p></Step>
    <Step n={5} name="中立骰子"><p className="lv-show">{[1, 3].map((f, i) => <Dice key={i} d={{ o: -1 }} f={f}/>)}</p><p>人少的时候会有白色的中立骰。它们像另一个玩家，会抢名次、会跟你打平，赢到的钱没人拿。房主能关掉。</p></Step></> : tab === "特别玩法" ? <><p>豪华版每轮给前几家赌场配上特别玩法。把骰子放进那家就会触发，有几种要等到开奖才算。</p><p>每块牌有正反两面，同一块的两面不会一起出现。打几轮就换几批。</p><dl>{TILE_IDS.map(id => <div key={id}><dt>{TILES[id].name}</dt><dd>{TILES[id].text}</dd></div>)}</dl></> : tab === "林荫大道" ? <><p>林荫大道是经典版的扩展，房主在准备页里挑要加哪几样。</p><dl>{MOD_IDS.map(id => <div key={id}><dt>{MODS[id].name}</dt><dd>{MODS[id].text}</dd></div>)}</dl><h3>十张行动牌</h3><div className="lv-cards">{Object.entries(ACTIONS).map(([id, c]) => <Card key={id} id={Number(id)} name={c.name} text={c.text}/>)}</div></> : <>{(Object.keys(EDITIONS) as EditionId[]).map(k => { const e = EDITIONS[k]; return <section className="lv-about" key={k}><h3>{e.name}<small>{e.year}{k === edition && "，这桌玩的就是它"}</small></h3><p>{e.line}。{e.min} 到 {e.max} 人。</p><p>{k === "royale" ? "每人 2 个筹码起，每轮再发 2 个，终局每个算 1 万。每家两张钞票，点数越大的赌场奖金越高。赢下最后几家第一名的人，下一轮先手。" : k === "classic" ? "每家一直翻钞票，直到凑够 5 万。先手每轮往下传一位。" : "每家两张钞票。加了老虎机就有第七家，哪个点数都收，每个点数只收一次。先手每轮往下传一位。"}</p></section>; })}</>}</div></Sheet>;
}
