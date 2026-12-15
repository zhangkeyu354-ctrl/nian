import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CzRoomStore } from "../src/cz-rooms.ts";
import { czParty } from "../src/party-adapters/cz.ts";

function fixture<T>(fn:(store:CzRoomStore)=>T) {
  const dir=mkdtempSync(join(tmpdir(),"cz-party-host-"));
  try { return fn(new CzRoomStore(dir)); } finally {rmSync(dir,{force:true,recursive:true});}
}
describe("CZ-only Party compatibility",()=>{
  it("maps the current Party host without reordering IDs, and preserves 16-character Party names both initially and on late join",()=>fixture(store=>{
    const names=["一二三四五六七八九十甲乙丙", "一二三四五六七八九十甲乙丁", "玩家三", "玩家四"];
    const adapter=czParty(store);
    const entry=adapter.start(names.map(name=>({name})),{addBots:0,short:true,hostIndex:1,deckScope:"a".repeat(32)});
    const room=store.rooms.get(entry.code)!;
    expect(room.file.players.map(p=>p.name)).toEqual(names);
    expect(room.file.players.map(p=>p.playerId)).toEqual(entry.seats.map(p=>p.playerId));
    expect(room.file.hostId).toEqual(entry.seats[1].playerId);
    const late=adapter.join!(entry.code,"一二三四五六七八九十甲乙戊");
    expect(late?.playerId).toEqual(room.file.players[4].playerId);
    expect(room.file.players[4].name).toBe("一二三四五六七八九十甲乙戊");
    expect(()=>room.lobby(entry.seats[0].token,{type:"START"})).toThrow();
    room.lobby(entry.seats[1].token,{type:"START"});
    expect(room.state?.phase).toBe("CLUES");
    expect(adapter.join!(entry.code,"局中迟到")).toBe(null);
  }));
  it("broadcasts a verified waiting-room host transfer, not a stale credential or a change mid-game",()=>fixture(store=>{
    const adapter=czParty(store);
    const people=Array.from({length:5},(_,i)=>({name:"玩家"+i}));
    const entry=adapter.start(people,{addBots:0,short:true,hostIndex:0});
    const room=store.rooms.get(entry.code)!;
    const version=room.file.version;
    let updates=0;
    store.onWaitingHostChanged=()=>updates++;
    adapter.syncWaitingHost!(entry.code,{game:"cz",code:entry.code,token:entry.seats[0].token,playerId:entry.seats[1].playerId});
    expect(updates).toBe(0);
    adapter.syncWaitingHost!(entry.code,{game:"cz",code:entry.code,...entry.seats[1]});
    expect(updates).toBe(1);
    expect(room.file.version).toBe(version+1);
    expect(room.snapshot(entry.seats[0].playerId).players[1].host).toBe(true);
    expect(()=>room.lobby(entry.seats[0].token,{type:"START"})).toThrow();
    room.lobby(entry.seats[1].token,{type:"START"});
    adapter.syncWaitingHost!(entry.code,{game:"cz",code:entry.code,...entry.seats[2]});
    expect(updates).toBe(1);
    expect(room.file.hostId).toBe(entry.seats[1].playerId);
    expect(room.state?.phase).toBe("CLUES");
  }));
  it("keeps first seated player when Party host waits off-table and keeps ordinary name limit",()=>fixture(store=>{
    const adapter=czParty(store);
    const launch=adapter.start([{name:"玩家甲"},{name:"玩家乙"}],{addBots:0,short:true,hostIndex:-1});
    expect(store.rooms.get(launch.code)?.file.hostId).toBe(launch.seats[0].playerId);
    const ordinary=store.create();
    ordinary.claim("一二三四五六七八九十甲乙丙");
    expect(ordinary.file.players[0].name).toBe("一二三四五六七八九十甲乙");
  }));
});
