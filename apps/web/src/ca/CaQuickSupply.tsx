import { useId, useState } from "react";
import type { CaAction, CaView, MarketPair } from "../../../../packages/shared/src/ca/engine.ts";
import { eligibleQuickLandmarks } from "../../../../packages/shared/src/ca/engine.ts";
import type { LandmarkCard } from "../../../../packages/shared/src/ca/landmark-types.ts";
import { QUICK_RULE_SOURCE, type QuickBlock, type QuickView } from "../../../../packages/shared/src/ca/quick.ts";
import { AnimalIcon, TileIcon, fauna, lands, type Point } from "./ca-art.tsx";
import { CaMap, border, inhabit, keyOf } from "./CaMap.tsx";
import { Sheet } from "./CaPanels.tsx";
import { LandmarkCards } from "./CaLandmarkCards.tsx";
import "./ca-quick-supply.css";

const waitText: Record<QuickBlock, string> = {
  "no-seat": "旁观时只能查看。",
  ended: "对局已结算。",
  setup: "先完成额外原生地准备。",
  "first-market": "完成首次市场行动后可补放。",
  "last-market": "最后一次市场行动后不可补放。",
  "your-market": "现在轮到你挑公共市场，上一空档已结束。",
  used: "这个空档已补放过一组。",
  empty: "五组个人供应已用完。",
};
type Supply = QuickView["seats"][number];
type Props = { game: CaView; mine: string | null; focus: string; name: (id: string) => string;
  move: (a: CaAction) => Promise<boolean>; online: boolean; pending: boolean };
const describe = (p:MarketPair) => [...new Set(p.tile.edges)].map(h=>lands[h]).join("、")+"与"+fauna[p.animal];

export function CaQuickSupply({ game, mine, focus, name, move, online, pending }: Props) {
  const [open,setOpen]=useState(false),[inspection,setInspection]=useState("");
  const stocks=game.quick?.seats;
  if(!stocks)return null;
  const own=stocks.find(s=>s.seatId===mine), displayed=own??stocks.find(s=>s.seatId===focus);
  if(!displayed)return null;
  const inspected=stocks.find(s=>s.seatId===inspection)??displayed;
  return <div className="ca-options">
    <button type="button" data-ca-quick-open aria-haspopup="dialog" onClick={()=>{setInspection("");setOpen(true)}}>
      {own?"个人供应":name(displayed.seatId)+"的个人供应"} · {displayed.pairs.length}/{game.quick!.bonusLimit} 组
    </button>
    {own?.window.ticket&&<small>这个空档可补放一组</small>}
    {open&&<Sheet title="快速局 · 个人供应" close={()=>setOpen(false)}>
      <label>查看公开供应<select data-ca-quick-inspect value={inspected.seatId} onChange={e=>setInspection(e.target.value)}>
        {stocks.map(s=><option key={s.seatId} value={s.seatId}>{name(s.seatId)}{s.seatId===mine?"（我）":""}</option>)}
      </select></label>
      <SupplyEditor key={inspected.seatId+":"+(inspected.window.ticket?.afterMarket??inspected.window.blocked)+":"+(inspected.window.ticket?.revision??"")}
        game={game} own={inspected.seatId===mine} supply={inspected} name={name(inspected.seatId)}
        enabled={online&&!pending} move={move} close={()=>setOpen(false)} />
    </Sheet>}
  </div>;
}
type EditorProps={game:CaView;own:boolean;supply:Supply;name:string;enabled:boolean;move:Props["move"];close:()=>void};
type Stage="choose"|"swap"|"tile"|"landmark"|"animal"|"review";
function SupplyEditor({game,own,supply,name,enabled,move,close}:EditorProps){
  const [step,stage]=useState<Stage>("choose"),[pairId,setPair]=useState(""),[swaps,setSwaps]=useState<string[]>([]);
  const [location,setLocation]=useState<Point>(),[rotation,setRotation]=useState(0),[at,setAt]=useState<Point|null>(null);
  const [cardId,setCard]=useState<string|null>(null),[notice,setNotice]=useState("");
  const statusId=useId(), player=game.players.find(p=>p.seatId===supply.seatId);
  const ticket=own?supply.window.ticket:null, can=!!ticket&&enabled;
  if(!player)return null;
  const pair=supply.pairs.find(p=>p.tile.id===pairId);
  const offered=pair&&location ? eligibleQuickLandmarks(game,player.seatId,pairId,location.q,location.r,rotation) : [];
  const mark=offered.find(c=>c.id===cardId);
  const trial=pair&&location ? {...location,tile:pair.tile,rotation,animal:null,...(mark?{landmark:mark}:{})}:undefined;
  const targets=trial&&pair?inhabit([...player.board,trial],pair.animal):[];
  const picked=step==="review"&&at&&targets.find(p=>keyOf(p)===keyOf(at));
  const board=player.board.map(pickedCell=>pair&&picked&&keyOf(pickedCell)===keyOf(picked)?{...pickedCell,animal:pair.animal}:pickedCell);
  const ghost=pair&&trial&&picked&&keyOf(trial)===keyOf(picked)?{...trial,animal:pair.animal}:trial;
  const instructions=!own?"个人供应正面朝上，只有原座本人可使用。":
    supply.window.blocked?waitText[supply.window.blocked]:"在自己的两次市场行动之间，只能补放其中一组。";
  function choosePair(id:string){
    if(!can)return;
    setPair(id);setLocation(undefined);setRotation(0);setAt(null);setCard(null);setNotice("");stage("tile");
  }
  function goToAnimal(card?:LandmarkCard){
    if(!can||!pair||!location)return;
    setCard(card?.id??null);
    const draft={...location,tile:pair.tile,rotation,animal:null,...(card?{landmark:card}:{})};
    const cells=inhabit([...player!.board,draft],pair.animal);
    setAt(cells.length===1?cells[0]:null);stage(cells.length>1?"animal":"review");
  }
  async function commit(){
    if(!ticket||!can||!pair||!location)return;
    if(cardId&&!mark){setNotice("该地标已被领取，请重新选择或跳过。");stage(offered.length?"landmark":"tile");return;}
    if(await move({type:"quick-place",ticket,pairId,...location,rotation,wildlifeAt:picked?{q:picked.q,r:picked.r}:null,
      ...(mark?{landmarkCardId:mark.id}:{})}))close();
    else setNotice("未收到补放确认。请先核对棋盘与剩余配对，再决定是否重试。");
  }
  async function exchange(){
    if(!can||!ticket||swaps.length!==2)return;
    if(await move({type:"quick-swap",ticket,firstPairId:swaps[0],secondPairId:swaps[1]}))stage("choose");
    else setNotice("未收到交换确认。请先核对配对和剩余标记，再决定是否重试。");
  }
  return <>
    <p className="ca-callout" id={statusId}>{instructions}</p>
    {notice&&<p role="status">{notice}</p>}
    {(step==="choose"||step==="swap")&&<>
      <div className="ca-picks">{supply.pairs.map(p=><button type="button" key={p.tile.id} data-ca-quick-pair={p.tile.id}
        aria-label={(step==="swap"?"交换":"选择")+describe(p)} aria-describedby={!can?statusId:undefined}
        aria-pressed={step==="swap"?swaps.includes(p.tile.id):undefined} disabled={!can}
        onClick={()=>step==="swap"?setSwaps(old=>old.includes(p.tile.id)?old.filter(x=>x!==p.tile.id):[...old.slice(-1),p.tile.id]):choosePair(p.tile.id)}>
        <TileIcon tile={p.tile}/><AnimalIcon animal={p.animal}/><small>{describe(p)}</small>
      </button>)}</div>
      {step==="choose"&&own&&<button type="button" data-ca-quick-swap disabled={!can||player.nature<1||supply.pairs.length<2}
        onClick={()=>{setSwaps([]);stage("swap")}}>交换两只动物 · 1 枚自然标记</button>}
      {step==="swap"&&<div className="ca-actions"><button type="button" onClick={()=>stage("choose")}>返回配对</button>
        <button type="button" className="ca-primary" data-ca-quick-swap-submit disabled={!can||swaps.length!==2||player.nature<1}
          onClick={()=>void exchange()}>确认交换 · 用 1 枚自然标记</button></div>}
    </>}
    {step==="landmark"&&game.landmarks&&<>
      <p>新地块已连成合规栖息地，可建地标，也可跳过。</p>
      {offered.length?<LandmarkCards supply={game.landmarks} eligible={offered} disabled={!can}
        onChoose={goToAnimal} onSkip={()=>goToAnimal()}/>:<button type="button" onClick={()=>goToAnimal()}>继续安置动物</button>}
      <button type="button" onClick={()=>stage("tile")}>返回试拼</button>
    </>}
    {pair&&step!=="choose"&&step!=="swap"&&step!=="landmark"&&<>
      <p>{step==="tile"?"点虚线格试拼，可旋转。":step==="animal"?"为"+fauna[pair.animal]+"选一个合法空格，也可放归。":
        (at?"将安置":"将放归")+fauna[pair.animal]+(mark?"，并建成"+lands[mark.habitat]+"地标":"")}</p>
      <div data-ca-quick-map>
        <CaMap board={board} candidates={border(player.board)} tokenSpots={targets} ghost={ghost} target={picked||null}
          stage={can?step:"watch"} showBoard={player.seatId} focusName={name} label={describe(pair)}
          onPoint={p=>{if(!can)return;if(step==="tile"){setLocation(p);setCard(null);setNotice("");}
            if(step==="animal"&&targets.some(t=>keyOf(t)===keyOf(p))){setAt(p);stage("review");}}}/>
      </div>
      <div className="ca-actions">
        <button type="button" onClick={()=>step==="tile"?stage("choose"):stage("tile")}>{step==="tile"?"重选配对":"调整地块"}</button>
        {step==="tile"&&<>
          <button type="button" disabled={!can} onClick={()=>{setRotation(n=>(n+1)%6);setCard(null)}}>旋转 60°</button>
          <button type="button" className="ca-primary" data-ca-quick-next disabled={!location||!can}
            onClick={()=>offered.length?stage("landmark"):goToAnimal()}>{offered.length?"选择或跳过地标":"继续安置动物"}</button>
        </>}
        {step==="animal"&&targets.length>0&&<button type="button" data-ca-quick-release disabled={!can}
          onClick={()=>{setAt(null);stage("review")}}>放归动物</button>}
        {step==="review"&&<>
          {at?<button type="button" data-ca-quick-release disabled={!can} onClick={()=>setAt(null)}>改为放归</button>:
            targets.length>0&&<button type="button" disabled={!can}
              onClick={()=>targets.length===1?setAt(targets[0]):stage("animal")}>改为安置</button>}
          <button type="button" data-ca-quick-submit className="ca-primary" disabled={!can}
            onClick={()=>void commit()}>{picked?"确认补放并安置":"确认补放并放归"}</button>
        </>}
      </div>
    </>}
    <a href={QUICK_RULE_SOURCE} target="_blank" rel="noopener noreferrer">官方快速局规则 · 第 4 页</a>
  </>;
}
