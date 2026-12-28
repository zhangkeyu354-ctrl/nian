// Offline end-of-mission checks ONLY. No import from the production game.
// Candidate IDs, conditions and evidence refs: docs/deep-sea/资料核验.md,
// batch 2 数据/96任务卡_候选数据.json, batch 3 裁定与来源.md.
// A candidate predicate is not confirmation of either a face or a difficulty.
import { achieved } from "./tasks.ts";
import {score, type Count,type Play} from "./table.ts";
import catalog from "./catalog.json" with {type:"json"};

export const pending = catalog.map(c=>({...c,enabled:false as const}));
export type RecordOfPlay={n:Count;cap:number;tricks:Play[][];forecast?:number};
const count=(cards:string[],s:string)=>cards.filter(c=>c.includes(s)).length;
const contains=(cards:string[],list:string)=>list.split(" ").every(c=>cards.includes(c));
export function candidate(id:number,p:number,{n,cap,tricks,forecast}:RecordOfPlay){
 if(!Number.isInteger(id)||id<1||id>96||!tricks.length)throw Error("CHECK_REQUIRED");
 const history=tricks.map(t=>{
  const [winner,card]=t.reduce((a,b)=>score(a[1],t[0][1])>score(b[1],t[0][1])?a:b);
  const cards=t.map(x=>x[1]);
  return {winner,winningRank:+card[1],cards,hasSubmarine:card[0]==="s",
    colorTotal:cards.reduce((v,c)=>v+(c[0]==="s"?0:+c[1]),0)};
 });
 const wins=history.filter(h=>h.winner===p),k=wins.length;
 const all=wins.flatMap(h=>h.cards),colored=all.filter(c=>c[0]!=="s");
 const totals=Array.from({length:n},(_,i)=>history.filter(h=>h.winner===i).length);
 const others=totals.filter((_,i)=>i!==p);
 if(id<=3)return [k>Math.max(...others),k>history.length-k,k<Math.min(...others)][id-1];
 if(id<=6)return p!==cap&&[k>totals[cap],k<totals[cap],k===totals[cap]][id-4];
 if(id<=8)return wins.some(h=>!h.hasSubmarine&&h.cards.every(c=>id===7?+c[1]<7:+c[1]>5));
 if(id<=15){
  const rank=[6,5,3,7,4,6,2][id-9];
  return wins.some(h=>!h.hasSubmarine&&h.winningRank===rank&&
   (id===12?count(h.cards,"5")>0:id===13?count(h.cards,"8")>0:id===14?count(h.cards,"6")>=2:true));
 }
 if(id<=19)return all.includes(["p3","y1","b4","g6"][id-16]);
 if(id<=26){
  const num=count(colored,"3597969"[id-20]),goal=[4,3,3,2,4,3,2][id-20];
  return id>=25?num===goal:num>=goal;
 }
 if(id<=35)return contains(all,["b1 b2 b3","b6 y7","p5 y6","g5 b8","b5 p8","p9 y8","p1 g7","y9 b7","g3 y4 y5"][id-27]);
 const last=history.at(-1)!,first=history[0].winner===p,final=last.winner===p;
 const num=(s:string)=>count(all,s);
 if(id===36)return final&&last.cards.includes("g2");
 if(id<=45)return [num("p")===1&&num("g")===1,num("y")>=7,num("p")>=5,num("g")===2,num("b")===2,num("p")===1,!num("p"),[..."pygb"].every(s=>num(s)>0),[..."pygb"].some(s=>num(s)===9)][id-37];
 if(id<=47)return wins.some(h=>!h.hasSubmarine&&h.cards.every(c=>+c[1]%2===id-46));
 if(id<=50)return achieved(id,p,n,history);
 if(id<=57)return [num("s")===1,num("s")===1&&all.includes("s1"),num("s")===1&&all.includes("s2"),all.includes("s3"),num("s")===2,num("s")===3,!num("s")][id-51];
 if(id<=59)return wins.some(h=>h.hasSubmarine&&h.cards.includes(id===58?"p7":"g9"));
 if(id<=61)return !tricks.some(t=>t[0][0]===p&&(id===60?"pyb":"pg").includes(t[0][1][0]));
 if(id<=65)return ![...["g","y","pb","yg"][id-62]].some(s=>num(s));
 if(id<=70)return !colored.some(c=>["89","9","5","1","123"][id-66].includes(c[1]));
 if(id<=73)return history.slice(0,[4,3,5][id-71]).every(h=>h.winner!==p);
 if(id===74)return !k;
 if(id===75)return !history.some((h,i)=>h.winner===p&&history[i+1]?.winner===p);
 if(id===76)return final;
 if(id<=79)return history.slice(0,80-id).filter(h=>h.winner===p).length===80-id;
 if(id===80)return first&&final;
 if(id===81||id===82)return k===1&&(id===81?final:first);
 if(id===83||id===84||id===87)return k===(id===87?4:id-82);
 if(id<=89)return achieved(id,p,n,history);
 if(id<=91){
  if(forecast===undefined)throw Error("CHECK_REQUIRED: missing forecast");
  return k===forecast;
 }
 const equal=(a:string[],s:string,t:string)=>count(a,s)>0&&count(a,s)===count(a,t);
 if(id===92)return equal(all,"p","y");
 if(id<=94)return wins.some(h=>id===93?equal(h.cards,"g","y"):equal(h.cards,"p","b"));
 return id===95?num("y")>num("b"):num("p")>num("g");
}

