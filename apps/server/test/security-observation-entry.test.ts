import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

it("actual server keeps web, static assets, lite/public health and private report counters compatible", async () => {
 const port = await new Promise<number>(done=>{ const s=createServer().listen(0,"127.0.0.1",()=>{const p=(s.address() as {port:number}).port;s.close(()=>done(p));});});
 const data=mkdtempSync(join(tmpdir(),"security-observation-"));
 const web=join(data,"web"); mkdirSync(join(web,"assets"),{recursive:true});
 writeFileSync(join(web,"index.html"),"<!doctype html><html><head><title>test game</title></head><body>Game ready</body></html>");
 writeFileSync(join(web,"assets","test.js"),"window.gameTest = true;");
 const server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{
  stdio:["ignore","pipe","pipe"], env:{...process.env,PORT:String(port),HOST:"127.0.0.1",DBD_WEB_DIR:web,DBD_DATA_DIR:join(data,"rooms"),ASSET_CDN_BASE:"off",
  DBD_PUBLIC_URL:"",DBD_BACKUP_ORIGINS:"",DBD_BACKUP_TRUST_VERIFIED_INGRESS:"",RENDER_EXTERNAL_URL:"",STATUS_KEY:"local-test-key",DBD_SECURITY_OBSERVATION:"1",DBD_HSTS_TRIAL:"0"}
 });
 let output=""; for(const stream of [server.stdout,server.stderr]) stream?.on("data",chunk=>{output=(output+String(chunk)).slice(-4000);});
 const base="http://127.0.0.1:"+port;
 try {
  let ready=false;
  for(let i=0;i<150;i++){
   if(server.exitCode!==null) throw new Error("Server exited: "+output);
   if(await fetch(base+"/api/health?lite=1").then(r=>r.ok,()=>false)){ready=true;break;}
   await new Promise(r=>setTimeout(r,200));
  }
  expect(ready,output).toBe(true);
  for(const enc of ["identity","gzip","br"]){
   const r=await fetch(base+"/?room=PRIVATE",{headers:{"accept-encoding":enc}});
   expect(r.status).toBe(200);expect(await r.text()).toContain("Game ready");
   expect(r.headers.get("content-security-policy-report-only")).toContain("script-src 'self'");
   expect(r.headers.get("content-security-policy")).toBeNull();expect(r.headers.get("strict-transport-security")).toBeNull();
  }
  const js=await fetch(base+"/assets/test.js");expect(js.status).toBe(200);expect(await js.text()).toBe("window.gameTest = true;");expect(js.headers.get("content-security-policy-report-only")).toBeNull();
  const report=await fetch(base+"/api/security/csp-report",{method:"POST",headers:{"content-type":"application/csp-report"},body:JSON.stringify({"csp-report":{"effective-directive":"script-src","document-uri":"https://test.invalid/?room=PRIVATE"}})});
  expect(report.status).toBe(204);
  const publicHealth=await fetch(base+"/api/health").then(r=>r.json());
  const liteHealth=await fetch(base+"/api/health?lite=1").then(r=>r.json());
  expect(publicHealth.securityObservation).toBeUndefined();expect(liteHealth.securityObservation).toBeUndefined();expect(publicHealth.ok).toBe(true);
  const privateHealth=await fetch(base+"/api/health?key=local-test-key").then(r=>r.json());
  expect(privateHealth.securityObservation).toMatchObject({enabled:true,mode:"report-only",cspReports:1,unexpectedRedirects:0});
  expect(JSON.stringify(privateHealth.securityObservation)).not.toContain("PRIVATE");
 } finally {server.kill("SIGKILL");rmSync(data,{recursive:true,force:true});}
},40000);
