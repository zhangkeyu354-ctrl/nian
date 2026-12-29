import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { mkdirSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { cleanBook, emptyBook, mergeBook } from "../../../packages/take-time/src/protocol.ts";
import { TOKEN_IDS } from "../../../packages/take-time/src/engine.ts";
import { CA_SCENARIOS } from "../../../packages/shared/src/ca/scenario-catalog.ts";
import type { HistoryPacket } from "./personal-play-history.ts";

const COOKIE="__Host-zl_account", AGE=30*86400_000, USER=/^[a-z0-9][a-z0-9_]{3,23}$/, GAME=/^[a-z][a-z0-9-]{0,31}$/, UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const token=()=>randomBytes(32).toString("base64url"), recovery=()=>randomBytes(20).toString("base64url");
const validPassword=(s:unknown):s is string=>typeof s==="string"&&s.length>=10&&Buffer.byteLength(s)<=128;
const username=(s:unknown)=>typeof s==="string"?s.trim().toLowerCase():"";
const cleanNick=(s:unknown)=>typeof s==="string"?[...s.trim()].slice(0,12).join(""):"";
const object=(x:unknown):Record<string,unknown>=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
function cookieToken(header:string|undefined){const t=(header??"").split(/;\s*/).find(p=>p.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);return t&&/^[\w-]{43}$/.test(t)?sha(t):null;}
const cookie=(value:string,age=AGE)=>COOKIE+"="+value+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+Math.floor(age/1000);
const dummySalt=randomBytes(16).toString("hex");let activeKdf=0;
class HttpError extends Error{constructor(readonly status:number,message:string){super(message);}}
function fail(status:number,message:string):never{throw new HttpError(status,message);}
async function kdf(password:string,salt:string):Promise<Buffer>{
 if(activeKdf>=2)fail(429,"请求较多，请稍后再试");
 activeKdf++;try{return await new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,32,{N:1<<17,r:8,p:1,maxmem:192*1024*1024},(err,out)=>err?reject(err):resolve(out)));}finally{activeKdf--;}
}
const equal=(a:Buffer,b:Buffer)=>a.length===b.length&&timingSafeEqual(a,b);
async function body(req:IncomingMessage){
 if(!/^application\/json(?:;|$)/i.test(req.headers["content-type"]??""))fail(415,"请求格式错误");
 const chunks:Buffer[]=[];let size=0;
 for await(const p of req){size+=p.length;if(size>512*1024)fail(413,"本次同步内容过大，请分批导入");chunks.push(Buffer.from(p));}
 try{return object(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{return fail(400,"请求格式错误");}
}
function originOK(req:IncomingMessage,publicUrl:string){
 if(!req.headers.origin||req.headers["sec-fetch-site"]==="cross-site")return false;
 try{
 const u=new URL(req.headers.origin);
 if(u.protocol!=="https:"&&!(u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname)))return false;
 // Configured public URL is authoritative; localhost and direct test sites use Host.
 return publicUrl?u.origin===new URL(publicUrl).origin:u.host===req.headers.host;
 }catch{return false;}
}
function ip(req:IncomingMessage){
 const peer=req.socket.remoteAddress??"unknown";
 // Reverse proxy is local; use the rightmost appended XFF rather than the attacker-controlled first entry.
 return ["127.0.0.1","::1","::ffff:127.0.0.1"].includes(peer)&&req.headers["x-forwarded-for"]?String(req.headers["x-forwarded-for"]).split(",").at(-1)!.trim().slice(0,128):peer;
}
function validPacket(v:unknown):v is HistoryPacket{const p=object(v);return typeof p.id==="string"&&UUID.test(p.id)&&typeof p.epoch==="string"&&UUID.test(p.epoch)&&typeof p.game==="string"&&GAME.test(p.game)&&typeof p.startedAt==="number"&&Number.isSafeInteger(p.startedAt)&&p.startedAt>0&&typeof p.at==="number"&&Number.isSafeInteger(p.at)&&p.at>=p.startedAt&&p.at<=Date.now()+300_000&&typeof p.ms==="number"&&Number.isSafeInteger(p.ms)&&p.ms>=0&&p.ms<=Math.min(48*3600_000,p.at-p.startedAt+5000)&&["active","finished","interrupted"].includes(String(p.status));}
type A={id:string;username:string;salt:string;digest:string;recovery:string;nickname:string};
export function createAccounts(file:string,publicUrl=""){
 mkdirSync(dirname(file),{recursive:true,mode:0o700});const db=new DatabaseSync(file);chmodSync(file,0o600);
 db.exec("PRAGMA foreign_keys=ON; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON;"+
 "CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,digest TEXT NOT NULL,recovery TEXT NOT NULL,nickname TEXT NOT NULL DEFAULT '');"+
 "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,expires INTEGER NOT NULL);CREATE INDEX IF NOT EXISTS session_uid ON sessions(uid);"+
 "CREATE TABLE IF NOT EXISTS favorites(uid TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,game TEXT NOT NULL,PRIMARY KEY(uid,game));"+
 "CREATE TABLE IF NOT EXISTS recent(uid TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,game TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(uid,game));"+
 "CREATE TABLE IF NOT EXISTS history(uid TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,id TEXT NOT NULL,epoch TEXT NOT NULL,game TEXT NOT NULL,startedAt INTEGER NOT NULL,at INTEGER NOT NULL,ms INTEGER NOT NULL,status TEXT NOT NULL,verified INTEGER NOT NULL,PRIMARY KEY(uid,id,epoch));"+
 "CREATE INDEX IF NOT EXISTS history_page ON history(uid,startedAt DESC,id,epoch);CREATE TABLE IF NOT EXISTS history_revision(uid TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, rev INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS progress(uid TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,book TEXT NOT NULL);CREATE TABLE IF NOT EXISTS deep_sea_progress(uid TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,n INTEGER NOT NULL CHECK(n BETWEEN 2 AND 5),at INTEGER NOT NULL CHECK(at BETWEEN 1 AND 32),done TEXT NOT NULL,updated_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(uid,n));CREATE TABLE IF NOT EXISTS ca_scenario_progress(uid TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,scenario TEXT NOT NULL,points REAL NOT NULL,passed INTEGER NOT NULL CHECK(passed IN(0,1)),PRIMARY KEY(uid,scenario));");
 const q=(sql:string)=>db.prepare(sql), byName=q("SELECT * FROM accounts WHERE username=?"),byId=q("SELECT * FROM accounts WHERE id=?"),sess=q("SELECT uid FROM sessions WHERE token=? AND expires>?");
 const sessionAccount=(header:string|undefined):string|null=>{const k=cookieToken(header);return k?(sess.get(k,Date.now()) as {uid:string}|undefined)?.uid??null:null;};
 const tx=(f:()=>void)=>{db.exec("BEGIN IMMEDIATE");try{f();db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}};
 const limits=new Map<string,{count:number;expires:number}>();
 function quota(key:string,max:number,period:number){const now=Date.now();if(limits.size>6000){for(const [k,v]of limits)if(v.expires<=now)limits.delete(k);if(limits.size>6000&&!limits.has(key))fail(429,"操作过于频繁，请稍后再试");}const old=limits.get(key),v=old&&old.expires>now?old:{count:0,expires:now+period};if(++v.count>max)fail(429,"操作过于频繁，请稍后再试");limits.set(key,v);}
 function authQuota(req:IncomingMessage,name:string){quota("auth:global",120,60_000);quota("auth:ip:"+ip(req),12,300_000);quota("auth:user:"+sha(name),8,300_000);}
 function signIn(res:ServerResponse,id:string){const t=token(),now=Date.now();q("DELETE FROM sessions WHERE expires<=?").run(now);q("INSERT INTO sessions VALUES(?,?,?)").run(sha(t),id,now+AGE);q("DELETE FROM sessions WHERE uid=? AND token NOT IN(SELECT token FROM sessions WHERE uid=? ORDER BY expires DESC LIMIT 12)").run(id,id);res.setHeader("set-cookie",cookie(t));}
 function book(id:string){const row=q("SELECT book FROM progress WHERE uid=?").get(id);return row?cleanBook(JSON.parse(String(row.book)),TOKEN_IDS):emptyBook();}
 function saveBook(id:string,raw:unknown){const next=mergeBook(book(id),cleanBook(raw,TOKEN_IDS));q("INSERT INTO progress VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET book=excluded.book").run(id,JSON.stringify(next));}

 type DsLog={at:number;done:number[]};
 function cleanDeepSea(v:unknown):DsLog|null{const r=object(v);if(typeof r.at!=="number"||!Number.isInteger(r.at)||r.at<1||r.at>32||!Array.isArray(r.done))return null;return {at:r.at,done:[...new Set(r.done.filter((x):x is number=>typeof x==="number"&&Number.isInteger(x)&&x>=1&&x<=32))].sort((a,b)=>a-b)};}
 function deepSea(id:string){return Object.fromEntries(q("SELECT n,at,done FROM deep_sea_progress WHERE uid=?").all(id).map(r=>[String(r.n),{at:Number(r.at),done:JSON.parse(String(r.done)) as number[]}]));}
 function dsRow(id:string,n:number){return q("SELECT at,done,updated_at FROM deep_sea_progress WHERE uid=? AND n=?").get(id,n);}
 function putDs(id:string,n:number,log:DsLog,changed:number){q("INSERT INTO deep_sea_progress VALUES(?,?,?,?,?) ON CONFLICT(uid,n) DO UPDATE SET at=excluded.at,done=excluded.done,updated_at=excluded.updated_at").run(id,n,log.at,JSON.stringify(log.done),changed);}
 const unionDone=(a:number[],b:number[])=>[...new Set([...a,...b])].sort((x,y)=>x-y);
 function importDs(id:string,raw:unknown){const logs=object(raw),old=deepSea(id);for(const n of [2,3,4,5]){const v=cleanDeepSea(logs[String(n)]);if(v)putDs(id,n,{at:old[String(n)]?.at??v.at,done:unionDone(old[String(n)]?.done??[],v.done)},Number(dsRow(id,n)?.updated_at??0));}}
 function recordDs(id:string,v:unknown){const r=object(v),n=r.n,m=r.mission;if(typeof n!=="number"||![2,3,4,5].includes(n)||typeof m!=="number"||!Number.isInteger(m)||m<1||m>32||typeof r.won!=="boolean")fail(400,"航海日志进度格式错误");const old=dsRow(id,n),now=Date.now(),played=typeof r.playedAt==="number"&&Number.isSafeInteger(r.playedAt)&&r.playedAt>0?Math.min(now,r.playedAt):now,previous=Number(old?.updated_at??0);putDs(id,n,{at:played>=previous||!old?(r.won?Math.min(32,m+1):m):Number(old.at),done:unionDone(old?JSON.parse(String(old.done)):[],r.won?[m]:[])},Math.max(previous,played));}

 const caIds=new Set<string>(CA_SCENARIOS.map(x=>x.id));
 function cleanCa(v:unknown):{points:number;passed:boolean}|null{const r=object(v);return typeof r.points==="number"&&Number.isFinite(r.points)&&r.points>=0&&r.points<=10000&&typeof r.passed==="boolean"?{points:r.points,passed:r.passed}:null;}
 function caScenarios(id:string){return Object.fromEntries(q("SELECT scenario,points,passed FROM ca_scenario_progress WHERE uid=?").all(id).map(r=>[String(r.scenario),{points:Number(r.points),passed:!!r.passed}]));}
 const putCa=(id:string,key:string,value:{points:number;passed:boolean})=>q("INSERT INTO ca_scenario_progress VALUES(?,?,?,?) ON CONFLICT(uid,scenario) DO UPDATE SET points=max(points,excluded.points),passed=max(passed,excluded.passed)").run(id,key,value.points,Number(value.passed));
 function importCa(id:string,raw:unknown){const records=object(raw);for(const key of caIds){const value=cleanCa(records[key]);if(value)putCa(id,key,value);}}
 function recordCa(id:string,raw:unknown){const r=object(raw),value=cleanCa(r);if(typeof r.id!=="string"||!caIds.has(r.id)||!value)fail(400,"剧本成绩格式错误");putCa(id,r.id,value);}
 function me(id:string){const a=byId.get(id) as A|undefined;return a?{accountId:a.id,username:a.username,nickname:a.nickname,favorites:q("SELECT game FROM favorites WHERE uid=? ORDER BY game").all(id).map(x=>x.game),recent:q("SELECT game FROM recent WHERE uid=? ORDER BY at DESC,game LIMIT 4").all(id).map(x=>x.game),book:book(id),deepSea:deepSea(id),caScenarios:caScenarios(id)}:null;}
 const upsert=q("INSERT INTO history VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(uid,id,epoch) DO UPDATE SET game=CASE WHEN excluded.verified>verified THEN excluded.game ELSE game END,startedAt=CASE WHEN excluded.verified>verified THEN excluded.startedAt ELSE startedAt END,at=CASE WHEN verified>excluded.verified THEN at WHEN excluded.verified>verified THEN excluded.at ELSE max(at,excluded.at) END,ms=CASE WHEN verified>excluded.verified THEN ms WHEN excluded.verified>verified THEN excluded.ms ELSE max(ms,excluded.ms) END,status=CASE WHEN verified>excluded.verified THEN status WHEN excluded.verified>verified THEN excluded.status WHEN status='finished' THEN status WHEN excluded.at>=at THEN excluded.status ELSE status END,verified=max(verified,excluded.verified)");
 const touch=q("INSERT INTO recent VALUES(?,?,?) ON CONFLICT(uid,game) DO UPDATE SET at=max(at,excluded.at)");
 const fav=q("INSERT OR IGNORE INTO favorites SELECT ?,? WHERE(SELECT count(*) FROM favorites WHERE uid=?)<250");
 const revision=q("INSERT INTO history_revision VALUES(?,1) ON CONFLICT(uid) DO UPDATE SET rev=rev+1");
 const record=(id:string,p:HistoryPacket,verified:number)=>{upsert.run(id,p.id,p.epoch,p.game,p.startedAt,p.at,p.ms,p.status,verified);touch.run(id,p.game==="cs"?"crime-scene":p.game,p.startedAt);revision.run(id);};
 const pending=new Map<string,{id:string;p:HistoryPacket}>();
 function accountRecord(id:string,p:HistoryPacket){const key=id+":"+p.id+":"+p.epoch;if(pending.size<10000||pending.has(key))pending.set(key,{id,p});}
 function flushHistory(){if(!pending.size)return;const batch=[...pending.entries()].slice(0,500);tx(()=>{for(const [, {id,p}]of batch)if(byId.get(id))record(id,p,1);});for(const [key]of batch)pending.delete(key);}
 async function handle(req:IncomingMessage,res:ServerResponse,path:string){
 const reply=(status:number,value:unknown)=>{res.statusCode=status;res.setHeader("content-type","application/json; charset=utf-8");res.setHeader("cache-control","no-store, private");res.setHeader("vary","Cookie");res.end(JSON.stringify(value));};
 try{
 const uid=sessionAccount(req.headers.cookie);
 if(path==="/api/account/me"&&req.method==="GET"){reply(200,{account:uid?me(uid):null});return;}
 if(path==="/api/account/history/revision"&&req.method==="GET"){if(!uid||req.headers["x-account-id"]!==uid)fail(401,"请先登录");quota("revision-read:"+uid,80,60_000);reply(200,{revision:Number(q("SELECT rev FROM history_revision WHERE uid=?").get(uid)?.rev??0)});return;}
 if(path==="/api/account/history"&&req.method==="GET"){if(!uid||req.headers["x-account-id"]!==uid)fail(401,"请先登录");quota("read:"+uid,80,60_000);const rawCursor=new URL(req.url??"/","http://x").searchParams.get("cursor");let cursor:null|[number,string,string]=null;if(rawCursor){try{const v=JSON.parse(rawCursor);if(!Array.isArray(v)||v.length!==3||!Number.isSafeInteger(v[0])||typeof v[1]!=="string"||!UUID.test(v[1])||typeof v[2]!=="string"||!UUID.test(v[2]))fail(400,"分页参数错误");cursor=v as [number,string,string];}catch{fail(400,"分页参数错误");}}const fields="SELECT id,epoch,game,startedAt,at,ms,status,verified FROM history WHERE uid=?";const order=" ORDER BY startedAt DESC,id,epoch LIMIT 1001";const rows=cursor?q(fields+" AND (startedAt<? OR (startedAt=? AND (id>? OR (id=? AND epoch>?))))"+order).all(uid,cursor[0],cursor[0],cursor[1],cursor[1],cursor[2]):q(fields+order).all(uid);const tail=rows[999];reply(200,{history:rows.slice(0,1000),nextCursor:rows.length>1000?JSON.stringify([tail.startedAt,tail.id,tail.epoch]):null});return;}
 if(req.method!=="POST")fail(405,"请求方式错误");if(!originOK(req,publicUrl))fail(403,"请从本站 HTTPS 页面操作");
 const data=await body(req),name=username(data.username);
 if(["/api/account/register","/api/account/login","/api/account/recover"].includes(path)){
 if(!USER.test(name)||!validPassword(data.password))fail(400,"账号为4–24位英文字母、数字或下划线；密码至少10位（最多128字节）");
 authQuota(req,name);const a=byName.get(name) as A|undefined,pw=data.password;
 if(path.endsWith("/register")){
 const salt=randomBytes(16).toString("hex"),digest=(await kdf(pw,salt)).toString("hex"),code=recovery(),id=randomUUID();
 if(a||byName.get(name))fail(409,"暂时无法注册这个账号，请换一个账号或直接登录");
 q("INSERT INTO accounts VALUES(?,?,?,?,?,?)").run(id,name,salt,digest,sha(code),cleanNick(data.nickname));signIn(res,id);reply(201,{account:me(id),recovery:code});return;
 }
 if(path.endsWith("/recover")){
 const salt=randomBytes(16).toString("hex"),digest=(await kdf(pw,salt)).toString("hex"),code=recovery(),candidate=typeof data.recovery==="string"&&/^[\w-]{27}$/.test(data.recovery)?sha(data.recovery):sha("");
 if(!a||!equal(Buffer.from(candidate),Buffer.from(a.recovery)))fail(401,"账号或恢复码不正确");
 tx(()=>{if(!q("UPDATE accounts SET salt=?,digest=?,recovery=? WHERE id=? AND recovery=?").run(salt,digest,sha(code),a.id,a.recovery).changes)fail(401,"账号或恢复码不正确");q("DELETE FROM sessions WHERE uid=?").run(a.id);});signIn(res,a.id);reply(200,{account:me(a.id),recovery:code});return;
 }
 const value=await kdf(pw,a?.salt??dummySalt);
 if(!a||!equal(value,Buffer.from(a.digest,"hex"))||(byId.get(a.id) as A|undefined)?.digest!==a.digest)fail(401,"账号或密码不正确");
 signIn(res,a.id);reply(200,{account:me(a.id)});return;
 }
 if(!uid||data.expectedAccount!==uid||sessionAccount(req.headers.cookie)!==uid)fail(401,"账号已切换，请重新登录");
 quota("account:"+uid,120,60_000);
 if(path==="/api/account/logout"){const key=cookieToken(req.headers.cookie);if(key)q("DELETE FROM sessions WHERE token=?").run(key);res.setHeader("set-cookie",cookie("",0));reply(200,{account:null});return;}
 if(path==="/api/account/change-password"||path==="/api/account/delete"){
 const a=byId.get(uid) as A;if(!validPassword(data.password))fail(401,"密码不正确");authQuota(req,a.username);
 if(!equal(await kdf(data.password,a.salt),Buffer.from(a.digest,"hex")))fail(401,"密码不正确");
 if(sessionAccount(req.headers.cookie)!==uid)fail(401,"请重新登录");
 if(path.endsWith("/delete")){if(!q("DELETE FROM accounts WHERE id=? AND digest=?").run(uid,a.digest).changes)fail(401,"密码已修改，请重新登录");res.setHeader("set-cookie",cookie("",0));reply(200,{account:null});return;}
 if(!validPassword(data.newPassword))fail(400,"新密码至少10位，最多128字节");const salt=randomBytes(16).toString("hex"),digest=(await kdf(data.newPassword,salt)).toString("hex"),code=recovery();
 if(sessionAccount(req.headers.cookie)!==uid)fail(401,"请重新登录");
 tx(()=>{if(!q("UPDATE accounts SET salt=?,digest=?,recovery=? WHERE id=? AND digest=?").run(salt,digest,sha(code),uid,a.digest).changes)fail(401,"密码已修改，请重新登录");q("DELETE FROM sessions WHERE uid=?").run(uid);});signIn(res,uid);reply(200,{account:me(uid),recovery:code});return;
 }
 if(path==="/api/account/profile"){
 if(typeof data.nickname==="string")q("UPDATE accounts SET nickname=? WHERE id=?").run(cleanNick(data.nickname),uid);
 if(typeof data.game==="string"&&GAME.test(data.game)){if(data.favorite===true)fav.run(uid,data.game,uid);if(data.favorite===false)q("DELETE FROM favorites WHERE uid=? AND game=?").run(uid,data.game);if(data.recent===true)touch.run(uid,data.game,Date.now());}
 reply(200,{account:me(uid)});return;
 }
 if(path==="/api/account/progress"){tx(()=>{if(data.book!==undefined)saveBook(uid,data.book);if(data.deepSea!==undefined)recordDs(uid,data.deepSea);if(data.cascadia!==undefined)recordCa(uid,data.cascadia);});reply(200,{account:me(uid)});return;}
 if(path==="/api/account/import"){
 const packets=Array.isArray(data.history)?data.history.filter(validPacket).slice(0,1500):[],favs=Array.isArray(data.favorites)?data.favorites.filter((g):g is string=>typeof g==="string"&&GAME.test(g)).slice(0,200):[];
 const n=Number(q("SELECT count(*) AS n FROM history WHERE uid=? AND verified=0").get(uid)?.n??0);
 // Untrusted browser history never overrides authenticated server slices, except by presenting a separate private estimate.
 tx(()=>{for(const p of packets.slice(0,Math.max(0,5000-n)))record(uid,p,0);for(const g of favs)fav.run(uid,g,uid);if(data.book)saveBook(uid,data.book);if(data.deepSea)importDs(uid,data.deepSea);if(data.cascadia)importCa(uid,data.cascadia);});
 reply(200,{account:me(uid)});return;
 }
 fail(404,"没有这个操作");
 }catch(error){if(error instanceof HttpError)reply(error.status,{error:error.message});else{console.warn("账号请求未完成");reply(503,{error:"账号服务暂时不可用，游客仍可正常游玩"});}}
 }
 return {handle,sessionAccount,accountRecord,flushHistory,close:()=>{while(pending.size)flushHistory();db.close();}};
}
