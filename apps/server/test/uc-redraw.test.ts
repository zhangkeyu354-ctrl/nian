import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, expect, it } from "vitest";
import { wordPool } from "../../../packages/undercover/src/words.ts";
import { UcRooms } from "../src/uc-rooms.ts";
const cleanup:string[]=[];
afterEach(()=>{ for(const path of cleanup.splice(0))rmSync(path,{recursive:true,force:true}); });
function setup(white=false,theme:"netOops"|"food"="netOops",beforeStart?: (used:string[])=>void){
  const dir=mkdtempSync(join(tmpdir(),"uc-redraw-"));cleanup.push(dir);
  let now=0;
  const store=new UcRooms(dir,()=>now);
  const count=white?5:4;
  const party=white?store.createParty(Array.from({length:count},(_,i)=>"座"+i),0):null;
  const r=party?store.get(party.code)!:store.create();
  if(!party)for(let i=0;i<count;i++)r.claim("座"+i);
  const ids=r.file.players.map(p=>p.id); const host=ids[0]!;
  ids.forEach(id=>r.connections.set(id,1));
  if(party)store.setPartyHost(r.code,host);
  r.command(host,{type:"SETTINGS",settings:{white,theme}},white);
  beforeStart?.(r.file.used);
  r.command(host,{type:"START"},white);
  const stamp=()=>{const {match,round,step}=r.snapshot();return {match,round,step};};
  const ready=(id:string)=>r.command(id,{type:"READY",...stamp()},white);
  return {dir,store,r,host,ids,stamp,ready,white,advanceTime:(t:number)=>{now=t;}};
}
it("replaces after first view, keeps role and party host, invalidates old READY and can reconnect",()=>{
  const {dir,store,r,host,ids,stamp,ready}=setup(true);
  const switched=ids[1]!;
  const seats=r.file.players.slice();
  const old=r.file.state!;
  const roles={...old.roles};
  const oldId=old.pair!.id;
  ready(host);ready(ids[2]!);
  const request={type:"REDRAW_WORD" as const,...stamp()};
  store.setPartyHost(r.code,switched);
  expect(r.snapshot(r.file.players[0],true).canRedraw).toBe(false);
  expect(r.snapshot(r.file.players[1],true).canRedraw).toBe(true);
  expect(()=>r.command(host,request,true)).toThrow(/房主/);
  r.command(switched,request,true);
  const version=r.file.version;
  expect(r.file.state!.roles).toEqual(roles);
  expect(r.file.players).toEqual(seats);
  expect(r.file.state!.ready).toEqual([]);
  const nextId=r.file.state!.pair!.id;
  expect(nextId).not.toBe(oldId);
  expect(r.file.used).toEqual([oldId,nextId]);
  expect(()=>r.command(host,{type:"READY",match:request.match,round:request.round,step:request.step},true)).toThrow(/环节已推进/);
  r.command(switched,request,true);
  expect(r.file.version).toBe(version);
  expect(()=>r.command(switched,{type:"REDRAW_WORD",...stamp()},true)).toThrow(/换过词/);
  expect(r.snapshot(undefined,true).mine).toBeNull();
  const reopened=new UcRooms(dir,()=>0).get(r.code)!;
  for(const p of seats){
    const snapshot=reopened.snapshot(reopened.me(p.token),true);
    expect(snapshot.mine).toEqual(r.snapshot(p,true).mine);
    expect(snapshot.ready).toEqual([]);
    expect(snapshot.outcome).toBeNull();
    expect(JSON.stringify(snapshot)).not.toContain(nextId);
  }
});
it("a last READY processed ahead of redraw closes the window",()=>{
  const {r,host,ids,stamp,ready}=setup();
  const request={type:"REDRAW_WORD" as const,...stamp()};
  const pair=r.file.state!.pair;
  ids.forEach(ready);
  expect(r.phase).toBe("clue");
  expect(()=>r.command(host,request,false)).toThrow(/看词阶段/);
  expect(r.file.state!.pair).toEqual(pair);
});
it("no unused alternative preserves existing pair, ready, history and allowance",()=>{
  const {r,host,stamp,ready}=setup();
  r.file.used.push(...wordPool("netOops").filter(p=>p.id!==r.file.state!.pair!.id).map(p=>p.id));
  ready(host);
  const previous=structuredClone(r.file);
  expect(()=>r.command(host,{type:"REDRAW_WORD",...stamp()},false)).toThrow(/原牌不变/);
  expect(r.file).toEqual(previous);
  expect(r.snapshot(r.file.players[0]).canRedraw).toBe(true);
});

it("room start permits the same flagged pair in classic and excludes it in whiteboard start and redraw",()=>{
  const flagged=wordPool("food").find(p=>p.id==="UC008")!;
  const seed=(used:string[])=>used.push(...wordPool("food").filter(p=>p.id!==flagged.id).map(p=>p.id));
  const classic=setup(false,"food",seed);
  expect(classic.r.file.state!.pair).toEqual(flagged);
  const white=setup(true,"food",seed);
  expect(white.r.file.state!.pair!.whiteboardEligible).toBe(true);
  white.r.file.used=[...new Set([...white.r.file.used,...wordPool("food",true).map(p=>p.id)])];
  const before=structuredClone(white.r.file);
  expect(()=>white.r.command(white.host,{type:"REDRAW_WORD",...white.stamp()},true)).toThrow(/原牌不变/);
  expect(white.r.file).toEqual(before);
});
