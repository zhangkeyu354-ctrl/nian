import { randomBytes, randomInt } from "node:crypto";
import type { Server } from "socket.io";
import { collect, deal, deck, move, view, type Count, type Table } from "../../../packages/deep-sea/table.ts";
type Room={n:Count;practice:boolean;keys:string[];connections:string[];game?:Table;version:number;seen:number};
function shuffled(){
  const a=deck.slice();
  for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
export function attachDeepSea(io:Server,limit:number,ttl:number){
  const ns=io.of("/deep-sea"), rooms=new Map<string,Room>();
  const publish=(r:Room)=>{
    r.connections.forEach((id,i)=>ns.sockets.get(id)?.emit("table",{
      version:r.version,n:r.n,online:r.connections.map(Boolean),seat:i,practice:r.practice,
      game:r.game?view(r.game,i):null
    }));
  };
  const expire=setInterval(()=>{
    for(const [code,r] of rooms)if(!r.connections.some(Boolean)&&Date.now()-r.seen>ttl)rooms.delete(code);
  },60000);
  expire.unref();
  io.httpServer.once("close",()=>clearInterval(expire));
  ns.on("connection",socket=>{
    let room:Room|undefined,seat=-1;
    socket.on("enter",(msg,reply)=>{
      if(typeof reply!=="function"||!msg||room)return;
      let code=msg.code,r:Room|undefined;
      if(!code){
        if(![3,4,5].includes(msg.n)||rooms.size>=limit)return reply({error:"无法创建房间"});
        code=randomBytes(12).toString("hex");
        r={n:msg.n,practice:msg.practice===true,keys:[],connections:[],version:0,seen:Date.now()};
        rooms.set(code,r);
      }else r=rooms.get(code);
      if(!r)return reply({error:"房间已失效"});
      seat=r.keys.indexOf(msg.key);
      if(seat<0){
        if(msg.key||r.keys.length>=r.n)return reply({error:"座位无效或已坐满"});
        seat=r.keys.push(randomBytes(24).toString("hex"))-1;
      }
      room=r;
      const old=r.connections[seat];
      r.connections[seat]=socket.id;
      if(old)ns.sockets.get(old)?.disconnect();
      reply({code,key:r.keys[seat],seat});
      if(!r.game&&r.keys.length===r.n){r.game=deal(r.n,shuffled(),r.practice);r.version++}
      publish(r);
    });
    socket.on("act",(msg,reply)=>{
      if(typeof reply!=="function")return;
      const r=room;
      if(!r?.game||r.connections[seat]!==socket.id||msg?.version!==r.version)return reply(false);
      if(msg.action==="again"&&seat===0&&["won","lost"].includes(r.game.phase)){
        const prev=r.game;
        r.game=deal(r.n,shuffled(),r.practice);
        if(prev.phase==="lost"){r.game.rescue=prev.rescue;r.game.attempt=prev.attempt+1}
      }else if(!move(r.game,seat,msg.action,typeof msg.card==="string"?msg.card:""))return reply(false);
      r.version++;reply(true);publish(r);
      if(r.game.phase==="take"){
        const game=r.game;
        setTimeout(()=>{collect(game);r.version++;publish(r)},2110).unref();
      }
    });
    socket.on("disconnect",()=>{
      if(room?.connections[seat]===socket.id){
        room.connections[seat]="";room.seen=Date.now();publish(room);
      }
    });
  });
}
