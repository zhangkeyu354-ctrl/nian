/** 胡闹咖啡厅的入口和候场。牌桌在 Table.tsx，做法见 docs/coffee-rush/画面.md。 */
import {useEffect,useRef,useState} from "react";
import type {CrAction} from "../../../../packages/coffee/src/protocol.ts";
import {TokenRoomLifecycle} from "../TokenRoomLifecycle.tsx";
import {toast} from "../feel/index.ts";
import {createRoom,read,rememberLaunch,route,seatKey,useRoom,validCode} from "./cr-net.ts";
import {CatFace,Cup,Sky} from "./Art.tsx";
import {CakeSettings} from "./cake-ui.tsx";
import {Rules} from "./Rules.tsx";
import {Table} from "./Table.tsx";
import {cue} from "./sfx.ts";
import "./cr.css";

/** 店门口：招牌、窗外、柜台上三只猫 */
function Shop({small}:{small?:boolean}){
 return <div className="cr-shop" data-small={small||undefined}><Sky p={.12} cover/><div className="cr-sign-board"><h1>胡闹咖啡厅</h1></div>
  <div className="cr-bar" aria-hidden="true"><Cup bag={{coffee:2,milk:1,steam:1}}/><Cup bag={{caramel:1,coffee:1,milk:1}} cat seat={3}/><Cup shape="glass" bag={{tea:1,milk:1,water:1,ice:2}}/></div></div>;
}
function Entry({direct=false,launchNonce=""}:{direct?:boolean;launchNonce?:string}){
 const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false);
 const launch=async()=>{if(lock.current)return;lock.current=true;setBusy(true);const r=await createRoom(launchNonce);if(r.ok){if(launchNonce)rememberLaunch(launchNonce,r.code);if(direct)location.replace(route(r.code));else location.assign(route(r.code));return;}lock.current=false;setError(r.error);setBusy(false);};
 useEffect(()=>{if(direct)void launch();},[direct]);
 return <main className="cr-app cr-page cr-entry"><a className="cr-chip cr-home" href="/">‹ 大厅</a><Shop/><section className="cr-card">
  <p>2–4 人，抢原料、调饮品，赶在客人发火前端出去</p><button className="cr-btn primary" onClick={()=>void launch()} disabled={busy}><b>{busy?"正在开店…":"创建普通房"}</b></button>
  <form onSubmit={e=>{e.preventDefault();if(validCode(code))location.assign(route(code));}}><input aria-label="房间号" placeholder="房间号" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4))} autoCapitalize="characters" maxLength={4}/><button className="cr-btn" disabled={!validCode(code)}>{validCode(code)?"加入这家店":"输入 4 位房间号"}</button></form>
  {error&&<p role="alert" className="cr-error">{error}</p>}</section>
  <details className="cr-card cr-rules"><summary>怎么玩</summary><Rules/></details></main>;
}
function Board({code,token}:{code:string;token?:string}){
 const net=useRoom(code,token),s=net.snap,[name,setName]=useState(()=>read("zl:nickname")),[busy,setBusy]=useState(false),[error,setError]=useState(""),[hostPick,setHostPick]=useState("");
 const lock=useRef(false);
 const run=async(fn:()=>Promise<string|null>)=>{
  if(lock.current)return "上一步还没好";lock.current=true;setBusy(true);setError("");
  try{const e=await fn();if(e)setError(e);return e;}catch{setError("操作未完成，请重试");return "操作未完成，请重试";}finally{lock.current=false;setBusy(false);}
 };
 const go=(a:CrAction)=>{if(a.type==="START")cue("open");else cue("tap");void run(()=>net.act(a));};
 const me=s?.players.findIndex(p=>p.id===s.mySeat)??-1,host=!!s?.players[me]?.host;
 // 一屏布局用实际可见高度：iOS 微信内置浏览器的 100dvh 会比可见区域高，底部按钮会被挡。派对房由外壳给 --app-h。
 const shell=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  if(token)return;
  const set=()=>{const h=Math.round(window.innerHeight);if(h>0)shell.current?.style.setProperty("--app-h",h+"px");};
  set();const late=window.setTimeout(set,400);
  addEventListener("resize",set);addEventListener("orientationchange",set);window.visualViewport?.addEventListener("resize",set);
  return()=>{window.clearTimeout(late);removeEventListener("resize",set);removeEventListener("orientationchange",set);window.visualViewport?.removeEventListener("resize",set);};
 },[token]);
 const off=s?.offline,offName=off?s!.players[off.seat]?.name??"店员":"";
 const sync=!net.synced?<p className="cr-sync" role="status">正在重新连接，连上才能操作{net.error&&<button type="button" onClick={()=>void net.retry()}>重试</button>}</p>
  :net.error?<p className="cr-sync" role="alert">{net.error}</p>
  :off?<p className="cr-sync" role="status">{offName}{off.waiting?" 掉线了，等满 90 秒由系统替 TA 走这一步":" 掉线太久，系统替 TA 走了一步"}</p>:null;
 const share=()=>void navigator.clipboard?.writeText(location.origin+route(code)).then(()=>toast("已复制邀请链接","success")).catch(()=>{});
 const set=s?.settings;
 return <TokenRoomLifecycle socket={net.socket} game="cr" code={code} host={!token&&host} party={!!token} tokenKey={seatKey(code)} buttonClass="cr-tool" actionTarget=".cr-room-tools">
 <main ref={shell} className={"cr-app "+(s?.view?"cr-game":"cr-page cr-lobby-page")+(token?" cr-party":"")} data-testid="cr-room" data-cr-stage={s?.view?.phase??"lobby"}>
 {s?.view?<Table snap={s} act={a=>run(()=>net.act(a))} busy={busy||!net.synced} party={!!token} host={host} sync={sync}/>
 :<><div className="cr-lobby-top">{!token&&<a className="cr-chip" href="/">‹ 大厅</a>}<span className="cr-room-tools"/></div><Shop small/>{sync}
 {!s?<section className="cr-card"><p>正在进店…</p></section>:<section className="cr-card cr-lobby">
  {!token&&<button type="button" className="cr-code" onClick={share}><span>房间号</span><b>{code}</b><small>点这里复制邀请链接</small></button>}
  <h2>店员 {s.players.length}/4</h2><ul className="cr-seats">{s.players.map((x,i)=><li key={x.id} data-off={!x.online||undefined}><CatFace seat={i} sleepy={!x.online}/><span><strong>{x.name}</strong>{x.id===s.mySeat&&<em>我</em>}{x.host&&<em>房主</em>}{x.bot&&<em>人机</em>}{!x.online&&<small>离线</small>}</span>
   {!token&&host&&!x.online&&!x.host&&<button type="button" className="cr-tool" disabled={busy} onClick={()=>go({type:"KICK_OFFLINE",target:x.id})}>移出</button>}{host&&x.bot&&<button type="button" className="cr-tool" disabled={busy||!net.synced} onClick={()=>go({type:"REMOVE_BOT",target:x.id})}>移除</button>}</li>)}
   {host&&s.players.length<4&&<li className="cr-add"><button type="button" data-testid="cr-add-bot" disabled={busy||!net.synced} onClick={()=>go({type:"ADD_BOT"})}>＋ 加一个人机</button></li>}</ul>
  {me===-1&&!token?<form onSubmit={e=>{e.preventDefault();if(name.trim())void run(()=>net.claim(name.trim()));}}><label>昵称<input value={name} onChange={e=>setName(e.target.value)} maxLength={12} autoComplete="nickname" placeholder="别人会看到这个名字"/></label><button className="cr-btn primary" disabled={busy||!net.synced||!name.trim()}>加入房间</button></form>
  :host?<><div className="cr-options"><label><input type="checkbox" checked={s.settings.fair} disabled={busy||!net.synced} onChange={e=>go({type:"SETTINGS",fair:e.currentTarget.checked})}/> 公平起手：每人先拿一张简单小票</label><CakeSettings settings={s.settings} disabled={busy||!net.synced} set={cake=>go({type:"SETTINGS",fair:s.settings.fair,cake})}/>
   <label className="cr-start-picker">谁先走<select value={s.settings.starterId??""} disabled={busy||!net.synced} onChange={e=>go({type:"SETTINGS",fair:s.settings.fair,starterId:e.currentTarget.value||null})}><option value="">默认：{s.players[0]?.name??"第一位"}</option>{s.players.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
   <button className="cr-btn primary cr-open" disabled={!net.synced||busy||s.players.length<2||s.players.some(x=>!x.online)} onClick={()=>go({type:"START"})}><b>{s.players.length<2?"还差 1 人，可以加人机":s.players.some(x=>!x.online)?"等掉线的人回来":"开门营业"}</b></button></>
  :<p className="cr-wait-host">等房主开门。先走：{s.players.find(x=>x.id===set?.starterId)?.name??s.players[0]?.name}{set?.cake?"；开了蛋糕扩展"+[set.cake.pairs?"、两杯一蛋糕":"",set.cake.long?"、长局":"",set.cake.choose?"、自选升级":""].join(""):""}</p>}
  {error&&<p role="alert" className="cr-error">{error}</p>}
  {!token&&host&&s.players.some(x=>x.online&&!x.host&&!x.bot)&&<details className="cr-host-transfer"><summary>把房主转给别人</summary><form onSubmit={e=>{e.preventDefault();if(s.players.some(x=>x.id===hostPick&&x.online&&!x.host))go({type:"TRANSFER_HOST",target:hostPick});}}><select aria-label="新房主" value={hostPick} onChange={e=>setHostPick(e.currentTarget.value)}><option value="">选一位在线的玩家</option>{s.players.filter(x=>x.online&&!x.host&&!x.bot).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><button className="cr-tool" disabled={busy||!net.synced||!hostPick}>转给 TA</button></form></details>}
 </section>}
 {s&&<details className="cr-card cr-rules"><summary>怎么玩</summary><Rules cake={!!s.settings.cake} pairs={!!s.settings.cake?.pairs} choose={!!s.settings.cake?.choose}/></details>}</>}
 </main></TokenRoomLifecycle>;
}
export function CoffeeRush(props:{code?:string;token?:string}={}){
 const q=new URLSearchParams(location.search),code=props.code??q.get("room")?.toUpperCase();
 return code&&validCode(code)?<Board code={code} token={props.token}/>:<Entry direct={q.get("new")==="1"} launchNonce={q.get("launch")??""}/>;
}
