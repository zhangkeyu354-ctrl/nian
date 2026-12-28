import { describe,it,expect } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync,rmSync,statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync,backup } from "node:sqlite";
import { createAccounts } from "../src/accounts.ts";
import { createPersonalPlayHistory } from "../src/personal-play-history.ts";
describe("optional authenticated accounts",()=>{
 it("isolates two users, deduplicates slices and devices, revokes sessions and restores a backup",async()=>{
 const data=mkdtempSync(join(tmpdir(),"accounts-test-")),file=join(data,"accounts.sqlite");
 let accounts=createAccounts(file),server=createServer((req,res)=>void accounts.handle(req,res,new URL(req.url!,"http://localhost").pathname));
 await new Promise<void>(r=>server.listen(0,"127.0.0.1",r));const port=(server.address() as {port:number}).port,base="http://127.0.0.1:"+port;
 const call=async(path:string,payload?:unknown,session?:string,origin=base)=>{
  const res=await fetch(base+"/api/account/"+path,{method:payload===undefined?"GET":"POST",headers:{...(payload===undefined?{}:{"Content-Type":"application/json",Origin:origin}),...(session?{Cookie:session,"X-Account-Id":accounts.sessionAccount(session)??""}:{})},...(payload===undefined?{}:{body:JSON.stringify({expectedAccount:session?accounts.sessionAccount(session):undefined,...(payload as Record<string,unknown>)})})});
  const body=await res.json() as any;return {status:res.status,body,cookie:res.headers.get("set-cookie")?.split(";")[0],raw:res.headers.get("set-cookie")};
 };
 const pw="synthetic-long-password",now=Date.now();
 try{
 expect((await call("me")).body.account).toBeNull();
 expect((await call("register",{username:"test_guest",password:pw},undefined,"https://other.invalid")).status).toBe(403);
 const a=await call("register",{username:"test_alpha",password:pw,nickname:"甲"});
 expect(a.status).toBe(201);expect(a.raw).toMatch(/HttpOnly; Secure; SameSite=Lax/);expect(a.body.recovery).toMatch(/^[\w-]{27}$/);
 const b=await call("register",{username:"test_beta",password:pw});expect(b.status).toBe(201);
 expect((await call("login",{username:"test_alpha",password:"wrong-password-123"})).status).toBe(401);
 const second=await call("login",{username:"TEST_ALPHA",password:pw});expect(second.status).toBe(200);
 const id=accounts.sessionAccount(a.cookie)!;expect(accounts.sessionAccount(second.cookie)).toBe(id);
 expect((await call("profile",{game:"rr",favorite:true,expectedAccount:accounts.sessionAccount(b.cookie)},a.cookie)).status).toBe(401);
 await call("profile",{game:"rr",favorite:true},a.cookie);await call("profile",{nickname:"新昵称"},a.cookie);
 expect((await call("me",undefined,second.cookie)).body.account).toMatchObject({nickname:"新昵称",favorites:["rr"]});
 expect((await call("me",undefined,b.cookie)).body.account.favorites).toEqual([]);
 const round=randomUUID(),epoch=randomUUID(),slice={id:round,epoch,game:"rr",startedAt:now-20_000,at:now,ms:3000,status:"active" as const};
 const tracker=createPersonalPlayHistory((uid,p)=>accounts.accountRecord(uid,p));
 const members=new Set([id,id]); // Two sessions map to the same UID and same room member.
 tracker.sample([{name:"rr:d",game:"rr",marker:"round",state:"play",members,lastActivity:now}],now);
 tracker.sample([{name:"rr:d",game:"rr",marker:"round",state:"over",members,lastActivity:now}],now+2000);
 accounts.flushHistory();
 const tracked=(await call("history",undefined,a.cookie)).body.history;expect(tracked).toHaveLength(1);
 accounts.accountRecord(id,slice);accounts.accountRecord(id,{...slice,ms:5000,status:"finished"});accounts.flushHistory();
 await call("import",{history:[{...slice,ms:10000,at:now+1000,status:"finished"}]},a.cookie);
 const history=(await call("history",undefined,second.cookie)).body.history,ours=history.find((x:any)=>x.id===round);
 expect(ours).toMatchObject({ms:5000,at:now,verified:1,status:"finished"});
 expect((await call("history",undefined,b.cookie)).body.history).toEqual([]);
 expect((await call("history")).status).toBe(401);const rev1=(await call("history/revision",undefined,a.cookie)).body.revision;expect(rev1).toBeGreaterThan(0);expect((await call("history/revision",undefined,b.cookie)).body.revision).toBe(0);
 const guest={...slice,id:randomUUID(),ms:2000};
 await call("import",{history:[guest,guest]},a.cookie);
 await call("import",{history:[guest,guest],book:{tried:{"1-1":2,"fake":99},done:{"1-1":{n:2,tokens:[]}}}},a.cookie);
 expect((await call("history",undefined,second.cookie)).body.history.filter((x:any)=>x.id===guest.id)).toHaveLength(1);expect((await call("history/revision",undefined,second.cookie)).body.revision).toBeGreaterThan(rev1);
 expect((await call("me",undefined,second.cookie)).body.account.book).toMatchObject({tried:{"1-1":2},done:{"1-1":{n:2,tokens:[]}}});
 await call("import",{deepSea:{"2":{at:2,done:[1]},"3":{at:3,done:[1,2,2,99]},"7":{at:1,done:[1]}}},a.cookie);
 expect((await call("progress",{deepSea:{n:3,mission:4,won:true}},a.cookie)).body.account.deepSea).toMatchObject({"2":{at:2,done:[1]},"3":{at:5,done:[1,2,4]}});
 await call("import",{deepSea:{"3":{at:2,done:[3]}}},second.cookie);expect((await call("me",undefined,a.cookie)).body.account.deepSea["3"]).toEqual({at:5,done:[1,2,3,4]});
 expect((await call("progress",{deepSea:{n:3,mission:2,won:false}},a.cookie)).body.account.deepSea["3"]).toEqual({at:2,done:[1,2,3,4]});
 expect((await call("progress",{deepSea:{n:3,mission:6,won:true,playedAt:1}},a.cookie)).body.account.deepSea["3"]).toEqual({at:2,done:[1,2,3,4,6]});
 expect((await call("progress",{deepSea:{n:6,mission:33,won:true}},a.cookie)).status).toBe(400);expect((await call("me",undefined,b.cookie)).body.account.deepSea).toEqual({});
 for(let i=0;i<1002;i++)accounts.accountRecord(id,{...slice,id:randomUUID()});accounts.flushHistory();accounts.flushHistory();accounts.flushHistory();
 const page1=(await call("history",undefined,second.cookie)).body;expect(page1.history).toHaveLength(1000);expect(page1.nextCursor).toBeTruthy();const page2=(await call("history?cursor="+encodeURIComponent(page1.nextCursor),undefined,second.cookie)).body;expect(page2.history.length).toBeGreaterThan(0);expect(page2.nextCursor).toBeNull();expect(new Set([...page1.history,...page2.history].map((p:any)=>p.id+":"+p.epoch)).size).toBe(page1.history.length+page2.history.length);
 const db=new DatabaseSync(file,{readOnly:true});await backup(db,join(data,"native-copy.sqlite"));db.close();
 const script="scripts/backup-account-db.mts",copy=join(data,"copy.sqlite"),prepared=join(data,"prepared.sqlite");
 execFileSync(process.execPath,["--import","tsx",script,file,copy]);execFileSync(process.execPath,["--import","tsx",script,"--check",copy]);execFileSync(process.execPath,["--import","tsx",script,"--restore-copy",copy,prepared]);
 if(process.platform!=="win32"){expect(statSync(copy).mode&0o777).toBe(0o600);expect(statSync(prepared).mode&0o777).toBe(0o600);}
 const sanitized=createAccounts(prepared);expect(sanitized.sessionAccount(second.cookie)).toBeNull();sanitized.close();
 const preserved=new DatabaseSync(prepared,{readOnly:true});expect(preserved.prepare("SELECT at FROM deep_sea_progress WHERE uid=? AND n=3").get(id)).toMatchObject({at:2});preserved.close();
 expect(()=>execFileSync(process.execPath,["--import","tsx",script,"--restore-copy",copy,prepared],{stdio:"ignore"})).toThrow();
 accounts.close();accounts=createAccounts(file);
 expect((await call("me",undefined,second.cookie)).body.account.nickname).toBe("新昵称");
 const check=new DatabaseSync(join(data,"copy.sqlite"),{readOnly:true});expect(check.prepare("PRAGMA integrity_check").get()).toMatchObject({integrity_check:"ok"});check.close();
 const restored=createAccounts(copy);expect(restored.sessionAccount(second.cookie)).toBe(id);restored.close();
 await call("logout",{},a.cookie);expect(accounts.sessionAccount(a.cookie)).toBeNull();expect(accounts.sessionAccount(second.cookie)).toBe(id);
 const reset=await call("recover",{username:"test_alpha",password:"synthetic-new-password",recovery:a.body.recovery});expect(reset.status).toBe(200);expect(accounts.sessionAccount(second.cookie)).toBeNull();
 const old=await call("recover",{username:"test_alpha",password:"synthetic-new-password",recovery:a.body.recovery});expect(old.status).toBe(401);
 const del=await call("delete",{password:"synthetic-new-password"},reset.cookie);expect(del.status).toBe(200);expect(accounts.sessionAccount(reset.cookie)).toBeNull();expect((await call("me",undefined,b.cookie)).body.account.username).toBe("test_beta");
 }finally{await new Promise<void>(r=>server.close(()=>r()));accounts.close();rmSync(data,{force:true,recursive:true});}
 },120_000);
 it("flushes 250 account records in one bounded transaction, keeps additional rows queued",()=>{const data=mkdtempSync(join(tmpdir(),"accounts-batch-")),file=join(data,"db.sqlite"),a=createAccounts(file),db=new DatabaseSync(file);try{const insert=db.prepare("INSERT INTO accounts VALUES (?,?,?,?,?,?)");db.exec("BEGIN");for(let i=0;i<750;i++)insert.run("u"+i,"u"+i,"s","d","r","");db.exec("COMMIT");const now=Date.now(),epoch=randomUUID();for(let i=0;i<750;i++)a.accountRecord("u"+i,{id:randomUUID(),epoch,game:"rr",startedAt:now-2000,at:now,ms:1500,status:"active"});const started=performance.now();a.flushHistory();const elapsed=performance.now()-started;expect(db.prepare("SELECT count(*) AS n FROM history").get()).toMatchObject({n:500});a.flushHistory();expect(db.prepare("SELECT count(*) AS n FROM history").get()).toMatchObject({n:750});expect(elapsed).toBeLessThan(500);console.log("SQLite batch 500 rows in "+elapsed.toFixed(2)+" ms (250 rows in the second batch)");}finally{db.close();a.close();rmSync(data,{recursive:true,force:true});}});
});
