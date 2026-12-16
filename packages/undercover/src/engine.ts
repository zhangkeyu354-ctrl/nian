import { UC_MAX, UC_MIN, UC_THEMES, UC_WHITE_MIN, type UcRole, type UcSnapshot, type UcPhase, type UcAction, type UcSettings } from "./protocol.ts";
export const UC_TIME = {deal:25000,clue:35000,vote:30000,reveal:4500,"white-guess":25000};
export type UcPair = {id:string; theme:Exclude<UcSettings["theme"],"mixed">; a:string;b:string;whiteboardEligible:boolean};
export type UcState= {
  settings:UcSettings; phase:UcPhase; match:number;round:number;step:number; deadline:number|null;
  ids:string[];alive:string[];roles:Record<string,UcRole>;pair:UcPair|null;civilian:string;undercover:string;whiteGuess:string|null;
  redrawFromStep?:number; winner:UcRole|null; startId:string|null; order:string[];cursor:number;ready:string[];clues:UcSnapshot["clues"];pastClues?:UcSnapshot["pastClues"];
  ballot:Record<string,string>; candidates:string[]; runoff:boolean; reveal:UcSnapshot["reveal"];
};
export const lobby=(settings:UcSettings={white:false,theme:"mixed"},match=0):UcState=>({
  settings,phase:"lobby",match,round:0,step:0,deadline:null,ids:[],alive:[],roles:{},pair:null,civilian:"",undercover:"",whiteGuess:null,
  winner:null,startId:null,order:[],cursor:0,ready:[],clues:[],pastClues:[],ballot:{},candidates:[],runoff:false,reveal:null
});
export const check=(ok:unknown,message:string):asserts ok=>{if(!ok) throw new Error(message);};
const requireCheck: (ok:unknown,message:string)=>asserts ok = check;
const enter=(s:UcState,phase:UcPhase,now:number)=>{
  s.phase=phase;s.step++;
  s.deadline=phase in UC_TIME ? now+UC_TIME[phase as keyof typeof UC_TIME] : null;
};
const shuffle=<T>(arr:T[],rng:(n:number)=>number)=>{ const a=[...arr];for(let i=a.length-1;i>0;i--){const j=rng(i+1);[a[i],a[j]]=[a[j],a[i]];}return a; };
const dealPair=(s:UcState,pair:UcPair,random:(n:number)=>number)=>{
  s.pair=pair;
  [s.civilian,s.undercover]=random(2)===0?[pair.a,pair.b]:[pair.b,pair.a];
};
export const canRedrawUc=(s:UcState)=>s.phase==="deal"&&s.round===1&&s.clues.length===0&&s.redrawFromStep===undefined;
export function redrawUc(s:UcState,pair:UcPair,now:number,random:(n:number)=>number){
  requireCheck(canRedrawUc(s),"只可在首轮看词时换一次");
  requireCheck(pair.id!==s.pair?.id,"当前词对不能重复使用");
  s.redrawFromStep=s.step;
  dealPair(s,pair,random);
  s.ready=[];
  enter(s,"deal",now);
}
export function startUc(previous:UcState,ids:string[],pair:UcPair,now:number,rng:(n:number)=>number):UcState {
  requireCheck(ids.length>=UC_MIN&&ids.length<=UC_MAX&&new Set(ids).size===ids.length,"人数不符合开局条件");
  requireCheck(!previous.settings.white||ids.length>=UC_WHITE_MIN,"白板版至少 5 人");
  const s=lobby(previous.settings,previous.match+1);s.ids=shuffle(ids,rng);s.alive=[...s.ids];s.round=1;
  dealPair(s,pair,rng);
  const assignment=shuffle(ids,rng);const n=ids.length>=8?2:1;
  assignment.forEach((id,i)=>{s.roles[id]=i<n?"undercover":s.settings.white&&i===n?"white":"civilian";});
  s.startId=s.alive.find(id=>s.roles[id]!=="white")??s.alive[0];
  enter(s,"deal",now);return s;
}
function vote(s:UcState,now:number){
  s.candidates=[...s.alive];s.ballot={};s.runoff=false;enter(s,"vote",now);
}
function clues(s:UcState,now:number){
  const offset=s.alive.indexOf(s.startId??"");
  s.order=offset>0?[...s.alive.slice(offset),...s.alive.slice(0,offset)]:[...s.alive];
  s.cursor=0;s.clues=[];s.ballot={};s.candidates=[];s.reveal=null;enter(s,"clue",now);
}
function nextClue(s:UcState,text:string,now:number){
  s.clues.push({id:s.order[s.cursor],text});
  if(++s.cursor===s.order.length) vote(s,now);else enter(s,"clue",now);
}
function count(s:UcState,now:number){
  const totals=s.candidates.map(id=>({id,votes:Object.values(s.ballot).filter(x=>x===id).length}));
  const max=Math.max(0,...totals.map(x=>x.votes));
  const top=max?totals.filter(x=>x.votes===max):[];
  let eliminated:string|null=null;
  if(top.length===1){eliminated=top[0].id;s.alive=s.alive.filter(x=>x!==eliminated);}
  s.reveal={counts:totals,eliminated,role:eliminated?s.roles[eliminated]:null,tied:top.length!==1};
  enter(s,"reveal",now);
}
const normalize=(v:string)=>v.normalize("NFKC").replace(/[\p{P}\p{Z}\p{Cf}\p{M}\s]/gu,"").toLowerCase();
function resolution(s:UcState,now:number){
  const spies=s.alive.filter(id=>s.roles[id]==="undercover").length;
  const white=s.alive.some(id=>s.roles[id]==="white");
  if(s.winner || (!spies&&!white) || (spies>0&&spies>=s.alive.length-spies) || (!spies&&white&&s.alive.length<=2)){
    s.winner??=spies?"undercover":white?"white":"civilian";enter(s,"finished",now);return;
  }
  const last=s.ids.indexOf(s.startId??"");
  for(let d=1;d<=s.ids.length;d++){
    const candidate=s.ids[(last+d)%s.ids.length];
    if(s.alive.includes(candidate)){s.startId=candidate;break;}
  }
  (s.pastClues??=[]).push({round:s.round,clues:[...s.clues]});
  s.round++;clues(s,now);
}
function advance(s:UcState,now:number){
  const r=s.reveal!;
  const max=Math.max(0,...r.counts.map(x=>x.votes));
  const top=r.counts.filter(x=>x.votes===max&&max>0);
  if(!s.runoff&&top.length>1){
    s.candidates=top.map(x=>x.id);s.ballot={};s.runoff=true;enter(s,"vote",now);return;
  }
  if(r.role==="white"){enter(s,"white-guess",now);return;}
  resolution(s,now);
}
const line=(value:unknown,n:number)=>{
  requireCheck(typeof value==="string","请填写有效的文字");
  const text=value.normalize("NFKC").replace(/[\p{Cc}\p{Cf}]/gu," ").trim();
  requireCheck(text.length>0&&Array.from(text).length<=n,`请输入 1–${n} 个字`);
  return text;
};
export function applyUc(s:UcState,id:string,a:UcAction,now:number,host:boolean){
  requireCheck(a&&typeof a==="object","无法识别的操作");
  if(a.type==="SETTINGS"){
    requireCheck(host&&s.phase==="lobby","仅房主可在准备阶段设置");
    requireCheck(a.settings&&typeof a.settings.white==="boolean"&&Object.hasOwn(UC_THEMES,a.settings.theme),"设置不正确");
    s.settings={white:a.settings.white,theme:a.settings.theme};return;
  }
  requireCheck("match" in a&&a.match===s.match&&a.round===s.round&&a.step===s.step,"环节已推进，请按当前页面操作");
  const alive=s.alive.includes(id);
  switch(a.type){
    case "READY":
      requireCheck(s.phase==="deal"&&alive,"现在不能确认看词");
      if(!s.ready.includes(id))s.ready.push(id);
      if(s.ready.length===s.alive.length) clues(s,now);
      return;
    case "CLUE":{
      requireCheck(s.phase==="clue"&&s.order[s.cursor]===id,"还没轮到你描述");
      const text=line(a.text,46), n=normalize(text);
      const myWord=s.roles[id]==="white"?"":s.roles[id]==="civilian"?s.civilian:s.undercover;
      requireCheck(!myWord||!n.includes(normalize(myWord)),"描述不能直接包含你自己的密词");
      nextClue(s,text,now);return;
    }
    case "VOTE":
      requireCheck(s.phase==="vote"&&alive,"现在不能投票");
      requireCheck(typeof a.target==="string"&&s.candidates.includes(a.target)&&id!==a.target,"只能投给一位可选的其他玩家");
      requireCheck(!Object.hasOwn(s.ballot,id),"你的票已锁定");
      s.ballot[id]=a.target;
      if(s.alive.every(id=>s.ballot[id]||s.candidates.every(target=>target===id)))count(s,now);
      return;
    case "ADVANCE":
      requireCheck(s.phase==="reveal"&&host,"等待揭晓完成");
      requireCheck(s.deadline!==null&&now>=s.deadline-2600,"正在展示投票结果");
      advance(s,now);return;
    case "WHITE_GUESS":{
      requireCheck(s.phase==="white-guess"&&s.reveal?.eliminated===id,"只有刚出局的白板可以猜词");
      const text=line(a.text,20);s.whiteGuess=text;
      if(normalize(text)===normalize(s.civilian))s.winner="white";
      resolution(s,now);return;
    }
    default: throw Error("现在不能进行该操作");
  }
}
export function tickUc(s:UcState,now:number){
  if(s.deadline===null||s.deadline>now)return false;
  if(s.phase==="deal")clues(s,now);
  else if(s.phase==="clue")nextClue(s,"",now);
  else if(s.phase==="vote")count(s,now);
  else if(s.phase==="reveal")advance(s,now);
  else if(s.phase==="white-guess")resolution(s,now);
  else return false;
  return true;
}
export function privateView(s:UcState,id:string|null):Pick<UcSnapshot,"mine"|"outcome"|"myVote"|"whiteGuesser">{
  const role=id?s.roles[id]:undefined;
  return {
    mine:role?{white:role==="white",word:role==="white"?null:role==="civilian"?s.civilian:s.undercover}:null,
    myVote:s.phase==="vote"&&id?s.ballot[id]??null:null,
    whiteGuesser:s.phase==="white-guess"?s.reveal?.eliminated??null:null,
    outcome:s.winner?{winner:s.winner,civilian:s.civilian,undercover:s.undercover,whiteGuess:s.whiteGuess,roles:s.ids.map(id=>({id,role:s.roles[id]}))}:null,
  };
}
