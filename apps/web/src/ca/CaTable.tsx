import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CaAction, CaView } from "../../../../packages/shared/src/ca/engine.ts";
import type { LandmarkCard } from "../../../../packages/shared/src/ca/landmark-types.ts";
import { corridorGroups, eligibleLandmarks } from "../../../../packages/shared/src/ca/landmark-scoring.ts";
import { fauna, lands, TileIcon, AnimalIcon, type Point } from "./ca-art.tsx";
import { CaMap,border,inhabit,keyOf } from "./CaMap.tsx";
import type {CaLastPlacement} from "../../../../packages/shared/src/ca-protocol.ts";
import {matchingSeams,describeSeams} from "./ca-experience.ts";
import {usePlacedPieces} from "./ca-motion.ts";
import { Sheet,Goals } from "./CaPanels.tsx";
import { LandmarkSetup } from "./CaLandmarkSetup.tsx";
import { LandmarkCards, LandmarkStamp } from "./CaLandmarkCards.tsx";
import { LandmarkTrail } from "./CaLandmarkTrail.tsx";
import "./ca-landmark-table.css";
type Stage="choose"|"tile"|"animal"|"review";
type Mutate=(a:CaAction)=>Promise<boolean>;
export function Table({game,mine,name,move,pending,online,viewSeat,changeSeat,onCue,beat,offlineWait,controls,receipt,matchKey,motion}:{receipt?:CaLastPlacement;matchKey:string;motion:boolean;game:CaView;mine:string|null;name:(id:string)=>string;move:Mutate;pending:boolean;online:boolean;viewSeat:string;changeSeat:(id:string)=>void;onCue:()=>void;beat:string;offlineWait:string;controls?:ReactNode}){
 const [step,setStep]=useState<Stage>("choose"),[ti,setTi]=useState(0),[ai,setAi]=useState(0),[rotation,rotate]=useState(0),[loc,setLoc]=useState<Point>(),[at,setAt]=useState<Point|null>(null),[sheet,setSheet]=useState<"nature"|"goals"|"claim"|"landmarks"|null>(null),[landmarkId,setLandmarkId]=useState<string|null>(),[refresh,setRefresh]=useState<number[]>([]),[method,setMethod]=useState<"mix"|"redraw">("mix"),[mixT,setMixT]=useState(0),[mixA,setMixA]=useState(0);
 const player=game.players.find(p=>p.seatId===viewSeat)??game.players[0],self=game.players.find(p=>p.seatId===mine),active=game.activeSeatId===mine&&!!self&&game.phase==="playing",can=active&&online&&!pending,ownBoard=player?.seatId===mine;
 const pair=game.market[ti],animal=game.market[ai]?.animal,sites=player?.board??[],myBoard=self?.board??[],stage=active&&ownBoard?step:"watch";
 const sending=useRef(false);
 const fx=usePlacedPieces(game,player?.seatId??"",matchKey,receipt,motion,online);
 const revised=game.market.map(o=>o.tile.id+o.animal).join("|");
 const setup=game.landmarks?.setupTiles;
 const setupKey=setup?.map(tile=>tile.id).join("|");
 useEffect(()=>{setStep("choose");setLoc(undefined);setAt(null);rotate(0);setLandmarkId(undefined);setSheet(null);setRefresh([])},[matchKey,game.turn,game.activeSeatId,revised,setupKey]);
 if(player&&setup&&game.landmarks&&game.activeSeatId)return <>
  <LandmarkSetup key={matchKey+"|"+setupKey+"|"+game.activeSeatId} tiles={setup} player={player} activeSeatId={game.activeSeatId} firstSeatId={game.landmarks.firstSeatId} seats={game.players.length} mine={mine} name={name} changeSeat={changeSeat} move={move} pending={pending} online={online} onCue={onCue} offlineWait={offlineWait} controls={controls} onGoals={()=>setSheet("goals")}/>
  {sheet==="goals"&&<Sheet title="本局计分" close={()=>setSheet(null)}><Goals game={game}/></Sheet>}
 </>;
 if(!player||!pair||!animal)return <div className="ca-empty">正在整理栖息地…</div>;
 const place=loc&&step!=="choose"&&stage!=="watch"&&ownBoard?{q:loc.q,r:loc.r,tile:pair.tile,rotation,animal:null}:undefined;
 const eligible=place&&mine?eligibleLandmarks(game,mine,place.tile,place.q,place.r,place.rotation):[];
 const landmark=eligible.find(c=>c.id===landmarkId);
 const landmarkDecision=eligible.length>0&&(landmarkId===null||!!landmark);
 const ghost=place&&landmark?{...place,landmark}:place;
 const claimed=player.board.flatMap(c=>c.landmark?[c.landmark]:[]);
 const showAnimal=stage==="review"&&at;
 const rendered=sites.map(s=>showAnimal&&keyOf(s)===keyOf(at!)?{...s,animal}:s),drawGhost=ghost&&showAnimal&&keyOf(ghost)===keyOf(at!)?{...ghost,animal}:ghost,targets=ghost?inhabit([...myBoard,ghost],animal):[];
 const choices=border(myBoard),joins=matchingSeams(myBoard,ghost),accepted=fx.recent?.seatId===player.seatId?fx.recent:undefined;
 const acceptedSite=accepted&&player.board.find(c=>keyOf(c)===keyOf(accepted.position));
 const story=!ghost&&fx.story?.receipt.seatId===mine?fx.story:null;
 const stampSite=story?.motion&&accepted?.turn===story.receipt.turn?keyOf(story.receipt.position):undefined;
 const highlight=ghost&&landmark?new Set(corridorGroups([...myBoard,ghost],landmark.habitat).find(group=>group.some(c=>keyOf(c)===keyOf(ghost)))?.map(keyOf)):story?.corridor;
 function enterAnimal(mark?:LandmarkCard){
  if(!can||!place)return;
  const next=inhabit([...myBoard,mark?{...place,landmark:mark}:place],animal!);
  if(next.length>1){setAt(null);setStep("animal")}else{setAt(next[0]??null);setStep("review")}onCue();
 }
 function nextStep(){
  if(!place||!can)return;
  if(step==="tile"&&eligible.length&&!landmarkDecision){setSheet("claim");onCue();return}
  enterAnimal(landmark);
 }
 function chooseLandmark(card?:LandmarkCard){
  if(!can||!place||(card&&!eligible.some(c=>c.id===card.id)))return;
  setLandmarkId(card?.id??null);setSheet(null);enterAnimal(card);
 }
 function wild(){setAt(null);setStep("review");onCue()}
 function choose(t:number,a=t){if(!can)return;setTi(t);setAi(a);setLoc(undefined);setAt(null);setLandmarkId(undefined);rotate(0);setStep("tile");changeSeat(mine!);setSheet(null);onCue()}
 function tap(p:Point){if(!can||!ownBoard)return;if(step==="tile"&&choices.some(v=>keyOf(v)===keyOf(p))){if(!loc||keyOf(loc)!==keyOf(p))setLandmarkId(undefined);setLoc(p);onCue()}if(step==="animal"&&targets.some(v=>keyOf(v)===keyOf(p))){setAt(p);setStep("review");onCue()}}
 async function submit(){if(!can||!loc||sending.current)return;if(landmarkId&&!landmark){setLandmarkId(undefined);setAt(null);setStep("tile");return}sending.current=true;fx.pin(pair.tile.id,landmark?{...loc,seatId:mine!,cardId:landmark.id,rotation}:undefined);try{const ok=await move({type:"place",tileIndex:ti,tokenIndex:ai,...loc,rotation,wildlifeAt:at,...(landmark?{landmarkCardId:landmark.id}:{})});if(ok){setStep("choose");setLoc(undefined);setAt(null);setLandmarkId(undefined)}else fx.unpin()}finally{sending.current=false}}
 function nature(){setRefresh([]);setMixT(0);setMixA(0);setMethod("mix");setSheet("nature")}
 const watch=!active||!ownBoard;
 const retargetLandmark=stage==="tile"&&landmarkDecision&&can;
 const msg=offlineWait||(watch?(active?"正在看其他人的保护地":"等待"+name(game.activeSeatId??"")+"选择"):(step==="choose"?"挑一组栖息地和动物":step==="tile"?(loc?(eligible.length?[...new Set(eligible.map(c=>lands[c.habitat]))].join("、")+"接成至少五块，可以建地标":describeSeams(joins)):"点地图上的虚线格，先试拼"):step==="animal"?("为"+fauna[animal]+"挑一格；有 "+targets.length+" 处可住"):(at?(targets.length===1?"已预选唯一落点":"已选好落点")+"，确认后入住":targets.length?"这只"+fauna[animal]+"将放归":landmark?"新地块留给地标，其他空地不适合这只"+fauna[animal]+"。":"没有标着"+fauna[animal]+"的空地，可以放归")));
 return <div className="ca-desk" ref={fx.root} data-ca-expansion={!!game.landmarks||undefined} data-ca-landmark-draft={landmark?.id} data-ca-stage={stage} data-ca-options={ghost?targets.length:undefined}><CaMap highlight={highlight} stampSite={stampSite} seamSite={ghost?keyOf(ghost):acceptedSite?keyOf(acceptedSite):undefined} seams={ghost?joins:matchingSeams(sites,acceptedSite)} displaySeam={ghost?"preview":"accepted"} releaseCue={!story&&!!receipt&&!receipt.wildlifeAt&&receipt.seatId===player.seatId} board={rendered} candidates={choices} tokenSpots={targets} ghost={drawGhost} target={showAnimal||undefined} stage={stage} showBoard={player.seatId} onPoint={tap} note={landmark?"地标预览 · 确认后才建成":story?<LandmarkTrail key={story.receipt.turn} story={story}/>:beat} focusName={name(player.seatId)} label={player.board.length+" 块地 · "+player.board.filter(s=>s.animal).length+" 只动物"}/>
 <aside className="ca-field">{controls}<div className="ca-field-head"><div><small>野外补给</small><h2>{stage==="choose"||stage==="watch"?"今日可选":"本次选择"}</h2></div><span className="ca-field-keys">{game.landmarks&&<button className="ca-smallbtn" type="button" data-ready={eligible.length>0||undefined} aria-haspopup="dialog" onClick={()=>{setSheet(retargetLandmark?"claim":"landmarks");onCue()}}>{retargetLandmark?"改选地标":"地标"}</button>}<button className="ca-smallbtn" type="button" onClick={()=>setSheet("goals")}>计分卡</button></span></div>
 {(stage==="choose"||stage==="watch")?<div className="ca-offers">{game.market.map((p,i)=><button key={p.tile.id} type="button" className="ca-offer" data-tile={p.tile.id} data-slot={i} data-beast={p.animal} disabled={!can} onClick={()=>choose(i)} aria-label={"选择第"+(i+1)+"组："+[...new Set(p.tile.edges)].map(l=>lands[l]).join("、")+"与"+fauna[p.animal]}>
 <span className="ca-pair-num">0{i+1}</span><div className="ca-offer-tile"><TileIcon tile={p.tile}/></div><span className="ca-offer-animal"><AnimalIcon animal={p.animal}/><b>{fauna[p.animal]}</b></span></button>)}</div>:
 <div className="ca-kept"><TileIcon tile={pair.tile} rotation={rotation}/><span><small>第 {ti+1} 组 · {rotation*60}°</small><b>{[...new Set(pair.tile.edges)].map(l=>lands[l]).join(" · ")}</b></span><AnimalIcon animal={animal}/><span><small>第 {ai+1} 组动物</small><b>{fauna[animal]}</b></span></div>}
 {stage!=="choose"&&stage!=="watch"&&<div className="ca-allows">{landmark?<span className="ca-landmark-draft"><LandmarkStamp habitat={landmark.habitat}/><span><b>预览 · {lands[landmark.habitat]}地标</b> · 动物请另选空格</span></span>:<>地块可住：{pair.tile.allows.map(a=>fauna[a]).join("、")}{pair.tile.keystone?" · 入住得自然标记":""}</>}</div>}
 <div className="ca-instruction" aria-live="polite"><span>{watch?"观察中":step==="choose"?"第一步":step==="tile"?"第二步":step==="animal"?"第三步":"确认"}</span><strong>{msg}</strong></div>
 {active&&!ownBoard&&<button className="ca-primary" onClick={()=>changeSeat(mine!)}>回我的保护地</button>}
 {!watch&&step==="choose"&&<div className="ca-options">{!!self?.nature&&<button type="button" onClick={nature} disabled={!can}>使用自然标记 · {self.nature}</button>}{game.canClearTriple&&<button type="button" disabled={!can} onClick={()=>void move({type:"clear-triple"})}>免费更换三只同类</button>}{!self?.nature&&!game.canClearTriple&&<span>同色边可以连成片；不同色也能拼。</span>}</div>}
 {!watch&&step==="tile"&&<div className="ca-actions"><button onClick={()=>{setLoc(undefined);setLandmarkId(undefined);setStep("choose")}}>重选</button><button disabled={!can} onClick={()=>{rotate((rotation+1)%6);setLandmarkId(undefined);onCue()}} aria-label={`顺时针旋转六十度，当前${rotation*60}度`}>↻ 旋转</button><button className="ca-primary" data-ca-next={eligible.length&&!landmarkDecision?"landmark":"animal"} disabled={!loc||!can} onClick={nextStep}>{!loc?"先选拼地位置":eligible.length&&!landmarkDecision?"选择或跳过地标":landmarkDecision&&targets.length>0?"继续安置动物":targets.length===0?"查看放归":targets.length===1?"预看唯一落点":"选择动物落点"}</button></div>}
 {!watch&&step==="animal"&&<div className="ca-actions"><button type="button" onClick={()=>setStep("tile")}>调整地块</button><button type="button" data-ca-release="true" onClick={wild}>放归动物</button></div>}
 {!watch&&step==="review"&&<div className="ca-actions"><button type="button" onClick={()=>{setAt(null);setStep(targets.length>1?"animal":"tile")}}>{targets.length>1?"更改落点":"调整地块"}</button>{at?<button type="button" data-ca-release="true" onClick={wild}>改为放归</button>:targets.length>0&&<button type="button" onClick={nextStep}>{targets.length===1?"恢复安置":"改为安置"}</button>}<button data-ca-submit="true" className="ca-primary" disabled={!can} onClick={()=>void submit()}>{pending?"正在记录…":landmark?(at?"建地标并安置":"建地标并放归"):at?"确认安置":"确认放归"}</button></div>}
 </aside>
 {sheet==="claim"&&game.landmarks&&<Sheet title="要在新地块建地标吗？" close={()=>setSheet(null)}><LandmarkCards supply={game.landmarks} eligible={eligible} selected={landmarkId} disabled={!can||watch} onChoose={chooseLandmark} onSkip={()=>chooseLandmark()}/></Sheet>}
 {sheet==="landmarks"&&game.landmarks&&<Sheet title="地标目标" close={()=>setSheet(null)}><LandmarkCards supply={game.landmarks} owned={claimed}/></Sheet>}
 {sheet==="goals"&&<Sheet title="本局计分" close={()=>setSheet(null)}><Goals game={game}/></Sheet>}
 {sheet==="nature"&&!!self&&<Sheet title="使用自然标记" close={()=>setSheet(null)}><p>你有 {self.nature} 个。只有完成操作时才会扣除。</p><div className="ca-plain-tabs"><button aria-pressed={method==="mix"} onClick={()=>setMethod("mix")}>跨组挑选</button><button aria-pressed={method==="redraw"} onClick={()=>setMethod("redraw")}>更换动物</button></div>
 {method==="mix"?<><h3>挑一块地</h3><div className="ca-picks">{game.market.map((p,i)=><button key={p.tile.id} aria-pressed={mixT===i} onClick={()=>setMixT(i)}><TileIcon tile={p.tile}/>第 {i+1} 组</button>)}</div><h3>再挑一只动物</h3><div className="ca-picks">{game.market.map((p,i)=><button key={i} aria-pressed={mixA===i} onClick={()=>setMixA(i)}><AnimalIcon animal={p.animal}/>{fauna[p.animal]}</button>)}</div><button className="ca-primary" disabled={!can} onClick={()=>choose(mixT,mixA)}>{mixT===mixA?"用原配对（不消耗）":"选这两件 · 用一个标记"}</button></>:
 <><p>选中要更换的动物；地块留在原位。</p><div className="ca-picks">{game.market.map((p,i)=><button key={i} aria-pressed={refresh.includes(i)} onClick={()=>setRefresh(old=>old.includes(i)?old.filter(n=>n!==i):[...old,i])}><AnimalIcon animal={p.animal}/>{fauna[p.animal]}</button>)}</div><button className="ca-primary" disabled={!can||!refresh.length} onClick={async()=>{if(await move({type:"refresh",indices:refresh}))setSheet(null)}}>用一个标记，更换 {refresh.length} 只</button></>}</Sheet>}
 </div>;
}
