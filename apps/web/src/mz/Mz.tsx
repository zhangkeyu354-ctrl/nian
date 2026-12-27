import {useEffect,useRef,useState} from 'react'
import {TokenRoomLifecycle} from '../TokenRoomLifecycle.tsx'
import {getNickname} from '../nickname.ts'
import {createRoom,seatKey,useMzRoom} from './net.ts'
import type {MzAction,MzSnapshot} from '../../../../packages/not-a-hat/src/protocol.ts'
type Panel=Window & {openMenu?:()=>void;paint?:(snap:MzSnapshot|null,party:boolean,online:boolean,message:string,nickname:string,send:(a:MzAction|{type:"JOIN"|"CREATE"|"RETRY";name:string})=>Promise<string|null>)=>void}
function Screen({code,token}:{code:string,token?:string}){
const net=useMzRoom(code,token),f=useRef<HTMLIFrameElement>(null),[ready,setReady]=useState(0),[sheet,setSheet]=useState(false),[tip,setTip]=useState(''),s=net.snap,playing=!!s?.view
const host=!!s?.players.find(p=>p.id===s.mySeat)?.host
useEffect(()=>{
const w=f.current?.contentWindow as Panel|null
if(w)w.openMenu=()=>{setTip('');setSheet(true)}
w?.paint?.(s,!!token,net.online,net.error,getNickname()||'',async a=>{
if(a.type==='JOIN')return net.claim(a.name)
if(a.type==='RETRY'){net.retry();return null}
return net.act(a as MzAction)
})
},[ready,s,net.online,net.error,token])
useEffect(()=>{
 const resize=()=>{if(f.current)f.current.style.maxHeight=(window.visualViewport?.height||innerHeight)+'px'}
 resize();window.visualViewport?.addEventListener('resize',resize)
 return ()=>window.visualViewport?.removeEventListener('resize',resize)
},[])
return <TokenRoomLifecycle socket={net.socket} game="mz" code={code} host={!token&&host} party={!!token} tokenKey={seatKey(code)} buttonClass="mz-action" actionTarget="#mz-room-actions" mySeatId={s?.mySeat??null} players={s?.players} inGame={!!s?.view}>
<main className="mz-app" data-testid="mz-room" data-code={code} style={{position:'relative',height:token?'100%':'100dvh',width:'100%',overflow:'hidden'}}>
<iframe title="似帽非帽" ref={f} style={{display:'block',width:'100%',height:'100%',border:0}} src="/mz/online.html" onLoad={()=>setReady(n=>n+1)}/>
{!token&&<style>{'@font-face{font-family:mzhand;src:url(/mz/hand.woff2)}.mz-side{position:absolute;right:10px;top:52px;display:flex;gap:4px;z-index:5}.mz-app .mz-action{min-height:44px;padding:0 8px;border:0;background:none;color:#1f1a1d;font:17px mzhand,sans-serif;text-decoration:underline;text-underline-offset:4px;box-shadow:none;cursor:pointer}.mz-side.play{display:none}.mz-side.play.open{display:flex;flex-direction:column;align-items:stretch;gap:0;right:8px;top:48px;padding:8px 10px;background:#fff9ec;border-radius:13px 17px 14px 16px;box-shadow:0 2px 0 #e3d4b4,0 6px 8px #783e004d;z-index:21}.mz-side.open .mz-action{text-align:left;text-decoration:none;font-size:20px}.mz-shade{position:absolute;inset:0;z-index:20;border:0;border-radius:0;padding:0;background:#1f1a1d59}'}</style>}
{sheet&&playing&&!token&&<button className="mz-shade" aria-label="关上菜单" onClick={()=>setSheet(false)}/>}
<div className={'mz-side'+(playing?' play':'')+(sheet?' open':'')} hidden={!!token}>
{sheet&&playing&&<><button className="mz-action" onClick={async()=>{try{await navigator.clipboard.writeText(location.href);setTip('链接已复制')}catch{setTip('把房号告诉朋友')}}}>{tip||'房号 '+code+'，复制链接'}</button><button className="mz-action" onClick={()=>{location.href='/'}}>回大厅</button></>}
<div id="mz-room-actions" style={{display:'contents'}}/></div></main></TokenRoomLifecycle>
}
export function Mz({code,token}:{code?:string,token?:string}={}){
const q=new URLSearchParams(location.search),room=code||q.get('room')?.toUpperCase()
const [note,set]=useState(''),[busy,lock]=useState(false)
async function create(){
lock(true)
const r=await createRoom(q.get('launch')||'')
if(r.ok){sessionStorage.setItem('mz-sit',r.code);location.replace('/?game=mz&room='+r.code)}
else {lock(false);set(r.error)}
}
useEffect(()=>{if(!room&&q.get('new')==='1')void create()},[])
if(room)return <Screen code={room} token={token}/>
return <main className="mz-app" style={{background:'repeating-linear-gradient(90deg,#f6b52e 0 58px,#ffc958 58px 116px)',height:'100dvh',overflow:'auto',color:'#1f1a1d'}}>
<style>{'@font-face{font-family:mzhand;src:url(/mz/hand.woff2)}.mz-app button,.mz-action{background:#1f1a1d;color:#fff9ec;border:none;border-radius:14px 18px 12px 17px;min-height:44px;padding:10px 22px;font:21px mzhand,sans-serif}.mz-app button:active{transform:translateY(2px)}'}</style>
<div style={{width:'min(100%,540px)',margin:'auto',padding:'5vh 15px'}}><a href="/" style={{color:'inherit'}}>‹ 大厅</a><img alt="似帽非帽" src="/assets/hall/mz-card.webp" style={{width:'100%',display:'block',margin:'20px 0'}}/>
<button style={{width:'100%'}} onClick={create} disabled={busy}>{busy?'正在开房间':'开房间'}</button>
<form style={{display:'flex',gap:10,marginTop:16}} onSubmit={e=>{e.preventDefault();const c=String(new FormData(e.currentTarget).get('code')).trim().toUpperCase();if(/^[A-Z0-9]{4}$/.test(c))location.href='/?game=mz&room='+c;else set('请输入四位房号')}}><input style={{flex:1,minWidth:0,background:'#fff9ec',color:'#1f1a1d',fontSize:18,padding:'10px 14px',border:0,borderRadius:'13px 17px 14px 16px'}} name="code" aria-label="房号" placeholder="四位房号" maxLength={4}/><button>加入</button></form>{note}</div></main>
}
