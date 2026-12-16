import {useEffect,useRef,useState} from "react";
import {io,type Socket} from "socket.io-client";
import {llEvents as E,type LLAction,type LLSnapshot} from "../../../../packages/love-letter/src/protocol.ts";
import type {Ack} from "../../../../packages/shared/src/protocol.ts";
import {bindTokenReclaim} from "../TokenRoomLifecycle.tsx";
import {roomSyncGuard} from "../room-sync-guard.ts";

export const llStore={get:(k:string)=>{try{return localStorage.getItem(k)??"";}catch{return "";}},
 set:(k:string,v:string)=>{try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);}catch{}}
};
export const seatKey=(code:string)=>"ll-seat-"+code;
// App bootstrap installs the shared localStorage/cookie fallback for all *-seat keys.
function readSeat(code:string){return llStore.get(seatKey(code));}
function writeSeat(code:string,value:string){llStore.set(seatKey(code),value);}
export function call<T>(s:Socket,event:string,payload:object):Promise<Ack<T>>{
 return new Promise(resolve=>s.timeout(7500).emit(event,payload,(err:unknown,res?:Ack<T>)=>resolve(!err&&res?res:{ok:false,error:"服务器连接稍慢，请先核对牌桌再试。"})));
}
function connect(){return io({transports:["websocket","polling"]});}
export async function createLoveLetter(requestId:string){
 const s=connect();try{return await call<{code:string}>(s,E.create,{requestId});}finally{s.disconnect();}
}
export function useLoveLetter(code:string,partyToken?:string){
 const [snap,setSnap]=useState<LLSnapshot|null>(null),[connected,setConnected]=useState(false),[error,setError]=useState(""),[removed,setRemoved]=useState(false);
 const sref=useRef<Socket|null>(null),tref=useRef(""),latest=useRef<LLSnapshot|null>(null),retry=useRef<()=>void>(()=>{});
 useEffect(()=>{
  const s=connect();sref.current=s;latest.current=null;setSnap(null);setRemoved(false);setConnected(false);
  tref.current=partyToken??readSeat(code);let active=true,epoch=0,joining=false;
  const accept=(n:LLSnapshot,allowLower=false)=>{
   if(!active||n.code!==code||!allowLower&&latest.current&&n.version<latest.current.version)return;
   latest.current=n;setSnap(n);
  };
  const join=async()=>{
   if(!active||!s.connected||joining)return;
   joining=true;const tag=++epoch;
   let r=await call<{snapshot:LLSnapshot}>(s,E.join,{code,token:tref.current||undefined});
   if(active&&tag===epoch&&!r.ok&&!partyToken&&tref.current&&/席位已失效/.test(r.error)){
    writeSeat(code,"");tref.current="";
    r=await call<{snapshot:LLSnapshot}>(s,E.join,{code});
   }
   if(tag!==epoch||!active)return;
   joining=false;
   if(r.ok){accept(r.snapshot,true);setConnected(true);setError("");}
   else{setConnected(false);setError(r.error);}
  };
  retry.current=()=>void join();
  const on=(n:LLSnapshot)=>accept(n),off=()=>{epoch++;joining=false;setConnected(false);},gone=()=>{writeSeat(code,"");tref.current="";setRemoved(true);setConnected(false);};
  const started=()=>void join(),focus=()=>{if(document.visibilityState==="visible")void join();};
  s.on("connect",started).on("disconnect",off).on(E.update,on).on(E.removed,gone);
  const rebind=bindTokenReclaim(s,"ll",()=>code,fresh=>{if(partyToken)return;writeSeat(code,fresh);tref.current=fresh;epoch++;joining=false;void join();},
   setError,()=>{if(!partyToken){writeSeat(code,"");tref.current="";setConnected(false);epoch++;joining=false;void join();}});
  const guard=roomSyncGuard(s,"ll",()=>code,()=>latest.current?.version,join);
  window.addEventListener("online",focus);document.addEventListener("visibilitychange",focus);
  if(s.connected)void join();
  return()=>{active=false;epoch++;guard();rebind();window.removeEventListener("online",focus);document.removeEventListener("visibilitychange",focus);s.disconnect();sref.current=null;};
 },[code,partyToken]);
 async function seat(name:string){
  const s=sref.current;if(!s?.connected)return "等待网络恢复";
  const r=await call<{token?:string;snapshot?:LLSnapshot;pending?:boolean}>(s,E.claim,{code,name});
  if(!r.ok)return r.error;if(r.pending)return "已请求接回座位，等待房主确认。";
  if(!r.token||!r.snapshot)return "还没有成功入座。";
  tref.current=r.token;writeSeat(code,r.token);llStore.set("zl:nickname",name);
  latest.current=r.snapshot;setSnap(r.snapshot);setConnected(true);return null;
 }
 async function action(action:LLAction){
  const s=sref.current;if(!s?.connected||!connected||!tref.current)return "等原座位重新连接后再试";
  const r=await call<{snapshot:LLSnapshot}>(s,E.act,{code,token:tref.current,version:latest.current?.version,action});
  if("snapshot" in r){const v=r.snapshot as LLSnapshot;if(!latest.current||v.version>=latest.current.version){latest.current=v;setSnap(v);}}
  if(!r.ok){retry.current();return r.error;}return null;
 }
 return {snap,connected,error,removed,socket:sref.current,seat,action,retry:()=>retry.current()};
}
