import { achieved, type Trick } from "./tasks.ts";
export type Count = 3 | 4 | 5;
export type Play = [number,string];
type Mark = [string,"hi"|"lo"|"on"];
export type Table = {
  partner?:{up:string[];down:string[]};
  mission?:8|12|21|23|27|32; counts?:number[];
  terrain?:number; remaining?:number; extra?:Mark[][]; lastCard?:string;
  hands: string[][]; n: Count; cap: number; turn: number;
  phase: "draft"|"vote"|"exchange"|"play"|"take"|"won"|"lost";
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
// English manual pp. 7, 9–12. Fixed task exercise, no draw from unverified difficulty data.
export function deal(n:Count, cards:string[], practice=false,mission?:Table["mission"],draw?:number):Table {
  if(cards.length!==40||new Set(cards).size!==40||cards.some(c=>!deck.includes(c))) throw Error("invalid deck");
  const terrain=mission===21||mission===23||mission===27?draw:undefined;
  if([21,23,27].includes(mission??0)&&(!terrain||terrain>9||terrain<1))throw Error("terrain draw required");
  const shared=terrain&&terrain>=7;
  const hands=Array.from({length:n},(_,i)=>deck.filter(c=>cards.indexOf(c)%n===i));
  const cap=hands.findIndex(h=>h.includes("s4"));
  return {hands,n,cap,turn:cap,phase:mission&&mission!==32?"play":"draft",passes:0,
    mission,terrain,remaining:shared?n-2:undefined,extra:shared?hands.map(()=>[]):undefined,
    counts:mission===8||mission===21?hands.map(()=>0):undefined,objectives:[],pool:mission&&mission!==32?[]:mission===32?[74,88,85,80]:practice?[85,49,50,48,86].slice(0,n):[85],
    direction:0,agreed:hands.map(()=>false),outgoing:hands.map(()=>""),rescue:false,attempt:1,
    trick:[],history:[],signals:hands.map(()=>null),used:hands.map(()=>false)};
}
// B · manual_EN.pdf pp.21–22. The server independently chooses the insertion
// point of submarine 4 among the two humans' 26 cards.
export function duo(cards:string[],insert:number,practice=false,mission?:Table["mission"],draw?:number){
  const t=deal(3,cards,practice,mission,draw);
  const pool=cards.filter(c=>c!=="s4");
  const down=pool.splice(0,7),up=pool.splice(0,7);
  pool.splice(insert,0,"s4");
  t.hands=[0,1].map(i=>deck.filter(c=>pool.indexOf(c)%2===i));
  t.hands.push(up.slice());
  t.partner={up,down};
  t.cap=t.turn=t.hands.findIndex(h=>h.includes("s4"));
  return t;
}
function available(t:Table,p:number){
  if(t.phase!=="play"||p!==t.turn)return [];
  const h=t.hands[p], follow=h.filter(c=>c[0]===t.trick[0]?.[1][0]);
  if(t.mission===12&&!t.trick.length)return h.filter(c=>!["s","p"].includes(c[0]));
  return follow.length?follow:h;
}
function signal(t:Table,p:number,c:string):Mark|null {
  if(t.mission===23&&!t.history.length)return null;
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
      t.hands=t.hands.map((h,i)=>{
        const incoming=t.outgoing[(i-t.direction+t.n)%t.n];
        return deck.filter(x=>x===incoming||(x!==t.outgoing[i]&&h.includes(x)));
      });
      t.outgoing.fill("");t.direction=0;t.phase="play";
    }
    return true;
  }
  if(action==="rescue"&&!t.partner&&t.phase==="play"&&!t.history.length&&!t.trick.length&&!t.used.some(Boolean)&&!t.agreed.some(Boolean)){
    if(c!=="left"&&c!=="right")return false;
    t.direction=c==="left"?1:-1;t.agreed[p]=true;t.phase="vote";return true;
  }
  if(t.phase==="draft"&&p===t.turn){
    if(action==="pass"&&t.passes+t.pool.length+t.objectives.length<t.n){t.passes++;t.turn=(p+1)%t.n;return true}
    if(action!=="accept")return false;
    const index=t.pool.length===1&&!c?0:t.pool.findIndex(id=>String(id)===c);
    if(index<0)return false;
    t.objectives.push([p,t.pool.splice(index,1)[0]]);
    if(t.pool.length){t.turn=(p+1)%t.n;return true}
    t.turn=t.cap;t.phase="play";return true;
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
function results(t:Table){
  return t.objectives.map(([p,id])=>(id!==88||t.history.length===Math.floor(40/t.n))&&achieved(id,p,t.n,t.history)?1:t.phase==="lost"?-1:0);
}
export function collect(t:Table){
  if(t.phase!=="take")throw Error("no trick");
  const [winner,card]=largest(t.trick);
  t.history.push({winner,winningRank:Number(card[1]),hasSubmarine:card[0]==="s",
    colorTotal:t.trick.reduce((a,[,c])=>a+(c[0]==="s"?0:Number(c[1])),0)});
  if(t.counts)t.counts[winner]+=t.trick.filter(([,c])=>c[1]===(t.mission===8?"9":"1")).length;
  if(t.mission===27)t.lastCard=t.trick.at(-1)![1];
  if(t.partner){
    const {up,down}=t.partner;
    for(let i=0;i<7;i++)if(!up[i]&&down[i]){up[i]=down[i];down[i]=""}
    t.hands[2]=up.filter(Boolean);
  }
  t.trick=[];
  const left=Math.floor(40/t.n)-t.history.length;
  // Logbook pp. 8, 10. A lead is required only when another trick remains.
  if(t.mission&&t.mission!==32){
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
  const impossible=t.objectives.some(([p,id],i)=>{
    if(status[i])return false;
    if(id===74)return t.history.some(h=>h.winner===p);
    if(id===80)return t.history[0].winner!==p;
    if(id===88){
      const wins=t.history.flatMap((h,i)=>h.winner===p?[i]:[]);
      return wins.length>3||wins.length+left<3||
        (wins.length>0&&wins.at(-1)!-wins[0]+1!==wins.length)||
        (wins.length>0&&wins.length<3&&wins.at(-1)!==t.history.length-1);
    }
    if(id!==85&&id!==86)return false;
    let streak=0;
    for(let j=t.history.length-1;j>=0&&t.history[j].winner===p;j--)streak++;
    return left+streak<(id===85?2:3);
  });
  t.phase=status.every(Boolean)?"won":!left||impossible?"lost":"play";
}
// Whitelist public state. Neither the shuffled deck nor any other hand is included.
export function view(t:Table,p:number){
  const partner=t.partner?{up:t.partner.up.slice(),covered:t.partner.down.map(Boolean),
    controls:t.turn===2&&p===t.cap,legal:p===t.cap?available(t,2):[]}:undefined;
  const currents=t.terrain&&t.terrain>=4&&t.terrain<=6;
  return {partner,terrain:t.terrain,remaining:t.remaining,extra:t.extra,lastCard:t.lastCard,counts:t.counts?.slice(),mission:t.mission,n:t.n,seat:p,cap:t.cap,turn:t.turn,phase:t.phase,canPass:t.passes+t.pool.length+t.objectives.length<t.n,
    pool:t.pool.slice(),rescue:t.rescue,attempt:t.attempt,direction:t.direction,
    canRescue:!t.partner&&t.phase==="play"&&!t.history.length&&!t.trick.length&&!t.used.some(Boolean)&&!t.agreed.some(Boolean),
    agreed:t.agreed.slice(),given:t.outgoing.map(Boolean),ownGift:t.outgoing[p],
    hand:t.hands[p].slice(),legal:available(t,p).slice(),
    marks:t.hands[p].flatMap(c=>{const m=signal(t,p,c);return m?[m]:[]}),
    tasks:t.objectives,status:results(t),trick:t.trick,top:t.trick.length?largest(t.trick):null,
    history:t.history,done:t.history.map(h=>h.winner),signals:currents?t.signals.map(m=>m?[m[0],"?"]:null):t.signals};
}
