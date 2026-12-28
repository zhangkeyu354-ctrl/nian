import {it,expect} from "vitest";
import {deal,deck,duo,move,redeal,view,collect} from "../table.ts";
it("manual pp.21–22: only expose the upper row and reveal after capture",()=>{
 for(let i=0;i<26;i++){
  const t=duo(deck,i);
  expect(t.cap).toBe(i%2);
  expect(t.hands.map(h=>h.length)).toEqual([13,13,7]);
  const secret=t.partner!.down.slice();
  for(const seat of [0,1])for(const c of secret)expect(JSON.stringify(view(t,seat))).not.toContain('"'+c+'"');
  expect(move(t,t.cap,"accept","85")).toBe(true);
  while(t.turn!==2)expect(move(t,t.turn,"play",view(t,t.turn).legal[0])).toBe(true);
  expect(view(t,1-t.cap).partner?.controls).toBe(false);
  const c=view(t,t.cap).partner!.legal[0],slot=t.partner!.up.indexOf(c);
  expect(move(t,2,"play",secret[slot])).toBe(false);
  expect(move(t,2,"play",c)).toBe(true);
  expect(t.partner!.up[slot]).toBe("");
  if(t.phase==="play")move(t,t.turn,"play",view(t,t.turn).legal[0]);
  collect(t);
  expect(t.partner!.up[slot]).toBe(secret[slot]);
 }
});
it("双人求救换牌：默认不能用；打开后船长替托诺娅从明牌挑一张，换来的明着放回原列",()=>{
 const off=duo(deck,3);move(off,off.cap,"accept","85");
 expect(view(off,0).canRescue).toBe(false);expect(move(off,0,"rescue","left")).toBe(false);
 for(let i=0;i<26;i++)for(const side of ["left","right"]){
  const t=duo(deck.slice().reverse(),i);t.swap=true;move(t,t.cap,"accept","85");
  const cap=t.cap,mate=1-cap,up=t.partner!.up.slice(),down=t.partner!.down.slice(),before=t.hands.map(h=>h.slice());
  expect(view(t,mate).canRescue).toBe(true);
  expect(move(t,mate,"rescue",side)).toBe(true);expect(t.phase).toBe("vote"); // 托诺娅不用投票
  expect(move(t,cap,"agree","")).toBe(true);expect(t.phase).toBe("exchange");
  expect(view(t,mate).partner!.controls).toBe(false);expect(view(t,cap).partner!.controls).toBe(true);
  const sub=t.partner!.up.find(c=>c[0]==="s");if(sub)expect(move(t,2,"give",sub)).toBe(false);
  for(const c of down)expect(move(t,2,"give",c)).toBe(false);
  const own=[0,1].map(p=>t.hands[p].find(c=>c[0]!=="s")!),c=view(t,cap).partner!.legal.at(-1)!,slot=up.indexOf(c);
  expect(move(t,2,"give",c)).toBe(true);expect(move(t,2,"give",view(t,cap).partner!.up.find(x=>x!==c&&x[0]!=="s")!)).toBe(false);
  expect(view(t,mate).partner!.gift).toBe("");expect(view(t,cap).partner!.controls).toBe(false);
  for(const p of [0,1])expect(move(t,p,"give",own[p])).toBe(true);
  expect(t.phase).toBe("play");expect(t.rescue).toBe(true);
  const gave=[...own,c],d=side==="left"?1:2;
  for(const p of [0,1])expect(t.hands[p].slice().sort()).toEqual([...before[p].filter(x=>x!==gave[p]),gave[(p+3-d)%3]].sort());
  expect(t.partner!.up).toEqual(up.map((x,k)=>k===slot?gave[(2+3-d)%3]:x));expect(t.partner!.down).toEqual(down);expect(t.hands[2]).toEqual(t.partner!.up);
  expect(new Set([...t.hands[0],...t.hands[1],...t.partner!.up,...down]).size).toBe(40);
 }
});
it("托诺娅拿到预测任务，由船长替她写，写完就能出牌",()=>{
  for(const id of [90,91]){
    const t=duo(deck,0);
    t.phase="play";t.pool=[];t.objectives=[[2,id]];t.turn=t.cap;
    expect(view(t,t.cap).legal).toEqual([]);
    expect(view(t,t.cap).partner!.controls).toBe(true);
    expect(view(t,1-t.cap).partner!.controls).toBe(false);
    expect(move(t,2,"forecast",id+":3")).toBe(true);
    expect(view(t,t.cap).partner!.controls).toBe(false);
    expect(view(t,t.cap).legal.length).toBeGreaterThan(0);
  }
});
it("第 21 关只数四种颜色的 1，潜艇 1 不算",()=>{
  const t=deal(4,deck,false,21,1);
  t.phase="take";t.trick=[[0,"p1"],[1,"p2"],[2,"p3"],[3,"s1"]];t.turn=3;
  collect(t);
  expect(t.counts).toEqual([0,0,0,1]);
  expect(t.phase).toBe("play");
});
it("第 12 关船长满手粉牌和潜艇：开局重新发，换牌以后判失败",()=>{
  const bad=["s1","s2","s3","s4","p1","p2","p3","p4","p5","p6"],rest=deck.filter(c=>!bad.includes(c));
  const cards=Array.from({length:40},(_,i)=>i%4?rest[i-1-Math.floor(i/4)]:bad[i/4]);
  const t=deal(4,cards,false,12);
  expect(t.hands[t.cap].slice().sort()).toEqual(bad.slice().sort());
  expect(redeal(t,[])).toBe(true);
  expect(redeal(deal(4,deck,false,12),[])).toBe(false);
  // 船长只剩一张能首出的，换牌时给了出去，换来的是粉牌
  const q=deal(4,cards,false,12),c=q.cap;
  q.hands[c]=q.hands[c].map(x=>x==="p6"?"b9":x);
  q.hands[(c+1)%4]=[...q.hands[(c+1)%4].filter(x=>x!=="b9"),"p6"];q.hands=q.hands.map((h,i)=>i===c||i===(c+1)%4?h:h.filter(x=>x!=="b9"));
  move(q,c,"rescue","right");for(let p=0;p<4;p++)move(q,p,"agree","");
  expect(q.phase).toBe("exchange");
  move(q,c,"give","b9");
  for(let p=0;p<4;p++)if(p!==c)move(q,p,"give",p===(c+1)%4?"p6":q.hands[p].find(x=>x[0]!=="s"&&x[0]!=="p")!);
  expect(q.phase).toBe("lost");
});
