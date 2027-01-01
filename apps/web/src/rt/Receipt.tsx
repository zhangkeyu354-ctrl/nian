import {useEffect,useRef,useState} from "react";
import {savedReceipts,saveReceipt,type ReceiptEntry} from "./receipt-store.ts";
import "./receipt.css";
const amount=(n:number)=>n.toLocaleString("zh-CN");
const team=(n:number)=>"甲乙丙丁"[n]+"队";
function picture(entry:ReceiptEntry){
 const {report:r,mine}=entry,w=960,h=253+r.rows.length*125;
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
 const c=canvas.getContext("2d");if(!c)throw Error();
 c.fillStyle="#fff9e8";c.fillRect(0,0,w,h);c.fillStyle="#223f36";c.fillRect(0,0,w,150);
 const line=(t:string,x:number,y:number,size:number,color:string,bold=false,max=w-84)=>{c.fillStyle=color;c.font=(bold?"700 ":"")+size+'px system-ui,"Microsoft YaHei",sans-serif';c.fillText(t,x,y,max);};
 line("大富翁  /  小镇结算单",40,62,40,"#fff9e8",true);line(r.map+"  ·  "+r.mode+(r.team?"  ·  两人一队":"")+"  ·  第 "+r.round+" 轮",40,119,25,"#deefbf");
 r.rows.forEach((p,i)=>{const y=185+i*125;line((i+1)+".  "+p.name+(mine===p.seat?"（你）":"")+(r.team?"  /  "+team(p.team):""),40,y+20,28,"#223f36",true,540);line(p.out?"出局":amount(p.assets)+" 元",610,y+20,26,"#223f36",true,305);
 line("收租 "+amount(p.rent)+"　营业额 "+amount(p.biz)+"　小游戏胜 "+p.games+"　最高付租 "+amount(p.maxRent),40,y+57,20,"#544d43");
 line((p.done?"✓ ":"○ ")+p.goal+(p.awards.length?"　•　"+p.awards.join("、"):""),40,y+87,18,"#695f50");c.fillStyle="#d7c7a2";c.fillRect(40,y+102,w-80,1);});
 line("再来一局  /  本局战报",40,h-28,19,"#756a57");return canvas.toDataURL("image/png");
}
export function Receipt({entry,close}:{entry:ReceiptEntry;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),{report:r,mine}=entry;
 const [saved,setSaved]=useState(()=>savedReceipts().some(x=>x.report.id===r.id)),[image,show]=useState(""),[msg,note]=useState("");
 useEffect(()=>{const d=ref.current;if(!d)return;if(typeof d.showModal==="function")d.showModal();else {d.setAttribute("open","");d.classList.add("rt-legacy-dialog");}return()=>{if(typeof d.close==="function")d.close();};},[]);
 return <dialog ref={ref} className="rt-receipt" role="dialog" aria-modal="true" aria-labelledby="rt-report-title" onCancel={e=>{e.preventDefault();close();}}>
 <header><small>大富翁 · 小镇结算单</small><h2 id="rt-report-title">本局战报</h2><p>{r.map} · {r.mode}{r.team?" · 两人一队":""} · 第 {r.round} 轮</p></header>
 <div className="rt-receipt-scroll">{image?<div className="rt-receipt-image"><img src={image} alt="大富翁结算长图，含各位玩家的排名、资产、称号和任务"/><a download="大富翁-本局战报.png" href={image}>下载 PNG 图片</a><p>手机上也可以长按图片保存。</p><button onClick={()=>show("")}>返回战报明细</button></div>:<>
 <p className="rt-receipt-tip">等你看完再收起。同桌先返回，不会打断你。</p>
 <ol>{r.rows.map((p,i)=><li key={p.seat} data-mine={p.seat===mine||undefined}>
 <div className="rt-receipt-score"><span>{i+1}</span><b>{p.name}{p.seat===mine&&<small> 你</small>}{r.team&&<small> · {team(p.team)}</small>}</b><strong>{p.out?"出局":amount(p.assets)+" 元"}</strong></div>
 <p>收租 {amount(p.rent)} · 营业额 {amount(p.biz)} · 小游戏胜 {p.games} · 最大付租 {amount(p.maxRent)}</p>
 <p>{p.done?"✓ 已完成":"○ 未完成"}：{p.goal}{p.awards.length?" ｜ "+p.awards.join("、"):""}</p></li>)}</ol></>}</div>
 <footer><div><button disabled={saved} onClick={()=>{const ok=saveReceipt(entry);setSaved(ok);note(ok?"已存到本机「我的游戏档案」":"浏览器不允许储存，可改用战报图。");}}>{saved?"已存到我的":"存到我的"}</button>
 <button onClick={()=>{try{show(picture(entry));note("");if(ref.current)ref.current.querySelector(".rt-receipt-scroll")?.scrollTo(0,0);}catch{note("未能生成图片，可点「存到我的」保留。");}}}>生成战报图</button><button className="rt-receipt-go" onClick={close}>看完了，继续</button></div><small role="status">{msg||"本机最多保存 20 份，不跨设备同步。"}</small></footer></dialog>;
}
