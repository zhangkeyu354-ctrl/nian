import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import {caScenario} from "../../../../packages/shared/src/ca/scenario-catalog.ts";
import {ScenarioTargets} from "./CaScenarioUi.tsx";
import { GoalCard } from "./CaScoringSlip.tsx";
import { fauna,AnimalIcon,type Beast } from "./ca-art.tsx";
import { CARD_TEXT,CA_MODE_LABELS,GROUPED_SCORING_TEXT,RULE_SOURCES } from "../../../../packages/shared/src/ca/scoring-reference.ts";
import { QUICK_RULE_SOURCE,QUICK_SCENARIO_NOTICE } from "../../../../packages/shared/src/ca/quick.ts";
import type { CaView } from "../../../../packages/shared/src/ca/engine.ts";
export const beasts=Object.keys(fauna) as Beast[];
export function Sheet({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);const closeRef=useRef(close);closeRef.current=close;
 useEffect(()=>{const el=ref.current;if(!el)return;const previous=document.activeElement as HTMLElement|null;el.showModal();return()=>{el.close();if(previous?.isConnected)previous.focus({preventScroll:true})}},[]);
 return <dialog className="ca-sheet" ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();closeRef.current()}} onClick={e=>{if(e.target===ref.current){const r=ref.current!.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeRef.current()}}}>
 <div className="ca-sheet-head"><strong>{title}</strong><button type="button" onClick={close} aria-label="关闭面板">关闭</button></div><div className="ca-sheet-body">{children}</div></dialog>;
}
export function Rules({game}:{game?:CaView|null}){
 return <><div className="ca-intro"><small>保护地指南</small><h3>把一小片土地，连成荒野。</h3><p>每回合拼一块栖息地，再安置一只动物。{game?.quick?"本局每人从公共市场行动十五次。":"每人固定市场行动二十次；快速局另有个人供应。"}</p></div>
 <ol className="ca-help"><li><b>挑一组</b><span>从四组供应中，拿一块地和与它配对的动物。</span></li><li><b>接上地图</b><span>新地块至少一边与已有地块相邻。可以旋转，边上的地形不必相同；同类地形相接才算连片。</span></li><li><b>安置动物</b><span>可放在自己的任意兼容空格，不限刚拼上的那块。一格只住一只。也可以不放。</span></li><li><b>用好自然标记</b><span>动物入住带松果标记的地块时，获得一个自然标记。用一个可跨组拿地块和动物，或任选供应里的动物重新抽取。</span></li><li><b>比较保护地</b><span>普通玩法按五张目标卡给动物计分；每种栖息地最大的相连片区也得分，剩余自然标记每个一分。</span></li></ol>
 <div className="ca-callout">同种动物占满四组时自动更换；若有三只相同，可主动更换这三只，每回合一次。</div>{game&&<Goals game={game}/>}
 <details className="ca-majority" open={game?.quick?true:undefined}><summary>快速局怎么补放？</summary>
 <p>每位开局有五对个人供应。完成一手公共市场，交棒后到自己下一手前，可选一对补放。已用的不补，最后一手后不可补。花一枚自然标记，可交换自己两对里的动物。{QUICK_SCENARIO_NOTICE}。</p>
 <a href={QUICK_RULE_SOURCE} target="_blank" rel="noopener noreferrer">官方第 4 页 ↗</a></details>
 <details className="ca-majority"><summary>网页版裁定：鲑鱼 D 的邻居</summary><p>若一只鲑鱼因同时挨着三只以上鲑鱼而失格，本版不把它算作另一条合格鱼群的邻居奖励。设计师说明过分岔鱼本身不计分，未直接说明这项交叉情形，仍待核实。</p></details>
 <details className="ca-majority"><summary>每种地形的多数奖励怎么算？</summary><ul><li>单人：最大连片达到七块，加二分。</li><li>双人：较大的一方加二分；并列各加一分。</li><li>三、四人：独占第一加三分；此时独占第二加一分，第二并列没有奖励。两人并列第一各加二分，三人或以上并列第一各加一分，不再发第二名奖励。</li></ul><p>没有这种地形不获奖。家庭、中级玩法可由房主关闭这项奖励。</p></details>
 <div className="ca-source"><b>规则出处</b>{RULE_SOURCES.map(s=><a key={s.url} target="_blank" rel="noopener noreferrer" href={s.url}><strong>{s.label} ↗</strong><small>{s.detail}</small></a>)}</div></>;
}
export function Goals({game}:{game:CaView}){
 const scenario=caScenario(game.scenarioId);
 return <section>{scenario&&<ScenarioTargets scenario={scenario}/> }<h3 className="ca-section-title">{game.mode==="standard"?"本局动物计分卡":CA_MODE_LABELS[game.mode]}</h3>{game.mode!=="standard"?<div className="ca-callout">{GROUPED_SCORING_TEXT[game.mode]}</div>:<div className="ca-goal-deck">{beasts.map(a=><GoalCard key={a} animal={a} letter={game.cards[a]} text={CARD_TEXT[a][game.cards[a]]}/>)}</div>}</section>;
}
