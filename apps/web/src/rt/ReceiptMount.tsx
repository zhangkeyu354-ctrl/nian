// Keep the normal hall lightweight; only fetch the game-specific report UI when required.
import {lazy,Suspense,useEffect,useState} from "react";
import {subscribeAccount} from "../account.ts";
import {activeReceipt,closeReceipt,listenReceipts} from "./receipt-store.ts";
const Detail=lazy(()=>import("./Receipt.tsx").then(m=>({default:m.Receipt})));
export function ReceiptMount(){
 const [entry,setEntry]=useState(activeReceipt);
 useEffect(()=>{const refresh=()=>setEntry(activeReceipt()),off=listenReceipts(refresh),account=subscribeAccount(refresh);refresh();return()=>{off();account();};},[]);
 return entry?<Suspense fallback={null}><Detail key={entry.report.id} entry={entry} close={()=>closeReceipt(entry.report.id)}/></Suspense>:null;
}
