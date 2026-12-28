import type { Book } from "../../../packages/take-time/src/protocol.ts";
export type Account={accountId:string;username:string;nickname:string;favorites:string[];recent:string[];book:Book;deepSea:Record<string,{at:number;done:number[]}>;caScenarios:Record<string,{points:number;passed:boolean}>};
type Reply={account?:Account|null;recovery?:string;history?:unknown[];nextCursor?:string|null;revision?:number;error?:string};
let current:Account|null=null, ready=false,generation=0;let historyCache:{id:string;revision:number;values:unknown[]}|null=null;
const HINT="zl:account-presence";
let hintedId:string|null=null;try{hintedId=localStorage.getItem(HINT);}catch{}
export const accountPending=()=>!ready&&!!hintedId;
export const pendingAccountId=()=>accountPending()?hintedId:null;
const listeners=new Set<()=>void>();
export const getAccount=()=>current;
export const accountReady=()=>ready||!hintedId;
export function subscribeAccount(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};}
function publish(a:Account|null){if(current?.accountId!==a?.accountId)historyCache=null;current=a;ready=true;hintedId=a?.accountId??null;try{if(hintedId)localStorage.setItem(HINT,hintedId);else localStorage.removeItem(HINT);}catch{}listeners.forEach(f=>f());}
async function request(path:string,data?:unknown,expected?:string):Promise<Reply>{
 const res=await fetch("/api/account/"+path,{method:data===undefined?"GET":"POST",credentials:"same-origin",cache:"no-store",...(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(data===undefined?5000:30000)}:{}),...(data===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(data),...(path!=="import"?{keepalive:true}:{})}),...(expected&&data===undefined?{headers:{"X-Account-Id":expected}}:{})});
 const r=await res.json() as Reply;if(!res.ok)throw Error(r.error??"账号服务暂时不可用");return r;
}
export async function refreshAccount(){const g=generation;try{const r=await request("me");if(g===generation)publish(r.account??null);}catch{if(g===generation&&!ready){if(!hintedId)publish(null);else listeners.forEach(f=>f());}}}
let started=false;
export function initializeAccount(){if(started)return;started=true;void refreshAccount();document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refreshAccount();});setInterval(()=>{if(!document.hidden&&(current||accountPending()))void refreshAccount();},30_000);window.addEventListener("storage",e=>{if(e.key==="zl:account-change"){generation++;current=null;historyCache=null;ready=false;try{hintedId=localStorage.getItem(HINT);}catch{}listeners.forEach(f=>f());void refreshAccount();}});}
function signal(){try{localStorage.setItem("zl:account-change",String(Date.now())+Math.random());}catch{}}
export async function accountAction(path:string,data:unknown){const g=++generation;const r=await request(path,{...(data as Record<string,unknown>),expectedAccount:current?.accountId});if(g===generation&&"account" in r){publish(r.account??null);signal();}return r;}
let pending:Promise<unknown>=Promise.resolve();
export function accountEdit(path:string,data:unknown){if(!current)return Promise.reject(Error("请先登录"));const user=current.accountId,g=generation;
 const run=pending.catch(()=>{}).then(async()=>{if(current?.accountId!==user||generation!==g)throw Error("账号已切换，请重新操作");const r=await request(path,{...(data as Record<string,unknown>),expectedAccount:user});if(current?.accountId===user&&generation===g&&r.account)publish(r.account);return r;});pending=run;return run;}
export async function accountHistory(){const id=current?.accountId,all:unknown[]=[];if(!id)return all;const rev=(await request("history/revision",undefined,id)).revision??0;if(current?.accountId!==id)throw Error("账号已切换");if(historyCache?.id===id&&historyCache.revision===rev)return historyCache.values;let cursor:string|null=null;const seen=new Set<string>();for(;;){if(current?.accountId!==id)throw Error("账号已切换");const r=await request("history"+(cursor?"?cursor="+encodeURIComponent(cursor):""),undefined,id);for(const value of r.history??[]){const v=value as {id:string;epoch:string};const key=v.id+":"+v.epoch;if(!seen.has(key)){seen.add(key);all.push(value);}}if(r.nextCursor===null||r.nextCursor===undefined){if(current?.accountId===id)historyCache={id,revision:rev,values:all};return all;}if(typeof r.nextCursor!=="string"||r.nextCursor===cursor)throw Error("档案分页异常");cursor=r.nextCursor;}}
export async function importBrowserData(book:Book){const history:unknown[]=[],favorites:string[]=[],deepSea:Record<string,unknown>={};let cascadia:unknown={};
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith("hall:history:v1:"))try{history.push(JSON.parse(localStorage.getItem(k)??"null"));}catch{}}const f=JSON.parse(localStorage.getItem("hall:favs")??"[]");if(Array.isArray(f))favorites.push(...f.filter(x=>typeof x==="string"));}catch{}for(const n of [2,3,4,5]){try{const raw=localStorage.getItem("ds-log-"+n);if(raw)deepSea[String(n)]=JSON.parse(raw);}catch{}}
 try{cascadia=JSON.parse(localStorage.getItem("ca:official-scenarios:1")??"{}");}catch{}
 for(let i=0;i<Math.max(1,Math.ceil(history.length/400));i++)await accountEdit("import",{history:history.slice(i*400,(i+1)*400),favorites:i===0?favorites:[],...(i===0?{book,deepSea,cascadia}:{})});
}
