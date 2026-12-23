/** 胡闹咖啡厅的联机：开房、入座、重连、出手。 */
import {useEffect,useRef,useState} from "react";
import {io,type Socket} from "socket.io-client";
import type {CrAction,CrSnapshot} from "../../../../packages/coffee/src/protocol.ts";
import type {Ack} from "../../../../packages/shared/src/protocol.ts";
import {bindTokenReclaim} from "../TokenRoomLifecycle.tsx";
import {roomSyncGuard} from "../room-sync-guard.ts";

const timeout="请求超时，请稍后重试。";
export const validCode=(s:string)=>/^[A-Z0-9]{4,8}$/.test(s);
export const seatKey=(c:string)=>"cr-seat-"+c;
export function read(k:string){try{return localStorage.getItem(k)??"";}catch{return "";}}
export function write(k:string,v:string){try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);}catch{}}
const seatCookie=(code:string)=>"zl_s_"+seatKey(code).replace(/[^A-Za-z0-9]/g,"_");
function readSeat(code:string){
  const saved=read(seatKey(code));if(saved)return saved;
  try{
    const prefix=seatCookie(code)+"=";
    const cookie=document.cookie.split(";").map(value=>value.trim()).find(value=>value.startsWith(prefix));
    return cookie?decodeURIComponent(cookie.slice(prefix.length)):"";
  }catch{return "";}
}
function writeSeat(code:string,token:string){
  write(seatKey(code),token);
  try{document.cookie=`${seatCookie(code)}=${encodeURIComponent(token)}; Path=/; Max-Age=${token?86400:0}; SameSite=Lax${location.protocol==="https:"?"; Secure":""}`;}catch{}
}
function request<T extends object>(s:Socket,event:string,data:object):Promise<Ack<T>> {
  return new Promise(resolve=>s.timeout(6500).emit(event,data,(err:unknown,result?:Ack<T>)=>resolve(!err&&result?result:{ok:false,error:timeout})));
}
const newSocket=()=>io({transports:["websocket","polling"]});
export const route=(code:string)=>"/?game=cr&room="+encodeURIComponent(code);
const creations=new Map<string,Promise<Ack<{code:string}>>>();
let memoryIntent="";
const directKey="cr-create-intent";
const validNonce=(nonce:string)=>/^[a-f0-9]{32}$/.test(nonce);
const launchCookie="zl_cr_launches";
type LaunchEntry={nonce:string;code:string;expiry:number};
function launchHistory():LaunchEntry[]{
  try{
    const raw=document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith(launchCookie+"="));
    const entries:unknown=raw?JSON.parse(decodeURIComponent(raw.slice(launchCookie.length+1))):[];
    return Array.isArray(entries)?entries.filter((e):e is LaunchEntry=>e&&typeof e.nonce==="string"&&validNonce(e.nonce)&&typeof e.code==="string"&&validCode(e.code)&&typeof e.expiry==="number"&&e.expiry>Date.now()):[];
  }catch{return [];}
}
export function rememberLaunch(nonce:string,code:string){
  const expiry=Date.now()+43200000;
  const entries=[{nonce,code,expiry},...launchHistory().filter(e=>e.nonce!==nonce)].slice(0,8);
  try{document.cookie=`${launchCookie}=${encodeURIComponent(JSON.stringify(entries))}; Path=/; Max-Age=43200; SameSite=Lax${location.protocol==="https:"?"; Secure":""}`;}catch{}
}
export function createRoom(launchNonce:string){
  const resolved=launchNonce&&launchHistory().find(e=>e.nonce===launchNonce)?.code;
  if(resolved)return Promise.resolve({ok:true,code:resolved} as const);
  if(!launchNonce){
    try{memoryIntent ||= sessionStorage.getItem(directKey)??"";}catch{}
    if(!validNonce(memoryIntent))memoryIntent=Array.from(crypto.getRandomValues(new Uint8Array(16)), byte=>byte.toString(16).padStart(2,"0")).join("");
    try{sessionStorage.setItem(directKey,memoryIntent);}catch{}
  }
  const requestId=launchNonce||memoryIntent;
  const pending=creations.get(requestId);
  if(pending)return pending;
  const s=newSocket();
  const p=request<{code:string}>(s,"cr:create",{requestId}).finally(()=>{creations.delete(requestId);s.disconnect();});
  creations.set(requestId,p);
  return p;
}
export function useRoom(code:string,partyToken?:string){
  const [snap,setSnap]=useState<CrSnapshot|null>(null),[synced,setSynced]=useState(false),[error,setError]=useState("");
  const sref=useRef<Socket|null>(null), latest=useRef<CrSnapshot|null>(null),offset=useRef(0),syncRef=useRef<()=>Promise<void>>(async()=>{}),tokenRef=useRef("");
  useEffect(()=>{
    const s=newSocket();sref.current=s;latest.current=null;setSnap(null);setSynced(false);setError("");
    tokenRef.current=partyToken??readSeat(code);
    let active=true, generation=0;
    let joining:Promise<void>|null=null;
    const accept=(n:CrSnapshot)=>{
      const old=latest.current;
      if(!active||n.code!==code||(old&&n.version<old.version))return;
      latest.current=n;setSnap(n);
    };
    const onUpdate=(n:CrSnapshot)=>accept(n);
    const sync=()=>{
      if(!s.connected||!active)return Promise.resolve();
      if(joining)return joining;
      const epoch=++generation;
      const attempt=async()=>{
        const go=()=>request<{snapshot:CrSnapshot;replaced?:boolean}>(s,"cr:join",{code,token:tokenRef.current||undefined});
        let r=await go();
        if(active&&epoch===generation&&s.connected&&!r.ok&&r.error===timeout)r=await go();
        if(!active||epoch!==generation||!s.connected)return;
        if(!r.ok){setError(r.error);return;}
        if(r.replaced&&!partyToken){writeSeat(code,"");tokenRef.current="";}
        accept(r.snapshot);setSynced(true);setError(r.replaced?"座位已在其他设备登录。":"");
      };
      joining=attempt().finally(()=>{if(epoch===generation)joining=null;});
      return joining;
    };
    syncRef.current=sync;
    const connected=()=>{void sync();}, disconnected=()=>{generation++;joining=null;setSynced(false);};
    const repair=()=>{if(document.visibilityState==="visible")void sync();};
    s.on("connect",connected);s.on("disconnect",disconnected);s.on("cr:update",onUpdate);
    const guard=roomSyncGuard(s,"cr",()=>code,()=>latest.current?.version,sync);
    const unbind=bindTokenReclaim(s,"cr",()=>code,fresh=>{
      if(partyToken)return;
      tokenRef.current=fresh;writeSeat(code,fresh);
      generation++;joining=null;setSynced(false);setError("");void sync();
    },setError,()=>{
      if(partyToken)return;
      tokenRef.current="";writeSeat(code,"");
      latest.current=null;setSnap(null);generation++;joining=null;setSynced(false);void sync();
    });
    window.addEventListener("online",repair);document.addEventListener("visibilitychange",repair);
    const reconcile=window.setInterval(()=>{if(s.connected&&!latest.current)void sync();},12000);
    if(s.connected)connected();
    return ()=>{active=false;generation++;guard();unbind();window.clearInterval(reconcile);s.off("connect",connected);s.off("disconnect",disconnected);s.off("cr:update",onUpdate);s.disconnect();sref.current=null;window.removeEventListener("online",repair);document.removeEventListener("visibilitychange",repair);};
  },[code,partyToken]);
  async function claim(name:string) {
    const s=sref.current;if(!s?.connected)return "等待网络恢复。";
    const r=await request<{token?:string;pending?:boolean}>(s,"cr:claim",{code,name});
    if(!r.ok)return r.error;
    if(r.pending)return "正在等待房主确认回座。";
    if(!r.token)return "未能确认座位。";
    tokenRef.current=r.token;writeSeat(code,r.token);write("zl:nickname",name);
    await syncRef.current();
    if(!latest.current?.mySeat)await syncRef.current();
    return latest.current?.mySeat?null:"未确认座位，请重试。";
  }
  async function act(action:CrAction){
    const socket=sref.current;
    if(!socket?.connected||!synced)return "等待恢复原座位。";
    const r=await request(socket,"cr:act",{code,token:tokenRef.current,version:latest.current?.version,action});
    if(r.ok)return null;
    if(r.error===timeout&&socket.connected){await syncRef.current();return "连接延迟，桌面已重新同步。请确认当前步骤。";}
    return r.error;
  }
  return {snap,synced,error,claim,act,socket:sref.current,now:()=>Date.now()+offset.current, retry:()=>syncRef.current()};
}