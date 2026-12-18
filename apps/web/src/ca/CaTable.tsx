import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CaAction, CaView } from "../../../../packages/shared/src/ca/engine.ts";
import { fauna, lands, TileIcon, AnimalIcon, type Point } from "./ca-art.tsx";
import { CaMap,border,inhabit,keyOf } from "./CaMap.tsx";
import type {CaLastPlacement} from "../../../../packages/shared/src/ca-protocol.ts";
import {matchingSeams,describeSeams} from "./ca-experience.ts";
import {usePlacedPieces} from "./ca-motion.ts";
import { Sheet,Goals } from "./CaPanels.tsx";
type Stage="choose"|"tile"|"animal"|"review";
type Mutate=(a:CaAction)=>Promise<boolean>;
export function Table({game,mine,name,move,pending,online,viewSeat,changeSeat,onCue,beat,offlineWait,controls,receipt,matchKey,motion}:{receipt?:CaLastPlacement;matchKey:string;motion:boolean;game:CaView;mine:string|null;name:(id:string)=>string;move:Mutate;pending:boolean;online:boolean;viewSeat:string;changeSeat:(id:string)=>void;onCue:()=>void;beat:string;offlineWait:string;controls?:ReactNode}){
 const [step,setStep]=useState<Stage>("choose"),[ti,setTi]=useState(0),[ai,setAi]=useState(0),[rotation,rotate]=useState(0),[loc,setLoc]=useState<Point>(),[at,setAt]=useState<Point|null>(null),[sheet,setSheet]=useState<"nature"|"goals"|null>(null),[refresh,setRefresh]=useState<number[]>([]),[method,setMethod]=useState<"mix"|"redraw">("mix"),[mixT,setMixT]=useState(0),[mixA,setMixA]=useState(0);
 const player=game.players.find(p=>p.seatId===viewSeat)??game.players[0],self=game.players.find(p=>p.seatId===mine),active=game.activeSeatId===mine&&!!self&&game.phase==="playing",can=active&&online&&!pending,ownBoard=player?.seatId===mine;
 const pair=game.market[ti],animal=game.market[ai]?.animal,sites=player?.board??[],myBoard=self?.board??[],stage=active&&ownBoard?step:"watch";
 const sending=useRef(false);
 const fx=usePlacedPieces(game,player?.seatId??"",matchKey,receipt,motion,online);
 const revised=game.market.map(o=>o.tile.id+o.animal).join("|");
 useEffect(()=>{setStep("choose");setLoc(undefined);setAt(null);rotate(0);setSheet(null);setRefresh([])},[game.turn,game.activeSeatId,revised]);
 if(!player||!pair||!animal)return <div className="ca-empty">正在整理栖息地…</div>;
 const ghost=loc&&step!=="choose"&&stage!=="watch"&&ownBoard?{q:loc.q,r:loc.r,tile:pair.tile,rotation,animal:null}:undefined;
 const showAnimal=stage==="review"&&at;
 const rendered=sites.map(s=>showAnimal&&keyOf(s)===keyOf(at!)?{...s,animal}:s),drawGhost=ghost&&showAnimal&&keyOf(ghost)===keyOf(at!)?{...ghost,animal}:ghost,targets=ghost?inhabit([...myBoard,ghost],animal):[];
 const choices=border(myBoard),joins=matchingSeams(myBoard,ghost),accepted=fx.recent?.seatId===player.seatId?fx.recent:undefined;
 const acceptedSite=accepted&&player.board.find(c=>keyOf(c)===keyOf(accepted.position));
 function nextStep(){if(!ghost||!can)return;if(targets.length>1){setAt(null);setStep("animal")}else{setAt(targets[0]??null);setStep("review")}onCue()}
 function wild(){setAt(null);setStep("review");onCue()}
 function choose(t:number,a=t){if(!can)return;setTi(t);setAi(a);setLoc(undefined);setAt(null);rotate(0);setStep("tile");changeSeat(mine!);setSheet(null);onCue()}
 function tap(p:Point){if(!can||!ownBoard)return;if(step==="tile"&&choices.some(v=>keyOf(v)===keyOf(p))){setLoc(p);onCue()}if(step==="animal"&&targets.some(v=>keyOf(v)===keyOf(p))){setAt(p);setStep("review");onCue()}}
 async function submit(){if(!can||!loc||sending.current)return;sending.current=true;fx.pin(pair.tile.id);try{const ok=await move({type:"place",tileIndex:ti,tokenIndex:ai,...loc,rotation:rotation as 0|1|2|3|4|5,wildlifeAt:at});if(ok){setStep("choose");setLoc(undefined);setAt(null)}else fx.unpin()}finally{sending.current=false}}
 function nature(){setRefresh([]);setMixT(0);setMixA(0);setMethod("mix");setSheet("nature")}
 const watch=!active||!ownBoard;const msg=offlineWait||(watch?(active?"正在看其他人的保护地":"等待"+name(game.activeSeatId??"")+"选择"):(step==="choose"?"挑一组栖息地和动物":step==="tile"?(loc?describeSeams(joins):"点地图上的虚线格，先试拼"):step==="animal"?("为"+fauna[animal]+"挑一格；有 "+targets.length+" 处可住"):(at?(targets.length===1?"已预选唯一落点":"已选好落点")+"，确认后入住":targets.length?"这只"+fauna[animal]+"将放归":"没有标着"+fauna[animal]+"的空地，可以放归")));
 return <div className="ca-desk" ref={fx.root} data-ca-stage={stage} data-ca-options={ghost?targets.length:undefined}><CaMap seamSite={ghost?keyOf(ghost):acceptedSite?keyOf(acceptedSite):undefined} seams={ghost?joins:matchingSeams(sites,acceptedSite)} displaySeam={ghost?"preview":"accepted"} releaseCue={!!receipt&&!receipt.wildlifeAt&&receipt.seatId===player.seatId} board={rendered} candidates={choices} tokenSpots={targets} ghost={drawGhost} target={showAnimal||undefined} stage={stage} showBoard={player.seatId} onPoint={tap} note={beat} focusName={name(player.seatId)} label={player.board.length+" 块地 · "+player.board.filter(s=>s.animal).length+" 只动物"}/>
 <aside className="ca-field">{controls}<div className="ca-field-head"><div><small>野外补给</small><h2>{stage==="choose"||stage==="watch"?"今日可选":"本次选择"}</h2></div><button className="ca-smallbtn" type="button" onClick={()=>setSheet("goals")}>计分卡</button></div>
 {(stage==="choose"||stage==="watch")?<div className="ca-offers">{game.market.map((p,i)=><button key={p.tile.id} type="button" className="ca-offer" data-tile={p.tile.id} data-slot={i} data-beast={p.animal} disabled={!can} onClick={()=>choose(i)} aria-label={"选择第"+(i+1)+"组："+[...new Set(p.tile.edges)].map(l=>lands[l]).join("、")+"与"+fauna[p.animal]}>
 <span className="ca-pair-num">0{i+1}</span><div className="ca-offer-tile"><TileIcon tile={p.tile}/></div><span className="ca-offer-animal"><AnimalIcon animal={p.animal}/><b>{fauna[p.animal]}</b></span></button>)}</div>:
 <div className="ca-kept"><TileIcon tile={pair.tile} rotation={rotation}/><span><small>第 {ti+1} 组 · {rotation*60}°</small><b>{[...new Set(pair.tile.edges)].map(l=>lands[l]).join(" · ")}</b></span><AnimalIcon animal={animal}/><span><small>第 {ai+1} 组动物</small><b>{fauna[animal]}</b></span></div>}
 {stage!=="choose"&&stage!=="watch"&&<div className="ca-allows">地块可住：{pair.tile.allows.map(a=>fauna[a]).join("、")}{pair.tile.keystone?" · 入住得自然标记":""}</div>}
 <div className="ca-instruction" aria-live="polite"><span>{watch?"观察中":step==="choose"?"第一步":step==="tile"?"第二步":step==="animal"?"第三步":"确认"}</span><strong>{msg}</strong></div>
 {active&&!ownBoard&&<button className="ca-primary" onClick={()=>changeSeat(mine!)}>回我的保护地</button>}
 {!watch&&step==="choose"&&<div className="ca-options">{!!self?.nature&&<button type="button" onClick={nature} disabled={!can}>使用自然标记 · {self.nature}</button>}{game.canClearTriple&&<button type="button" disabled={!can} onClick={()=>void move({type:"clear-triple"})}>免费更换三只同类</button>}{!self?.nature&&!game.canClearTriple&&<span>同色边可以连成片；不同色也能拼。</span>}</div>}
 {!watch&&step==="tile"&&<div className="ca-actions"><button onClick={()=>{setLoc(undefined);setStep("choose")}}>重选</button><button disabled={!can} onClick={()=>{rotate((rotation+1)%6);onCue()}} aria-label={`顺时针旋转六十度，当前${rotation*60}度`}>↻ 旋转</button><button className="ca-primary" data-ca-next="animal" disabled={!loc||!can} onClick={nextStep}>{!loc?"先选拼地位置":targets.length===0?"查看放归":targets.length===1?"预看唯一落点":"选择动物落点"}</button></div>}
 {!watch&&step==="animal"&&<div className="ca-actions"><button type="button" onClick={()=>setStep("tile")}>调整地块</button><button type="button" data-ca-release="true" onClick={wild}>放归动物</button></div>}
 {!watch&&step==="review"&&<div className="ca-actions"><button type="button" onClick={()=>{setAt(null);setStep(targets.length>1?"animal":"tile")}}>{targets.length>1?"更改落点":"调整地块"}</button>{at?<button type="button" data-ca-release="true" onClick={wild}>改为放归</button>:targets.length>0&&<button type="button" onClick={nextStep}>{targets.length===1?"恢复安置":"改为安置"}</button>}<button data-ca-submit="true" className="ca-primary" disabled={!can} onClick={()=>void submit()}>{pending?"正在记录…":at?"确认安置":"确认放归"}</button></div>}
 </aside>
 {sheet==="goals"&&<Sheet title="本局计分" close={()=>setSheet(null)}><Goals game={game}/></Sheet>}
 {sheet==="nature"&&!!self&&<Sheet title="使用自然标记" close={()=>setSheet(null)}><p>你有 {self.nature} 个。只有完成操作时才会扣除。</p><div className="ca-plain-tabs"><button aria-pressed={method==="mix"} onClick={()=>setMethod("mix")}>跨组挑选</button><button aria-pressed={method==="redraw"} onClick={()=>setMethod("redraw")}>更换动物</button></div>
 {method==="mix"?<><h3>挑一块地</h3><div className="ca-picks">{game.market.map((p,i)=><button key={p.tile.id} aria-pressed={mixT===i} onClick={()=>setMixT(i)}><TileIcon tile={p.tile}/>第 {i+1} 组</button>)}</div><h3>再挑一只动物</h3><div className="ca-picks">{game.market.map((p,i)=><button key={i} aria-pressed={mixA===i} onClick={()=>setMixA(i)}><AnimalIcon animal={p.animal}/>{fauna[p.animal]}</button>)}</div><button className="ca-primary" disabled={!can} onClick={()=>choose(mixT,mixA)}>{mixT===mixA?"用原配对（不消耗）":"选这两件 · 用一个标记"}</button></>:
 <><p>选中要更换的动物；地块留在原位。</p><div className="ca-picks">{game.market.map((p,i)=><button key={i} aria-pressed={refresh.includes(i)} onClick={()=>setRefresh(old=>old.includes(i)?old.filter(n=>n!==i):[...old,i])}><AnimalIcon animal={p.animal}/>{fauna[p.animal]}</button>)}</div><button className="ca-primary" disabled={!can||!refresh.length} onClick={async()=>{if(await move({type:"refresh",indices:refresh}))setSheet(null)}}>用一个标记，更换 {refresh.length} 只</button></>}</Sheet>}
 </div>;
}
