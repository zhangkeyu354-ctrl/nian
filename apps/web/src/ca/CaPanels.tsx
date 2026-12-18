import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { fauna,lands,AnimalIcon,ink,ParkArt,type Beast } from "./ca-art.tsx";
import { CARD_TEXT,FAMILY_TEXT,RULE_SOURCES } from "../../../../packages/shared/src/ca/scoring-reference.ts";
import type { CaView } from "../../../../packages/shared/src/ca/engine.ts";
export const beasts=Object.keys(fauna) as Beast[];
export function Sheet({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);const closeRef=useRef(close);closeRef.current=close;
 useEffect(()=>{const el=ref.current;if(!el)return;const previous=document.activeElement as HTMLElement|null;el.showModal();return()=>{el.close();if(previous?.isConnected)previous.focus({preventScroll:true})}},[]);
 return <dialog className="ca-sheet" ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();closeRef.current()}} onClick={e=>{if(e.target===ref.current){const r=ref.current!.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeRef.current()}}}>
 <div className="ca-sheet-head"><strong>{title}</strong><button type="button" onClick={close} aria-label="关闭面板">关闭</button></div><div className="ca-sheet-body">{children}</div></dialog>;
}
export function Rules({game}:{game?:CaView|null}){
 return <><div className="ca-intro"><small>保护地指南</small><h3>把一小片土地，连成荒野。</h3><p>每回合拼一块栖息地，再安置一只动物。每人行动二十次后，一起给地图计分。</p></div>
 <ol className="ca-help"><li><b>挑一组</b><span>从四组供应中，拿一块地和与它配对的动物。</span></li><li><b>接上地图</b><span>新地块至少一边与已有地块相邻。可以旋转，边上的地形不必相同；同类地形相接才算连片。</span></li><li><b>安置动物</b><span>可放在自己的任意兼容空格，不限刚拼上的那块。一格只住一只。也可以不放。</span></li><li><b>用好自然标记</b><span>动物入住带松果标记的地块时，获得一个自然标记。用一个可跨组拿地块和动物，或任选供应里的动物重新抽取。</span></li><li><b>比较保护地</b><span>普通玩法按五张目标卡给动物计分；每种栖息地最大的相连片区也得分，剩余自然标记每个一分。</span></li></ol>
 <div className="ca-callout">同种动物占满四组时自动更换；若有三只相同，可主动更换这三只，每回合一次。</div>{game&&<Goals game={game}/>}
 <details className="ca-majority"><summary>网页版裁定：鲑鱼 D 的邻居</summary><p>若一只鲑鱼因同时挨着三只以上鲑鱼而失格，本版不把它算作另一条合格鱼群的邻居奖励。设计师说明过分岔鱼本身不计分，未直接说明这项交叉情形，仍待核实。</p></details>
 <details className="ca-majority"><summary>每种地形的多数奖励怎么算？</summary><ul><li>单人：最大连片达到七块，加二分。</li><li>双人：较大的一方加二分；并列各加一分。</li><li>三、四人：独占第一加三分；此时独占第二加一分，第二并列没有奖励。两人并列第一各加二分，三人或以上并列第一各加一分，不再发第二名奖励。</li></ul><p>没有这种地形不获奖。家庭玩法可由房主关闭这项奖励。</p></details>
 <div className="ca-source"><b>规则出处</b>{RULE_SOURCES.map(s=><a key={s.url} target="_blank" rel="noopener noreferrer" href={s.url}><strong>{s.label} ↗</strong><small>{s.detail}</small></a>)}</div></>;
}
export function Goals({game}:{game:CaView}){
 return <section><h3 className="ca-section-title">{game.mode==="family"?"家庭计分":"本局动物计分卡"}</h3>{game.mode==="family"?<div className="ca-callout">{FAMILY_TEXT}</div>:<div className="ca-goals">{beasts.map(a=><div key={a}><AnimalIcon animal={a}/><div><b>{fauna[a]} <em>{game.cards[a]}</em></b><p>{CARD_TEXT[a][game.cards[a]]}</p></div></div>)}</div>}</section>;
}
export function Results({view,name,replay,host,party,pending,map}:{view:CaView;name:(id:string)=>string;replay:()=>void;host:boolean;party:boolean;pending:boolean;map:(id:string)=>void}){
 const data=[...(view.results??[])].sort((a,b)=>b.total-a.total||b.nature-a.nature);
 const winners=view.winners.map(name);return <main className="ca-result"><header className="ca-result-hero"><ParkArt/><div><small>保护地 · 最终记录</small><h1>{data.length===1?"探访完成":winners.length>1?"并列获胜":(winners[0]??"本局")+"获胜"}</h1><p>{winners.length>1?winners.join("、")+" 同享本局胜利。":"二十片新的栖息地，留下了一座独一无二的保护地。"}</p></div></header>
 <div className="ca-score-list">{data.map((s,i)=><details key={s.seatId} open={i===0||undefined}><summary><span>{view.winners.includes(s.seatId)?"优胜":"保护地"}</span><b>{name(s.seatId)}</b><strong>{s.total}<small> 分</small></strong></summary><div className="ca-score-detail">{view.mode==="family"?<div className="ca-score-row"><span>动物群合计</span><b>{Object.values(s.wildlife).reduce((x,y)=>x+y,0)}</b></div>:beasts.map(a=><div className="ca-score-row" key={a}><span><AnimalIcon animal={a}/>{fauna[a]}</span><b>{s.wildlife[a]}</b></div>)}
 <div className="ca-score-table"><header><span>栖息地</span><span>最大连片</span><span>多数奖励</span></header>{(Object.keys(lands) as (keyof typeof lands)[]).map(l=><div key={l}><span><i style={{background:ink[l]}}/>{lands[l]}</span><b>{s.corridors[l]}</b><b>{s.majorities[l]}</b></div>)}</div><div className="ca-score-row"><span>剩余自然标记</span><b>{s.nature}</b></div><button className="ca-link" type="button" onClick={()=>map(s.seatId)}>查看这座保护地</button></div></details>)}</div>
 <div className="ca-result-footer">{party?<p>从上方派对栏回到派对房，或由房主发起再来一局。</p>:host?<button type="button" className="ca-primary" disabled={pending} onClick={replay}>再来一局</button>:<p>等待房主开启下一局。</p>}</div>
 </main>;
}
