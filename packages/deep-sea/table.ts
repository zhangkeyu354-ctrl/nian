import { type Trick } from "./tasks.ts";
import { judge } from "./judge.ts";
import { CAPTAIN_BANNED, difficulty, mustRedeal, type Alloc, type Comm } from "./missions.ts";
export type Count = 3 | 4 | 5;
export type Play = [number,string];
type Mark = [string,"hi"|"lo"|"on"];
export type Table = {
  partner?:{up:string[];down:string[]};
  /** 双人局可以求救换牌。规则书没写怎么换，站长 2026-12-28 定为开房可选 */
  swap?:boolean;
  mission?:number; counts?:number[];
  terrain?:number; remaining?:number; extra?:Mark[][]; lastCard?:string;
  hands: string[][]; n: Count; cap: number; turn: number;
  /** 抽任务的关卡才有：怎么分任务、通信限制、限时秒数 */
  alloc?:Alloc; comm?:Comm; need?:1|2; seconds?:number; clock?:boolean; timeout?:boolean;
  asked?:number; owners?:number[]; offered?:boolean; early?:boolean; ready?:boolean[];
  forecasts?:Record<string,number>; tricks?:Play[][];
  phase: "draft"|"claim"|"share"|"vote"|"exchange"|"play"|"take"|"won"|"lost";
  objectives: [number,number][]; trick: Play[]; history: Trick[];
  pool:number[]; direction:number; agreed:boolean[]; outgoing:string[]; rescue:boolean; attempt:number;
  signals: (Mark|null)[]; used: boolean[]; passes: number;
};
export const deck = [..."pygbs"].flatMap(s=>Array.from({length:s==="s"?4:9},(_,i)=>s+(i+1)));
export const score = (card:string, first:string) =>
  card[0]==="s" ? 10+Number(card[1]) : card[0]===first[0]? Number(card[1]):0;
function largest(t:Play[]){
  return t.reduce((a,b)=>score(b[1],t[0][1])>score(a[1],t[0][1])?b:a);
}
/** 没有任务牌、靠全队条件判定的关卡 */
const BARE=[8,12,21,23,27];
export type Setup={ids:number[];alloc:Alloc;comm?:Comm;need?:1|2;seconds?:number};
/** 把抽好的任务放上桌，按关卡的分配方式进入第一步 */
function prepare(t:Table,setup:Setup){
  Object.assign(t,{pool:setup.ids.slice(),alloc:setup.alloc,comm:setup.comm,need:setup.need,seconds:setup.seconds});
  if(setup.comm==="share")t.remaining=t.n-2,t.extra=t.hands.map(()=>[]);
  if(setup.alloc==="captain"||setup.alloc==="ask"){
    t.phase="claim";t.owners=[];t.asked=0;
    if(setup.alloc==="ask")t.turn=(t.cap+1)%t.n;
  }else if(setup.alloc==="one"||setup.alloc==="free"){t.phase="share";t.ready=t.hands.map(()=>false)}
  else{t.phase="draft";settle(t)}
}
const members=(t:Table)=>t.alloc==="skip"?t.n-1:t.n;
const humans=(t:Table)=>t.partner?[0,1]:t.hands.map((_,i)=>i);
const allowed=(t:Table,p:number,id:number)=>{
  if(p===t.cap&&CAPTAIN_BANNED.includes(id))return false;
  if(t.alloc!=="hardest"||t.objectives.length)return true;
  const top=t.pool.filter(x=>!CAPTAIN_BANNED.includes(x)).map(x=>difficulty(x,t.n));
  return difficulty(id,t.n)===Math.max(...top);
};
const passable=(t:Table,p:number)=>t.passes+t.pool.length+t.objectives.length<members(t)&&!(t.alloc==="hardest"&&p===t.cap&&!t.objectives.length);
/** 船长不拿任务的关卡，或船长只剩不能拿的任务时，直接轮到下一位 */
function settle(t:Table){
  if(t.phase!=="draft"||t.turn!==t.cap)return;
  if(t.alloc!=="skip"&&t.pool.some(id=>allowed(t,t.cap,id)))return;
  if(t.alloc!=="skip"&&passable(t,t.cap))t.passes++;
  t.turn=(t.turn+1)%t.n;
}
/** 任务分完，船长开局 */
function begin(t:Table){t.turn=t.cap;t.phase="play";t.ready=undefined}
const forecastsDue=(t:Table)=>t.objectives.filter(([,id])=>(id===90||id===91)&&t.forecasts?.[id]===undefined);
/** 还不能出牌或通信：有人没写预测，或限时关卡还没开始计时 */
const held=(t:Table)=>!t.history.length&&!t.trick.length&&(forecastsDue(t).length>0||!!t.seconds&&!t.clock);
export const comm=(t:Table)=>t.comm&&t.comm!=="random"?t.comm:!t.terrain||t.terrain<4?undefined:t.terrain<7?"cur":"share";
// English manual pp. 7, 9–12. Without `setup` this is the fixed task exercise.
export function deal(n:Count, cards:string[], practice=false,mission?:Table["mission"],draw?:number,setup?:Setup):Table {
  if(cards.length!==40||new Set(cards).size!==40||cards.some(c=>!deck.includes(c))) throw Error("invalid deck");
  const random=[21,23,27].includes(mission??0)||setup?.comm==="random";
  const terrain=random?draw:undefined;
  if(random&&(!terrain||terrain>9||terrain<1))throw Error("terrain draw required");
  const shared=terrain&&terrain>=7;
  const hands=Array.from({length:n},(_,i)=>deck.filter(c=>cards.indexOf(c)%n===i));
  const cap=hands.findIndex(h=>h.includes("s4"));
  const t:Table={hands,n,cap,turn:cap,tricks:[],phase:BARE.includes(mission??0)?"play":"draft",passes:0,
    mission,terrain,remaining:shared?n-2:undefined,extra:shared?hands.map(()=>[]):undefined,
    counts:mission===8||mission===21?hands.map(()=>0):undefined,objectives:[],pool:BARE.includes(mission??0)?[]:mission===32?[74,88,85,80]:practice?[85,49,50,48,86].slice(0,n):[85],
    direction:0,agreed:hands.map(()=>false),outgoing:hands.map(()=>""),rescue:false,attempt:1,
    trick:[],history:[],signals:hands.map(()=>null),used:hands.map(()=>false)};
  if(setup?.ids.length)prepare(t,setup);
  return t;
}
// B · manual_EN.pdf pp.21–22. The server independently chooses the insertion
// point of submarine 4 among the two humans' 26 cards.
export function duo(cards:string[],insert:number,practice=false,mission?:Table["mission"],draw?:number,setup?:Setup){
  const t=deal(3,cards,practice,mission,draw);
  const pool=cards.filter(c=>c!=="s4");
  const down=pool.splice(0,7),up=pool.splice(0,7);
  pool.splice(insert,0,"s4");
  t.hands=[0,1].map(i=>deck.filter(c=>pool.indexOf(c)%2===i));
  t.hands.push(up.slice());
  t.partner={up,down};
  t.cap=t.turn=t.hands.findIndex(h=>h.includes("s4"));
  if(setup?.ids.length)prepare(t,setup);
  return t;
}
/** 每个人手里的牌（托诺娅含暗牌），只给服务端判断要不要重新发牌 */
// 第 12 关船长满手粉牌和潜艇，第一墩就没有牌能首出，也重新发
export const redeal=(t:Table,ids:number[])=>t.mission===12&&!available(t,t.cap).length||mustRedeal(ids,t.partner?[t.hands[0],t.hands[1],[...t.partner.up,...t.partner.down]]:t.hands);
function available(t:Table,p:number){
  if(t.phase!=="play"||p!==t.turn||held(t))return [];
  const h=t.hands[p], follow=h.filter(c=>c[0]===t.trick[0]?.[1][0]);
  if(t.mission===12&&!t.trick.length)return h.filter(c=>!["s","p"].includes(c[0]));
  return follow.length?follow:h;
}
function signal(t:Table,p:number,c:string):Mark|null {
  if(t.mission===23&&!t.history.length||held(t)||t.comm==="none"||t.early&&t.history.length)return null;
  if(t.remaining===0||t.signals[p]?.[0]===c||t.extra?.[p].some(m=>m[0]===c))return null;
  if(t.phase!=="play"||t.trick.length||(t.used[p]&&t.remaining===undefined)||c[0]==="s"||!t.hands[p].includes(c))return null;
  const suit=t.hands[p].filter(x=>x[0]===c[0]);
  return suit.length===1?[c,"on"]:suit[0]===c?[c,"lo"]:suit.at(-1)===c?[c,"hi"]:null;
}
export function move(t:Table,p:number,action:string,c:string){
  if(!t.hands[p])return false;
  // Distress signal: pp. 14–15. Only the fact a player is ready is public.
  if(t.phase==="vote"){
    if(action==="cancel"){t.phase="play";t.direction=0;t.agreed.fill(false);return true}
    if(action!=="agree"||t.agreed[p])return false;
    t.agreed[p]=true;
    if(t.agreed.every(Boolean)){t.phase="exchange";t.rescue=true}
    return true;
  }
  if(t.phase==="exchange"){
    if(action!=="give"||t.outgoing[p]||c[0]==="s"||!t.hands[p].includes(c))return false;
    t.outgoing[p]=c;
    if(t.outgoing.every(Boolean)){
      // 托诺娅传出哪一列，换来的牌就明着放回哪一列
      if(t.partner)t.partner.up[t.partner.up.indexOf(t.outgoing[2])]=t.outgoing[(2-t.direction+t.n)%t.n];
      t.hands=t.hands.map((h,i)=>{
        const incoming=t.outgoing[(i-t.direction+t.n)%t.n];
        return deck.filter(x=>x===incoming||(x!==t.outgoing[i]&&h.includes(x)));
      });
      if(t.partner)t.hands[2]=t.partner.up.filter(Boolean);
      t.outgoing.fill("");t.direction=0;t.phase="play";
      if(!t.clock)t.forecasts=undefined; // 手牌变了，预测重写
      if(t.mission===12&&!available(t,t.cap).length)t.phase="lost";
    }
    return true;
  }
  if(action==="rescue"&&(!t.partner||t.swap)&&t.phase==="play"&&!t.clock&&!t.history.length&&!t.trick.length&&!t.used.some(Boolean)&&!t.agreed.some(Boolean)){
    if(c!=="left"&&c!=="right")return false;
    t.direction=c==="left"?1:-1;t.agreed[p]=true;if(t.partner)t.agreed[2]=true;t.phase="vote";return true;
  }
  if(t.phase==="claim")return claim(t,p,action);
  if(t.phase==="share")return share(t,p,action,c);
  if(action==="forecast"&&t.phase==="play"&&!t.history.length&&!t.trick.length&&!t.clock){
    const [id,k]=c.split(":").map(Number);
    if(!t.objectives.some(([o,x])=>o===p&&x===id&&(x===90||x===91))||!Number.isInteger(k)||k<0||k>Math.floor(40/t.n)||!forecastsDue(t).some(([,x])=>x===id))return false;
    t.forecasts={...t.forecasts,[id]:k};return true;
  }
  if(action==="clock"){
    if(p!==t.cap||t.phase!=="play"||!t.seconds||t.clock||forecastsDue(t).length)return false;
    t.clock=true;return true;
  }
  if(t.phase==="draft"&&p===t.turn){
    if(action==="pass"&&passable(t,p)){t.passes++;t.turn=(p+1)%t.n;settle(t);return true}
    if(action!=="accept")return false;
    const index=t.pool.length===1&&!c?0:t.pool.findIndex(id=>String(id)===c);
    if(index<0||!allowed(t,p,t.pool[index]))return false;
    t.objectives.push([p,t.pool.splice(index,1)[0]]);
    if(t.pool.length){t.turn=(p+1)%t.n;settle(t);return true}
    begin(t);return true;
  }
  if(action==="signal"){
    const mark=signal(t,p,c);
    if(!mark)return false;
    if(t.remaining!==undefined)t.remaining--;
    if(t.signals[p])t.extra![p].push(mark);
    else t.signals[p]=mark;
    t.used[p]=true;return true;
  }
  if(action!=="play"||!available(t,p).includes(c))return false;
  if(t.partner&&p===2)t.partner.up[t.partner.up.indexOf(c)]="";
  t.hands[p].splice(t.hands[p].indexOf(c),1);
  if(t.signals[p]?.[0]===c)t.signals[p]=t.extra?.[p].shift()??null;
  else if(t.extra)t.extra[p]=t.extra[p].filter(m=>m[0]!==c);
  t.trick.push([p,c]);
  if(t.trick.length===t.n){t.phase="take";t.turn=largest(t.trick)[0]}
  else t.turn=(p+1)%t.n;
  return true;
}
/** 船长不能自己领取比较船长的任务（manual p18）；特殊关可由别的志愿者领取。 */
function claimEligible(t: Table, p: number) {
  if (p !== t.cap) return true;
  return t.need === 2 ? t.pool.some(id => allowed(t, p, id)) : t.pool.every(id => allowed(t, p, id));
}
/** 只统计还可以接受任务的席位，最后一个合法人选必须接受，避免问到不能领取的船长。 */
function mustAccept(t: Table) {
  const remaining = Array.from({ length: t.n - t.asked! }, (_, i) => (t.cap + 1 + t.asked! + i) % t.n)
    .filter(p => claimEligible(t, p));
  return remaining.length <= t.need! - t.owners!.length;
}
/** 10、13 关船长全拿或转交；14–16、26 关从船长左手挨个问，问完一圈必须有人接 */
function claim(t:Table,p:number,action:string){
  const give=(q:number)=>{
    if(t.pool.some(id=>!allowed(t,q,id)))return false;
    t.objectives=t.pool.map(id=>[q,id]);t.pool=[];begin(t);return true;
  };
  if(t.alloc==="captain"){
    if(p===t.cap){
      if(action==="yes")return give(p);
      if(action==="offer"&&!t.offered){t.offered=true;return true}
      return false;
    }
    if(action!=="yes"||!t.offered)return false;
    if(!give(p))return false;
    t.early=true;return true; // 转交后，通信只能在第一墩之前
  }
  if(p!==t.turn||!claimEligible(t,p))return false;
  if(action!=="yes"&&!(action==="no"&&!mustAccept(t)))return false;
  t.asked!++;if(action==="yes")t.owners!.push(p);
  if(t.owners!.length<t.need!){
    while(t.asked!<t.n){
      t.turn=(t.cap+1+t.asked!)%t.n;
      if(claimEligible(t,t.turn))return true;
      t.asked!++;
    }
    throw Error("no eligible volunteer");
  }
  if(t.need===1)return give(t.owners![0]);
  t.phase="share";t.ready=t.hands.map(()=>false);return true;
}
/** 商量着分：谁都可以拿、放回，全部分完后各自确认 */
function share(t:Table,p:number,action:string,c:string){
  if(action!=="ready"&&t.owners&&!t.owners.includes(p))return false;
  const reset=()=>{t.ready=t.hands.map(()=>false);return true};
  if(action==="take"){
    const i=t.pool.findIndex(id=>String(id)===c);
    if(i<0||(t.alloc==="one"?t.pool:[t.pool[i]]).some(id=>!allowed(t,p,id)))return false;
    for(const id of t.alloc==="one"?t.pool.splice(0):t.pool.splice(i,1))t.objectives.push([p,id]);
    return reset();
  }
  if(action==="back"){
    const own=t.objectives.filter(([q,id])=>q===p&&(t.alloc==="one"||String(id)===c));
    if(!own.length||!own.some(([,id])=>String(id)===c))return false;
    t.objectives=t.objectives.filter(x=>!own.includes(x));t.pool.push(...own.map(x=>x[1]));return reset();
  }
  if(action!=="ready"||t.pool.length||t.ready![p]||!voters(t).includes(p))return false;
  if(t.owners?.some(q=>!t.objectives.some(([o])=>o===q)))return false;
  t.ready![p]=true;
  if(voters(t).every(q=>t.ready![q]))begin(t);
  return true;
}
/** 要点头的真人座位；只有托诺娅和船长参与时由船长点头 */
const voters=(t:Table)=>humans(t).filter(q=>!t.owners||t.owners.includes(q)||q===t.cap&&t.owners.includes(2)&&!!t.partner);
const state=(t:Table,[p,id]:[number,number])=>judge(id,p,{n:t.n,cap:t.cap,tricks:t.tricks??[],forecast:t.forecasts?.[id]});
const results=(t:Table)=>t.objectives.map(o=>state(t,o)[0]);
/** 限时关卡到点 */
export function expire(t:Table){if(["play","take"].includes(t.phase)){t.phase="lost";t.timeout=true}}
export function collect(t:Table){
  if(t.phase!=="take")throw Error("no trick");
  const [winner,card]=largest(t.trick);
  t.history.push({winner,winningRank:Number(card[1]),hasSubmarine:card[0]==="s",
    colorTotal:t.trick.reduce((a,[,c])=>a+(c[0]==="s"?0:Number(c[1])),0)});
  if(t.counts)t.counts[winner]+=t.trick.filter(([,c])=>c[0]!=="s"&&c[1]===(t.mission===8?"9":"1")).length;
  if(t.mission===27)t.lastCard=t.trick.at(-1)![1];
  if(t.partner){
    const {up,down}=t.partner;
    for(let i=0;i<7;i++)if(!up[i]&&down[i]){up[i]=down[i];down[i]=""}
    t.hands[2]=up.filter(Boolean);
  }
  (t.tricks??=[]).push(t.trick);
  t.trick=[];
  const left=Math.floor(40/t.n)-t.history.length;
  // Logbook pp. 8, 10. A lead is required only when another trick remains.
  if(BARE.includes(t.mission??0)){
    t.phase=left?"play":"won";
    if(t.counts&&Math.max(...t.counts)-Math.min(...t.counts)>=2)t.phase="lost";
    if(t.mission===23){
      const totals=t.hands.map((_,i)=>t.history.filter(h=>h.winner===i).length);
      const first=t.history[0].winner;
      if(totals.some((v,i)=>i!==first&&v>=totals[first]))t.phase="lost";
    }
    if(t.mission===27&&(left?!t.hands.some(h=>h.includes("y5"))&&!t.partner?.down.includes("y5"):t.lastCard!=="y5"))t.phase="lost";
    if(t.mission===12&&left&&!available(t,winner).length)t.phase="lost";
    return;
  }
  const status=results(t);
  t.phase=status.every(v=>v===1)?"won":!left||status.includes(-1)?"lost":"play";
}
// Whitelist public state. Neither the shuffled deck nor any other hand is included.
export function view(t:Table,p:number){
  const partner=t.partner?{up:t.partner.up.slice(),covered:t.partner.down.map(Boolean),
    controls:p===t.cap&&(t.phase==="exchange"?!t.outgoing[2]:t.phase==="share"?!t.owners||t.owners.includes(2):t.phase==="claim"&&t.alloc==="captain"?!!t.offered:t.turn===2||t.phase==="play"&&held(t)&&forecastsDue(t).some(([q])=>q===2)),legal:p!==t.cap?[]:t.phase==="exchange"?t.outgoing[2]?[]:t.hands[2].filter(c=>c[0]!=="s"):available(t,2),gift:p===t.cap?t.outgoing[2]:""}:undefined;
  const currents=comm(t)==="cur",over=t.phase==="won"||t.phase==="lost";
  const mine=(q:number)=>q===p||q===2&&!!t.partner&&p===t.cap;
  return {partner,alloc:t.alloc,comm:comm(t),need:t.need,seconds:t.seconds,clock:!!t.clock,timeout:!!t.timeout,owners:t.owners,offered:!!t.offered,early:!!t.early,
    ready:t.ready?.slice(),mayReady:t.phase==="share"&&!t.pool.length&&voters(t).includes(p)&&!t.ready![p]&&!t.owners?.some(q=>!t.objectives.some(([o])=>o===q)),
    forced:t.phase==="claim"&&t.alloc==="ask"&&mustAccept(t),
    held:t.phase==="play"&&held(t),due:t.phase==="play"&&!t.history.length&&!t.trick.length?forecastsDue(t):[],
    forecasts:Object.fromEntries(Object.entries(t.forecasts??{}).map(([id,k])=>[id,id==="91"&&!over&&!mine(t.objectives.find(o=>o[1]===91)?.[0]??-1)?null:k])),
    levels:t.alloc?[...t.pool,...t.objectives.map(o=>o[1])].map(id=>[id,difficulty(id,t.n)]):[],banned:[0,1,2,3,4].slice(0,t.n).map(q=>t.pool.filter(id=>!allowed(t,q,id))),
    notes:t.objectives.map(o=>o[1]===91&&!over&&!mine(o[0])?(t.forecasts?.[91]===undefined?"还没写预测":"预测已经写好"):state(t,o)[1]),
    terrain:t.terrain,remaining:t.remaining,extra:t.extra,lastCard:t.lastCard,counts:t.counts?.slice(),mission:t.mission,n:t.n,seat:p,cap:t.cap,turn:t.turn,phase:t.phase,canPass:t.phase==="draft"&&passable(t,t.turn),
    pool:t.pool.slice(),rescue:t.rescue,attempt:t.attempt,direction:t.direction,
    canRescue:(!t.partner||!!t.swap)&&!t.clock&&t.phase==="play"&&!t.history.length&&!t.trick.length&&!t.used.some(Boolean)&&!t.agreed.some(Boolean),
    agreed:t.agreed.slice(),given:t.outgoing.map(Boolean),ownGift:t.outgoing[p],
    hand:t.hands[p].slice(),legal:available(t,p).slice(),
    marks:t.hands[p].flatMap(c=>{const m=signal(t,p,c);return m?[m]:[]}),
    tasks:t.objectives,status:results(t),trick:t.trick,top:t.trick.length?largest(t.trick):null,
    history:t.history.map(h=>({winner:h.winner})),lastTrick:t.tricks?.at(-1)?.map(x=>[...x]),done:t.history.map(h=>h.winner),signals:currents?t.signals.map(m=>m?[m[0],"?"]:null):t.signals};
}
