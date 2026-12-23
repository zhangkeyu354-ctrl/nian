import { useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from "react";
import type { CaAction, CaView } from "../../../../packages/shared/src/ca/engine.ts";
import type { LandmarkCard } from "../../../../packages/shared/src/ca/landmark-types.ts";
import { corridorGroups, eligibleLandmarks } from "../../../../packages/shared/src/ca/landmark-scoring.ts";
import { fauna, lands, TileIcon, AnimalIcon, type Point, type Land } from "./ca-art.tsx";
import { CaMap,border,inhabit,keyOf,type SpotGain } from "./CaMap.tsx";
import { wildlifeScore } from "../../../../packages/shared/src/ca/scoring.ts";
import type { Cell } from "../../../../packages/shared/src/ca/types.ts";
import { bindDrag } from "./ca-drag.ts";
import { sfxPick, sfxSnap, sfxTurnTile } from "./ca-sfx.ts";
import type {CaLastPlacement} from "../../../../packages/shared/src/ca-protocol.ts";
import {matchingSeams,describeSeams} from "./ca-experience.ts";
import {usePlacedPieces} from "./ca-motion.ts";
import type {PlacementEcho} from "./ca-placement-echo.ts";
import {useTableGestures} from "./ca-table-gestures.ts";
import { Sheet,Goals } from "./CaPanels.tsx";
import { LandmarkSetup } from "./CaLandmarkSetup.tsx";
import { LandmarkCards } from "./CaLandmarkCards.tsx";
import { CaQuickSupply } from "./CaQuickSupply.tsx";
import { LandmarkTrail } from "./CaLandmarkTrail.tsx";
import "./ca-landmark-table.css";
import "./ca-map-priority.css";
import { ScoringSlip } from "./CaScoringSlip.tsx";
import { CaOpponentMaps } from "./CaOpponentMaps.tsx";
import "./ca-natural-table.css";
type Stage="choose"|"tile"|"animal"|"review";
type Mutate=(a:CaAction)=>Promise<boolean>;
export function Table({game,mine,name,move,pending,online,viewSeat,changeSeat,onCue,beat,offlineWait,controls,receipt,matchKey,motion,firstTip,dismissFirstTip,auxFeedback}:{auxFeedback?:PlacementEcho|null;firstTip?:ReactNode;dismissFirstTip?:()=>void;receipt?:CaLastPlacement;matchKey:string;motion:boolean;game:CaView;mine:string|null;name:(id:string)=>string;move:Mutate;pending:boolean;online:boolean;viewSeat:string;changeSeat:(id:string)=>void;onCue:()=>void;beat:string;offlineWait:string;controls?:ReactNode}){
 const [step,setStep]=useState<Stage>("choose"),[ti,setTi]=useState(0),[ai,setAi]=useState(0),[rotation,rotate]=useState(0),[loc,setLoc]=useState<Point>(),[at,setAt]=useState<Point|null>(null),[sheet,setSheet]=useState<"nature"|"goals"|"claim"|"landmarks"|null>(null),[landmarkId,setLandmarkId]=useState<string|null>(),[refresh,setRefresh]=useState<number[]>([]),[method,setMethod]=useState<"mix"|"redraw">("mix"),[mixT,setMixT]=useState(0),[mixA,setMixA]=useState(0);
 const player=game.players.find(p=>p.seatId===viewSeat)??game.players[0],self=game.players.find(p=>p.seatId===mine),active=game.activeSeatId===mine&&!!self&&game.phase==="playing",can=active&&online&&!pending,ownBoard=player?.seatId===mine;
 const pair=game.market[ti],animal=game.market[ai]?.animal,sites=player?.board??[],myBoard=self?.board??[],stage=active&&ownBoard?step:"watch";
 const sending=useRef(false),dragged=useRef(false),dropLive=useRef<()=>void>(undefined);
 const gainMemo=useRef<{key:string;map:Map<string,SpotGain>}>(undefined);
 useEffect(()=>()=>dropLive.current?.(),[]);
 // 电脑上按 R 或在地图上滚滚轮，试拼的地块就转 60 度
 const twistRef=useRef<()=>void>(undefined);
 useEffect(()=>{
  let at=0;
  const spin=()=>{const now=performance.now();if(now-at<170)return;at=now;twistRef.current?.()};
  const key=(e:KeyboardEvent)=>{if((e.key==="r"||e.key==="R")&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!(e.target instanceof HTMLInputElement)&&!document.querySelector("dialog[open]"))spin()};
  const wheel=(e:WheelEvent)=>{if(!e.ctrlKey&&!e.metaKey&&Math.abs(e.deltaY)>3&&e.target instanceof Element&&e.target.closest(".ca-desk .ca-map-frame"))spin()};
  addEventListener("keydown",key);addEventListener("wheel",wheel,{passive:true});
  return()=>{removeEventListener("keydown",key);removeEventListener("wheel",wheel)};
 },[]);
 const fx=usePlacedPieces(game,player?.seatId??"",mine,matchKey,receipt,motion,online);
 const handFeel=useTableGestures(fx.root,motion&&online,matchKey);
 const revised=game.market.map(o=>o.tile.id+o.animal).join("|");
 const setup=game.landmarks?.setupTiles;
 const setupKey=setup?.map(tile=>tile.id).join("|");
 useEffect(()=>{setStep("choose");setLoc(undefined);setAt(null);rotate(0);setLandmarkId(undefined);setSheet(null);setRefresh([])},[matchKey,game.turn,game.activeSeatId,revised,setupKey]);
 if(player&&setup&&game.landmarks&&game.activeSeatId)return <>
  <LandmarkSetup key={matchKey+"|"+setupKey+"|"+game.activeSeatId} tiles={setup} player={player} activeSeatId={game.activeSeatId} firstSeatId={game.landmarks.firstSeatId} seats={game.players.length} mine={mine} name={name} changeSeat={changeSeat} move={move} pending={pending} online={online} onCue={onCue} offlineWait={offlineWait} controls={controls} feedback={ownBoard?auxFeedback:null} motion={motion&&online} firstTip={firstTip} dismissFirstTip={dismissFirstTip} onGoals={()=>setSheet("goals")}/>
  {sheet==="goals"&&<Sheet title="本局计分" close={()=>setSheet(null)}><Goals game={game}/></Sheet>}
 </>;
 if(!player||!pair||!animal)return <div className="ca-empty">正在整理栖息地…</div>;
 const place=loc&&step!=="choose"&&stage!=="watch"&&ownBoard?{q:loc.q,r:loc.r,tile:pair.tile,rotation,animal:null}:undefined;
 const eligible=place&&mine?eligibleLandmarks(game,mine,place.tile,place.q,place.r,place.rotation):[];
 const landmark=eligible.find(c=>c.id===landmarkId);
 const landmarkDecision=eligible.length>0&&(landmarkId===null||!!landmark);
 const ghost=place&&landmark?{...place,landmark}:place;
 const drafted=stage==="tile"||stage==="animal"||stage==="review";
 const claimed=player.board.flatMap(c=>c.landmark?[c.landmark]:[]);
 const showAnimal=stage==="review"&&at;
 const rendered=sites.map(s=>showAnimal&&keyOf(s)===keyOf(at!)?{...s,animal}:s),drawGhost=ghost&&showAnimal&&keyOf(ghost)===keyOf(at!)?{...ghost,animal}:ghost,targets=ghost?inhabit([...myBoard,ghost],animal):[];
 const choices=border(myBoard),joins=matchingSeams(myBoard,ghost),accepted=fx.recent?.seatId===player.seatId?fx.recent:undefined;
 const acceptedSite=accepted&&player.board.find(c=>keyOf(c)===keyOf(accepted.position));
 const story=!ghost&&fx.story?.receipt.seatId===mine?fx.story:null;
 const offeredLands=[...new Set(eligible.map(c=>c.habitat))], touchingLands=[...new Set(joins.map(j=>j.land))];
 const connect=(land:Land)=>ghost?corridorGroups([...myBoard,ghost],land).find(group=>group.some(c=>keyOf(c)===keyOf(ghost)))??[]:[];
 const trialLand=landmark?.habitat??(offeredLands.length===1?offeredLands[0]:offeredLands.length===0&&touchingLands.length===1?touchingLands[0]:undefined);
 const trialRoute=trialLand?connect(trialLand):[];
 const highlight=ghost?(trialRoute.length>1?new Set(trialRoute.map(keyOf)):undefined):story?.corridor;
 const trace=ghost&&trialLand&&trialRoute.length>1?{at:ghost,land:trialLand,count:trialRoute.length,run:false}:
   story?{at:story.receipt.position,land:story.habitat,count:story.corridor.size,run:!!story.motion}:undefined;
 const reach=offeredLands.map(h=>lands[h]+" "+connect(h).length+" 块").join(" · ");
 const mapNote=landmark?"试拼 · "+lands[landmark.habitat]+"地标未落地":
   trialLand&&trialRoute.length>1?"试拼 · "+lands[trialLand]+"连成 "+trialRoute.length+" 块":
   story?<LandmarkTrail key={story.receipt.turn} story={story}/>:beat||(step==="choose"?firstTip:undefined);
 // 每个落点放上这只动物会加几分、能不能拿到松果：直接写在格子上
 const spotGains=(()=>{
  if(!ghost||!targets.length)return undefined;
  const key=[matchKey,game.turn,animal,ti,rotation,keyOf(ghost),landmark?.id].join("|");
  if(gainMemo.current?.key===key)return gainMemo.current.map;
  const full=[...myBoard,ghost] as Cell[],was=wildlifeScore(full,animal!,game.cards[animal!],game.mode),map=new Map<string,SpotGain>();
  for(const spot of targets){const k=keyOf(spot);
   map.set(k,{points:wildlifeScore(full.map(c=>keyOf(c)===k?{...c,animal:animal!}:c),animal!,game.cards[animal!],game.mode)-was,cone:spot.tile.keystone});}
  gainMemo.current={key,map};return map;
 })();
 const quick=step==="tile"&&can&&ghost&&(!eligible.length||landmarkDecision)?targets.filter(p=>keyOf(p)!==keyOf(ghost)):undefined;
 function twist(){if(!can||step!=="tile"||!loc||dragged.current)return;rotate(n=>(n+1)%6);setLandmarkId(undefined);sfxTurnTile();handFeel.rotate()}
 function goQuick(p:Point){if(!can||!quick)return;setAt({q:p.q,r:p.r});setStep("review");sfxSnap()}
 /** 按住供给里的一组拖到地图上：地块吸到最近的空格；选动物时拖的是动物；按住试拼的地块也能挪 */
 function grab(e:PE<Element>,slot:number|null){
  if(!can||(slot===null&&!ownBoard))return;
  const animalMode=slot!==null&&(step==="animal"||step==="review")&&slot===ai&&targets.length>0;
  const root=fx.root.current;if(!root)return;
  dropLive.current?.();let spot="",from=slot!==null&&!animalMode&&!(step==="tile"&&slot===ti)?"fresh":"again";
  const offer=slot===null?null:root.querySelector(`.ca-offer[data-slot="${slot}"]`);
  dropLive.current=bindDrag(e.nativeEvent,{
   ghosts:animalMode?[offer?.querySelector(".ca-offer-animal svg")]:slot===null?[]:[offer?.querySelector(".ca-offer-tile svg"),offer?.querySelector(".ca-offer-animal svg")],
   spots:()=>root.querySelectorAll<SVGGElement>(animalMode?".ca-map-frame [data-target]":".ca-map-frame [data-open]"),
   start(){dragged.current=true;dismissFirstTip?.();
    if(animalMode){setAt(null);setStep("animal")}
    else if(slot!==null&&from==="fresh"){choose(slot)}
   },
   over(el){
    const key=el?.getAttribute(animalMode?"data-point":"data-open")??"";
    if(!key||key===spot)return;spot=key;const [q,r]=key.split(",").map(Number);sfxSnap();
    if(!animalMode){setLoc(old=>{if(!old||keyOf(old)!==key)setLandmarkId(undefined);return {q,r}})}
   },
   end(el){
    setTimeout(()=>{dragged.current=false},30);
    if(animalMode){if(el&&spot){const [q,r]=spot.split(",").map(Number);setAt({q,r});setStep("review")}}
    else if(from==="fresh"&&!el){setLoc(undefined);setStep("choose")}
   },
  });
 }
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
 function choose(t:number,a=t){if(!can)return;dismissFirstTip?.();setTi(t);setAi(a);if(!drafted)setLoc(undefined);setAt(null);setLandmarkId(undefined);rotate(0);setStep("tile");changeSeat(mine!);setSheet(null);sfxPick();handFeel.take(t,a)}
 function tap(p:Point){if(!can||!ownBoard)return;if(step==="tile"&&choices.some(v=>keyOf(v)===keyOf(p))){if(!loc||keyOf(loc)!==keyOf(p))setLandmarkId(undefined);setLoc(p);sfxSnap()}if(step==="animal"&&targets.some(v=>keyOf(v)===keyOf(p))){setAt(p);setStep("review");sfxSnap()}}
 async function submit(){if(!can||!loc||sending.current)return;if(landmarkId&&!landmark){setLandmarkId(undefined);setAt(null);setStep("tile");return}sending.current=true;fx.pin(pair.tile.id,landmark?{...loc,seatId:mine!,cardId:landmark.id,rotation}:undefined);try{const ok=await move({type:"place",tileIndex:ti,tokenIndex:ai,...loc,rotation,wildlifeAt:at,...(landmark?{landmarkCardId:landmark.id}:{})});if(ok){setStep("choose");setLoc(undefined);setAt(null);setLandmarkId(undefined)}else{fx.unpin();handFeel.reject()}}finally{sending.current=false}}
 function nature(){setRefresh([]);setMixT(0);setMixA(0);setMethod("mix");setSheet("nature")}
 const watch=!active||!ownBoard;
 const retargetLandmark=stage==="tile"&&landmarkDecision&&can;
 const msg=offlineWait||(watch?(active?"正在看其他人的保护地":"等待"+name(game.activeSeatId??"")+"选择"):(step==="choose"?"轮到你：挑一组，或直接拖上地图":step==="tile"?(loc?(eligible.length?reach+"，可建一座地标":describeSeams(joins)):"拖到地图上，或点一个虚线格"):step==="animal"?("为"+fauna[animal]+"挑一格；有 "+targets.length+" 处可住"):(at?(targets.length===1?"已预选唯一落点":"已选好落点")+"，确认后入住":targets.length?"这只"+fauna[animal]+"将放归":landmark?"新地块留给地标，其他空地不适合这只"+fauna[animal]+"。":"没有标着"+fauna[animal]+"的空地，可以放归")));
 return <div className="ca-desk ca-mapfirst ca-natural-table" data-ca-mapfirst="true" ref={fx.root} data-ca-expansion={!!game.landmarks||undefined} data-ca-landmark-draft={landmark?.id} data-ca-stage={stage} data-my-turn={active||undefined} data-ca-options={ghost?targets.length:undefined}><CaMap tabletop gains={spotGains} mineHead={ownBoard} quick={quick} onQuick={goQuick} onTwist={can&&step==="tile"?twist:undefined} onGrab={e=>grab(e,null)} motion={motion&&online} drawerOpen={sheet==="claim"} feedback={fx.feedback??(ownBoard?auxFeedback:null)} trace={trace} highlight={highlight} seamSite={ghost?keyOf(ghost):acceptedSite?keyOf(acceptedSite):undefined} seams={ghost?joins:matchingSeams(sites,acceptedSite)} displaySeam={ghost?"preview":"accepted"} releaseCue={!story&&!!receipt&&!receipt.wildlifeAt&&receipt.seatId===player.seatId} board={rendered} candidates={choices} tokenSpots={targets} ghost={drawGhost} target={showAnimal||undefined} stage={stage} showBoard={player.seatId} onPoint={tap} note={mapNote} focusName={name(player.seatId)} label={player.board.length+" 块地 · "+player.board.filter(s=>s.animal).length+" 只动物"}/>
 <aside className="ca-field ca-mapfirst-field">
  {controls}
  <CaQuickSupply game={game} mine={mine} focus={viewSeat} name={name} move={move} online={online} pending={pending}/>
  <div className="ca-ridge-head">
   <div className="ca-ridge-step">
    <small className="ca-ridge-heading">野外供给</small>
    <div className="ca-instruction" aria-live="polite"><span>{watch?"观察":step==="choose"?"挑选":step==="tile"?"试拼":step==="animal"?"安置":"确认"}</span><strong>{msg}</strong></div>
   </div>
   <span className="ca-field-keys ca-ridge-reference">
    {game.landmarks&&<button className="ca-smallbtn" type="button" data-ready={eligible.length>0||undefined} aria-haspopup="dialog" onClick={()=>{setSheet(retargetLandmark?"claim":"landmarks");onCue()}}>{retargetLandmark?"改选地标":"地标"}</button>}
    <button className="ca-smallbtn" type="button" onClick={()=>setSheet("goals")}>计分卡</button>
   </span>
  </div>
  <div className="ca-offers ca-ridge-market" aria-label="桌上四组供给">
   {game.market.map((p,i)=>{
    const hasTile=drafted&&ti===i,hasAnimal=drafted&&ai===i;
    const label=[...new Set(p.tile.edges)].map(land=>lands[land]).join("、");
    const picked=hasTile?(hasAnimal?"both":"terrain"):hasAnimal?"wildlife":undefined;
    const detail=hasTile&&hasAnimal?"，已选此组":hasTile?"，已选地块":hasAnimal?"，已选动物":"";
    return <button key={p.tile.id} type="button" className="ca-offer" data-tile={p.tile.id} data-slot={i}
     data-beast={p.animal} data-picked={picked} data-idle={drafted&&!picked||undefined} disabled={!can} onPointerDown={e=>grab(e,i)} onClick={()=>{if(!dragged.current&&!(drafted&&hasTile))choose(i)}}
     aria-label={"选择第"+(i+1)+"组："+label+"与"+fauna[p.animal]+detail}>
      <span className="ca-offer-tile" data-ca-market-tile={hasTile||undefined}><TileIcon tile={p.tile} rotation={hasTile?rotation:0}/></span>
      <span className="ca-offer-animal" data-ca-market-animal={hasAnimal||undefined}><AnimalIcon animal={p.animal}/></span>
      <span className="ca-ridge-caption"><span>{label.replaceAll("、","·")}</span><b>{fauna[p.animal]}</b></span>
    </button>;
   })}
  </div>
  <div className="ca-ridge-action">
 {active&&!ownBoard&&<button className="ca-primary" onClick={()=>changeSeat(mine!)}>回我的保护地</button>}
 {!watch&&step==="choose"&&<div className="ca-options">{!!self?.nature&&<button type="button" onClick={nature} disabled={!can}>使用自然标记 · {self.nature}</button>}{game.canClearTriple&&<button type="button" disabled={!can} onClick={()=>void move({type:"clear-triple"})}>免费更换三只同类</button>}{!self?.nature&&!game.canClearTriple&&<span>同类边才会连片，异色边也能拼。</span>}</div>}
 {!watch&&step==="tile"&&<div className="ca-actions"><button onClick={()=>{setLoc(undefined);setLandmarkId(undefined);setStep("choose")}}>重选</button><button disabled={!can} onClick={()=>{rotate((rotation+1)%6);setLandmarkId(undefined);sfxTurnTile();handFeel.rotate()}} aria-label={`顺时针旋转六十度，当前${rotation*60}度`}>↻ 旋转</button><button className="ca-primary" data-ca-next={eligible.length&&!landmarkDecision?"landmark":"animal"} disabled={!loc||!can} onClick={nextStep}>{!loc?"先选拼地位置":eligible.length&&!landmarkDecision?"选择或跳过地标":landmarkDecision&&targets.length>0?"继续安置动物":targets.length===0?"查看放归":targets.length===1?"预览"+fauna[animal]+"入住":"选择"+fauna[animal]+"落点"}</button></div>}
 {!watch&&step==="animal"&&<div className="ca-actions"><button type="button" onClick={()=>setStep("tile")}>调整地块</button><button type="button" data-ca-release="true" onClick={wild}>放归动物</button></div>}
 {!watch&&step==="review"&&<div className="ca-actions"><button type="button" onClick={()=>{setAt(null);setStep(targets.length>1?"animal":"tile")}}>{targets.length>1?"更改落点":"调整地块"}</button>{at?<button type="button" data-ca-release="true" onClick={wild}>改为放归</button>:targets.length>0&&<button type="button" onClick={nextStep}>{targets.length===1?"恢复安置":"改为安置"}</button>}<button data-ca-submit="true" className="ca-primary" disabled={!can} onClick={()=>void submit()}>{pending?"正在记录…":landmark?(at?"建地标并安置":"建地标并放归"):at?"确认安置":"确认放归"}</button></div>}
  {watch&&(!active||ownBoard)&&<small>可以查看地图；轮到自己时再挑供给。</small>}
  </div>
  <div className="ca-side-journal" data-has-peeks={game.players.some(p=>p.seatId!==mine)||undefined}>
   <CaOpponentMaps players={game.players} mine={mine} viewSeat={viewSeat} name={name} onView={changeSeat}/>
   <ScoringSlip game={game} focus={drafted?animal:undefined}/>
  </div>
 </aside>
 {sheet==="claim"&&game.landmarks&&<Sheet title="要在新地块建地标吗？" close={()=>setSheet(null)}><LandmarkCards supply={game.landmarks} eligible={eligible} selected={landmarkId} disabled={!can||watch} onChoose={chooseLandmark} onSkip={()=>chooseLandmark()}/></Sheet>}
 {sheet==="landmarks"&&game.landmarks&&<Sheet title="地标目标" close={()=>setSheet(null)}><LandmarkCards supply={game.landmarks} owned={claimed}/></Sheet>}
 {sheet==="goals"&&<Sheet title="本局计分" close={()=>setSheet(null)}><Goals game={game}/></Sheet>}
 {sheet==="nature"&&!!self&&<Sheet title="使用自然标记" close={()=>setSheet(null)}><p>你有 {self.nature} 个。只有完成操作时才会扣除。</p><div className="ca-plain-tabs"><button aria-pressed={method==="mix"} onClick={()=>setMethod("mix")}>跨组挑选</button><button aria-pressed={method==="redraw"} onClick={()=>setMethod("redraw")}>更换动物</button></div>
 {method==="mix"?<><h3>挑一块地</h3><div className="ca-picks">{game.market.map((p,i)=><button key={p.tile.id} aria-pressed={mixT===i} onClick={()=>setMixT(i)}><TileIcon tile={p.tile}/>第 {i+1} 组</button>)}</div><h3>再挑一只动物</h3><div className="ca-picks">{game.market.map((p,i)=><button key={i} aria-pressed={mixA===i} onClick={()=>setMixA(i)}><AnimalIcon animal={p.animal}/>{fauna[p.animal]}</button>)}</div><button className="ca-primary" disabled={!can} onClick={()=>choose(mixT,mixA)}>{mixT===mixA?"用原配对（不消耗）":"选这两件 · 用一个标记"}</button></>:
 <><p>选中要更换的动物；地块留在原位。</p><div className="ca-picks">{game.market.map((p,i)=><button key={i} aria-pressed={refresh.includes(i)} onClick={()=>setRefresh(old=>old.includes(i)?old.filter(n=>n!==i):[...old,i])}><AnimalIcon animal={p.animal}/>{fauna[p.animal]}</button>)}</div><button className="ca-primary" disabled={!can||!refresh.length} onClick={async()=>{if(await move({type:"refresh",indices:refresh}))setSheet(null)}}>用一个标记，更换 {refresh.length} 只</button></>}</Sheet>}
 </div>;
}
