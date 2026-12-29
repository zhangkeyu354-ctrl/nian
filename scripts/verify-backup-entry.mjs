// Disposable same-device three-host HTTPS pilot. No production DNS, API keys, or saves.
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from "node:fs";
import {resolve,join} from "node:path";
import {tmpdir} from "node:os";
import {request} from "node:https";
import {createServer} from "node:net";
import {once} from "node:events";
const caddy=process.env.CADDY_BIN||"caddy",ssl=process.env.OPENSSL_BIN||"openssl";
const dir=mkdtempSync(join(tmpdir(),"backup-entry-")),out=resolve("output/backup-entry-test");mkdirSync(out,{recursive:true});
const key=join(dir,"key.pem"),crt=join(dir,"ca.pem"),sites=join(dir,"Caddyfile"),hot="/assets/probe-aB12cD34.js", children=[];
const localPath=p=>p.replaceAll("\\","/");
const tmpPort=async()=>{const s=createServer();s.listen(0,"127.0.0.1");await once(s,"listening");const p=s.address().port;await new Promise(r=>s.close(r));return p};
const [app,pub,edgePort,back]=await Promise.all([tmpPort(),tmpPort(),tmpPort(),tmpPort()]);
const main="https://main.test:"+pub,edge="https://edge.test:"+edgePort,other="https://other.test:"+edgePort;
const env={...process.env,APPDATA:dir,LOCALAPPDATA:dir,XDG_CONFIG_HOME:dir,XDG_DATA_HOME:dir,PRIMARY_AUTHORITY:"main.test:"+pub,PUBLIC_FINGERPRINT_DIR:localPath(join(dir,"static")),PUBLIC_FINGERPRINT_PATHS:hot,EDGE_EGRESS_IP:"192.0.2.81",LOOPBACK_APP:"127.0.0.1:"+app};
const fixtureUp="https://127.0.0.1:"+back;
function proc(file,args,opts={}){const c=spawn(file,args,{windowsHide:true,stdio:"inherit",...opts});children.push(c);return c}
function shell(file,args,opts={}){const r=spawnSync(file,args,{windowsHide:true,encoding:"utf8",env,...opts});if(r.status!==0)throw Error(r.error?.message||r.stderr||r.stdout||"could not execute "+file);return r}
function get(url,headers={},method="GET",body="",localAddress="127.0.0.1"){
 const u=new URL(url);assert.ok([main,edge,other].includes(u.origin));
 return new Promise((yes,no)=>{const r=request({hostname:"127.0.0.1",port:u.port,path:u.pathname+u.search,method,localAddress,servername:u.hostname,ca:readFileSync(crt),headers:{host:u.host,...headers}},s=>{const parts=[];s.on("data",b=>parts.push(b));s.on("end",()=>yes({status:s.statusCode,headers:s.headers,body:Buffer.concat(parts).toString()}))});r.on("error",no);r.setTimeout(5000,()=>r.destroy(Error("timeout")));r.end(body)});
}
const tls='bind 127.0.0.1\n tls "'+localPath(crt)+'" "'+localPath(key)+'"';
try{
 shell(ssl,["req","-x509","-newkey","rsa:2048","-nodes","-sha256","-days","1","-subj","/CN=main.test","-addext","subjectAltName=DNS:main.test,DNS:edge.test,DNS:other.test","-addext","basicConstraints=critical,CA:TRUE","-keyout",key,"-out",crt]);
 let routes=readFileSync("docs/backup-entry/edge.Caddyfile","utf8");
 // Only the loopback transport differs from production (no DNS or external cert).
 routes=routes.replace("reverse_proxy https://{$PRIMARY_AUTHORITY} {","reverse_proxy "+fixtureUp+" {\n transport http {\n tls_server_name main.test\n tls_trusted_ca_certs "+localPath(crt)+"\n }").replace("header_up Host {$PRIMARY_AUTHORITY}","header_up Host main.test:"+back);
 const direct=readFileSync("docs/backup-entry/primary.Caddyfile","utf8");
 const conf="{\n admin off\n auto_https off\n servers {\n protocols h1 h2\n }\n}\n"+direct+"\n"+routes+"\n"+main+" {\n "+tls+"\n import primary_routes\n}\n"+edge+", "+other+" {\n "+tls+"\n import edge_routes\n}\nhttps://main.test:"+back+" {\n "+tls+"\n reverse_proxy 127.0.0.1:"+app+" {\n import primary_from_edge\n header_up -Sec-Fetch-Site\n header_up X-Forwarded-For 192.0.2.81\n }\n}\n";
 writeFileSync(sites,conf);mkdirSync(join(dir,"static/assets"),{recursive:true});writeFileSync(join(dir,"static",hot),"/* local synthetic public file */");
 shell(caddy,["validate","--config",sites,"--adapter","caddyfile"]);
 const appEnv={PATH:process.env.PATH,Path:process.env.Path,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,HOME:process.env.HOME,USERPROFILE:process.env.USERPROFILE,PORT:String(app),HOST:"127.0.0.1",DBD_DATA_DIR:join(dir,"state/rooms"),DBD_PUBLIC_URL:main,DBD_BACKUP_ORIGINS:edge+","+other,DBD_BACKUP_PROXY_IP:"192.0.2.81",ASSET_CDN_BASE:"off",STATUS_KEY:"local-only",FEEDBACK_KEY:"local-only",FEEDBACK_FILE:join(dir,"feedback.json")};
 let appProc=proc(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:appEnv});
 proc(caddy,["run","--config",sites,"--adapter","caddyfile"],{env});
 let ok=false;for(let i=0;i<200;i++){if(await get(main+"/api/health?lite=1").then(x=>x.status===200,()=>false)){ok=true;break};await new Promise(r=>setTimeout(r,250))};assert.ok(ok,"local app did not start");
 for(const site of [main,edge,other])assert.equal(JSON.parse((await get(site+"/api/info")).body).publicUrl,site);
 for(const path of ["/status.html","/api/admin/broadcast","/api/feedback?key=local-only","/api/play-check","/api/stats"])assert.equal((await get(edge+path)).status,403,path);
 const lan=await get(edge+"/api/di/lan-invite");assert.equal(lan.status,200);assert.deepEqual(JSON.parse(lan.body),{origins:[]});
 const health=JSON.parse((await get(edge+"/api/health?key=local-only")).body);assert.ok(health.ok&&!Object.hasOwn(health,"rooms")&&!Object.hasOwn(health,"online"));
 const hit=await get(edge+hot);assert.equal(hit.status,200);assert.match(hit.headers["cache-control"],/immutable/);assert.equal(hit.headers["alt-svc"],undefined);assert.equal(hit.body,"/* local synthetic public file */");
 const me=await get(edge+"/api/account/me");assert.match(me.headers["cache-control"],/no-store/);assert.equal(JSON.parse(me.body).account,null);
 console.log("PASS real TLS/2-hop Caddy account, health, cache hit/miss, private/admin separation");
 // Valid public feedback must not expose its admin list or pool all edge users.
 const payload=JSON.stringify({type:"idea",text:"controlled local feedback"});
 for(let i=0;i<5;i++)assert.equal((await get(edge+"/api/feedback",{"content-type":"application/json"},"POST",payload)).status,200);
 assert.equal((await get(edge+"/api/feedback",{"content-type":"application/json"},"POST",payload)).status,429);
 assert.equal((await get(edge+"/api/feedback",{"content-type":"application/json"},"POST",payload,"127.0.0.2")).status,200);
 assert.equal(JSON.parse((await get(main+"/api/feedback?key=local-only")).body).items.length,6);
 console.log("PASS feedback written to local file, 5/10min per IP, separate TCP clients independent");
 if(!process.argv.includes("--http-only")){
  const qa=proc(process.execPath,["--import","tsx","scripts/verify-backup-entry-games.mts",main,edge,other,out]);
  const [exit]=await once(qa,"exit");assert.equal(exit,0);
 }
 for(const [mode,aliases,ip] of [["disabled","",""],["invalid","http://wrong.test","not-an-ip"]]){
  const exited=once(appProc,"exit");appProc.kill();await exited;
  appProc=proc(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...appEnv,DBD_BACKUP_ORIGINS:aliases,DBD_BACKUP_PROXY_IP:ip}});
  let ready=false;for(let i=0;i<200;i++){if(await get(main+"/api/health?lite=1").then(x=>x.status===200,()=>false)){ready=true;break;}await new Promise(r=>setTimeout(r,200));}assert.ok(ready);
  const write=await get(main+"/api/account/register",{origin:main,"content-type":"application/json"},"POST",JSON.stringify({username:"qa_"+mode,password:"synthetic-test-password"}));
  assert.equal(write.status,201);assert.ok(write.headers["set-cookie"]?.length);
  assert.match((await get(main+"/socket.io/?EIO=4&transport=polling",{origin:main})).body,/^0\{/);
  assert.equal((await get(edge+"/api/account/me")).status,403);
  assert.equal((await get(edge+"/socket.io/?EIO=4&transport=polling",{origin:edge})).status,403);
  console.log("PASS "+mode+" alias configuration: primary account POST and socket handshake available, backup authentication and handshakes denied");
 }
}finally{
 for(const c of children.reverse())if(c.exitCode===null&&c.signalCode===null){const done=once(c,"exit").catch(()=>{});c.kill();await done;}
 rmSync(dir,{recursive:true,force:true,maxRetries:4,retryDelay:200});
}
