import { useState, type ReactNode } from "react";
import { BOXES, GEARS, MISSIONS, ROLES, YEL, type GearId, type Role, type Tag, type WireView } from "../../../../packages/bomb-busters/src/engine.ts";
import { gearPic, Pic, rolePic, Tile } from "./art.tsx";
import { Dial } from "./Device.tsx";
import { Sheet } from "./parts.tsx";
import { people } from "./words.ts";

const TABS = ["怎么玩", "装备", "全部关卡"] as const, W = (c: "b" | "r" | "y" | undefined, v = 0, cut = false, tag?: Tag): WireView => ({ id: -1, ...(c ? { c, v } : {}), ...(cut ? { cut: true as const } : {}), tags: tag ? [tag] : [] });
const Step = ({ n, name, children }: { n: number; name: string; children: ReactNode }) => <section className="bb-step"><h3><i>{n}</i>{name}</h3>{children}</section>;
const Show = ({ l, tall }: { l: WireView[]; tall?: boolean }) => <span className="bb-show" data-tall={tall || undefined}>{l.map((w, i) => <Tile key={i} w={w} tall={tall} pos={i}/>)}</span>;
const WHEN = { any: "随时能用", turn: "轮到你时用", first: "轮到你，剪之前用", now: "解锁就生效" };
export function Rules({ close }: { close: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("怎么玩");
  return <Sheet title="规则" close={close}><div className="bb-seg" role="tablist">{TABS.map(t => <button type="button" role="tab" key={t} aria-pressed={t === tab} aria-selected={t === tab} onClick={() => setTab(t)}><b>{t}</b></button>)}</div><div className="bb-rules">{tab === "怎么玩" ? <>
    <p>大家是一队。把所有人手里的蓝线和黄线剪完，就一起赢。剪到红线，或者引爆盘走到头，就一起输。</p>
    <Step n={1} name="看自己的线"><Show tall l={[W("b", 2), W("b", 5), W("b", 5), W("y"), W("b", 9), W("r")]}/><p>1 到 12 的蓝线每个数字有四根。每人的线从小到大排好，只有自己看得见。黄线和红线也有大小：盘面数字槽中间的黄点、红点，就是它们插进来的位置。</p></Step>
    <Step n={2} name="开局每人放一个提示"><Show l={[W(undefined), W(undefined, 0, false, { k: "n", v: 5 }), W(undefined), W(undefined)]}/><p>选自己一根蓝线，告诉大家它是几。因为线是从小到大排的，左边一定不会更大，右边一定不会更小。</p></Step>
    <Step n={3} name="轮到你，剪两根一样的"><p>先点自己一根线，再点队友一根，猜它们一样。</p><Show l={[W("b", 5, true), W("b", 5, true)]}/><p><b>猜中：</b>两根都剪断翻开。</p><p><b>猜错：</b>引爆盘走一格，对方在那根前面放上真的数字。</p><p><b>碰到红线：</b>马上爆炸。</p></Step>
    <Step n={4} name="也能自己剪"><p>一个数字剩下的线全在你手里，两根或四根，就能一次剪完，不用猜。</p></Step>
    <Step n={5} name="看住引爆盘"><div className="bb-dialrow"><Dial left={2} total={5}/><p>盘里的数字，是离爆炸还有几格。走到 0 就炸。几个人玩，开局就有几格。</p></div></Step>
    <Step n={6} name="黄线和红线"><p>黄线都算同一种，两根黄线能一起剪。手里只剩红线时，亮出来就安全了。</p></Step>
    <Step n={7} name="装备"><p>装备上写着一个数字。全场剪掉两根这个数字的线，它就解锁，谁都能用，每件用一次。每人还有一件随身装备，每关用一次。</p></Step>
    <h3>会说错话吗</h3><p>不能告诉别人自己有什么线，也不能替别人提醒。想说的都放在提示里。</p></> : tab === "装备" ? <>
    <dl className="bb-dict">{(Object.keys(GEARS) as GearId[]).sort((a, b) => key(a) - key(b)).map(id => <div key={id}><Pic src={gearPic(id)}/><dt>{GEARS[id].name}<small>{id === "Y" ? "黄线" : id.split("-")[0]}{id.includes("-") && "，第 55 关起"}，{WHEN[GEARS[id].when]}</small></dt><dd>{GEARS[id].text}</dd></div>)}</dl><h3>随身装备</h3><p>前 30 关大家都用双头探测器。第 31 关起，队长用双头探测器，其他人自己挑。</p><dl className="bb-dict">{(Object.keys(ROLES) as Role[]).map(r => <div key={r}><Pic src={rolePic(r)}/><dt>{ROLES[r].name}</dt><dd>{ROLES[r].text}</dd></div>)}</dl></> : <>
    <p>一共 66 关，从哪关开始都行。第一次玩从第 1 关打起，规则是一关一关加的。</p>{BOXES.map((b, i) => <section key={b.name}><h3>{b.name}<small>{b.text}</small></h3><dl className="bb-book">{MISSIONS.filter(m => m.box === i).map(m => <div key={m.id}><dt><i>{m.id}</i>{m.name}{(m.max || m.min) && <small>{people(m.id)}</small>}</dt><dd>{m.rules.join("")}</dd></div>)}</dl></section>)}</>}
    <p className="bb-tip">原作 Bomb Busters（炸弹克星），林尚志设计，Pegasus Spiele 和 Cocktail Games 出版。第 19、30、42、54、66 关要配官方录音，这里没有做。画面是本站重新画的。</p></div></Sheet>;
}
const key = (id: GearId) => id === "Y" ? YEL : Number(id.split("-")[0]) + (id.includes("-") ? 20 : 0);
