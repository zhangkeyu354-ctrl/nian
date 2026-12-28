import React,{useEffect,useLayoutEffect,useRef,useState} from "react"
import {colors,type Action,type view} from "../../../../packages/camel-up/index.ts"
import {coat,Star,Die,Machine} from "./Art.tsx"
import "./race.css"
type Snap=ReturnType<typeof view>
type Table={names:string[],me:number,code:string,state:Snap}
type Pt={x:number,y:number}
const ink="#321831"
const clamp=(x:number,l:number,h:number)=>Math.max(l,Math.min(x,h))
function layout(w:number,h:number){
 const width=Math.min(w*.19,h*.217,155)
 const pad=width*.58+9,py=width*.38+14
 const a=w-2*pad,b=h-2*py
 const coords=[[.07,.07],[.245,0],[.5,0],[.755,0],[.93,.07],[1,.245],[1,.5],[1,.755],[.93,.93],[.755,1],[.5,1],[.245,1],[.07,.93],[0,.755],[0,.5],[0,.245]]
 const pt=(n:number)=>{const [x,y]=coords[n%16];return{x:pad+x*a,y:py+y*b}}
 function position(n:number,i:number,total:number){
 const {x,y}=pt(n)
 const size=Math.min(width,(h-38)/(.68+.35*(total-1)),n%4===0?width*.94:width)
 const bottom=clamp(y+size*.32,16+size*(.68+.35*(total-1)),h-15)
 return {x,y:bottom-i*size*.35,size}
 }
 return {pt,position,width}
}
function Circuit({w,h,s,play,enabled,ground,pick}:{w:number,h:number,s:Snap,play:(a:Action)=>void,enabled:boolean,ground:boolean,pick:(n:number)=>void}){
 const {pt,position,width}=layout(w,h)
 const points=Array.from({length:16},(_,i)=>pt(i))
 const d=points.map(({x,y},i)=>(i?"L":"M")+x+" "+y).join("")+"Z"
 const lane=width*.99
 const order=s.track.flat().reverse()
 const centerW=w-width*2.23, centerH=h-width*1.69-30
 const machine=Math.max(66,Math.min(centerW*.89,centerH*.86,222))
 return <>
 <svg className="ct-track" width={w} height={h}>
 <path d={d} fill="#bb3642" stroke={ink} strokeWidth={lane+8} strokeLinejoin="round"/>
 <path d={d} fill="none" stroke="#ef9757" strokeWidth={lane+3} strokeLinejoin="round"/>
 <path d={d} fill="none" stroke="#ffcf84" strokeWidth={lane-6} strokeLinejoin="round"/>
 {points.map((p,i)=>{
 const q=pt(i+1),x=(p.x+q.x)/2,y=(p.y+q.y)/2,angle=Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI
 const j=s.players.findIndex(t=>t.tile?.space===(i||16))
 const nx=i===0||i<5||i>=8&&i<=12?p.x:i<8?w-11:11,ny=i<5?12:i>=8&&i<=12?h-10:p.y
 return <g key={i}>
 <g transform={`translate(${x} ${y}) rotate(${angle})`}>
 <path d={`M0 ${-lane*.44}V${lane*.44}`} stroke="#c3794c" strokeWidth="2"/>
 {i===0?Array.from({length:10},(_,k)=><rect key={k} x={k%2?-lane/10:0} y={lane*(k/10-.5)} width={lane/10} height={lane/10+.4} fill={ink}/>):<path fill="#b86642" d="M-4 -6L4 0L-4 6V2L-1 0L-4 -2Z"/>}
 </g>
 <text x={nx} y={ny+4} fontSize={Math.max(12,width*.16)} textAnchor="middle" fill="#fff0c6" fontWeight="900">{i||16}</text>
 {j>=0&&<g transform={`translate(${p.x} ${p.y})`}><circle r="21" fill={ink}/><text textAnchor="middle" y="5" fill="white" fontSize="13">{j+1}号{s.players[j].tile!.step===1?"+1":"−1"}</text></g>}
 </g>})}
 </svg>
 <div className="ct-mid" style={{width:centerW,height:Math.max(centerH,90)}}>
 <div className="ct-lead" style={{color:coat[order[0]]}}>{colors[order[0]]}驼领跑</div>
 <button className="ct-pyramid" disabled={!enabled} aria-label="掷金字塔骰 · +1" onClick={()=>play("roll")} style={{width:machine}}><Machine/><b>{enabled?"掷骰 +1":"金字塔"}</b></button>
 <div className="ct-dice">{colors.map((c,i)=>{const n=s.rolled.find(([v])=>v===i)?.[1]||0;return <span key={i} aria-label={c+(n?"已掷"+n:"未掷")}><Die c={i} n={n}/></span>})}</div>
 </div>
 <svg className="ct-actors" width={w} height={h}>
 {s.track.map((row,n)=>row.map((c,i)=>{
 const pos=position(n,i,row.length)
 const dir=n%16>=5&&n%16<=12?-1:1
 return <g key={c} data-star={c} transform={`translate(${pos.x} ${pos.y})`}>
 <g transform={`scale(${dir*pos.size/104} ${pos.size/104}) translate(-52 -70)`}>
 {!i&&<ellipse cx="47" cy="69" rx="39" ry="4" fill="#be7541"/>}
 <Star c={c}/></g></g>}))}
 </svg>
 {ground&&points.map(({x,y},i)=>s.legal.includes(`tile:${i||16}:1`)?<button key={i} className="ct-spot" style={{left:x,top:y}} onClick={()=>pick(i||16)}>{i||16}</button>:null)}
 </>
}
function Ticket({c,v}:{c:number,v:number}){
 return <div className="ct-stub" style={{background:coat[c]}}>
 <span>{colors[c]}驼</span><strong>{v||"—"}</strong>
 <svg viewBox="50 -1 55 58"><Star c={c}/></svg></div>
}
export function Race({room,send,online,note}:{room:Table,send:(m:object)=>void,online:boolean,note:string}){
 const {state:latest,me,names}=room
 const [s,show]=useState(latest),[menu,open]=useState(""),[busy,setBusy]=useState(false)
 const [size,resize]=useState([0,0]),ref=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null)
 const [die,drop]=useState<number[]>([])
 const [w,h]=size
 const active=online&&!busy&&!s.done&&s.turn===me
 function play(action:Action){if(active&&s.legal.includes(action)){open("");send({kind:"play",version:s.version,action})}}
 useLayoutEffect(()=>{const o=new ResizeObserver(([e])=>resize([e.contentRect.width,e.contentRect.height]));o.observe(stage.current!);return()=>o.disconnect()},[])
 useLayoutEffect(()=>{
 if(latest===s)return
 const el=ref.current!
 const next=latest.version===s.version+1
 const mover=s.turn
 const ticket=latest.players[mover]?.bets
 const roll=latest.log.slice(-22).reverse().find(l=>l.includes("掷出"))?.match(/掷出([白蓝绿黄橙])(\d)，(\d+) → (\d+)/)
 const changed=latest.track.some((r,i)=>r.join()!=s.track[i].join())
 if(!next||matchMedia("(prefers-reduced-motion: reduce)").matches){show(latest);return}
 let timer=0
 const animations:Animation[]=[]
 const animate=(node:Element,frames:Keyframe[],opts:KeyframeAnimationOptions)=>animations.push(node.animate(frames,{...opts,fill:"forwards"}))
 const finish=()=>{drop([]);show(latest);setBusy(false)}
 if(changed&&roll){
 setBusy(true)
 const c=colors.indexOf(roll[1]),steps=+roll[2],from=+roll[3],to=+roll[4]
 drop([c,steps])
 animate(el.querySelector(".ct-pyramid svg")!,[-5,6,-6,5,0].map(deg=>({transform:"rotate("+deg+"deg)"})),{duration:360})
 animate(el.querySelector(".ct-cap")!,[{transform:"none"},{transform:"translate(34px,-11px) rotate(34deg)"},{transform:"none"}],{delay:240,duration:560})
 const {pt,position}=layout(w,h)
 const group=s.track[from],first=group.indexOf(c)
 const stops=Array.from({length:steps},(_,k)=>from+k+1)
 if(to!==from+steps)stops.push(to)
 const reverse=to<from+steps
 group.slice(first).forEach((v,i)=>{
 const node=el.querySelector('[data-star="'+v+'"]')!
 const begin=position(from,first+i,group.length)
 const frames:Keyframe[]=[]
 let prev:Pt=begin
 frames.push({transform:`translate(${prev.x}px,${prev.y}px)`})
 stops.forEach((n,k)=>{
 const last=k===stops.length-1
 const end=last?position(n,latest.track[n].indexOf(v),latest.track[n].length):position(n,i,group.length-first)
 const slide=last&&reverse
 frames.push({transform:`translate(${(prev.x+end.x)/2}px,${(prev.y+end.y)/2-(slide?0:Math.min(28,pt(n).y*.45))}px)`})
 frames.push({transform:`translate(${end.x}px,${end.y}px)`});prev=end
 })
 animate(node,frames,{duration:stops.length*320,delay:1170})
 })
 timer=window.setTimeout(finish,1180+stops.length*320)
 }else if(ticket.length>s.players[mover].bets.length){
 setBusy(true)
 const [c]=ticket.at(-1)!
 const src=el.querySelectorAll(".ct-stack")[c].querySelector(":scope > div:last-child .ct-stub")!
 const dest=el.querySelectorAll(".ct-person")[mover].getBoundingClientRect()
 const box=src.getBoundingClientRect()
 const x=dest.left+dest.width/2-box.left-box.width/2,y=dest.top+dest.height/2-box.top-box.height/2
 animate(src,[{transform:"none"},{transform:"translateY(-15px) rotate(-7deg)"},{transform:`translate(${x}px,${y}px) scale(.22)`}],{duration:540,easing:"ease-in-out"})
 timer=window.setTimeout(finish,560)
 }else finish()
 return ()=>{clearTimeout(timer);animations.forEach(a=>a.cancel());setBusy(false);drop([])}
 },[latest,s,w,h])
 const winners=names.filter((_,i)=>s.players[i].money===Math.max(...s.players.map(p=>p.money))).join("、")
 return <main ref={ref} className="ct">
 <header><b>骆驼大赛</b><span>第 {s.leg} 段</span><strong>{!online?"重连中":busy?"比赛中":s.done?"比赛结束":active?"轮到你":(s.turn+1)+"号行动"}</strong><button onClick={()=>open("记录")}>记录</button></header>
 <div className="ct-players">{s.players.map((p,i)=><button key={i} className={"ct-person"+(i===s.turn?" turn":"")} onClick={()=>open("玩家")}><b>{me===i?"我":i+1+"号"}</b><span>{p.money}</span></button>)}</div>
 <div className="ct-stage" ref={stage}>{w>0&&<Circuit {...{w,h,s,play}} enabled={active} ground={menu==="选格"} pick={n=>open(String(n))}/>}
 {die.length>0&&<div className="ct-drop"><Die c={die[0]} n={die[1]}/></div>}
 </div>
 <aside><div className="ct-caption"><b>赛段票</b><span>{s.players[me].bets.map(([c,v])=>colors[c]+v).join(" ")||"押中第一得票面分"}</span></div>
 <div className="ct-tickets">{colors.map((v,c)=><button className="ct-stack" key={c} aria-label={"取"+v+"驼"+(s.tickets[c][0]||0)+"分票"} disabled={!active||!s.tickets[c].length} onClick={()=>play(`ticket:${c}`)}>{s.tickets[c].slice().reverse().map((n,i)=><div key={n} style={{bottom:i*3}}><Ticket c={c} v={n}/></div>)}{!s.tickets[c].length&&<span>{v}驼<br/>售罄</span>}</button>)}</div>
 <footer>{s.done?<button onClick={()=>open("记录")}>获胜 · {winners}</button>:menu==="选格"?<button onClick={()=>open("")}>点跑道格号放置 · 取消</button>:<><button disabled={!active} onClick={()=>open("选格")}>放地形</button><button disabled={!active} onClick={()=>open("预测")}>押冠军 / 末名</button></>}</footer></aside>
 {(menu&&menu!=="选格"||note)&&<div className="ct-modal"><section><button onClick={()=>open("")}>关闭</button>
 {note|| (menu==="玩家"?s.players.map((p,i)=><p key={i}>{i+1}号 {names[i]} · {p.money} 币 · 骰 {p.rolls} · {p.bets.map(([c,v])=>colors[c]+v).join(" ")}</p>):menu==="预测"?colors.map((v,c)=><p key={c}>{v}驼 {(["win","last"] as const).map(t=><button key={t} disabled={!s.legal.includes(`${t}:${c}`)} onClick={()=>play(`${t}:${c}`)}>{t==="win"?"押冠军":"押末名"}</button>)}</p>):Number(menu)?<p>{menu}格 <button onClick={()=>play(`tile:${+menu}:1`)}>绿洲 +1</button><button onClick={()=>play(`tile:${+menu}:-1`)}>海市蜃楼 −1</button></p>:<>{s.done&&<h2>获胜 · {winners}</h2>}<p>房间 {room.code} · 冠军 {s.win.map(v=>v===null?"▣":colors[v])} / 末名 {s.last.map(v=>v===null?"▣":colors[v])}</p>{s.log.slice().reverse().map((l,i)=><p key={i}>{l}</p>)}</>)}</section></div>}
 </main>
}
