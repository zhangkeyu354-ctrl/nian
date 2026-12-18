import {useEffect,useMemo,useRef,useState} from "react";
import type {FanAction,FanEntry,FanMode,FanPick,FanTier,PkmCard,PkmGameView} from "../../../../packages/splendor-pokemon/src/index.ts";
import type {PkmRoomSnapshot} from "../../../../packages/shared/src/pkm-protocol.ts";
import type {PkmNet} from "./pkm-net.ts";
import {Badge,BallList} from "./PkmArt.tsx";
import {Modal} from "./pkm-pieces.tsx";
import {COLOR,BALL_NAME,STAGE} from "./pkm-view.ts";
import "./pkm-fan.css";
import {PkxCard,fanAsCard} from "./PkxTable.tsx";
const effect={tm:"定下一种已有的折扣颜色，永久加一。",dex:"持有时不加折扣。购买前可弃掉，每本抵最多两颗大师球；剩余作废。",potion:"永久获得卡上颜色的两点折扣。",candy:"复制自己已有的一种折扣，再免费拿一张明置的一阶宝可梦或道具。",stone:"免费拿一张明置的二阶宝可梦或道具；拿到神奇糖果还能接着领赠牌。",spray:"弃掉两张符合指定颜色的不同场上牌。不会支付球，也不能用图鉴代替。"};
export const fanModeName=(m:FanMode)=>[m.mega==="classic"?"经典超级进化":m.mega==="plus"?"超级进化加选":"",m.shop?"道具商店":""].filter(Boolean).join("＋")||"韩版原版";
export function FanWaiting({net,room}:{net:PkmNet;room:PkmRoomSnapshot}){
 const [draft,setDraft]=useState<FanMode|null>(null);const fs=room.fanSettings;if(!fs)return null;const host=room.mySeat===room.hostId;const current=draft??fs.mode;
 const update=(m:FanMode)=>{setDraft(m);void net.act({type:"SET_FAN_MODE",mode:m}).finally(()=>setDraft(null));};
 return <details className="pkf-settings"><summary>玩法版本：{fanModeName(current)}</summary><p>超级进化和商店是同人数字版，不是韩版官方扩展。选项只在候场时由房主调整。</p>
 <label>超级进化<select disabled={!host||net.busy} value={current.mega} onChange={e=>update({...current,mega:e.target.value as FanMode["mega"]})}>
 <option value="off">不开启</option><option value="classic">经典 · 10 种形态</option><option value="plus">加选 · 15 种形态</option></select></label>
 <label className="pkf-check"><input type="checkbox" checked={current.shop} disabled={!host||net.busy} onChange={e=>update({...current,shop:e.target.checked})}/>加入道具商店（六类道具）</label></details>;
}
const art=(id:string)=>"/assets/pkm/fan/"+encodeURIComponent(id)+".webp";
const tiers=[1,2,3] as const;
export function FanTable({view,net,room,control}:{view:PkmGameView;net:PkmNet;room:PkmRoomSnapshot;control?:{req:{id?:string;tab?:"mega"|"shop"|"guide";n:number}|null}}){
 const [open,setOpen]=useState(false),[tab,setTab]=useState<"mega"|"shop"|"guide">("mega"),[sid,setId]=useState(""),[choice,setChoice]=useState<FanPick|null>(null),[books,setBooks]=useState<string[]>([]),[dexTarget,setDexTarget]=useState(""),[dexChoice,setDexChoice]=useState<string[]|null>(null);
 const f=view.fan,me=view.players.find(p=>p.id===room.mySeat),mine=f?.seats.find(s=>s.id===room.mySeat);
 const normal=useMemo(()=>Object.values(view.market).flat().filter((v):v is PkmCard=>v!==null),[view.market]);
 useEffect(()=>{const r=control?.req;if(!r)return;if(r.id){const e=[...(f?.mega??[]),...tiers.flatMap(t=>f?.shop[t]??[]).filter((x):x is FanEntry=>!!x),...(f?.ownReserved??[])].find(x=>x.id===r.id);if(e){setTab(e.kind==="shop"?"shop":"mega");onPickRef.current?.(e);setOpen(true);}}else if(r.tab){setTab(r.tab);setId("");setOpen(true);}},[control?.req?.n]);
 const onPickRef=useRef<((e:FanEntry)=>void)|null>(null);
 if(!f||!me||!mine)return null;const legal=f.legal,busy=net.busy||!net.online;
 const options=[...f.mega,...tiers.flatMap(t=>f.shop[t]).filter((x):x is FanEntry=>!!x),...f.ownReserved];const selected=options.find(x=>x.id===sid);
 const lookup=(id:string)=>options.find(x=>x.id===id), card=(id:string)=>normal.find(c=>c.id===id)??view.own?.reserved.find(c=>c.id===id)??me.captured.find(c=>c.id===id);
 const name=(id:string)=>lookup(id)?.name??card(id)?.name??"宝可梦";
 const linked=(id:string)=>mine.owned.find(o=>o.entry.id===id)?.linkedColor;
 const teamColors=me.captured.map(c=>({id:c.id,n:c.name,color:linked(c.id)??(mine.owned.some(x=>x.entry.id===c.id&&x.entry.effect==="dex")?null:c.bonus.color)})).filter(c=>c.color);
 const dexOwned=mine.owned.filter(x=>x.entry.effect==="dex").map(x=>x.entry);
 const dexRow=legal?.dexCaptures.find(d=>d.id===dexTarget)??legal?.dexCaptures[0];const chosenDex=dexChoice??dexRow?.quote.burnDex??[];const dexMin=dexRow?.quote.burnDex.length??0;
 const adjust=(q:{pay:Record<"red"|"blue"|"black"|"pink"|"yellow"|"master",number>;burnDex:string[]},n:number)=>({...q.pay,master:Math.max(0,q.pay.master-2*(n-q.burnDex.length))});
 const onPick=(e:FanEntry)=>{setId(e.id);const q=legal?.buys.find(b=>b.id===e.id);setChoice(q?.suggested??null);setBooks(q?.quote.burnDex??[]);};
 onPickRef.current=onPick;
 const send=(move:FanAction)=>{if(busy)return;void net.act({type:"PLAY",move}).then(ok=>{if(ok.ok){setChoice(null);setId("");setBooks([]);setOpen(false);}});};
 const show=(t:"mega"|"shop"|"guide")=>{setTab(t);setId("");setOpen(true);};
 const available=(e:FanEntry)=>{const t=e.effect==="stone"?2:e.effect==="candy"?1:0;return t?[...view.market[t].filter((x):x is PkmCard=>!!x).map(x=>x.id),...f.shop[t].filter((x):x is FanEntry=>!!x).filter(x=>!["tm","candy"].includes(x.effect??"")||teamColors.length>0).map(x=>x.id)]:[];};
 const defaultPick=(id:string):FanPick=>{const e=lookup(id),p:FanPick={id};if(!e)return p;if(["tm","candy"].includes(e.effect??""))p.copy=teamColors[0]?.id;const a=available(e);if(a.length)p.child=defaultPick(a[0]);return p;};
 const editors=(pick:FanPick,set:(p:FanPick)=>void,level=0):React.ReactNode=>{
  const e=lookup(pick.id);if(!e)return null;
  const children=available(e);
  return <div className="pkf-options" key={pick.id}><b>{level?"赠牌："+e.name:"购买选择"}</b>
   {(e.effect==="tm"||e.effect==="candy")&&<label>复制哪张牌的折扣<select value={pick.copy??""} onChange={ev=>set({...pick,copy:ev.target.value})}>{teamColors.map(o=><option key={o.id} value={o.id}>{o.n} · {COLOR[o.color!]}</option>)}</select></label>}
   {e.effect==="spray"&&[0,1].map((i)=><label key={i}>弃第{i+1}张（{COLOR[e.sacrifice![i]]}色）<select value={pick.give?.[i]??""} onChange={ev=>{const g=[...(pick.give??[])];g[i]=ev.target.value;set({...pick,give:g});}}>{teamColors.filter(o=>o.color===e.sacrifice![i]&&o.id!==pick.give?.[1-i]).map(o=><option key={o.id} value={o.id}>{o.n}</option>)}</select></label>)}
   {children.length>0&&<><label>免费拿哪张场上牌<select value={pick.child?.id??""} onChange={ev=>set({...pick,child:defaultPick(ev.target.value)})}>{children.map(id=><option key={id} value={id}>{name(id)}</option>)}</select></label>{pick.child&&editors(pick.child,ch=>set({...pick,child:ch}),level+1)}</>}
  </div>;};
 const gallery=(rows:(FanEntry|null)[])=> <div className="pkf-gallery">{rows.filter((e):e is FanEntry=>e!==null).map(e=><button className="pkf-tile" data-kind={e.kind} data-pkf-key={e.id} key={e.id} onClick={()=>onPick(e)}><span className="pkf-printed-head"><strong>{e.points}分</strong><span data-pkf-reward className="pkf-reward"><small className="pkf-reward-label">奖励</small>{e.effect==="dex"?"无折扣":e.effect==="tm"||e.effect==="candy"?"选色 ×1":<Badge color={e.bonus.color} count={e.bonus.amount} label={BALL_NAME[e.bonus.color]+"永久折扣 ×"+e.bonus.amount} multiplier/>}</span></span><img src={art(e.artId)} width="600" height="720" alt=""/><b>{e.name}</b><span data-pkf-price className="pkf-printed-price"><small className="pkf-price-label">费用</small>{e.effect==="spray"?<span>弃{e.sacrifice?.map(c=>COLOR[c]).join("、")}两张</span>:<BallList balls={{...e.cost,master:e.masterCost}} none="无球费"/>}</span></button>)}</div>;
 const evolve=legal?.evolve.find(v=>v.toId===selected?.id);const buy=legal?.buys.find(v=>v.id===selected?.id);const hasMega=f.mode.mega!=="off";
 return <>{!control&&<button type="button" className="pkm-btn pkf-open" aria-label={legal?.evolve.length?"扩展桌，可超级进化":"扩展桌"} onClick={()=>show(hasMega?"mega":"shop")}>扩展桌</button>}
 {open&&<Modal title={selected?selected.name:"扩展桌 · "+fanModeName(f.mode)} close={()=>setOpen(false)}>
 {net.error&&<p role="alert" className="pkf-warn">{net.error}</p>}{!selected?<><nav aria-label="扩展桌分区" className="pkf-tabs">{hasMega&&<button aria-pressed={tab==="mega"} onClick={()=>show("mega")}>超级进化</button>}{f.mode.shop&&<button aria-pressed={tab==="shop"} onClick={()=>show("shop")}>道具柜台</button>}<button aria-pressed={tab==="guide"} onClick={()=>show("guide")}>玩法说明</button></nav>
 {tab==="mega"&&hasMega&&<><div className="pkf-token"><b>超级进化代币</b><span>公池 {f.tokens} · 我有 {mine.token?1:0}</span><button className="pkm-btn" disabled={busy||!legal?.takeMega} onClick={()=>send({type:"takeMega"})}>拿一枚代币</button></div><p>先收服指定的宝可梦，再在回合末花代币和球完成变身。</p>{gallery(f.mega)}</>}
 {tab==="shop"&&f.mode.shop&&<>{tiers.map(t=><section key={t}><div className="pkf-section"><h3>{STAGE[t]}道具</h3><button className="pkm-btn" disabled={busy||!legal?.reserveTiers.includes(t)} onClick={()=>send({type:"shopReserve",source:{tier:t}})}>预订堆顶 · 余 {f.deckCounts[t]}</button></div>{gallery(f.shop[t])}</section>)}{!!f.ownReserved.length&&<section><h3>我预订的道具</h3>{gallery(f.ownReserved)}</section>}
 {dexRow&&<section className="pkf-options"><h3>用图鉴捕捉</h3><p>同色实球先付。每本图鉴只抵最多两颗大师球，没用完的不保留。</p><label>要收服的宝可梦<select value={dexRow.id} onChange={e=>{setDexTarget(e.target.value);setDexChoice(null);}}>{legal?.dexCaptures.map(t=><option key={t.id} value={t.id}>{name(t.id)}</option>)}</select></label><fieldset><legend>选择消耗的图鉴</legend>{dexOwned.map((d,i)=><label className="pkf-check" key={d.id}><input type="checkbox" checked={chosenDex.includes(d.id)} onChange={e=>setDexChoice(e.target.checked?[...chosenDex,d.id]:chosenDex.filter(k=>k!==d.id))}/>第 {i+1} 本 · {d.points} 分</label>)}</fieldset>
 {chosenDex.length>=dexMin?<p>另付：<BallList balls={adjust(dexRow.quote,chosenDex.length)} showLabel none="不用付球"/></p>:<p>还需选 {dexMin-chosenDex.length} 本才能按此方式购买。</p>}<button className="pkm-btn" disabled={busy||chosenDex.length<dexMin} onClick={()=>send({type:"dexCapture",cardId:dexRow.id,dexIds:chosenDex})}>弃选中的 {chosenDex.length} 本并捕捉</button></section>}</>}
 {tab==="guide"&&<section className="pkf-guide"><h3>这不是韩版官方扩展</h3><p>参考作者的同人数字版（版本 17670cb7）。开启加选时，以蒂安希替换火焰鸟、捷拉奥拉替换急冻鸟，传说区亮两张牌。</p>
 {hasMega&&<p>共四枚超级进化代币，一人限持一枚，不计入十球。每回合只能进化一次。须同时有二十分、五色永久折扣和一只超级进化宝可梦才触发最后一轮。</p>}{f.mode.shop&&<p>同人商店分三阶，每阶十张、亮两张。普通牌道具共用三个预订位。一次购入的复制、弃牌、赠牌都以交易前的场面为准。</p>}
 <p>所有人一圈都只能跳过，或连续八圈无人拿牌，依同人数字版的防卡桌规则结算。<a href="https://github.com/Ethan9123/pokemon-splendor/tree/17670cb7d2fc04e8862f9e9930e9d7a3c297441f" rel="noreferrer" target="_blank">查看玩法出处</a></p></section>}</>:<>
 <button className="pkm-btn" onClick={()=>setId("")}>返回扩展桌</button><div className="pkf-detail"><div className="pkf-detail-card"><PkxCard card={fanAsCard(selected)} big kind={selected.kind} cost={{...selected.cost,master:selected.masterCost}}/></div><section><h3>{selected.name}</h3><p>{selected.points} 分 · {selected.effect==="dex"?"无永久折扣":selected.effect==="tm"||selected.effect==="candy"?"选一种已有折扣颜色 ×1":<Badge color={selected.bonus.color} count={selected.bonus.amount} label="永久折扣" showLabel/>}</p>
 <p>{selected.effect==="spray"?"弃牌颜色":selected.kind==="mega"?"变身球费":"购入球费"}：{selected.effect==="spray"?selected.sacrifice?.map(c=>COLOR[c]).join("、"):<BallList balls={{...selected.cost,master:selected.masterCost}}/>}</p>
 <p>{selected.kind==="mega"?"需要场上的指定宝可梦和一枚超级进化代币。":effect[selected.effect!]}</p></section></div>
 {selected.kind==="mega"&&<div className="pkf-payment"><b>超级进化支付</b><span>公用代币 ×1 · 我有 {mine.token?1:0} 枚</span>{evolve?<span>折扣后实付：<BallList balls={evolve.pay} none="不用付球" showLabel/></span>:<span>前置牌须在自己的队伍；缺代币或实球就不能变身。</span>}<small>普通进化只看永久折扣；超级进化要实际归还代币和球。</small></div>}
 {selected.kind==="mega"?<button className="pkm-btn pkf-commit" disabled={busy||!evolve} onClick={()=>evolve&&send({type:"megaEvolve",fromId:evolve.fromId,toId:evolve.toId})}>{evolve?"确认超级进化":"尚未到进化窗口或条件不足"}</button>:
 <><button className="pkm-btn" disabled={busy||!legal?.reserveIds.includes(selected.id)} onClick={()=>send({type:"shopReserve",source:{cardId:selected.id}})}>预订这张道具</button>
 {choice&&buy&&<>{editors(choice,setChoice)}{selected.effect!=="spray"&&dexOwned.length>0&&<fieldset><legend>购入时消耗图鉴（可选）</legend>{dexOwned.map((d,i)=><label className="pkf-check" key={d.id}><input type="checkbox" checked={books.includes(d.id)} onChange={e=>setBooks(e.target.checked?[...books,d.id]:books.filter(b=>b!==d.id))}/>第 {i+1} 本图鉴</label>)}</fieldset>}</>}
 {buy&&choice&&selected.effect!=="spray"&&<p>{books.length>=buy.quote.burnDex.length?<><strong>实际付球：</strong><BallList balls={adjust(buy.quote,books.length)} showLabel none="不用付球"/></>:"已选图鉴和实球不够。"}</p>}
 <button className="pkm-btn pkf-commit" disabled={busy||!choice||!buy||books.length<(buy?.quote.burnDex.length??0)} onClick={()=>choice&&send({type:"shopBuy",pick:choice,dexIds:books})}>{choice&&buy?"按以上选择购入":"球或效果条件不足，或尚未轮到你"}</button></>}</>}
 </Modal>}</>;
}


export function FanEvolutions({view,busy,send}:{view:PkmGameView;busy:boolean;send:(a:FanAction)=>void}){const f=view.fan;if(!f?.legal?.evolve.length)return null;return <div className="pkf-evo-rows">{f.legal.evolve.map(e=>{const c=f.mega.find(k=>k.id===e.toId)!;return <button key={e.toId} className="pkm-btn pkf-evo" disabled={busy} onClick={()=>send({type:"megaEvolve",fromId:e.fromId,toId:e.toId})}><img src={art(c.artId)} width="60" height="72" alt=""/><span><strong>{c.name}</strong><br/>代币 ×1 · 实付 <BallList balls={e.pay} showLabel none="不用付球"/></span></button>;})}</div>;}
