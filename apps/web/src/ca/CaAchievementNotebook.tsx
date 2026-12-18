import {useEffect,useState} from "react";
import {CA_ACHIEVEMENTS,CA_ACHIEVEMENT_SOURCES,caAchievement,type AchievementEdition,type AchievementId,type AchievementRound} from "../../../../packages/shared/src/ca/achievements.ts";
import {claimCaAchievement,readCaAchievementMarks,type Mark} from "./ca-achievement-store.ts";
import "./ca-achievement-notebook.css";

const labels:Record<AchievementEdition,string>={base:"本体普通对局",landmarks:"地标普通对局"};

export function CaAchievementNotebook({round,matchKey}:{round:AchievementRound|null;matchKey?:string}){
 const [marks,setMarks]=useState<Mark[]|null>(null),[pending,setPending]=useState(false),[message,report]=useState("");
 const [loaded,setLoaded]=useState(false);
 useEffect(()=>{
  let active=true;
  void readCaAchievementMarks().then(rows=>{if(active)setMarks(rows);},()=>{if(active)setMarks(null);})
   .finally(()=>{if(active)setLoaded(true);});
  return()=>{active=false;};
 },[]);
 const recordedHere=marks?.find(m=>m.matchKey===matchKey);
 const earned=new Set(marks?.map(m=>m.id));
 const matched=round?.checks.flatMap(check=>{
  const entry=caAchievement(check.id);
  return entry&&check.verdict==="met"?[entry]:[];
 })??[];
 const undecided=round?.checks.flatMap(check=>{
  const entry=caAchievement(check.id);
  return entry&&check.verdict==="check-required"?[entry]:[];
 })??[];
 const available=matched.filter(entry=>!earned.has(entry.id));
 async function choose(id:AchievementId){
  if(!round||!matchKey||pending||recordedHere||marks===null)return;
  setPending(true);report("");
  try{
   const result=await claimCaAchievement(round,matchKey,id);
   setMarks(result.marks);
   if(result.status==="claimed")report("已记在这台设备的浏览器里。");
   else if(result.status==="used-match")report("这局已经记过一个成就。");
   else if(result.status==="already-earned")report("这项已在你的手册里。");
   else report("这局还不能认领这项成就。");
  }catch{report("浏览器没能保存，请保留结算页，稍后再试。");}
  finally{setPending(false);}
 }
 return <div className="ca-achievement-book">
  <header><span>官方普通对局成就</span><p>这份手册只保存在当前浏览器；不会影响分数，也不是剧本通关记录。</p></header>
  {!loaded?<p role="status">正在打开本机手册…</p>:marks===null?<p role="status">浏览器没能打开本机手册。允许本站保存数据后，再打开手册试一下。</p>:null}
  {round&&<section className="ca-achievement-round" aria-label="本局成就">
   <h3>{labels[round.edition]} · 本局</h3>
   {round.eligibility==="base-not-winner"?<p>本体普通对局只有最后获胜的玩家能领取。</p>
    :recordedHere?<p className="ca-achievement-done" data-ca-mark-recorded={recordedHere.id}>本局已记：{caAchievement(recordedHere.id)?.label}。</p>
    :loaded&&marks!==null&&available.length&&matchKey?<><p>这局最多记一项。挑一项还没收录的：</p>
     <ul className="ca-achievement-options">{available.map(entry=><li key={entry.id}><button type="button" disabled={pending}
      data-ca-mark={entry.id} onClick={()=>void choose(entry.id)}>领取：{entry.label}</button></li>)}</ul></>
    :matched.length>0&&loaded&&marks!==null?<p>本局达成的成就已经都在手册里了。</p>
    :loaded&&marks!==null&&undecided.length===0?<p>这一局没有达到普通成就条件。</p>:null}
   {undecided.length>0&&<ul className="ca-achievement-pending">{undecided.map(entry=><li key={entry.id} data-ca-mark-check={entry.id}>
    <b>待核 · {entry.label}</b><span>{entry.boundary}</span>
   </li>)}</ul>}
   {message&&<p role="status">{message}</p>}
  </section>}
  {(["base","landmarks"] as const).map(edition=>{
   const entries=CA_ACHIEVEMENTS[edition];
   return <details className="ca-achievement-catalog" key={edition}>
    <summary><b>{labels[edition]}</b><span>{marks===null?entries.length+" 项":entries.filter(e=>earned.has(e.id)).length+" / "+entries.length}</span></summary>
    <p>{edition==="base"?"普通本体多人桌，最终获胜的人可领取。":"开启地标模块的经典局，单人或多人可领，不用拿第一。"}</p>
    <ol>{entries.map(entry=><li key={entry.id}>
     <span className="ca-achievement-num">{String(entry.number).padStart(2,"0")}</span>
     <span>{entry.label}{entry.boundary&&<small>{entry.boundary}</small>}</span>
     {earned.has(entry.id)&&<b className="ca-achievement-earned">已记</b>}
    </li>)}</ol>
    <a href={CA_ACHIEVEMENT_SOURCES[edition]} target="_blank" rel="noopener noreferrer">看官方成就表</a>
   </details>;
  })}
  <p>指定剧本、快速局、家庭和中级局不算在这里。</p>
 </div>;
}
