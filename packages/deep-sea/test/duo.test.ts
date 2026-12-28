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
