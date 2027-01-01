// The modal lives above all game/party routes: a room reset must not remove anyone else's receipt.
import {accountPending,getAccount,pendingAccountId} from "../account.ts";
import type {RichReceipt} from "../../../../packages/rich-town/src/receipt.ts";
export type ReceiptEntry={report:RichReceipt;mine:number;at:number;room:string;party:string};
const prefix="rt:receipts:1:",event="rt:receipt-changed";
const bucket=()=>getAccount()?.accountId??pendingAccountId()??"guest";
const memory=new Map<string,{seen:string[];active:ReceiptEntry|null;latest:ReceiptEntry|null}>();
const key=(s:string)=>prefix+s+":"+bucket();
function read<T>(s:Storage,k:string,fallback:T):T {try{return JSON.parse(s.getItem(k)??"null")??fallback;}catch{return fallback;}}
function session(){
 const k=key("tab");let value=memory.get(k);
 if(!value){try{value=read(sessionStorage,k,{seen:[],active:null,latest:null});}catch{value={seen:[],active:null,latest:null};}memory.set(k,value);}
 return value;
}
function notify(){window.dispatchEvent(new Event(event));}
function store(){try{sessionStorage.setItem(key("tab"),JSON.stringify(session()));}catch{/* retaining the page still works */}notify();}
export function listenReceipts(f:()=>void){window.addEventListener(event,f);window.addEventListener("storage",f);return()=>{window.removeEventListener(event,f);window.removeEventListener("storage",f);};}
export function receiveReceipt(report:RichReceipt,mine:number,room:string){
 if(!report.rows.some(row=>row.seat===mine))return;
 const data=session(),party=new URLSearchParams(location.search).get("party")??"";
 if(data.seen.includes(report.id))return;
 data.seen=[...data.seen.slice(-31),report.id];const entry={report,mine,room,party,at:Date.now()};
 // A new game can finish while an old report is still open. Never replace the report being read.
 data.latest=entry;if(!data.active)data.active=entry;store();
}
export function activeReceipt():ReceiptEntry|null{
 if(accountPending())return null;const entry=session().active;
 if(!entry)return null;
 const q=new URLSearchParams(location.search);
 return (entry.party?entry.party===q.get("party"):q.get("game")==="rt"&&(!q.has("room")||q.get("room")?.toUpperCase()===entry.room))?entry:null;
}
export function closeReceipt(id:string){
 const s=session();if(s.active?.report.id!==id)return;
 s.active=s.latest?.report.id!==id?s.latest:null;store();
}
export function reviewLatest(room:string){const s=session();if(s.latest?.room===room){s.active=s.latest;store();}}
export function savedReceipts():ReceiptEntry[]{if(accountPending())return [];try{const a=read<ReceiptEntry[]>(localStorage,key("saved"),[]);return Array.isArray(a)?a.filter(x=>x?.report&&Array.isArray(x.report.rows)).slice(0,20):[];}catch{return [];}}
export function saveReceipt(e:ReceiptEntry){if(accountPending())return false;try{const v=[e,...savedReceipts().filter(x=>x.report.id!==e.report.id)].slice(0,20);localStorage.setItem(key("saved"),JSON.stringify(v));notify();return true;}catch{return false;}}
export function removeReceipt(id:string){if(accountPending())return false;try{localStorage.setItem(key("saved"),JSON.stringify(savedReceipts().filter(x=>x.report.id!==id)));notify();return true;}catch{return false;}}
