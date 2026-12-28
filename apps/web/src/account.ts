import type { Book } from "../../../packages/take-time/src/protocol.ts";
export type Account={username:string;nickname:string;favorites:string[];recent:string[];book:Book};
type Reply={account?:Account|null;recovery?:string;history?:unknown[];error?:string};
let current:Account|null=null, ready=false,generation=0;
const listeners=new Set<()=>void>();
export const getAccount=()=>current;
export const accountReady=()=>ready;
export function subscribeAccount(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};}
function publish(a:Account|null){current=a;ready=true;listeners.forEach(f=>f());}
async function request(path:string,data?:unknown):Promise<Reply>{
 const res=await fetch("/api/account/"+path,{method:data===undefined?"GET":"POST",credentials:"same-origin",cache:"no-store",...(typeof AbortSignal.timeout==="function"?{signal:AbortSignal.timeout(data===undefined?5000:30000)}:{}),...(data===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})});
 const r=await res.json() as Reply;if(!res.ok)throw Error(r.error??"账号服务暂时不可用");return r;
}
export async function refreshAccount(){const g=generation;try{const r=await request("me");if(g===generation)publish(r.account??null);}catch{if(g===generation&&!ready)publish(null);}}
let started=false;
export function initializeAccount(){if(started)return;started=true;void refreshAccount();document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refreshAccount();});window.addEventListener("storage",e=>{if(e.key==="zl:account-change"){generation++;publish(null);void refreshAccount();}});}
function signal(){try{localStorage.setItem("zl:account-change",String(Date.now())+Math.random());}catch{}}
export async function accountAction(path:string,data:unknown){const g=++generation;const r=await request(path,data);if(g===generation&&"account" in r){publish(r.account??null);signal();}return r;}
let pending:Promise<unknown>=Promise.resolve();
export function accountEdit(path:string,data:unknown){if(!current)return Promise.reject(Error("请先登录"));const user=current.username,g=generation;
 const run=pending.catch(()=>{}).then(async()=>{if(current?.username!==user||generation!==g)throw Error("账号已切换，请重新操作");const r=await request(path,data);if(current?.username===user&&generation===g&&r.account)publish(r.account);return r;});pending=run;return run;}
export async function accountHistory(){return(await request("history")).history??[];}
export async function importBrowserData(book:Book){const history:unknown[]=[],favorites:string[]=[];
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith("hall:history:v1:"))try{history.push(JSON.parse(localStorage.getItem(k)??"null"));}catch{}}const f=JSON.parse(localStorage.getItem("hall:favs")??"[]");if(Array.isArray(f))favorites.push(...f.filter(x=>typeof x==="string"));}catch{}
 for(let i=0;i<Math.max(1,Math.ceil(history.length/400));i++)await accountEdit("import",{history:history.slice(i*400,(i+1)*400),favorites:i===0?favorites:[],...(i===0?{book}:{})});
}
