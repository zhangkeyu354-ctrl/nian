import { useEffect,useState } from "react";
import type {CaAck,CaCommand,CaRoomView} from "../../../../packages/shared/src/ca-protocol.ts";
type Props={room:CaRoomView;act:(a:CaCommand)=>Promise<CaAck>;busy:boolean};
export function useServerTime(now:number){const [time,setTime]=useState(now);useEffect(()=>{const start=performance.now(),refresh=()=>setTime(now+performance.now()-start);refresh();const id=setInterval(refresh,750);return()=>clearInterval(id)},[now]);return time}
export function StewardBanner({room,act,busy,open}:{open:()=>void}&Props){
 const viewer=room.seats[room.me],now=useServerTime(room.serverNow);
 if(!viewer)return null;
 if(viewer.managed)return <div className="ca-steward-alert"><b>你的座位正由搭档代走</b><button type="button" disabled={busy} onClick={()=>void act({type:"RESUME_CONTROL"})}>恢复亲自操作</button></div>;
 if(!room.vote)return null;
 if(room.vote.targetId===viewer.id)return <div className="ca-steward-alert"><b>{room.vote.respondUntil&&room.vote.respondUntil>now?"请在 "+Math.ceil((room.vote.respondUntil-now)/1000)+" 秒内回应":"伙伴提议托管你的座位"}</b><button type="button" disabled={busy} onClick={()=>void act({type:"RESUME_CONTROL"})}>我还在，继续自己玩</button></div>;
 return <div className="ca-steward-alert"><b>{room.vote.targetId===viewer.id?"大家在等你回应是否需要托管":"本桌有一项托管提议"}</b><button type="button" onClick={open}>查看提议</button></div>;
}
export function StewardPanel({room,act,busy}:{room:CaRoomView;act:Props["act"];busy:boolean}){
 const me=room.seats[room.me],vote=room.vote,now=useServerTime(room.serverNow),host=me?.id===room.hostId;
 const [confirm,setConfirm]=useState<{id:string;kind:"direct"|"vote"}|null>(null);
 const names=(id:string)=>room.seats.find(s=>s.id===id)?.name??"队员", target=confirm&&room.seats.find(s=>s.id===confirm.id);
 if(!me||room.phase!=="playing")return null;
 if(vote){const id=vote.targetId,eligible=id!==me.id&&vote.by!==me.id&&!me.bot&&!me.managed,remaining=Math.max(0,Math.ceil((vote.expiresAt-now)/1000));
 return <section className="ca-care"><small>在座伙伴投票</small><h3>要让搭档代{names(id)}走吗？</h3><p>{vote.targetMode==="idle"?"该玩家还在线，但轮到后一直没有操作。":"该玩家已持续离线。"}通过后保留本人的棋盘和分数，回来后可以收回操作。</p>
 {vote.targetMode==="idle"&&vote.respondUntil&&vote.respondUntil>now&&<p>还为本人保留 {Math.ceil((vote.respondUntil-now)/1000)} 秒回应时间。</p>}
 <p><b>同意 {vote.yes.length}/{vote.need}</b> · 不同意 {vote.no.length} · 剩余 {remaining} 秒</p>
 {id===me.id&&<button type="button" className="ca-primary" disabled={busy} onClick={()=>void act({type:"RESUME_CONTROL"})}>我还在，继续自己玩</button>}
 {eligible&&<div className="ca-actions"><button type="button" disabled={busy||vote.yes.includes(me.id)} onClick={()=>void act({type:"VOTE_KICK",playerId:id})}>{vote.yes.includes(me.id)?"已同意":"同意托管"}</button>
 <button type="button" disabled={busy||vote.no.includes(me.id)} onClick={()=>void act({type:"VOTE_NO",playerId:id})}>{vote.no.includes(me.id)?"已投不同意":"不同意"}</button></div>}
 {vote.by===me.id&&<button className="ca-link" type="button" disabled={busy} onClick={()=>void act({type:"CANCEL_VOTE",playerId:id})}>撤回我的提议</button>}</section>}
 if(target&&confirm){return <section className="ca-care"><small>再次确认</small><h3>{confirm.kind==="direct"?"托管":"发起投票托管"}{target.name}？</h3><p>搭档只接手操作，不移除玩家。玩家找回原座后可自行恢复。</p><div className="ca-actions"><button onClick={()=>setConfirm(null)}>先不提议</button><button className="ca-primary" disabled={busy} onClick={async()=>{const answer=await act({type:confirm.kind==="direct"?"TAKEOVER":"VOTE_KICK",playerId:target.id});if(answer.ok)setConfirm(null)}}>{confirm.kind==="direct"?"确认托管":"发起投票"}</button></div></section>}
 const list=room.seats.filter(s=>s.id!==me.id&&!s.bot&&!s.managed&&s.takeoverEligibleAt!=null&&s.takeoverKind);
 return <section className="ca-care"><small>本站联机约定</small><h3>伙伴临时离开怎么办？</h3><p>轮到的玩家掉线后，等九十秒会代走这一步。在线但九十秒没有行动时，可以提议投票；本人至少有二十秒回应。持续托管保留棋盘和分数，本人可随时恢复。</p>
 {me.managed&&<button type="button" className="ca-primary" disabled={busy} onClick={()=>void act({type:"RESUME_CONTROL"})}>恢复亲自操作</button>}
 {list.map(s=>{const wait=Math.max(0,Math.ceil((s.takeoverEligibleAt!-now)/1000));return <div className="ca-care-member" key={s.id}><div><b>{s.name}</b><small>{s.takeoverKind==="idle"?"轮到后尚未操作":"已离线"}{wait?" · "+wait+"秒后可提议":" · 可提议托管"}</small></div>
 {wait===0&&!me.managed&&<div className="ca-actions"><button type="button" disabled={busy} onClick={()=>setConfirm({id:s.id,kind:"vote"})}>提议投票</button>{host&&!room.party&&s.takeoverKind==="offline"&&<button type="button" disabled={busy} onClick={()=>setConfirm({id:s.id,kind:"direct"})}>房主托管</button>}</div>}</div>})}</section>;
}
