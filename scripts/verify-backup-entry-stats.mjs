import assert from "node:assert/strict";
import {Agent} from "node:https";
import {readFileSync} from "node:fs";
import {io} from "socket.io-client";

// Invoked only by verify-backup-entry.mjs using its generated .test hosts,
// loopback listeners, disposable local account/store and TLS certificates.
export async function verifyBackupStats({main,edge,other,cert,get}){
 for(const [i,url] of [main,edge,other].entries())assert.match(url,new RegExp("^https://"+["main","edge","other"][i]+"\\.test:[0-9]+$"));
 const today=async()=>{const r=await get(main+"/api/stats?key=local-only");assert.equal(r.status,200);const v=JSON.parse(r.body);return v.days.find(d=>d.day===v.today)??{devices:0,players:0};};
 const live=async()=>{const r=await get(main+"/api/health?key=local-only");assert.equal(r.status,200);return JSON.parse(r.body).live;};
 const id=n=>"localstats"+String(n).padStart(14,"0");
 const ping=async(url,n,ip,headers={})=>assert.equal((await get(url+"/api/ping",{"content-type":"application/json","user-agent":"local identical test UA",...headers},"POST",JSON.stringify({d:id(n),f:"old"}),ip)).status,204);
 // Every ping receives 204 even when the daily-device counter's limit rejects
 // a newly invented ID. Check actual persisted aggregation via admin API.
 const before=(await today()).devices;
 const a="127.0.0.2",b="127.0.0.3";
 const start=Date.now();
 for(let offset=0;offset<300;offset+=10) await Promise.all(Array.from({length:10},(_,i)=>ping(edge,offset+i,a)));
 assert.ok(Date.now()-start<60000,"fixture exceeded one limit window; rerun");
 assert.equal((await today()).devices,before+300);
 await ping(other,301,a); // same actual network across alias, still limited
 assert.equal((await today()).devices,before+300);
 // Client-supplied XFF, verified marker or alias are overwritten by Caddy.
 await ping(other,302,b,{"x-forwarded-for":"198.51.100.200","x-zl-client-ip":a,"x-zl-verified-entry":"1","x-zl-entry-origin":edge});
 assert.equal((await today()).devices,before+301);
 await ping(edge,303,b,{cookie:"zl_d="+id(302)+".old"});
 assert.equal((await today()).devices,before+301);
 await ping(main,304,"127.0.0.4",{"x-zl-entry-origin":edge,"x-zl-verified-entry":"1","x-zl-client-ip":a,"x-forwarded-for":"198.51.100.201"});
 assert.equal((await today()).devices,before+302);
 console.log("PASS actual mTLS /api/ping: same shared relay 300/client/min, second real client counts, alias switch does not bypass, direct spoof stripped, same cookie dedup");

 const sockets=[],agents=[];
 const connect=async(site,ip,cookie,namespace="/",spoof={})=>{
   // Resolve .test only to the local fixture and pin the generated TLS CA.
   const agent=new Agent({ca:readFileSync(cert),localAddress:ip,lookup:(_host,opts,cb)=>opts?.all?cb(null,[{address:"127.0.0.1",family:4}]):cb(null,"127.0.0.1",4)});
   agents.push(agent);
   const sock=io(site+namespace,{forceNew:true,transports:["websocket"],agent,reconnection:false,timeout:7000,extraHeaders:{"user-agent":"local identical test UA",origin:site,...(cookie?{cookie}:{}),...spoof}});
   sockets.push(sock);
   await new Promise((ok,bad)=>{sock.once("connect",ok);sock.once("connect_error",bad);});
   return sock;
 };
 const awaitLive=async(expected)=>{
   let v;
   for(let i=0;i<40;i++){v=await live();if(Object.entries(expected).every(([k,n])=>v[k]===n))return v;await new Promise(r=>setTimeout(r,200));}
   assert.fail("expected local live metric "+JSON.stringify(expected)+", actually "+JSON.stringify(v));
 };
 const ack=async(socket,event,data)=>{const r=await socket.timeout(7000).emitWithAck(event,data);assert.ok(r?.ok,"local synthetic room "+event+": "+String(r?.error??r?.message??"not ok"));return r;};
 try{
   const baseline=(await live()).site;
   const first=await connect(edge,a,undefined,"/site"),second=await connect(other,b,undefined,"/site");
   await awaitLive({site:baseline+2});
   const duplicate=await connect(edge,a,undefined,"/site");
   await awaitLive({site:baseline+2});
   const direct=await connect(main,"127.0.0.4",undefined,"/site",{"x-zl-entry-origin":edge,"x-zl-verified-entry":"1","x-zl-client-ip":a,"x-forwarded-for":b});
   const directDup=await connect(main,"127.0.0.4",undefined,"/site",{"x-zl-entry-origin":other,"x-zl-verified-entry":"1","x-zl-client-ip":b,"x-forwarded-for":a});
   await awaitLive({site:baseline+3});
   for(const s of [first,second,duplicate,direct,directDup])s.disconnect();
   await awaitLive({site:baseline});
   console.log("PASS true mTLS cookie-less site fallback: identical UA and distinct TCP clients count separately, same network unchanged, forged public forwarding marker ignored");

   // Browser device cookies are independent of network/UA. Open two private
   // tables through all 3 entry URLs; one browser/device joins both tables.
   const cA="zl_d="+id(500)+".old",cB="zl_d="+id(501)+".old",cC="zl_d="+id(502)+".old";
   const host1=await connect(main,a,cA),guest1=await connect(edge,a,cB);
   const host2=await connect(main,a,cA),guest2=await connect(other,a,cC);
   await awaitLive({site:baseline+3});
   const table=async(host,guest)=>{
     const {code}=await ack(host,"rr:create",{});
     await ack(host,"rr:join",{code});await ack(guest,"rr:join",{code});
     const {token}=await ack(host,"rr:claim",{code,name:"统计甲"});
     await ack(guest,"rr:claim",{code,name:"统计乙"});
     return {code,token};
   };
   const t1=await table(host1,guest1),t2=await table(host2,guest2);
   // Additional tab sharing the existing host device and seat on table 1.
   const twin=await connect(main,a,cA);
   await ack(twin,"rr:join",t1);
   await awaitLive({site:baseline+3,activeTableDevices:0});
   await ack(host1,"rr:lobby",{...t1,action:{type:"START"}});
   await ack(host2,"rr:lobby",{...t2,action:{type:"START"}});
   await awaitLive({site:baseline+3,playing:3,activeTableDevices:4});
   console.log("PASS same-backend three entries: 3 unique devices / 2 tables / 4 device-table participations, same-table duplicate not double-counted");
 }finally{for(const s of sockets)s.disconnect();for(const a of agents)a.destroy();}
}
