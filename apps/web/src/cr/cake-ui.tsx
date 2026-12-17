import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { grid, ingredients, count, type Count, type Ingredient, type CakeCard, type Upgrade } from "../../../../packages/coffee/src/engine.ts";
import { cakeNames, cakeText, type CakeKind } from "../../../../packages/coffee/src/cake.ts";
import type { CrAction, CrCakeSettings, CrSettings, CrView } from "../../../../packages/coffee/src/protocol.ts";
import "./cake.css";
import {MiniIngredient} from "./mini-counter-art.tsx";

const names:Record<Ingredient,string>={coffee:"咖啡豆",milk:"牛奶",steam:"蒸汽",ice:"冰块",chocolate:"巧克力",caramel:"焦糖",tea:"茶叶",water:"水"};
const fxNames={corners:"四角×2",special:"特色料×2",coffee:"咖啡豆×2",occupied:"同格×2"} as const;
type Seat=CrView["seats"][number];

/** 平涂小蛋糕：奶油顶 + 两层蛋糕体，只用两三种颜色。 */
export function CakeGlyph({size=18}:{size?:number}){
 return <svg className="cr-cake-glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16v8H4z" fill="#e8b4a4" stroke="#2e2a24" strokeWidth="1.6"/><path d="M4 16h16" stroke="#2e2a24" strokeWidth="1.2"/><path d="M4 12c2-3 4 1 6-1s4 1 6-1 3 1 4 2" fill="#fbf4e6" stroke="#2e2a24" strokeWidth="1.6" strokeLinejoin="round"/><circle cx="12" cy="6.5" r="2.2" fill="#b5523b" stroke="#2e2a24" strokeWidth="1.4"/></svg>;
}

export function CakeSettings({settings,disabled,set}:{settings:CrSettings;disabled:boolean;set:(cake:CrCakeSettings|null)=>void}){
 const c=settings.cake;
 const patch=(v:Partial<CrCakeSettings>)=>set({pairs:false,long:false,slots:4,choose:false,...c,...v});
 return <fieldset className="cr-cake-settings" data-on={!!c||undefined}>
  <label><input type="checkbox" checked={!!c} disabled={disabled} onChange={e=>set(e.currentTarget.checked?{pairs:false,long:false,slots:4,choose:false}:null)}/> 蛋糕扩展：加 30 张新订单、蛋糕卡和新升级</label>
  {c&&<div>
   <label><input type="checkbox" checked={c.pairs} disabled={disabled} onChange={e=>patch({pairs:e.currentTarget.checked})}/> 两杯一蛋糕（第 1 格收到第 2、4、6 单时放蛋糕）</label>
   <label><input type="checkbox" checked={c.long} disabled={disabled} onChange={e=>patch({long:e.currentTarget.checked})}/> 长局（不移出基础订单）</label>
   <label className="cr-start-picker">升级格<select value={c.slots} disabled={disabled} onChange={e=>patch({slots:Number(e.currentTarget.value)===5?5:4})}><option value={4}>4 格（正面）</option><option value={5}>5 格（背面）</option></select></label>
   <label><input type="checkbox" checked={!!c.choose} disabled={disabled} onChange={e=>patch({choose:e.currentTarget.checked})}/> 自选升级（开局每人自己挑升级板块）</label>
  </div>}
 </fieldset>;
}

/** 升级怎么付：先用蛋糕卡顶（保住已完成订单的分），不够再用订单。返回 null 表示付不起。 */
export function cakePayment(p:Seat,cardsFirst:boolean){
 const hand=[...(p.cakes??[])];let rush=p.rush,need=3;
 const triples:number[][]=[],assorted:number[]=[];
 const takeOrders=()=>{const n=Math.min(need,p.done.length);need-=n;return n;};
 let orders=cardsFirst?0:takeOrders();
 for(const c of hand.filter(c=>c.kind==="assorted")){if(need<=0||rush<=0)break;assorted.push(c.uid);rush--;need--;}
 for(const t of hand.filter(c=>c.kind==="triple")){
  if(need<=0)break;
  const others=hand.filter(c=>c!==t&&!assorted.includes(c.uid)&&!triples.flat().includes(c.uid)&&c.kind!=="triple").slice(0,2);
  const spare=others.length<2?hand.filter(c=>c!==t&&c.kind==="triple"&&!triples.flat().includes(c.uid)).slice(0,2-others.length):[];
  if(others.length+spare.length<2)break;
  triples.push([t.uid,...[...others,...spare].map(c=>c.uid)]);need--;
 }
 if(cardsFirst)orders=takeOrders();
 return need>0?null:{orders,triples,assorted};
}
/** 升级能怎么付：常规 3 张完成单、能顶就顶、先用完成单再补卡，去掉重复。 */
export function payOptions(p:Seat){
 const list=[p.done.length>=3?{orders:3,triples:[] as number[][],assorted:[] as number[]}:null,cakePayment(p,false),cakePayment(p,true)].filter((x):x is NonNullable<typeof x>=>!!x);
 const seen=new Set<string>();
 return list.filter(x=>{const k=JSON.stringify([x.orders,x.triples.length,x.assorted.length]);if(seen.has(k))return false;seen.add(k);return true;});
}
export function UpgradePay({name,p,busy,pay,close}:{name:string;p:Seat;busy:boolean;pay:(x:NonNullable<ReturnType<typeof cakePayment>>)=>void;close:()=>void}){
 const opts=payOptions(p);
 return <Sheet><div className="cr-sheet-backdrop" aria-hidden="true" onClick={close}/><section className="cr-cake-sheet" role="dialog" aria-label={"升级"+name+"怎么付"}>
  <header><b>升级「{name}」怎么付？</b><small>完成单每张 1 分；蛋糕卡、冲刺币不计分</small><button type="button" className="cr-sheet-close" onClick={close}>收起</button></header>
  <ul>{opts.map((x,i)=>{const cards=x.triples.length*3+x.assorted.length;return <li key={i} data-tone={cards?"up":"order"}><span className="cr-cake-art" data-tone={cards?"up":"order"} aria-hidden="true"><b>{x.orders?x.orders+"单":"卡"}</b></span><span><strong>{payText(x)}</strong><small>{"交出 "+x.orders+" 张完成单（-"+x.orders+" 分）"+(cards?"、"+cards+" 张蛋糕卡":"")+(x.assorted.length?"、"+x.assorted.length+" 个冲刺币":"")}</small></span><button type="button" className="primary" disabled={busy} onClick={()=>{pay(x);close();}}>这样付</button></li>;})}</ul>
 </section></Sheet>;
}
export function payText(pay:NonNullable<ReturnType<typeof cakePayment>>){
 return [pay.orders?pay.orders+" 单":"",pay.triples.length?"三拼"+(pay.triples.length>1?"×"+pay.triples.length:""):"",pay.assorted.length?"拼盘"+(pay.assorted.length>1?"×"+pay.assorted.length:""):""].filter(Boolean).join("+");
}

/** 卡面分类：色条 + 时机标签，一眼看出这张卡什么时候用。 */
const family=(k:CakeKind):{tone:string;tag:string;when:string}=>
 (gainKindsOnly as string[]).includes(k)||k==="any"||k==="help"?{tone:"gain",tag:"原料",when:"分杯前"}
 :k==="swap"?{tone:"gain",tag:"换料",when:"分杯时"}
 :k.startsWith("x-")?{tone:"double",tag:"加倍",when:"移动前"}
 :k==="diagonal"||k==="teleport"?{tone:"move",tag:"移动",when:"移动前"}
 :k==="bloom"?{tone:"order",tag:"订单",when:"出单前"}
 :k==="review"||k==="rush"?{tone:"rush",tag:"冲刺",when:"出单前"}
 :{tone:"up",tag:"升级",when:"升级时"};
const gainKindsOnly=["tea","chocolate","caramel","water","milk","steam","ice","coffee"];
const doubleOf:Partial<Record<CakeKind,Ingredient>>={"x-coffee":"coffee","x-special":"caramel"};
/** 卡面小图：原料卡画原料，加倍卡写 ×2，其余用简单符号。全部平涂。 */
export function CakeArt({kind}:{kind:CakeKind}){
 const f=family(kind);
 const body=(gainKindsOnly as string[]).includes(kind)?<MiniIngredient kind={kind as Ingredient}/>
  :kind.startsWith("x-")?<>{doubleOf[kind]?<MiniIngredient kind={doubleOf[kind]!}/>:null}<b>×2</b></>
  :kind==="any"?<b>任选</b>:kind==="help"?<b>借</b>:kind==="swap"?<b>3→2</b>
  :kind==="diagonal"?<b>斜</b>:kind==="teleport"?<b>瞬移</b>:kind==="bloom"?<b>插队</b>
  :kind==="review"?<b>+2</b>:kind==="rush"?<b>币</b>:<CakeGlyph size={24}/>;
 return <span className="cr-cake-art" data-tone={f.tone} aria-hidden="true">{body}</span>;
}
const routeOnly:CakeKind[]=["x-corners","x-special","x-coffee","x-occupied","diagonal","teleport"];
const gainKinds:CakeKind[]=["tea","chocolate","caramel","water","milk","steam","ice","coffee","any","help"];
function blocked(k:CakeKind,game:CrView,p:Seat,tray:Count){
 const ph=game.phase;
 if(k==="triple"||k==="assorted")return "升级时自动用来顶订单";
 if(!["route","pour","order"].includes(ph))return "现在不能用";
 if(routeOnly.includes(k)&&ph!=="route")return "要在移动前用";
 if(gainKinds.includes(k)&&ph==="order")return "要在分杯前用";
 if(k==="swap"&&ph!=="pour")return "分杯时用（托盘至少 3 份）";
 if(k==="swap"&&ingredients.reduce((n,x)=>n+count(tray,x),0)<3)return "托盘不足 3 份";
 if(k==="review"&&p.rush<1)return "需要 1 个冲刺币";
 if(k==="rush"&&(p.cakes?.length??0)<3)return "还要另外 2 张蛋糕卡";
 if(k==="bloom"&&!p.orders.slice(1).some(t=>t.length))return "第 2–4 格没有订单";
 if(k==="help"&&!game.seats.some((q,i)=>i!==game.turn&&q.pawns.length)&&game.seats.length!==2)return "没有别人的店员";
 return "";
}

function Picker({k,card,game,p,tray,go,done}:{k:CakeKind;card:CakeCard;game:CrView;p:Seat;tray:Count;go:(a:CrAction)=>void;done:()=>void}){
 const [give,setGive]=useState<Count>({}),[get,setGet]=useState<Count>({}),[pawn,setPawn]=useState(0),[with_,setWith]=useState<number[]>([]);
 const use=(extra:object)=>{go({type:"CAKE",uid:card.uid,...extra} as CrAction);done();};
 const total=(b:Count)=>ingredients.reduce((n,x)=>n+count(b,x),0);
 const fx=game.cake!.fx;
 // 双人局：自己本回合不动的那名店员所在格也能帮手（移动前用的话，它这回合就不能动了）。
 const mine=game.seats.length===2?p.pawns.flatMap((c,i)=>i!==fx.moved&&!fx.teleportedPawns?.includes(i)&&p.pawns.length>1&&(game.phase!=="route"||fx.held===undefined||fx.held===i)?[{c,i}]:[]):[];
 const others=game.seats.flatMap((q,i)=>i===game.turn?[]:q.pawns);
 const used=new Set(game.seats.flatMap(q=>q.pawns));
 if(k==="any")return <div className="cr-cake-pick" role="group" aria-label="选一种原料">{ingredients.map(x=><button type="button" key={x} onClick={()=>use({ingredient:x})}>{names[x]}</button>)}</div>;
 if(k==="help")return <div className="cr-cake-pick" role="group" aria-label={game.seats.length===2?"选有别人店员、或自己本回合不动的店员所在的格":"选一个有别人店员的格"}>{[...new Set(others)].map(c=><button type="button" key={c} onClick={()=>use({cell:c})}>{names[grid[c]]} · 别人的店员</button>)}{mine.filter(m=>!others.includes(m.c)).map(m=><button type="button" key={"m"+m.c} onClick={()=>use({cell:m.c})}>{names[grid[m.c]]} · 我的店员 {m.i+1}{game.phase==="route"?"（本回合不动）":""}</button>)}</div>;
 if(k==="bloom")return <div className="cr-cake-pick" role="group" aria-label="选要提前的订单">{p.orders.flatMap((t,i)=>i?t.map(o=><button type="button" key={o.uid} onClick={()=>use({order:o.uid})}>{o.name} · 第 {i+1} 格</button>):[])}</div>;
 if(k==="teleport")return <div className="cr-cake-pick">{p.pawns.length>1&&<div className="cr-cake-pawns">{p.pawns.map((_,i)=><button type="button" key={i} aria-pressed={pawn===i} onClick={()=>setPawn(i)}>店员 {i+1}</button>)}</div>}<div className="cr-cake-grid" role="group" aria-label="选一个空格">{grid.map((x,c)=><button type="button" key={c} disabled={used.has(c)} onClick={()=>use({pawn,cell:c})}>{names[x]}</button>)}</div></div>;
 if(k==="rush"){
  const rest=(p.cakes??[]).filter(c=>c.uid!==card.uid);
  return <div className="cr-cake-pick"><small>再选 2 张一起弃</small>{rest.map(c=><button type="button" key={c.uid} aria-pressed={with_.includes(c.uid)} onClick={()=>setWith(w=>w.includes(c.uid)?w.filter(u=>u!==c.uid):[...w,c.uid].slice(-2))}>{cakeNames[c.kind]}</button>)}<button type="button" className="primary" disabled={with_.length!==2} onClick={()=>use({with:with_})}>弃 3 张 · 得 2 冲刺币</button></div>;
 }
 if(k==="swap"){
  const bump=(set:(f:(b:Count)=>Count)=>void,x:Ingredient,cap:number,limit:number,b:Count)=>set(()=>({...b,[x]:count(b,x)>=Math.min(cap,limit)?0:count(b,x)+1}));
  return <div className="cr-cake-pick"><small>从托盘弃 3 份（{total(give)}/3）</small>{ingredients.filter(x=>count(tray,x)>0).map(x=><button type="button" key={x} aria-pressed={count(give,x)>0} onClick={()=>bump(setGive,x,count(tray,x),count(give,x)+3-total(give),give)}>{names[x]} {count(give,x)}/{count(tray,x)}</button>)}
   <small>换 2 份（{total(get)}/2）</small>{ingredients.map(x=><button type="button" key={x} aria-pressed={count(get,x)>0} onClick={()=>bump(setGet,x,2,count(get,x)+2-total(get),get)}>{names[x]} {count(get,x)||""}</button>)}
   <button type="button" className="primary" disabled={total(give)!==3||total(get)!==2} onClick={()=>use({give,get})}>换料</button></div>;
 }
 return null;
}

export function CakeHand({game,me,live,busy,go,tray}:{game:CrView;me:number;live:boolean;busy:boolean;go:(a:CrAction)=>void;tray:Count}){
 const p=game.seats[me];const [open,setOpen]=useState(false),[pick,setPick]=useState<number|null>(null),[trade,setTrade]=useState<number[]|null>(null);
 if(!game.cake||!p?.cakes)return null;
 const hand=p.cakes, fx=game.cake.fx;
 const active=[...fx.x.map(x=>fxNames[x]),fx.diagonal?"可斜走":"",...ingredients.flatMap(k=>count(fx.bonus,k)?[names[k]+"+"+count(fx.bonus,k)]:[])].filter(Boolean);
 const close=()=>{setOpen(false);setPick(null);setTrade(null);};
 return <>
  <button type="button" className="cr-cake-dock" data-empty={!hand.length&&!active.length||undefined} aria-label={"我的蛋糕卡 "+hand.length+" 张"} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(!open)}><CakeGlyph/><span>蛋糕卡</span><b>{hand.length}</b>{active.length>0&&<i>{active.join(" ")}</i>}</button>
  {open&&<Sheet><div className="cr-sheet-backdrop" aria-hidden="true" onClick={close}/><section className="cr-cake-sheet" role="dialog" aria-label="我的蛋糕卡">
   <header><b>我的蛋糕卡 · {hand.length} 张</b><small>回合结束最多留 3 张 · 剩 {game.cake.deckCount} 张可抽</small><button type="button" className="cr-sheet-close" onClick={close}>收起</button></header>
   {active.length>0&&<p className="cr-cake-fx">本回合已生效：{active.join("、")}</p>}
   {!hand.length&&<p className="cr-cake-empty">完成带蛋糕的订单就能抽蛋糕卡。</p>}
   <ul>{hand.map(c=>{
    const why=live?blocked(c.kind,game,p,tray):"轮到你时才能用";
    const needsPick=["any","help","bloom","teleport","rush","swap"].includes(c.kind);
    const choosing=trade!==null;
    const f=family(c.kind);
    return <li key={c.uid} data-kind={c.kind} data-tone={f.tone} aria-pressed={choosing?trade.includes(c.uid):undefined}>
     <CakeArt kind={c.kind}/><span><strong>{cakeNames[c.kind]}<i>{f.tag} · {f.when}</i></strong><small>{cakeText[c.kind]}</small>{why&&!choosing&&<em className="cr-cake-why">{why}</em>}</span>
     {choosing?<button type="button" aria-pressed={trade.includes(c.uid)} disabled={busy} onClick={()=>setTrade(t=>t!.includes(c.uid)?t!.filter(u=>u!==c.uid):[...t!,c.uid].slice(-2))}>{trade.includes(c.uid)?"已选":"选"}</button>
      :why?null:<button type="button" className="primary" disabled={busy} aria-expanded={needsPick?pick===c.uid:undefined} onClick={()=>needsPick?setPick(pick===c.uid?null:c.uid):(go({type:"CAKE",uid:c.uid}),close())}>{needsPick&&pick===c.uid?"收起":"使用"}</button>}
     {pick===c.uid&&!why&&<Picker k={c.kind} card={c} game={game} p={p} tray={tray} go={go} done={close}/>}
    </li>;})}</ul>
   {live&&hand.length>=2&&["route","pour","order"].includes(game.phase)&&<footer>{trade===null?<button type="button" disabled={busy} onClick={()=>{setTrade([]);setPick(null);}}>弃 2 张换 1 个冲刺币</button>:<><button type="button" onClick={()=>setTrade(null)}>取消</button><button type="button" className="primary" disabled={busy||trade.length!==2} onClick={()=>{go({type:"CAKE_RUSH",uids:trade});close();}}>弃这 2 张 · 得 1 冲刺币</button></>}</footer>}
  </section></Sheet>}
 </>;
}
/** 面板挂到 main 下面，免得被回合横幅里的样式（比如矮屏隐藏 small）影响。 */
function Sheet({children}:{children:ReactNode}){
 const host=typeof document!=="undefined"?document.querySelector("main.cr-app"):null;
 return host?createPortal(children,host):<>{children}</>;
}

export function CakeDiscard({game,me,busy,go}:{game:CrView;me:number;busy:boolean;go:(a:CrAction)=>void}){
 const p=game.seats[me];const [sel,setSel]=useState<number[]>([]);
 if(game.phase!=="discard"||game.turn!==me||!p?.cakes)return null;
 const need=p.cakes.length-3;
 return <><div className="cr-sheet-backdrop" aria-hidden="true"/><section className="cr-cake-sheet" role="dialog" aria-label="弃蛋糕卡">
  <header><b>手里最多留 3 张</b><small>选 {need} 张弃掉（已选 {sel.length}）</small></header>
  <ul>{p.cakes.map(c=><li key={c.uid} data-tone={family(c.kind).tone} aria-pressed={sel.includes(c.uid)}><CakeArt kind={c.kind}/><span><strong>{cakeNames[c.kind]}</strong><small>{cakeText[c.kind]}</small></span><button type="button" aria-pressed={sel.includes(c.uid)} onClick={()=>setSel(s=>s.includes(c.uid)?s.filter(u=>u!==c.uid):[...s,c.uid].slice(-need))}>{sel.includes(c.uid)?"弃":"留"}</button></li>)}</ul>
  <footer><button type="button" className="primary" disabled={busy||sel.length!==need} onClick={()=>go({type:"DISCARD",uids:sel})}>弃掉 {need} 张 · 结束回合</button></footer>
 </section></>;
}

const tileText:Record<Upgrade,string>={occupied:"走到有别人店员的格，这格原料翻倍",diagonal:"可以斜着走",corners:"四个角格的原料翻倍",special:"特色原料翻倍",break:"本回合只完成 0–1 单时，回合末抽 1 张蛋糕卡",storage:"分杯时最多存 2 份原料到下回合",destination:"停下的那一格原料翻倍"};
/** 变体「自选升级」：轮到自己时从 7 块里挑满升级格；别人在选时只显示等待。 */
export function TilePicker({game,me,busy,go,names:who}:{game:CrView;me:number;busy:boolean;go:(a:CrAction)=>void;names:string[]}){
 const c=game.cake;const [sel,setSel]=useState<Upgrade[]>([]);
 if(!c?.choose?.length)return null;
 const turn=c.choose[0],need=c.slots;
 if(turn!==me)return <p className="cr-tile-wait" role="status">{who[turn]??"对方"} 正在自选升级板块（大家选完一起翻开）</p>;
 return <Sheet><div className="cr-sheet-backdrop" aria-hidden="true"/><section className="cr-cake-sheet cr-tile-sheet" role="dialog" aria-label="自选升级">
  <header><b>自选升级板块</b><small>挑 {need} 块放进你的升级格（已选 {sel.length}）。别人看不到，全员选完一起翻开。</small></header>
  <ul>{c.tiles.map(u=><li key={u} aria-pressed={sel.includes(u)}><span><strong>{cakeImprove[u]}</strong><small>{tileText[u]}</small></span><button type="button" aria-pressed={sel.includes(u)} onClick={()=>setSel(s=>s.includes(u)?s.filter(x=>x!==u):s.length<need?[...s,u]:s)}>{sel.includes(u)?"已选":"选"}</button></li>)}</ul>
  <footer><button type="button" className="primary" disabled={busy||sel.length!==need} onClick={()=>go({type:"TILES",picks:sel})}>{sel.length===need?"就选这 "+need+" 块":"还差 "+(need-sel.length)+" 块"}</button></footer>
 </section></Sheet>;
}
export const cakeImprove:Record<Upgrade,string>={occupied:"同格加倍",diagonal:"可斜走",corners:"四角加倍",special:"特色料加倍",break:"休息时间",storage:"储物格",destination:"终点加倍"};
export const cakeRules=(pairs:boolean,choose=false)=>"蛋糕扩展："+(pairs?"本局用「两杯一蛋糕」：第 1 格每收到第 2、4、6 张订单时，在这张上放蛋糕；":"拿订单时如果牌堆下一张是蛋糕背，就在刚拿的订单上放蛋糕；")+"做完带蛋糕的订单抽 1 张蛋糕卡，蛋糕回到供给。自己回合出单前随时可以打蛋糕卡，也可以弃 2 张换 1 个冲刺币；回合结束最多留 3 张。"+(choose?"本局用「自选升级」：开局每人自己从 7 种升级里挑满升级格（本站做法：从起始玩家起轮流暗选，全员选完一起翻开）；":"升级从开局随机的几种里选，")+"三拼和冲刺拼盘可以顶已完成的订单，付法自己选。原料不限量。";
