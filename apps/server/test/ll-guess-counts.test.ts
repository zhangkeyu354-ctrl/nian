import {afterEach,expect,it} from "vitest";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {LoveLetterRoom} from "../src/ll-rooms.ts";
import {loveLetterParty} from "../src/party-adapters/ll.ts";
import {editionIds} from "../../../packages/love-letter/src/modes.ts";
import type {LLRoomData} from "../../../packages/love-letter/src/protocol.ts";

const dirs:string[]=[];
afterEach(()=>{for(const d of dirs.splice(0))rmSync(d,{recursive:true,force:true});});
function storage(){const d=mkdtempSync(join(tmpdir(),"ll-guess-counts-"));dirs.push(d);return d;}
function room(dir:string,code="ABCD",party=false):LoveLetterRoom{
 return new LoveLetterRoom({schema:1,code,party,version:0,match:0,edition:"modern",updatedAt:Date.now(),players:[],state:null,hostId:null},dir);
}
it.each(editionIds)("%s: old/default on, only host changes it in lobby, all viewers and reload retain it",edition=>{
 const dir=storage(),r=room(dir);
 const h=r.claim("房主"),g=r.claim("客人"),host=r.me(h.token)!,guest=r.me(g.token)!;
 const act=(p:typeof host,action:unknown)=>r.action(p,r.file.version,action);
 expect(r.snap(h.token).showGuessCounts).toBe(true);
 expect(()=>act(guest,{type:"GUESS_COUNTS",enabled:false})).toThrow(/仅房主/);
 expect(()=>act(host,{type:"GUESS_COUNTS",enabled:"false"})).toThrow();
 act(host,{type:"GUESS_COUNTS",enabled:false});
 act(host,{type:"EDITION",edition});
 expect(r.snap(g.token).showGuessCounts).toBe(false);
 expect(r.snap().showGuessCounts).toBe(false);
 const stored=JSON.parse(readFileSync(join(dir,"ABCD.json"),"utf8")) as LLRoomData;
 expect(new LoveLetterRoom(stored,dir).snap(h.token).showGuessCounts).toBe(false);
 act(host,{type:"GUESS_COUNTS",enabled:true});expect(r.snap(g.token).showGuessCounts).toBe(true);
 act(host,{type:"GUESS_COUNTS",enabled:false});
 r.playerConnected(host.id);r.playerConnected(guest.id);
 if(edition==="big")r.addBots(3);
 act(host,{type:"START"});
 expect(r.snap(h.token).showGuessCounts).toBe(false);
 expect(r.snap(g.token).showGuessCounts).toBe(false);
 expect(()=>act(host,{type:"GUESS_COUNTS",enabled:true})).toThrow(/候场/);
 expect(r.snap(g.token).showGuessCounts).toBe(false);
});
it("party next game inherits explicit false; ordinary old room remains default on",()=>{
 const dir=storage(),rooms=new Map<string,LoveLetterRoom>();let n=0;
 const adapter=loveLetterParty(rooms,edition=>{
  const r=room(dir,"ABC"+(++n+2),true);r.file.edition=edition;rooms.set(r.code,r);return r;
 },()=>{},()=>{},()=>{});
 const members=[{name:"甲"},{name:"乙"}];
 const a=adapter.start(members,{addBots:0});
 const current=rooms.get(a.code)!,host=current.me(a.seats[0].token)!;
 current.action(host,current.file.version,{type:"GUESS_COUNTS",enabled:false});
 const settings=adapter.replaySettings!(a.code);
 expect(settings).toEqual({edition:"modern",showGuessCounts:false});
 const b=adapter.start(members,{addBots:0,settings});
 expect(rooms.get(b.code)!.snap(b.seats[1].token).showGuessCounts).toBe(false);
 expect(()=>adapter.start(members,{addBots:0,settings:{showGuessCounts:"off"}})).toThrow();
});
