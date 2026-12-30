import { apply, setup, waiting, viewFor, score, sum, type State } from "/home/user/zhangkeyu354-ctrl/nian/packages/catan/src/engine.ts";
import { think, answer } from "/home/user/zhangkeyu354-ctrl/nian/packages/catan/src/bot.ts";
import { spanOf } from "/home/user/zhangkeyu354-ctrl/nian/packages/catan/src/protocol.ts";
const dice=(x:number)=>{let h=x*2654435761>>>0||1;return (n:number)=>{h^=h<<13;h>>>=0;h^=h>>>17;h^=h<<5;h>>>=0;return h%n}};
const ids=process.argv[2].split(","), ns=process.argv[3].split(",").map(Number), G=+process.argv[4];
for(const map of ids) for(const n of ns){ const st:any={rounds:[],kinds:{}}; let bad=0;
 for(let g=0;g<G;g++){ const r=dice(g*77+n+5); const v={robin:g%3===1,harbor:g%4===1,cards:g%2===1}; let s:State; let last:any; try{ s=setup(n,{map:map as any,random:true,goal:10,...v},r); let k=0;
  while(s.win===null){ if(++k>9000) throw Error("太长 round "+s.round+" "+s.players.map((_,i)=>score(s,i))); if(s.offer) for(let p=0;p<n;p++) if(p!==s.offer.by&&s.offer.ans[p]===null){apply(s,p,answer(s,p)!,r);if(!s.offer)break;}
   const w=waiting(s); if(!w.length) throw Error("没人动 "+s.phase); const seq=s.seq; const m=think(s,w[0],r); last=[s.phase,w[0],m]; if(!m) throw Error("没想法"); apply(s,w[0],m,r); for(const q of s.news) if(q.id>seq){st.kinds[q.k]=(st.kinds[q.k]??0)+1; if(!(spanOf(q)>=0)) throw Error("span "+q.k)}
   if(k%50===0) for(let p=0;p<n;p++) JSON.stringify(viewFor(s,p)); for(let i=0;i<5;i++){const c=s.bank[i]+sum(s.players.map(q=>q.res[i])); if(c!==(n>4?24:19)) throw Error("资源 "+i+" "+c)} if(s.players.some(q=>q.res.some(x=>x<0))||s.tb?.gold.some(x=>x<0)) throw Error("负数"); }
  st.rounds.push(s.round);}catch(e:any){ bad++; if(bad<4) console.log(map,n,"局",g,e.message,JSON.stringify(last), (e.stack||"").split("\n")[2]?.slice(0,140)); } }
 console.log(map,n,"人 坏",bad,"/",G,"轮数",st.rounds.sort((a:number,b:number)=>a-b)[st.rounds.length>>1],JSON.stringify(st.kinds)); }
