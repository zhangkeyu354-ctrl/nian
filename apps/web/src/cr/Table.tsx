/** 胡闹咖啡厅的牌桌。整局一屏看全；谁走了哪、端了什么由 stage.ts 排队演。做法见 docs/coffee-rush/画面.md。 */
import {useEffect,useRef,useState,type CSSProperties} from "react";
import {count,equal,grid,ingredients,preview,score,upgrades,type Count,type Ingredient,type Order,type Play,type Upgrade} from "../../../../packages/coffee/src/engine.ts";
import {CUP_MS,STEP_MS,serveBeats} from "../../../../packages/coffee/src/show.ts";
import {cakeNames,cakeText} from "../../../../packages/coffee/src/cake.ts";
import type {CrAction,CrSnapshot,CrView} from "../../../../packages/coffee/src/protocol.ts";
import {soundOn,setSoundOn} from "../drawing/feel.ts";
import {RollingNumber,useTurnAlert} from "../feel/index.ts";
import {Bag,CatFace,CatPawn,Coin,Cup,Drink,Guest,Ingr,SEAT,Sky,Slip,bagText,names} from "./Art.tsx";
import {CakeArt,CakeDiscard,CakeGlyph,CakeHand,Sheet,TilePicker,UpgradePay,cakeImprove,cakePayment,payOptions,payText,tileText} from "./cake-ui.tsx";
import {addBags,fly,inside,size,useStaged} from "./stage.ts";
import {buzz,cue} from "./sfx.ts";
import {Final} from "./Final.tsx";
import {Rules} from "./Rules.tsx";

export type Send=(a:CrAction)=>Promise<string|null>;
type Seat=CrView["seats"][number];
const css=(o:Record<`--${string}`,string|number>)=>o as CSSProperties;
const mood=(tab:number)=>tab;
const left=(tab:number)=>tab===3?"这回合不做就走":"还等 "+(4-tab)+" 回合";
/** 相邻格 */
const near=(a:number,b:number,diagonal:boolean)=>{const x=Math.abs(a%4-b%4),y=Math.abs(Math.floor(a/4)-Math.floor(b/4));return x+y===1||diagonal&&x===1&&y===1;};

/** 流水账里的一句话 */
export const tell=(p:Play,who:(i:number)=>string)=>line(p,who).replace(/你 /g,"你");
function line(p:Play,who:(i:number)=>string){
 const me=who(p.seat);
 switch(p.kind){
 case "place":return `${me} 站到「${names[grid[p.cell]]}」，拿了 1 份`;
 case "route":return `${me} 走了 ${p.cells.length} 格，拿到 ${bagText(addBags(...p.gains,p.extra))||"空气"}`;
 case "pour":return `${me} 把原料倒进了杯子`;
 case "upgrade":return `${me} 升级了「${cakeImprove[p.pick]}」`;
 case "cake":return `${me} 用了「${cakeNames[p.card]}」：${cakeText[p.card]}`;
 case "trade":return `${me} 用 2 张蛋糕卡换了 1 枚冲刺币`;
 case "serve":return [p.drinks.length?`${me} 端出 ${p.drinks.map(d=>d.name).join("、")}`:`${me} 没有端出饮品`,...p.dispatch.map(d=>`${who(d.seat)} 多了 ${d.count} 单`),p.refill?`${me} 自己多了 ${p.refill} 单`:"",p.angry.length?`气走 ${p.angry.length} 位客人`:"",p.rescue?`大家都没单了，下一位补 ${p.rescue} 单`:""].filter(Boolean).join("，");
 }
}

export function Table({snap,act,busy:netBusy,party,host,sync}:{snap:CrSnapshot;act:Send;busy:boolean;party:boolean;host:boolean;sync:React.ReactNode}){
 const {s,play,fresh}=useStaged(snap);
 const g=s.view??snap.view!,me=s.players.findIndex(x=>x.id===s.mySeat),done=g.phase==="finished";
 const [sheet,setSheet]=useState<null|"menu"|"upgrade"|number>(null);
 const booted=useRef(false);useEffect(()=>{const t=window.setTimeout(()=>{booted.current=true;},900);return()=>window.clearTimeout(t);},[]);
 const [wasOver]=useState(done);
 const progress=done?1:g.closed?.95:Math.min(.92,1-g.remaining/Math.max(1,(snap.settings.cake?90:80)-g.seats.length*2-1));
 return <>
  {done?<Final s={s} g={g} me={me} live={!wasOver} host={host} party={party} busy={netBusy||!fresh} again={()=>void act({type:"RESTART"})} menu={()=>setSheet("menu")}/>
   :<Desk key={s.match} s={s} g={g} me={me} act={act} play={play} fresh={fresh} netBusy={netBusy} progress={progress} open={setSheet} booted={booted} party={party} sync={sync}/>}
  <Menu shown={sheet==="menu"} close={()=>setSheet(null)} s={s} g={g}/>
  {typeof sheet==="number"&&g.seats[sheet]&&<SeatSheet s={s} g={g} i={sheet} me={me} close={()=>setSheet(null)}/>}
  {sheet==="upgrade"&&me>=0&&!done&&<UpgradeSheet g={g} p={g.seats[me]} live={fresh&&me===g.turn} busy={netBusy} go={a=>void act(a)} close={()=>setSheet(null)}/>}
 </>;
}

type Draft={key:string;path:number[];plan:Count[];empty:boolean[];store:Count};
const blank=(key:string):Draft=>({key,path:[],plan:[{},{},{}],empty:[false,false,false],store:{}});

function Desk({s,g,me,act,play,fresh,netBusy,progress,open,booted,party,sync}:{s:CrSnapshot;g:CrView;me:number;act:Send;play:Play|null;fresh:boolean;netBusy:boolean;progress:number;open:(x:null|"menu"|"upgrade"|number)=>void;booted:React.RefObject<boolean>;party:boolean;sync:React.ReactNode}){
 const p:Seat|undefined=g.seats[me],mine=me>=0&&me===g.turn,choosing=!!g.cake?.choose?.length;
 const [sending,setSending]=useState(false),busy=netBusy||sending||!fresh,live=mine&&!choosing&&!busy;
 const who=(i:number)=>i===me?"你":s.players[i]?.name??"";
 const app=()=>document.querySelector("main.cr-app"),el=(q:string)=>app()?.querySelector(q);

 /* 自己这一步的草稿；换了阶段自动作废 */
 const key=[s.match,g.round,g.turn,g.phase,g.seats.map(x=>x.pawns.length).join("")].join(":");
 const [held,setHeld]=useState(()=>blank(key)),draft=held.key===key?held:blank(key);
 const edit=(f:(d:Draft)=>Partial<Draft>)=>setHeld(h=>{const d=h.key===key?h:blank(key);return {...d,...f(d)};});
 const [pawnPick,setPawn]=useState(0),[cup,setCup]=useState(0),[focus,setFocus]=useState<number|null>(null),[say,setSay]=useState("");
 /** 哪张单由哪只杯子端；没指定的自动配最急的 */
 const [picks,setPicks]=useState<{key:string;map:Record<number,number|null>}>({key:"",map:{}});
 const turnKey=s.match+":"+g.round+":"+g.turn,pick=picks.key===turnKey?picks.map:{};
 useEffect(()=>setSay(""),[key]);
 const no=(t:string)=>{setSay(t);cue("reject");buzz([12,40,12]);};

 const pinned=g.cake?.fx.held,pawns=p?.pawns??[],pawn=pinned===pawnPick&&pawns.length===2?1-pinned:Math.min(pawnPick,Math.max(0,pawns.length-1));
 const routing=mine&&g.phase==="route",pouring=mine&&g.phase==="pour",ordering=mine&&g.phase==="order",placing=mine&&g.phase==="place"&&!choosing;
 const diagonal=!!p?.upgrades.includes("diagonal")||!!g.cake?.fx.diagonal;
 const {path,plan,empty,store}=draft;
 const look=(cells:number[])=>{try{return preview(g,pawn,cells);}catch{return null;}};
 const trip=routing&&path.length?look(path):null,bonus=g.cake?.fx.bonus??{};

 /* 杯子、托盘 */
 const canStore=pouring&&!!p?.upgrades.includes("storage"),stock=pouring?addBags(g.tray,p?.storage):{};
 const rest:Count={};for(const k of ingredients){const n=count(stock,k)-plan.reduce((a,b)=>a+count(b,k),0)-count(store,k);if(n>0)rest[k]=n;}
 const cups:Count[]=(p?.cups??[]).map((b,i)=>pouring?addBags(empty[i]?{}:b,plan[i]):b);
 const orders=[3,2,1,0].flatMap(i=>(p?.orders[i]??[]).map(o=>({o,i})));
 const assign:(Order|null)[]=[null,null,null];
 if(pouring||ordering){
  const free=(o:Order)=>!assign.includes(o);
  for(const c of [0,1,2]){const uid=pick[c];if(uid==null)continue;const t=orders.find(x=>x.o.uid===uid);if(t&&equal(cups[c],t.o.needs))assign[c]=t.o;}
  for(const c of [0,1,2])if(!assign[c]&&pick[c]!==null)assign[c]=orders.find(t=>free(t.o)&&equal(cups[c],t.o.needs))?.o??null;
 }
 const ready=assign.filter(Boolean).length;
 const wasReady=useRef(0);useEffect(()=>{if(pouring&&ready>wasReady.current){cue("ready");buzz([10,30,14]);}wasReady.current=pouring?ready:0;},[ready,pouring]);
 /** 这张单倒进哪只杯子最合适 */
 const home=(o:Order)=>{
  let best=-1,value=-1;
  cups.forEach((c,i)=>{if(assign[i]&&assign[i]!==o||!inside(c,o.needs))return;const v=size(c)*2+(i===cup?1:0);if(v>value){value=v;best=i;}});
  return best;
 };
 const lack=(o:Order,i:number)=>{const out:Count={};for(const k of ingredients){const n=count(o.needs,k)-count(cups[i]??{},k);if(n>0)out[k]=n;}return out;};
 const focused=orders.find(x=>x.o.uid===focus),wanted=focused&&(routing||placing||!mine)?lack(focused.o,home(focused.o)):{};

 /* 走路线 */
 const setPath=(next:number[],n=next.length)=>{edit(()=>({path:next}));setSay("");cue("step",Math.max(0,n-1));buzz(6);};
 const back=()=>{edit(d=>({path:d.path.slice(0,-1)}));setSay("");cue("undo");};
 const at=path.at(-1)??pawns[pawn];
 const far=routing?reach(g,pawn,path,at,diagonal,wanted):new Map<number,number[]>();
 const stepTo=(c:number)=>{
  if(!live)return;
  const other=pawns.findIndex((x,i)=>x===c&&i!==pawn);
  if(path.at(-1)===c)return back();
  if(other>=0&&!path.length&&!near(at,c,diagonal)){if(other===pinned)return no("这名店员这回合当帮手，不能走");setPawn(other);cue("tap");return;}
  if(near(at,c,diagonal)){const r=look([...path,c]);if(!r)return no("冲刺币不够，走不了更远了");return setPath([...path,c]);}
  const way=far.get(c);
  if(way)return setPath([...path,...way]);
  no(path.length>=3?"免费的 3 步走完了，再走每步花 1 枚冲刺币":"太远了，走不到");
 };
 const place=async(c:number)=>{
  if(!live)return;
  if(g.seats.some(x=>x.pawns.includes(c)))return no("这格有人站了");
  const to=cups.findIndex(x=>!size(x)),target=size(cups[cup]??{})&&to>=0?to:cup;
  const cell=el(`[data-cell="${c}"] .cr-ing`);
  if(!await run({type:"PLACE",cell:c,cup:target}))fly(cell,el(`[data-cup="${target}"]`),{end:.4});
 };
 const run=async(a:CrAction)=>{setSending(true);const e=await act(a);setSending(false);if(e){cue("reject");setSay(e);}return e;};

 /* 按着拖出一条路线 */
 const drag=useRef<{id:number;moved:boolean}|null>(null),skip=useRef(false);
 const cellAt=(e:React.PointerEvent)=>{
  const c=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-cell]");if(!c)return null;
  const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  return x>.14&&x<.86&&y>.14&&y<.86?Number(c.dataset.cell):null;
 };
 const boardDown=(e:React.PointerEvent)=>{
  if(!live||!routing||e.button)return;skip.current=false;
  const c=cellAt(e),i=c===null?-1:pawns.indexOf(c);
  if(c===null||c!==at&&(i<0||i===pinned))return;
  if(i>=0&&i!==pawn&&!path.length)setPawn(i);
  if(c===at||i>=0&&!path.length)drag.current={id:e.pointerId,moved:false};
 };
 const boardMove=(e:React.PointerEvent)=>{
  const d=drag.current;if(!d||d.id!==e.pointerId||!live)return;
  const c=cellAt(e);if(c===null||c===at)return;
  if(path.length&&c===(path.at(-2)??pawns[pawn])){d.moved=skip.current=true;return back();}
  if(path.length>=3||!near(at,c,diagonal))return;
  d.moved=skip.current=true;setPath([...path,c]);
 };
 const boardUp=()=>{drag.current=null;};

 /* 倒料 */
 const add=(k:Ingredient,to:number,from?:Element|null)=>{
  if(!live||!pouring||!count(rest,k))return;
  if(to===3){if(size(store)>=2)return no("储物格最多放 2 份");edit(d=>({store:addBags(d.store,{[k]:1})}));cue("tap");fly(from,el("[data-cup='3']"),{ms:260});return;}
  setSay("");fly(from,el(`[data-cup="${to}"]`),{ms:280,end:.5});
  edit(d=>({plan:d.plan.map((b,i)=>i===to?addBags(b,{[k]:1}):b)}));
  cue(k==="water"?"water":k==="ice"?"ice":"pour");buzz(8);
 };
 const token=(k:Ingredient)=>el(`[data-token="${k}"] .cr-ing`);
 const tapTicket=(o:Order)=>{
  if(!mine||routing||placing||!live){cue("tap");setFocus(focus===o.uid?null:o.uid);return;}
  const holder=assign.indexOf(o);
  if(holder>=0){setPicks({key:turnKey,map:{...pick,[holder]:null}});cue("undo");setSay(`「${o.name}」先不端`);return;}
  const same=cups.findIndex((c,i)=>equal(c,o.needs)&&(pick[i]===null||!assign[i]))>=0?cups.findIndex((c,i)=>equal(c,o.needs)&&(pick[i]===null||!assign[i])):cups.findIndex(c=>equal(c,o.needs));
  if(same>=0){setPicks({key:turnKey,map:{...pick,[same]:o.uid}});setSay("");cue("ready");return;}
  const to=home(o),need=to<0?{}:lack(o,to);
  if(to<0)return no("三只杯子都装了别的，先倒空一只");
  if(!pouring)return no(`「${o.name}」还差 ${bagText(need)}`);
  const got:Count={};for(const k of ingredients){const n=Math.min(count(need,k),count(rest,k));if(n)got[k]=n;}
  if(!size(got))return no(`「${o.name}」还差 ${bagText(need)}，托盘里没有`);
  setCup(to);setSay("");let n=0;
  for(const k of ingredients)for(let j=0;j<count(got,k);j++,n++){fly(token(k),el(`[data-cup="${to}"]`),{ms:300,delay:n*70,end:.5});const d=n*70;window.setTimeout(()=>cue(k==="water"?"water":k==="ice"?"ice":"pour"),d+120);}
  buzz([8,30,8]);edit(d=>({plan:d.plan.map((b,i)=>i===to?addBags(b,got):b)}));
 };
 const pull=useTokenDrag((k,x,y,from)=>{
  const t=document.elementFromPoint(x,y)?.closest<HTMLElement>("[data-cup]")?.dataset.cup;
  if(t===undefined)return;setCup(Number(t)===3?cup:Number(t));add(k,Number(t),from);
 },k=>add(k,toStore&&canStore?3:cup,token(k)));
 const [toStore,setToStore]=useState(false);

 /* 一颗主按钮做到底：倒完直接端出去 */
 const finishPour=async(alone=false)=>{
  const serve=assign.map(o=>o?.uid??null);
  setSending(true);
  let e=await act({type:"POUR",plan,empty,...(canStore?{store}:{})});
  if(!e&&!alone)e=await act(serve.some(x=>x!==null)?{type:"SERVE",orders:serve}:{type:"END"});
  setSending(false);if(e){cue("reject");setSay(e);}else setFocus(null);
 };
 const finishOrder=()=>run(ready?{type:"SERVE",orders:assign.map(o=>o?.uid??null)}:{type:"END"}).then(()=>setFocus(null));
 const go=()=>void run({type:"ROUTE",pawn,cells:path});

 /* 电脑键盘 */
 const keys=useRef<(e:KeyboardEvent)=>void>(()=>{});
 keys.current=e=>{
  if(!live||e.target instanceof HTMLInputElement||e.repeat||[...document.querySelectorAll(".cr-sheet-backdrop")].some(b=>b.getClientRects().length))return;
  const onButton=e.target instanceof HTMLElement&&!!e.target.closest("button,a");
  if(e.key==="Enter"&&!onButton){if(routing&&trip&&!trip.blocked)go();else if(pouring)void finishPour(cakeHeld);else if(ordering)void finishOrder();}
  if(e.key==="Backspace"&&routing&&path.length)back();
  if("123".includes(e.key)&&p){setCup(Number(e.key)-1);setToStore(false);}
 };
 useEffect(()=>{const f=(e:KeyboardEvent)=>keys.current(e);addEventListener("keydown",f);return()=>removeEventListener("keydown",f);},[]);

 /* 轮到我 */
 const myStart=mine&&(g.phase==="route"||placing)&&fresh;
 useTurnAlert(myStart,{sound:false});
 const [bell,setBell]=useState(0),rang=useRef("");
 useEffect(()=>{if(!myStart||rang.current===key)return;rang.current=key;if(g.phase!=="route")return;if(booted.current){cue("turn");setBell(n=>n+1);}},[myStart,key]);

 /* 正在演的那件事 */
 const walk=play?.kind==="route"?play:null,[stepNo,setStepNo]=useState(-1);
 useEffect(()=>{
  setStepNo(-1);if(!walk)return;
  const tray=()=>el("[data-tray]"),ts=walk.cells.map((c,i)=>window.setTimeout(()=>{
   setStepNo(i);cue("walk");
   for(const k of ingredients)for(let j=0;j<Math.min(4,count(walk.gains[i],k));j++)fly(el(`[data-cell="${c}"] .cr-ing`),tray(),{delay:150+j*60,ms:380,size:34,end:.8});
   window.setTimeout(()=>cue("pick",i),190);
  },i*STEP_MS));
  return()=>ts.forEach(clearTimeout);
 },[walk?.n]);
 useEffect(()=>{
  if(!play)return;
  if(play.kind==="place"){const c=el(`[data-cell="${play.cell}"] .cr-ing`);cue("walk");if(play.seat!==me)fly(c,el(`[data-seat="${play.seat}"]`),{end:.4});}
  if(play.kind==="pour"&&play.seat!==me){cue("pour");app()?.querySelectorAll("[data-tray] .cr-ing").forEach((x,i)=>fly(x,el(`[data-seat="${play.seat}"]`),{delay:i*40,ms:340,end:.4}));}
  if(play.kind==="upgrade"){cue("upgrade");buzz(play.seat===me?[14,30,20]:0);}
  if(play.kind==="cake"||play.kind==="trade")cue("cake");
 },[play?.n]);
 const others=walk&&play!.seat!==me?addBags(...walk.gains.slice(0,stepNo+1)):{};
 const tray=mine?walk?addBags(...walk.gains.slice(0,stepNo+1),walk.extra):pouring?rest:{}:walk?others:g.phase==="pour"?g.tray:{};
 const pawnAt=(i:number,a:number,c:number)=>walk&&walk.seat===i&&walk.pawn===a?stepNo<0?walk.from:walk.cells[stepNo]:c;
 const out=play?.kind==="serve"&&play.seat===me?new Map(play.drinks.map((d,i)=>[d.uid,i])):null;
 const cupOut=play?.kind==="serve"&&play.seat===me?new Map(play.drinks.map((d,i)=>[d.cup,i])):null;

 const last=g.plays?.at(-1),cakeHeld=!!p?.cakes?.length;
 const canUp=!!p&&(g.cake?!!cakePayment(p,true):p.done.length>=3)&&!g.locked&&(p.tiles??g.cake?.tiles??upgrades).some(u=>!p.upgrades.includes(u));
 const cost=trip?.cost??0,gain=trip?addBags(trip.tray,bonus):{};
 const guide=say||(choosing?"先挑升级板块":placing?`点一格站上去，顺手拿 1 份原料进杯 ${(size(cups[cup]??{})&&cups.some(x=>!size(x))?cups.findIndex(x=>!size(x)):cup)+1}`
  :routing?trip?.blocked?"这格有人，只能路过，不能停":path.length?path.length<3?`还能免费走 ${3-path.length} 格`:p!.rush>cost?"再走每格花 1 枚冲刺币":"走满了，按「取料」出发":"按住你的店员拖出路线，或者点格子"
  :pouring?size(rest)?"点小票自动倒料，或者把原料拖进杯子":ready?"都倒好了，端出去吧":"倒完了"
  :ordering?ready?"配好的可以端出去了":"没有配好的杯子"
  :play&&me!==play.seat?tell(play,who):g.phase==="discard"&&mine?"蛋糕卡最多留 3 张":`${who(g.turn)}${s.players[g.turn]?.online?"":"（掉线了）"} 正在${{place:"挑位置",route:"想路线",pour:"倒料",order:"出餐",discard:"弃蛋糕卡",finished:""}[g.phase]}`);
 const step=mine&&!choosing?{place:"开门准备",route:"取料",pour:"调饮品",order:"出餐",discard:"收尾",finished:""}[g.phase]:"";

 const n=s.players.length,phase=choosing?"choose":g.phase;
 return <div className={"cr-desk"+(mine?" mine":"")+(booted.current?" live":"")} data-phase={phase} data-players={n}>
  <div className="cr-window"><Sky p={progress}/>
   <header className="cr-top">{!party&&<a className="cr-chip" href="/">‹ 大厅</a>}<p><b>{g.closed?"最后一轮":g.phase==="place"||choosing?"准备开门":`第 ${g.round} 轮`}</b><span>{g.closed?"这轮走完就打烊":`还有 ${g.remaining} 单没来`}</span></p><button type="button" className="cr-chip" onClick={()=>open("menu")}>菜单</button></header>
   <ol className="cr-people" style={css({"--n":n})}>{s.players.map((x,i)=><Person key={x.id} s={s} g={g} i={i} me={me} open={()=>open(i)} play={play}/>)}</ol>
  </div>
  {sync}
  <section className="cr-rail" data-n={orders.length>8?"lots":orders.length>5?"many":orders.length===5?"five":"few"} aria-label="我的小票" style={css({"--t":Math.max(3,Math.min(5,orders.length))})}>
   {orders.length?orders.map(({o,i})=>{const holder=assign.indexOf(o),to=holder>=0?holder:home(o),h=cups[to]??{},served=out?.get(o.uid);
    return <button type="button" key={o.uid} className="cr-ticket" data-uid={o.uid} data-tab={i} data-focus={focus===o.uid||undefined} data-ready={holder>=0||undefined} data-out={served!==undefined||undefined} style={css({"--d":(served??0)*CUP_MS+"ms"})} aria-pressed={holder>=0||focus===o.uid} disabled={!!play} onClick={()=>tapTicket(o)}
     aria-label={`${o.name}，要 ${bagText(o.needs)}，${left(i)}${o.feature?"，特色单，做完得 1 枚冲刺币":""}${o.cake?"，带蛋糕":""}${holder>=0?`，杯 ${holder+1} 配好了`:""}`}>
     <span className="cr-ticket-top"><Guest uid={o.uid} mood={mood(i)}/><span className="cr-wait" aria-hidden="true">{[0,1,2,3].map(b=><i key={b} data-off={b>=4-i||undefined}/>)}</span>{o.feature&&<Coin/>}{o.cake&&<CakeGlyph size={17}/>}</span>
     <strong>{o.name}</strong>
     <span className="cr-needs">{ingredients.flatMap(k=>Array.from({length:count(o.needs,k)},(_,j)=><i key={k+j} data-have={(pouring||ordering||routing)&&j<count(h,k)||undefined}><Ingr k={k}/></i>))}</span>
     {holder>=0&&<em>杯 {holder+1} 好了</em>}</button>;})
    :<p className="cr-no-ticket">{me>=0?"没有小票，歇口气":"你在旁边看"}</p>}
  </section>
  <p className="cr-say" role="status" aria-live="polite">{step&&<b>{step}</b>}<span key={guide} data-warn={!!say||undefined}>{guide}</span></p>
  {p&&<div className="cr-purse"><span className="cr-money" title="冲刺币：第 4 步起每步花 1 枚"><Coin/><b>{p.rush}</b></span><button type="button" className="cr-up" data-can={canUp||undefined} onClick={()=>open("upgrade")}>升级{canUp?<i>可换</i>:<i>{g.cake?p.upgrades.length+" 个":`${Math.min(3,p.done.length)}/3 单`}</i>}</button>{g.cake&&<CakeHand game={g} me={me} live={live} busy={busy} go={a=>void run(a)} tray={g.tray}/>}</div>}
  <div className="cr-shelf"><div className="cr-board" onPointerDown={boardDown} onPointerMove={boardMove} onPointerUp={boardUp} onPointerCancel={boardUp}>
   {grid.map((k,c)=>{
    const steps=path.flatMap((v,i)=>v===c?[i+1]:[]),next=live&&routing&&near(at,c,diagonal),r=next?look([...path,c]):null,open=placing?!g.seats.some(x=>x.pawns.includes(c)):!!r;
    const got=steps.length&&trip?steps.reduce((a,i)=>a+count(trip.gains[i-1],k),0):r?count(r.gains.at(-1)!,k):0,supply=count(g.supply,k);
    return <button type="button" key={c} data-cell={c} data-kind={k} className="cr-cell" data-open={live&&open||undefined} data-far={live&&far.has(c)||undefined} data-coin={r&&r.cost>cost||undefined} data-step={steps.length||undefined} data-want={count(wanted,k)>0||undefined} data-busy={g.seats.some((x,i)=>x.pawns.some((v,a)=>pawnAt(i,a,v)===c))||undefined} data-dry={!supply||undefined}
     disabled={!live||!(routing||placing)} onClick={()=>{if(skip.current){skip.current=false;return;}if(placing)void place(c);else stepTo(c);}}
     aria-label={`${names[k]}，第 ${Math.floor(c/4)+1} 行第 ${c%4+1} 列${steps.length?`，第 ${steps.join("、")} 步`:""}${supply<4?`，剩 ${supply} 份`:""}`}>
     <Ingr k={k}/><span>{names[k]}</span>{supply<4&&<small>{supply?`剩 ${supply}`:"没货了"}</small>}{steps.length>0&&<b>{steps.join("·")}</b>}{got>1&&<em>×{got}</em>}{r&&r.cost>cost&&<Coin/>}</button>;})}
   {path.length>0&&<svg className="cr-path" viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true"><polyline points={[pawns[pawn],...path].map(c=>[(c%4)*100+50,Math.floor(c/4)*100+50].join()).join(" ")}/></svg>}
   {g.seats.flatMap((x,i)=>x.pawns.map((c0,a)=>{const c=pawnAt(i,a,c0),on=i===me&&routing&&a===pawn;return <span key={i+"-"+a} className="cr-pawn" data-on={on||undefined} data-hop={walk?.seat===i&&walk.pawn===a?stepNo%2:undefined} data-pin={i===g.turn&&pinned===a||undefined} style={{left:(c%4)*25+"%",top:Math.floor(c/4)*25+"%"}}><CatPawn seat={i} number={n===2?a+1:undefined}/></span>;}))}
  </div>
  {play&&<Show play={play} g={g} s={s} me={me}/>}
  {bell>0&&<div className="cr-bell" key={bell} aria-hidden="true"><b>轮到你了</b></div>}
  </div>
  {p&&<section className="cr-counter" aria-label="我的杯子" data-pour={pouring||undefined}>
   {cups.map((b,i)=>{const cat=!!assign[i],sel=(pouring||placing)&&cup===i&&!(toStore&&canStore);
    return <div key={i} className="cr-cup" data-cup={i} data-on={sel||undefined} data-ready={cat||undefined} data-out={cupOut?.has(i)||undefined} style={css({"--d":(cupOut?.get(i)??0)*CUP_MS+"ms"})}>
     <button type="button" className="cr-cup-hit" aria-pressed={sel} aria-label={`杯 ${i+1}，${size(b)?bagText(b):"空的"}${cat?`，配好了${assign[i]!.name}`:""}`} onClick={()=>{setCup(i);setToStore(false);cue("tap");}}><Cup bag={b} seat={me} cat={cat||cupOut?.has(i)} fresh={pouring&&size(plan[i])?newest(b,plan[i]):undefined}/></button>
     <span className="cr-cup-tag">{cat?assign[i]!.name:size(b)?`杯 ${i+1}`:"空杯"}</span>
     {live&&pouring&&(size(plan[i])>0?<button type="button" className="cr-cup-act" onClick={()=>{edit(d=>({plan:d.plan.map((x,j)=>j===i?{}:x)}));cue("undo");}}>撤回</button>
      :size(p.cups[i])>0&&<button type="button" className="cr-cup-act" data-dump onClick={()=>{edit(d=>({empty:d.empty.map((x,j)=>j===i?!x:x)}));cue(empty[i]?"undo":"empty");}}>{empty[i]?"不倒了":"倒空"}</button>)}
    </div>;})}
   {(canStore||p.storage&&size(p.storage)>0)&&<button type="button" className="cr-store" data-cup={3} data-on={toStore&&canStore||undefined} disabled={!live||!canStore} onClick={()=>{if(size(store)){edit(()=>({store:{}}));cue("undo");}else setToStore(!toStore);}}><b>储物</b><Bag bag={canStore?store:p.storage??{}}/><small>{canStore?size(store)?"点一下拿回":"最多 2 份":""}</small></button>}
  </section>}
  <footer className="cr-act">
   {placing?<p className="cr-idle"><Ingr k="coffee"/>点上面任意一个空格</p>
   :routing?<><button type="button" className="cr-btn" disabled={!live||!path.length} onClick={back}>退一步</button><button type="button" className="cr-btn primary" disabled={!live||!trip||trip.blocked} onClick={go} data-tray><b>{!path.length?"先走出一条路线":trip?.blocked?"不能停在这格":"取料"}</b>{!!size(walk?tray:gain)&&<Bag bag={walk?tray:gain}/>}{cost>0&&<small><Coin/>−{cost}</small>}</button></>
   :pouring?<><div className="cr-tray" data-tray>{size(rest)?ingredients.filter(k=>count(rest,k)).map(k=><button type="button" key={k} data-token={k} className="cr-token" disabled={!live} {...pull(k)} aria-label={`${names[k]} ${count(rest,k)} 份，放进${toStore&&canStore?"储物格":`杯 ${cup+1}`}`}><Ingr k={k}/>{count(rest,k)>1&&<b>{count(rest,k)}</b>}</button>):<span>托盘空了</span>}</div>
     <button type="button" className="cr-btn primary" data-go={ready||undefined} disabled={!live} onClick={()=>void finishPour(cakeHeld)}><b>{cakeHeld?"倒好了":ready?`端出 ${ready} 杯`:"结束回合"}</b><small>{size(rest)?`剩下 ${size(rest)} 份放回去`:cakeHeld?"接着出餐":ready?"结束回合":"这次不出餐"}</small></button></>
   :ordering?<button type="button" className="cr-btn primary" data-go={ready||undefined} disabled={!live} onClick={()=>void finishOrder()}><b>{ready?`端出 ${ready} 杯`:"结束回合"}</b><small>{ready?assign.flatMap(o=>o?[o.name]:[]).join("、"):"这次不出餐"}</small></button>
   :<button type="button" className="cr-watch" data-tray onClick={()=>open("menu")}><CatFace seat={play?.seat??g.turn}/><span className="cr-watch-cups" aria-hidden="true">{g.seats[play?.seat??g.turn].cups.map((c,i)=><Cup key={i} bag={c}/>)}</span><span>{size(tray)?<Bag bag={tray}/>:last?<small>{tell(last,who)}</small>:"准备开门"}</span></button>}
  </footer>
  <CakeDiscard game={g} me={me} busy={busy} go={a=>void run(a)}/><TilePicker game={g} me={me} busy={busy} go={a=>void run(a)} names={s.players.map(x=>x.name)}/>
 </div>;
}
/** 新倒进去的那层在第几层（冰块不算层） */
function newest(all:Count,added:Count){const list=["water","coffee","chocolate","caramel","tea","milk","steam"] as Ingredient[];let i=-1,n=0;for(const k of list){n+=count(all,k);if(count(added,k))i=n-1;}return i<0?undefined:i;}

/** 点远处的格子：在剩下的免费步数里找最短的路，一样短就挑拿得多、拿得对的 */
function reach(g:CrView,pawn:number,path:number[],at:number|undefined,diagonal:boolean,want:Count){
 const out=new Map<number,number[]>(),best=new Map<number,number>(),room=3-path.length;if(at===undefined||room<2)return out;
 const walk=(from:number,trail:number[])=>{
  if(trail.length>1&&trail.at(-1)!==at){
   const c=trail.at(-1)!,old=out.get(c);
   if(!near(at,c,diagonal)&&(!old||old.length>=trail.length)){let r;try{r=preview(g,pawn,[...path,...trail]);}catch{return;}
    const v=size(r.tray)+ingredients.reduce((n,k)=>n+4*Math.min(count(want,k),count(r.tray,k)),0);
    if(!old||old.length>trail.length||v>(best.get(c)??0)){out.set(c,[...trail]);best.set(c,v);}}
  }
  if(trail.length<room)for(let c=0;c<16;c++)if(near(from,c,diagonal)&&!trail.includes(c))walk(c,[...trail,c]);
 };
 walk(at,[]);return out;
}

/** 托盘上的原料：点一下倒进选中的杯子，拖到哪只就倒哪只 */
function useTokenDrag(drop:(k:Ingredient,x:number,y:number,from:Element|null)=>void,tap:(k:Ingredient)=>void){
 const now=useRef({drop,tap});now.current={drop,tap};
 const g=useRef<{k:Ingredient;id:number;x:number;y:number;ghost:HTMLElement|null}|null>(null),skip=useRef(false);
 const end=()=>{const s=g.current;g.current=null;s?.ghost?.remove();document.querySelectorAll("[data-cup][data-aim]").forEach(e=>e.removeAttribute("data-aim"));return s;};
 useEffect(()=>()=>{end();},[]);
 return (k:Ingredient)=>({
  onPointerDown:(e:React.PointerEvent<HTMLElement>)=>{if(e.button||g.current)return;skip.current=false;try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}g.current={k,id:e.pointerId,x:e.clientX,y:e.clientY,ghost:null};},
  onPointerMove:(e:React.PointerEvent<HTMLElement>)=>{
   const s=g.current;if(!s||s.id!==e.pointerId)return;
   if(!s.ghost){if(Math.hypot(e.clientX-s.x,e.clientY-s.y)<8)return;skip.current=true;s.ghost=document.createElement("div");s.ghost.className="cr-ghost held";s.ghost.append(e.currentTarget.querySelector(".cr-ing")!.cloneNode(true));document.body.append(s.ghost);}
   s.ghost.style.transform=`translate(${e.clientX-28}px,${e.clientY-46}px)`;
   const over=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-cup]")??null;
   document.querySelectorAll("[data-cup]").forEach(x=>x.toggleAttribute("data-aim",x===over));
  },
  onPointerUp:(e:React.PointerEvent<HTMLElement>)=>{const s=g.current;if(!s||s.id!==e.pointerId)return;const moved=!!s.ghost;end();if(moved)now.current.drop(k,e.clientX,e.clientY,null);},
  onPointerCancel:()=>{end();},
  onClick:()=>{if(skip.current){skip.current=false;return;}now.current.tap(k);},
 });
}

/* ---------- 名牌 ---------- */
function Person({s,g,i,me,open,play}:{s:CrSnapshot;g:CrView;i:number;me:number;open:()=>void;play:Play|null}){
 const x=s.players[i],p=g.seats[i],turn=(g.cake?.choose?.[0]??g.turn)===i,all=p.orders.flatMap((t,tab)=>t.map(o=>({o,tab}))).reverse();
 return <li data-seat={i} data-turn={turn||undefined} data-me={i===me||undefined} data-off={!x.online||undefined} style={css({"--c":SEAT[i]})}>
  <button type="button" onClick={open} aria-label={`${x.name}，${score(p)} 分，气走 ${p.lost} 位客人，手上 ${all.length} 单，看看吧台`}>
   <CatFace seat={i} sleepy={!x.online} happy={play?.seat===i&&play.kind==="serve"&&play.drinks.length>0}/>
   <span className="cr-who"><strong>{i===me?"我":x.name}</strong><span className="cr-lost" title={`气走 ${p.lost} 位，5 位就打烊`}>{[0,1,2,3,4].map(k=><i key={k} data-on={k<p.lost||undefined}/>)}</span></span>
   <b className="cr-score"><RollingNumber value={score(p)}/><small>分</small></b>
   <span className="cr-holds"><Slip/>{all.length}</span>
   <span className="cr-mini"><span className="cr-mini-cups">{p.cups.map((c,k)=><Cup key={k} bag={c}/>)}</span><span className="cr-mini-list">{all.slice(0,8).map(({o,tab})=><i key={o.uid} data-tab={tab}><Drink needs={o.needs}/></i>)}{all.length>8&&<u>+{all.length-8}</u>}</span>{p.upgrades.length>0&&<span className="cr-mini-ups">{p.upgrades.map(u=><i key={u}>{cakeImprove[u]}</i>)}</span>}</span>
  </button></li>;
}

/* ---------- 演出 ---------- */
function Show({play,g,s,me}:{play:Play;g:CrView;s:CrSnapshot;me:number}){
 const box=useRef<HTMLDivElement>(null),who=play.seat===me?"你":s.players[play.seat]?.name;
 useEffect(()=>{
  if(play.kind!=="serve")return;
  const app=document.querySelector("main.cr-app"),card=(i:number)=>i===me?app?.querySelector(".cr-rail"):app?.querySelector(`[data-seat="${i}"]`),beats=serveBeats(play),ts:number[]=[];
  const later=(ms:number,f:()=>void)=>ts.push(window.setTimeout(f,ms));
  play.drinks.forEach((d,i)=>{later(i*CUP_MS+60,()=>{cue("serve",i);if(play.seat===me)buzz([12,24,18]);});if(d.feature)later(i*CUP_MS+330,()=>cue("coin"));
   later(i*CUP_MS+CUP_MS+60,()=>fly(box.current?.querySelector(`[data-drink="${i}"] .cr-cup-art`),app?.querySelector(`[data-seat="${play.seat}"]`),{ms:360,end:.25}));});
  let k=0;
  for(const d of [...play.dispatch,...(play.refill?[{seat:play.seat,count:play.refill}]:[]),...(play.rescue?[{seat:g.turn,count:play.rescue}]:[])])for(let j=0;j<d.count;j++,k++){const at=k*90;later(beats.slipAt+at,()=>{cue("slip");fly(box.current?.querySelector(".cr-printer .cr-slip"),card(d.seat),{ms:420,end:.8,arc:50});});}
  if(play.angry.length)later(beats.angryAt+120,()=>{cue("angry");if(play.seat===me)buzz([40,40,60]);});
  return()=>ts.forEach(clearTimeout);
 },[]);
 if(play.kind==="serve"){
  const b=serveBeats(play);if(!b.end)return null;
  return <div className="cr-show" ref={box} data-kind="serve" style={css({"--angry":b.angryAt+"ms","--slip":b.slipAt+"ms","--end":b.end+"ms"})}>
   {play.drinks.length>0&&<div className="cr-served" data-n={play.drinks.length}><b className="cr-ribbon" style={css({"--c":SEAT[play.seat]})}>{who} 端出</b>{play.drinks.map((d,i)=><figure key={i} data-drink={i} style={css({"--d":i*CUP_MS+"ms"})}><Drink needs={d.needs}/><figcaption>{d.name}{d.feature&&<Coin/>}</figcaption></figure>)}</div>}
   {(play.dispatch.length>0||play.refill>0||play.rescue>0)&&<div className="cr-printer"><Slip/><b>新单来了</b></div>}
   {play.angry.length>0&&<div className="cr-storm"><span>{play.angry.slice(0,4).map(a=><Guest key={a.uid} uid={a.uid} mood={3}/>)}</span><b>{play.angry.length} 位客人气走了</b><small>{who} −{play.angry.length} 分{play.coins?`，补 ${play.coins} 枚冲刺币`:""}</small></div>}
  </div>;
 }
 if(play.kind==="upgrade")return <div className="cr-show" data-kind="sign"><div className="cr-sign"><CatFace seat={play.seat} happy/><b>{cakeImprove[play.pick]}</b><small>{tileText[play.pick]}</small></div></div>;
 if(play.kind==="cake")return <div className="cr-show" data-kind="sign"><div className="cr-sign"><CakeArt kind={play.card}/><b>{cakeNames[play.card]}</b><small>{cakeText[play.card]}</small></div></div>;
 return null;
}

/* ---------- 抽屉 ---------- */
function Panel({title,close,children,note}:{title:string;close:()=>void;children:React.ReactNode;note?:string}){
 return <Sheet><div className="cr-sheet-backdrop" aria-hidden="true" onClick={close}/><section className="cr-cake-sheet" role="dialog" aria-label={title}><header><b>{title}</b>{note&&<small>{note}</small>}<button type="button" className="cr-sheet-close" onClick={close}>收起</button></header>{children}</section></Sheet>;
}
function SeatSheet({s,g,i,me,close}:{s:CrSnapshot;g:CrView;i:number;me:number;close:()=>void}){
 const p=g.seats[i],orders=[3,2,1,0].flatMap(t=>p.orders[t].map(o=>({o,t})));
 return <Panel title={(i===me?"我":s.players[i].name)+" 的吧台"} note={`${score(p)} 分 = 完成 ${p.done.length} + 升级 ${p.upgrades.length}×2 − 气走 ${p.lost}`} close={close}><div className="cr-peek">
  <div className="cr-peek-cups">{p.cups.map((c,k)=><figure key={k}><Cup bag={c}/><figcaption>{bagText(c)||"空杯"}</figcaption></figure>)}</div>
  <p className="cr-facts"><span><Coin/>冲刺币 {p.rush}</span>{g.cake&&<span><CakeGlyph/>蛋糕卡 {p.cakeCount??0}</span>}{p.storage&&size(p.storage)>0&&<span>储物 {bagText(p.storage)}</span>}</p>
  {p.upgrades.length>0&&<ul className="cr-own">{p.upgrades.map(u=><li key={u}><b>{cakeImprove[u]}</b><small>{tileText[u]}</small></li>)}</ul>}
  <h3>手上 {orders.length} 单</h3><ul className="cr-peek-list">{orders.map(({o,t})=><li key={o.uid} data-tab={t}><Guest uid={o.uid} mood={mood(t)}/><span><b>{o.name}</b><small>{left(t)}</small></span><Bag bag={o.needs}/></li>)}{!orders.length&&<li>暂时没有</li>}</ul>
 </div></Panel>;
}
function UpgradeSheet({g,p,live,busy,go,close}:{g:CrView;p:Seat;live:boolean;busy:boolean;go:(a:CrAction)=>void;close:()=>void}){
 const [pay,setPay]=useState<Upgrade|null>(null),list:Upgrade[]=g.cake?p.tiles?.length?p.tiles:g.cake.tiles:[...upgrades],opts=g.cake?payOptions(p):[];
 const why=!live?"轮到你时才能升级":g.phase!=="route"?"要在取料之前升级":g.locked?"每回合只能升一次":g.cake?opts.length?"":"要 3 张完成单，三拼和冲刺拼盘能顶":p.done.length<3?`还差 ${3-p.done.length} 张完成单`:"";
 const buy=(u:Upgrade)=>{if(!g.cake)go({type:"UPGRADE",pick:u});else if(opts.length===1)go({type:"UPGRADE",pick:u,triples:opts[0].triples,assorted:opts[0].assorted});else return setPay(u);close();};
 if(pay)return <UpgradePay name={cakeImprove[pay]} p={p} busy={busy} close={()=>{setPay(null);close();}} pay={x=>go({type:"UPGRADE",pick:pay,triples:x.triples,assorted:x.assorted})}/>;
 return <Panel title="升级吧台" note={why||(g.cake?`可以用 ${opts.map(payText).join(" 或 ")} 换一个`:"交 3 张完成单（−3 分）换一个（+2 分），之后一直有效")} close={close}><ul>{list.map(u=>{const own=p.upgrades.includes(u);return <li key={u} data-tone={own?"up":"double"}><span className="cr-up-art" data-u={u} aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/><i/><i/></span><span><strong>{cakeImprove[u]}</strong><small>{tileText[u]}</small></span>{own?<em className="cr-owned">已有</em>:<button type="button" className="primary" disabled={!!why||busy} onClick={()=>buy(u)}>换这个</button>}</li>;})}</ul></Panel>;
}
/** 菜单一直留在页面里：「解散房间」等按钮由外层放进 .cr-room-tools */
function Menu({shown,close,s,g}:{shown:boolean;close:()=>void;s:CrSnapshot;g:CrView}){
 const [on,set]=useState(soundOn()),me=s.players.findIndex(x=>x.id===s.mySeat),who=(i:number)=>i===me?"你":s.players[i]?.name??"";
 return <div className="cr-menu" hidden={!shown}><div className="cr-sheet-backdrop" aria-hidden="true" onClick={close}/><section className="cr-cake-sheet" role="dialog" aria-label="菜单"><header><b>菜单</b><button type="button" className="cr-sheet-close" onClick={close}>关闭菜单</button></header>
  <div className="cr-menu-acts"><button type="button" className="cr-tool" aria-pressed={on} onClick={()=>{setSoundOn(!on);set(!on);}}>{on?"关掉音效":"打开音效"}</button><span className="cr-room-tools"/></div>
  <h3>刚才发生了什么</h3><ol className="cr-log">{[...(g.plays??[])].reverse().filter(p=>p.kind!=="pour").map(p=><li key={p.n}><CatFace seat={p.seat}/><span>{tell(p,who)}</span></li>)}{!g.plays?.length&&<li>还没开始</li>}</ol>
  <h3>怎么玩</h3><Rules cake={!!s.settings.cake} pairs={!!s.settings.cake?.pairs} choose={!!s.settings.cake?.choose}/></section></div>;
}
