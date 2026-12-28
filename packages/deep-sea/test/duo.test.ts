import {it,expect} from "vitest";
import {deck,duo,move,view,collect} from "../table.ts";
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
