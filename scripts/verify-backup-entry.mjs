// Disposable same-device three-host HTTPS pilot. No production DNS, API keys, or saves.
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from "node:fs";
import {resolve,join} from "node:path";
import {tmpdir} from "node:os";
import {request} from "node:https";
import {connect as h2connect} from "node:http2";
import {X509Certificate} from "node:crypto";
import {createServer} from "node:net";
import {once} from "node:events";
const caddy=process.env.CADDY_BIN||"caddy",primaryCaddy=process.env.CADDY_PRIMARY_BIN||caddy,ssl=process.env.OPENSSL_BIN||"openssl";
const dir=mkdtempSync(join(tmpdir(),"backup-entry-")),out=resolve("output/backup-entry-test");mkdirSync(out,{recursive:true});
const key=join(dir,"key.pem"),crt=join(dir,"ca.pem"),sites=join(dir,"Caddyfile"),edgeSites=join(dir,"Edge.Caddyfile"),relayKey=join(dir,"relay-key.pem"),relayCert=join(dir,"relay-cert.pem"),clientKey=join(dir,"client-key.pem"),clientCert=join(dir,"client-cert.pem"),wrongKey=join(dir,"wrong-key.pem"),wrongCert=join(dir,"wrong-cert.pem"),signedWrongCert=join(dir,"signed-wrong-cert.pem"),hot="/assets/probe-aB12cD34.js", children=[];
const localPath=p=>p.replaceAll("\\","/");
const tmpPort=async()=>{const s=createServer();s.listen(0,"127.0.0.1");await once(s,"listening");const p=s.address().port;await new Promise(r=>s.close(r));return p};
const [app,pub,edgePort]=await Promise.all([tmpPort(),tmpPort(),tmpPort()]);
const routeMode=process.argv.includes("--route-check");
const mainHost=routeMode?"43-132-188-224.sslip.io":"main.test",
 edgeHost=routeMode?"152-175-245-117.sslip.io":"edge.test",
 otherHost=routeMode?"152.175.245.117.nip.io":"other.test";
const mainSite="https://"+mainHost+":"+pub,edgeSite="https://"+edgeHost+":"+edgePort,otherSite="https://"+otherHost+":"+edgePort;
const main=routeMode?"https://"+mainHost:mainSite,edge=routeMode?"https://"+edgeHost:edgeSite,other=routeMode?"https://"+otherHost:otherSite;
const relaySni="relay.test",relayAuthority=relaySni+":"+pub;
const env={...process.env,APPDATA:dir,LOCALAPPDATA:dir,XDG_CONFIG_HOME:dir,XDG_DATA_HOME:dir,PRIMARY_AUTHORITY:new URL(main).host,RELAY_CONNECT:"127.0.0.1:"+pub,RELAY_SNI:relaySni,RELAY_AUTHORITY:relayAuthority,RELAY_SERVER_CERT:localPath(relayCert),EDGE_CLIENT_CERT:localPath(clientCert),EDGE_CLIENT_KEY:localPath(clientKey),PUBLIC_FINGERPRINT_DIR:localPath(join(dir,"static")),PUBLIC_FINGERPRINT_PATHS:hot,LOOPBACK_APP:"127.0.0.1:"+app};
const edgeDir=join(dir,"edge-process");mkdirSync(edgeDir);
const edgeEnv=()=>({...env,APPDATA:edgeDir,LOCALAPPDATA:edgeDir,XDG_CONFIG_HOME:edgeDir,XDG_DATA_HOME:edgeDir});
function proc(file,args,opts={}){const c=spawn(file,args,{windowsHide:true,stdio:"inherit",...opts});children.push(c);return c}
function shell(file,args,opts={}){const r=spawnSync(file,args,{windowsHide:true,encoding:"utf8",env,...opts});if(r.status!==0)throw Error(r.error?.message||r.stderr||r.stdout||"could not execute "+file);return r}
function get(url,headers={},method="GET",body="",localAddress="127.0.0.1",tlsOptions={}){
 const u=new URL(url);assert.ok([main,edge,other,"https://"+relayAuthority].includes(u.origin));
 return new Promise((yes,no)=>{const r=request({hostname:"127.0.0.1",port:u.port||(u.hostname===mainHost?pub:edgePort),path:u.pathname+u.search,method,localAddress,servername:u.hostname,ca:readFileSync(crt),agent:false,...tlsOptions,headers:{host:u.host,...headers}},s=>{const parts=[];s.on("data",b=>parts.push(b));s.on("end",()=>yes({status:s.statusCode,headers:s.headers,body:Buffer.concat(parts).toString()}))});r.on("error",no);r.setTimeout(5000,()=>r.destroy(Error("timeout")));r.end(body)});
}
const tls='bind 127.0.0.1\n tls "'+localPath(crt)+'" "'+localPath(key)+'"';
try{
 shell(ssl,["req","-x509","-newkey","rsa:2048","-nodes","-sha256","-days","1","-subj","/CN="+mainHost,"-addext","subjectAltName=DNS:"+mainHost+",DNS:"+edgeHost+",DNS:"+otherHost+(routeMode?",DNS:dbd-boardgame-8qky.onrender.com,DNS:not-allowed.test":""),"-addext","basicConstraints=critical,CA:TRUE","-keyout",key,"-out",crt]);
 // Dedicated synthetic relay server and two client trust anchors, never production keys.
 for(const [subject,cert,k,eku,san] of [[relaySni,relayCert,relayKey,"serverAuth","DNS:"+relaySni],["synthetic-edge",clientCert,clientKey,"clientAuth","DNS:synthetic-edge.test"],["wrong-edge",wrongCert,wrongKey,"clientAuth","DNS:wrong-edge.test"]]){
  shell(ssl,["req","-x509","-newkey","rsa:2048","-nodes","-sha256","-days","1","-subj","/CN="+subject,"-addext","subjectAltName="+san,"-addext","basicConstraints=critical,CA:TRUE","-addext","keyUsage=critical,digitalSignature,keyCertSign","-addext","extendedKeyUsage="+eku,"-keyout",k,"-out",cert]);
 }
 // A different leaf signed by the trusted anchor passes CA validation, but
 // still cannot use the relay because only the one client leaf is pinned.
 const csr=join(dir,"other.csr"),extensions=join(dir,"other.ext");
 writeFileSync(extensions,"basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=clientAuth\n");
 shell(ssl,["req","-new","-key",wrongKey,"-subj","/CN=synthetic-other-leaf","-out",csr]);
 shell(ssl,["x509","-req","-in",csr,"-CA",clientCert,"-CAkey",clientKey,"-CAcreateserial","-days","1","-sha256","-extfile",extensions,"-out",signedWrongCert]);
 env.EDGE_CLIENT_SHA256=new X509Certificate(readFileSync(clientCert)).fingerprint256.replaceAll(":","").toLowerCase();
 const routes=readFileSync("docs/backup-entry/edge.Caddyfile","utf8");
 // Remove Fetch Metadata on this controlled relay only to model legacy polling.
 const direct=readFileSync("docs/backup-entry/primary.Caddyfile","utf8").replace("header_up X-ZL-Verified-Entry 1","header_up X-ZL-Verified-Entry 1\n            header_up -Sec-Fetch-Site");
 const ver=shell(primaryCaddy,["version"]).stdout;
 const trust=/^v2\.[0-8]\./.test(ver)?"trusted_ca_cert_file "+localPath(clientCert):"trust_pool file "+localPath(clientCert);
 const global="{\n admin off\n auto_https off\n servers {\n protocols h1 h2\n }\n}\n";
 const relayTls='bind 127.0.0.1\n tls "'+localPath(relayCert)+'" "'+localPath(relayKey)+'" {\n client_auth {\n mode require_and_verify\n '+trust+'\n }\n }';
 let conf=global+direct+"\n"+mainSite+" {\n "+tls+"\n import primary_routes\n}\nhttps://"+relayAuthority+" {\n "+relayTls+"\n import relay_authenticated\n}\n";
 const edgeConf=global+routes+"\n"+edgeSite+", "+otherSite+" {\n "+tls+"\n import edge_routes\n}\n";
 if(routeMode){
  const migration=join(dir,"migration");mkdirSync(migration);
  writeFileSync(join(migration,"index.html"),readFileSync("docs/backup-route/render-route-recommendation-candidate.html"));
  conf+="\nhttps://dbd-boardgame-8qky.onrender.com:"+pub+" {\n "+tls+"\n root * \""+localPath(migration)+"\"\n header Content-Security-Policy \"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src "+[main,edge,other].join(" ")+"; base-uri 'none'; form-action 'none'\"\n file_server\n}\nhttps://not-allowed.test:"+pub+" {\n "+tls+"\n respond \"controlled unauthorized caller\" 200\n}\n";
 }
 writeFileSync(sites,conf);writeFileSync(edgeSites,edgeConf);
 mkdirSync(join(dir,"static/assets"),{recursive:true});writeFileSync(join(dir,"static",hot),"/* local synthetic public file */");
 shell(primaryCaddy,["validate","--config",sites,"--adapter","caddyfile"]);
 shell(caddy,["validate","--config",edgeSites,"--adapter","caddyfile"],{env:edgeEnv()});
 const appEnv={PATH:process.env.PATH,Path:process.env.Path,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,HOME:process.env.HOME,USERPROFILE:process.env.USERPROFILE,PORT:String(app),HOST:"127.0.0.1",DBD_DATA_DIR:join(dir,"state/rooms"),DBD_PUBLIC_URL:main,DBD_BACKUP_ORIGINS:edge+","+other,DBD_BACKUP_TRUST_VERIFIED_INGRESS:"1",ASSET_CDN_BASE:"off",STATUS_KEY:"local-only",FEEDBACK_KEY:"local-only",FEEDBACK_FILE:join(dir,"feedback.json")};
 let appProc=proc(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:appEnv});
 proc(primaryCaddy,["run","--config",sites,"--adapter","caddyfile"],{env});
 proc(caddy,["run","--config",edgeSites,"--adapter","caddyfile"],{env:edgeEnv()});
 let ok=false;for(let i=0;i<200;i++){if(await get(main+"/api/health?lite=1").then(x=>x.status===200,()=>false)){ok=true;break};await new Promise(r=>setTimeout(r,250))};assert.ok(ok,"local app did not start");
 const relay="https://"+relayAuthority;
 const spoof={"x-zl-verified-entry":"1","x-zl-entry-origin":edge,"x-zl-client-ip":"198.51.100.3","x-forwarded-for":"198.51.100.3"};
 const tlsRelay={ca:readFileSync(relayCert)},certOk={...tlsRelay,cert:readFileSync(clientCert),key:readFileSync(clientKey)},certWrong={...tlsRelay,cert:readFileSync(wrongCert),key:readFileSync(wrongKey)};
 const rejected=async(headers={},opt={})=>(await get(relay+"/api/info",headers,"GET","","127.0.0.1",opt).then(v=>v.status>=400,()=>true));
 assert.equal(await rejected(spoof,tlsRelay),true,"relay accepted missing client cert");
 assert.equal(await rejected(spoof,certWrong),true,"relay accepted untrusted client cert");
 const signedWrong=await get(relay+"/api/info",spoof,"GET","","127.0.0.1",{...tlsRelay,cert:Buffer.concat([readFileSync(signedWrongCert),readFileSync(clientCert)]),key:readFileSync(wrongKey)});
 assert.equal(signedWrong.status,403,"relay accepted another leaf signed by the trusted CA");
 // Prove domain fronting is rejected with HTTP/2 as well as HTTP/1.1.
 const h2status=await new Promise((yes,no)=>{
   const co=h2connect("https://127.0.0.1:"+pub,{servername:mainHost,ca:readFileSync(crt)});
   co.setTimeout(5000,()=>{co.destroy();no(Error("h2 timeout"))});
   co.on("error",no);
   const r=co.request({":path":"/api/info",":authority":relayAuthority,...spoof});
   r.on("response",x=>yes(x[":status"]));r.on("error",no);r.on("end",()=>co.close());r.resume();r.end();
 });
 assert.ok(h2status>=400,"h2 relay accepted unprotected SNI");
 console.log("PASS exact pinned leaf rejected other CA-signed leaf (403); HTTP/2 domain fronting rejected ("+h2status+")");
 assert.equal(await rejected({...spoof,host:new URL(main).host},certOk),true,"relay accepted Host/SNI mismatch");
 assert.equal(await rejected({...spoof},{...certOk,servername:mainHost,ca:readFileSync(crt)}),true,"relay accepted unprotected SNI");
 const directSpoof=await get(main+"/api/info",spoof);
 assert.equal(JSON.parse(directSpoof.body).publicUrl,main);
 assert.equal((await get(main+"/api/account/register",{...spoof,"content-type":"application/json",origin:edge},"POST",JSON.stringify({username:"invalid",password:"synthetic-test-password"}))).status,403);
 const goodDirect=await get(relay+"/api/info",spoof,"GET","","127.0.0.1",certOk);assert.equal(goodDirect.status,200);assert.equal(JSON.parse(goodDirect.body).publicUrl,edge);
 const edgeSpoof=await get(edge+"/api/info",{...spoof,"x-zl-entry-origin":"https://invalid.test","x-zl-verified-entry":"0"});
 assert.equal(JSON.parse(edgeSpoof.body).publicUrl,edge);
 console.log("PASS same public HTTPS port; mTLS absent/wrong cert and Host/SNI mismatch rejected; direct spoof stripped, trusted edge override enforced");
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
 if(routeMode) {
  const old="https://dbd-boardgame-8qky.onrender.com",nonce="abcdef0123456789".repeat(2),probe="/route-probe/v1?n="+nonce;
  for(const destination of [main,edge,other]){
   for(const origin of [main,edge,other,old]){
    const r=await get(destination+probe,{origin,cookie:"ignored-synthetic-test",authorization:"Bearer ignored-synthetic-test"});
    assert.equal(r.status,200);assert.equal(r.body,"zl-route-v1:"+nonce);
    assert.equal(r.headers["access-control-allow-origin"],origin);assert.equal(r.headers["access-control-allow-credentials"],undefined);assert.equal(r.headers["set-cookie"],undefined);
    assert.equal(r.headers["cache-control"],"no-store");assert.equal(r.headers.vary,"Origin");
   }
   for(const origin of ["null","https://evil.test",main+"/"]){
    const r=await get(destination+probe,{origin});assert.equal(r.status,403);assert.equal(r.headers["access-control-allow-origin"],undefined);
   }
   for(const path of ["/route-probe/v1",probe+"&extra=secret",probe+"&n="+nonce])assert.equal((await get(destination+path,{origin:old})).status,400);
   assert.equal((await get(destination+probe,{origin:old},"OPTIONS")).status,405);
  }
  console.log("PASS actual mTLS through exact official Host: 12 CORS combinations, challenge/no-store/no cookies, invalid Origin/nonce/method rejected, existing health/admin unchanged");
  for(let i=0;i<120;i++) {
   const r=await get((i%2?edge:other)+probe,{origin:old,"x-zl-client-ip":"198.51.100.33","x-zl-verified-entry":"1"},"GET","","127.0.0.8");assert.equal(r.status,200);
  }
  assert.equal((await get(edge+probe,{origin:old,"x-zl-client-ip":"198.51.100.44"},"GET","","127.0.0.8")).status,429);
  assert.equal((await get(other+probe,{origin:old},"GET","","127.0.0.9")).status,200);
  console.log("PASS actual relay trusts distinct TCP clients, caller cannot bypass limit by spoofing, aliases share same real-client bucket");
  if(process.argv.includes("--route-browser")){
   const qa=proc(process.execPath,["--import","tsx","scripts/verify-route-probe-browser.mts",String(pub),String(edgePort),String(app),out]);
   const [exit]=await once(qa,"exit");assert.equal(exit,0);
  }
 }
 if(process.argv.includes("--stats-check")){
  const {verifyBackupStats}=await import("./verify-backup-entry-stats.mjs");
  await verifyBackupStats({main,edge,other,cert:crt,get});
 }
 if(!process.argv.includes("--http-only")){
  const qa=proc(process.execPath,["--import","tsx","scripts/verify-backup-entry-games.mts",main,edge,other,out]);
  const [exit]=await once(qa,"exit");assert.equal(exit,0);
 }
 for(const [mode,aliases,verified] of [["disabled","",""],["invalid","http://wrong.test","not-enabled"]]){
  const exited=once(appProc,"exit");appProc.kill();await exited;
  appProc=proc(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...appEnv,DBD_BACKUP_ORIGINS:aliases,DBD_BACKUP_TRUST_VERIFIED_INGRESS:verified}});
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
