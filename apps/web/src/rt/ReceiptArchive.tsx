import {useEffect,useState} from "react";
import {getAccount,subscribeAccount} from "../account.ts";
import {listenReceipts,removeReceipt,savedReceipts,type ReceiptEntry} from "./receipt-store.ts";
import {Receipt} from "./Receipt.tsx";
export function ReceiptArchive(){
 const [list,setList]=useState(savedReceipts),[open,inspect]=useState<ReceiptEntry|null>(null),[error,setError]=useState("");
 useEffect(()=>{let owner=getAccount()?.accountId;const update=()=>setList(savedReceipts()),a=subscribeAccount(()=>{if(getAccount()?.accountId!==owner){inspect(null);setError("");owner=getAccount()?.accountId;}update();}),b=listenReceipts(update);update();return()=>{a();b();};},[]);
 if(!list.length)return null;
 return <details className="rt-receipt-archive"><summary>本机保存的大富翁战报（{list.length}）</summary>{list.map(x=><div key={x.report.id}>
 <button onClick={()=>inspect(x)}>{new Date(x.at).toLocaleDateString("zh-CN")} · {x.report.map} · {x.report.mode}</button>
 <button aria-label={"删除 "+x.report.map+" 的战报"} onClick={()=>{if(confirm("从本机删除这份战报？")&&!removeReceipt(x.report.id))setError("无法删除，请检查浏览器的存储权限。");}}>删除</button></div>)}{error&&<small role="alert">{error}</small>}{open&&<Receipt entry={open} close={()=>inspect(null)}/>}</details>;
}
