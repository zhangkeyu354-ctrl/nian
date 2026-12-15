import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GMRoomStore } from "../src/gm-rooms.ts";
import { UNRoomStore } from "../src/un-rooms.ts";
import { splendorParty } from "../src/party-adapters/gm.ts";
import { unoParty } from "../src/party-adapters/un.ts";
import type { PartyAdapter } from "../src/party.ts";

interface WaitingRoom {
  lobby(token: string, action: {type: "START"}): void;
  snapshot(id: string | null): {players: {playerId: string;host:boolean}[]};
}
for (const game of ["gm", "un"] as const) {
  const setup = (dir:string): {adapter:PartyAdapter; find:(code:string)=>WaitingRoom} => {
    if (game === "gm") {
      const store=new GMRoomStore(dir);
      return {adapter:splendorParty(store),find:code=>store.rooms.get(code)!};
    }
    const store=new UNRoomStore(dir);
    return {adapter:unoParty(store),find:code=>store.rooms.get(code)!};
  };
  describe(game+" selective Party host mapping",()=>{
    it("maps the actual host before start without reordering seats, and restores it after restart",()=>{
      const dir=mkdtempSync(join(tmpdir(),"waiting-host-"));
      try {
        const {adapter}=setup(dir);
        const room=adapter.start([{name:"旧主持"},{name:"新主持"}],{addBots:0,short:true,hostIndex:1});
        const saved=setup(dir).find(room.code);
        expect(saved.snapshot(null).players.map(p=>p.playerId)).toEqual(room.seats.map(p=>p.playerId));
        expect(saved.snapshot(null).players.find(p=>p.host)?.playerId).toBe(room.seats[1].playerId);
        expect(()=>saved.lobby(room.seats[0].token,{type:"START"})).toThrow("HOST_ONLY");
        expect(()=>saved.lobby(room.seats[1].token,{type:"START"})).not.toThrow();
      } finally {rmSync(dir,{force:true,recursive:true});}
    });
    it("accepts only a matching active seat to move the waiting-room host, never a transfer mid-match",()=>{
      const dir=mkdtempSync(join(tmpdir(),"waiting-host-"));
      try {
        const {adapter,find}=setup(dir);
        const entry=adapter.start([{name:"甲"},{name:"乙"}],{addBots:0,short:true});
        const seat=(i:number)=>({game, code:entry.code,...entry.seats[i]});
        const host=()=>find(entry.code).snapshot(null).players.find(p=>p.host)?.playerId;
        adapter.syncWaitingHost!(entry.code,{...seat(1),token:seat(0).token});
        expect(host()).toBe(seat(0).playerId);
        adapter.syncWaitingHost!(entry.code,seat(1));
        expect(host()).toBe(seat(1).playerId);
        expect(()=>find(entry.code).lobby(seat(0).token,{type:"START"})).toThrow("HOST_ONLY");
        find(entry.code).lobby(seat(1).token,{type:"START"});
        adapter.syncWaitingHost!(entry.code,seat(0));
        expect(host()).toBe(seat(1).playerId);
      } finally {rmSync(dir,{force:true,recursive:true});}
    });
  });
}
