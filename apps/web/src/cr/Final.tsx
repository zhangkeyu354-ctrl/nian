/** 打烊结账：天黑了，一家一家亮账单。 */
import {useEffect,useRef,useState,type CSSProperties} from "react";
import {compare} from "../../../../packages/coffee/src/engine.ts";
import type {CrSnapshot,CrView} from "../../../../packages/coffee/src/protocol.ts";
import {RollingNumber} from "../feel/index.ts";
import {Fx} from "../dd/fx.ts";
import {CatFace,Cup,Drink,SEAT,Sky} from "./Art.tsx";
import {calm} from "./stage.ts";
import {buzz,cue} from "./sfx.ts";
const css=(o:Record<`--${string}`,string|number>)=>o as CSSProperties;
export function Final({s,g,me,live,host,party,busy,again,menu}:{s:CrSnapshot;g:CrView;me:number;live:boolean;host:boolean;party:boolean;busy:boolean;again:()=>void;menu:()=>void}){
 const list=s.players.map((_,i)=>i).sort((a,b)=>compare(g.outcomes[a],g.outcomes[b])),best=g.outcomes[list[0]],n=list.length;
 const win=(i:number)=>compare(g.outcomes[i],best)===0,winners=list.filter(win);
 const move=live&&!calm(),[shown,setShown]=useState(move?0:n+1),canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  if(!move)return;cue("close");const ts:number[]=[];
  for(let i=1;i<=n;i++)ts.push(window.setTimeout(()=>{setShown(i);cue("count",i*2);},900+(i-1)*850));
  ts.push(window.setTimeout(()=>{setShown(n+1);cue("win");if(win(me))buzz([20,40,20,40,60]);
   const c=canvas.current;if(!c)return;const fx=new Fx(c),w=c.clientWidth;
   for(let k=0;k<3;k++)ts.push(window.setTimeout(()=>fx.burst("star",w*(.25+k*.25),c.clientHeight*.22,{count:26,colors:["#e15b3c","#f3b545","#fdf1d6","#9fc79a"],speed:330,size:8,life:1300}),k*220));
   ts.push(window.setTimeout(()=>fx.stop(),2600));
  },900+n*850));
  return()=>ts.forEach(clearTimeout);
 },[]);
 return <div className="cr-final" data-all={shown>n||undefined}><Sky p={1}/>
  <header className="cr-top">{!party&&<a className="cr-chip" href="/">‹ 大厅</a>}<p/><button type="button" className="cr-chip" onClick={menu}>菜单</button></header>
  <div className="cr-closed"><h2>打烊啦</h2><p>{g.closed==="penalty"?"有一家气走了 5 位客人":"今天的小票都发完了"}</p></div>
  <ol className="cr-bills">{list.map((i,k)=>{const p=g.seats[i],on=shown>n-1-k,rank=1+list.filter(j=>compare(g.outcomes[j],g.outcomes[i])<0).length;
   return <li key={i} data-on={on||undefined} data-win={shown>n&&win(i)||undefined} data-me={i===me||undefined} style={css({"--c":SEAT[i]})}><i className="cr-rank">{rank}</i><CatFace seat={i} happy={shown>n&&win(i)}/>
    <div><strong>{s.players[i].name}</strong><small><span>完成 {p.done.length}</span><span>升级 {p.upgrades.length}×2</span><span>气走 {p.lost?"−"+p.lost:0}</span><span>冲刺币 {p.rush}</span></small><span className="cr-cups-row">{p.done.slice(0,14).map((o,q)=><span key={o.uid} style={css({"--d":q*45+"ms"})}><Drink needs={o.needs}/></span>)}{p.done.length>14&&<u>+{p.done.length-14}</u>}</span></div>
    <b className="cr-total">{on?<RollingNumber value={g.outcomes[i].score}/>:"?"}<small>分</small></b></li>;})}</ol>
  <div className="cr-champion" aria-live="polite">{shown>n&&<><span><Cup bag={{coffee:1,caramel:1,milk:1}} cat seat={winners[0]}/></span><b>{winners.map(i=>i===me?"你":s.players[i].name).join("、")}{winners.length===1&&winners[0]===me?"":" "}{winners.length>1?"一起赢了":"今天生意最好"}</b></>}</div>
  <footer className="cr-act">{party?null:host?<button type="button" className="cr-btn primary" disabled={busy} onClick={again}><b>再开一天</b><small>回到候场，还是这桌人</small></button>:<p className="cr-idle">等房主再开一局</p>}</footer>
  <canvas ref={canvas} className="cr-fx" aria-hidden="true"/></div>;
}
