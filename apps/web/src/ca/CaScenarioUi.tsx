import {useEffect,useId,useState} from "react";
import {QUICK_SCENARIO_NOTICE} from "../../../../packages/shared/src/ca/quick.ts";
import {CA_SCENARIOS,CA_SCENARIO_SOURCES,scenarioTitle,type CaScenario,type CaScenarioId} from "../../../../packages/shared/src/ca/scenario-catalog.ts";
import {describeScenarioGoal} from "../../../../packages/shared/src/ca/scenario-text.ts";
import type {CaScenarioResult} from "../../../../packages/shared/src/ca/scenario-scoring.ts";
import {getAccount,accountPending,pendingAccountId,subscribeAccount,accountEdit} from "../account.ts";
import "./ca-scenarios.css";

const RECORD_KEY="ca:official-scenarios:1";
type Best = {points:number;passed:boolean};
type Records=Partial<Record<CaScenarioId,Best>>;
function readGuestRecords():Records{
 try{
  const raw=JSON.parse(localStorage.getItem(RECORD_KEY)??"{}") as Record<string,unknown>;
  if(!raw||typeof raw!=="object")return {};
  return Object.fromEntries(CA_SCENARIOS.flatMap(({id})=>{
   const value=raw[id] as Partial<Best>|undefined;
   return value&&typeof value.points==="number"&&Number.isFinite(value.points)&&value.points>=0&&typeof value.passed==="boolean"?
    [[id,{points:value.points,passed:value.passed}]]:[];
  }));
 }catch{return {};}
}
function currentRecords(){const a=getAccount();return {records:a?(a.caScenarios as Records):accountPending()?{}:readGuestRecords(),cloud:!!a||accountPending(),loading:accountPending()};}
function useRecords(){const [state,setState]=useState(currentRecords);useEffect(()=>{const reload=()=>setState(currentRecords());const unsubscribe=subscribeAccount(reload);reload();return unsubscribe;},[]);return state;}
export function ScenarioTargets({scenario,record=false}:{scenario:CaScenario;record?:boolean}){
 const {records,cloud}=useRecords();const best=record?records[scenario.id]:undefined;
 return <section className="ca-scenario-targets" aria-label="剧本目标">
  <strong>{scenarioTitle(scenario)} · 总分至少 {scenario.minimum} 分</strong>
  {scenario.goals.length>0&&<ul>{scenario.goals.map((g,i)=><li key={i}>{describeScenarioGoal(g)}</li>)}</ul>}
  {best&&<small>{cloud?"云端":"本机"}最高 {best.points} 分{best.passed?" · 已通过":""}</small>}
  <a href={CA_SCENARIO_SOURCES[scenario.edition]} target="_blank" rel="noopener noreferrer">查看官方剧本表</a>
 </section>;
}
export function ScenarioSelection({selected,choose,outOfScope,quickActive=false}:{selected?:CaScenarioId;choose:(id:string)=>void;outOfScope:(s:CaScenario)=>boolean;quickActive?:boolean}){
 const {records,cloud,loading}=useRecords(),notice=useId();
 const available=CA_SCENARIOS.filter(s=>!s.checkRequired);
 const group=(edition:CaScenario["edition"])=>available.filter(s=>s.edition===edition);
 const progress=(edition:CaScenario["edition"])=>group(edition).filter(s=>records[s.id]?.passed).length+"/"+group(edition).length;
 return <details className="ca-scenario-picker" open={selected?true:undefined}>
  <summary>官方剧本 <small>{loading?"账号剧本档案正在同步":<>{cloud?"云端":"本机"}通过：本体 {progress("base")} · 地标 {progress("landmarks")}</>}</small></summary>
  <label>选择剧本
   <select data-ca-scenario value={selected??""} disabled={quickActive} aria-describedby={notice} onChange={e=>choose(e.target.value)}>
    <option value="">普通对局（不指定剧本）</option>
    {(["base","landmarks"] as const).map(edition=><optgroup key={edition} label={edition==="base"?"本体剧本":"地标扩展剧本"}>
     {group(edition).map(s=><option value={s.id} key={s.id} disabled={outOfScope(s)}>
      {scenarioTitle(s)}{records[s.id]?.passed?" · 已通过":""}
     </option>)}
    </optgroup>)}
   </select>
  </label>
  <small id={notice}>{quickActive?QUICK_SCENARIO_NOTICE+"。请先取消快速局。":"每位玩家分别达标，不用拿第一。"+(cloud?"已登录成绩同步至账号。":"游客成绩保存在这个浏览器。")}</small>
  <details><summary>暂不能开的剧本</summary><ul>
   {CA_SCENARIOS.filter(s=>s.checkRequired).map(s=><li key={s.id}>{scenarioTitle(s)}：{s.checkRequired?.replace("CHECK_REQUIRED：","")}</li>)}
  </ul></details>
 </details>;
}
export function ScenarioChecks({result}:{result:CaScenarioResult}){
 return <section className="ca-scenario-targets" aria-label="剧本结算" data-ca-scenario-pass={result.passed}>
  <strong>{result.passed?"剧本通过":"剧本未通过"}</strong>
  <ul>{result.checks.map((check,i)=><li key={i}>
   <span>{check.description}</span><small>{check.met?"达标":"未达标"} · {check.compare==="zero"?"违规 "+check.actual+" 处":"实际 "+check.actual}</small>
  </li>)}</ul>
 </section>;
}
export function MyScenarioRecord({id,passed,points}:{id:CaScenarioId;passed:boolean;points:number}){
 const [saved,setSaved]=useState<boolean|null>(null),[cloud,setCloud]=useState(false);
 useEffect(()=>{
  let alive=true;const expected=getAccount()?.accountId??pendingAccountId();let unsubscribe=()=>{};
  if(expected){
   setCloud(true);
   const save=()=>{const a=getAccount();if(a?.accountId!==expected){if(!accountPending()){unsubscribe();if(alive)setSaved(false);}return;}
    unsubscribe();void accountEdit("progress",{cascadia:{id,passed,points}}).then(()=>{if(alive)setSaved(true);}).catch(()=>{if(alive)setSaved(false);});
   };
   unsubscribe=subscribeAccount(save);save();
  }else{
   setCloud(false);
   try{const records=readGuestRecords(),previous=records[id];records[id]={points:Math.max(points,previous?.points??0),passed:passed||!!previous?.passed};localStorage.setItem(RECORD_KEY,JSON.stringify(records));setSaved(true);}catch{setSaved(false);}
  }
  return()=>{alive=false;unsubscribe();};
 },[id,passed,points]);
 return <p className="ca-scenario-own" data-ca-scenario-record={saved??undefined}>
  <b>{passed?"你的剧本已通过":"你的剧本未达标"}</b>
  {saved!==null?<small>{cloud?(saved?"本次成绩已同步账号。":"账号成绩暂未同步，请稍后重试。"):(saved?"本次成绩已记录在这个浏览器。":"这个浏览器没能保存本次成绩。")}</small>:cloud?<small>正在确认账号，暂未同步。</small>:null}
 </p>;
}
