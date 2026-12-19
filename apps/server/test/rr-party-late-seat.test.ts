import { expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { attachParty } from "../src/party.ts";
import { attachReflexRace } from "../src/rr-rooms.ts";
import { reflexRaceParty } from "../src/party-adapters/rr.ts";
import { solve } from "../../../packages/reflex-race/src/engine.ts";

it("眼疾手快：开局后第三人等下一桌，旧玩家仍可刷新回原座", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rr-party-late-"));
  const http = createServer(), io = new Server(http), sockets: Socket[] = [];
  const rr = attachReflexRace(io, join(dir, "rr"), { maxRooms: 10, idleMs: 60_000, timing: {readyMs:10,cardMs:5000,revealMs:30} });
  attachParty(io, join(dir, "room"), [reflexRaceParty(rr)]);
  await new Promise<void>(done => http.listen(0,"127.0.0.1",done));
  const port=(http.address() as {port:number}).port;
  const connect = async () => {const s=client(`http://127.0.0.1:${port}`,{transports:["websocket"]});sockets.push(s);await new Promise<void>(done=>s.once("connect",done));return s;};
  const call = async (s:Socket, event:string, data:object) => {const result=await s.timeout(2500).emitWithAck(event,data);expect(result.ok).toBe(true);return result;};
  const until = async (p:()=>boolean) => {for(let n=0;n<60&&!p();n++)await new Promise(r=>setTimeout(r,15));expect(p()).toBe(true);};
  try {
    const [host,guest,late] = await Promise.all([connect(),connect(),connect()]);
    const a=await call(host,"party:create",{name:"房主"}), h={code:a.code,token:a.token};
    const b=await call(guest,"party:join",{code:a.code,name:"原玩家"}), g={code:a.code,token:b.token};
    await call(host,"party:start",{...h,game:"rr",settings:{target:1}});
    const child=(await call(host,"party:sync",h)).enter, childG=(await call(guest,"party:sync",g)).enter;
    const hostSeat={code:child.code,token:child.token}, guestSeat={code:childG.code,token:childG.token};
    await call(host,"rr:join",hostSeat);await call(guest,"rr:join",guestSeat);
    await call(host,"rr:lobby",{...hostSeat,action:{type:"START"}});
    const live=rr.rooms.get(child.code)!;
    expect(live.state?.players).toHaveLength(2);
    const newcomer=await call(late,"party:join",{code:a.code,name:"第三位玩家"});
    expect(newcomer.enter===null).toBe(true); // No private child credential for a waiting member.
    expect(newcomer.snapshot.status.seatMemberIds).not.toContain(newcomer.memberId);
    expect(live.file.players).toHaveLength(2);
    expect(live.state?.players).toHaveLength(2);
    guest.disconnect();const restored=await connect();
    const resumed=await call(restored,"party:join",g);expect(resumed.memberId).toBe(b.memberId);
    expect(resumed.enter.playerId).toBe(childG.playerId);
    expect((await call(restored,"rr:join",guestSeat)).snapshot.mySeat).toBe(childG.playerId);
    await until(()=>Date.now()>=(live.state?.revealAt??Infinity));
    const obj=solve(live.state!.card.items);expect(obj).not.toBeNull();
    expect((await call(restored,"rr:command",{...guestSeat,command:{type:"TAP",obj,cardNo:live.state!.cardNo}})).tap.correct).toBe(true);
    await until(()=>live.state?.phase==="over");
    await call(host,"party:back",h);await call(host,"party:start",{...h,game:"rr"});
    const newest=(await call(late,"party:sync",{code:a.code,token:newcomer.token}));
    expect(newest.enter.code).not.toBe(child.code);
    expect(newest.snapshot.status.seatMemberIds).toContain(newcomer.memberId);
    expect((await call(late,"rr:join",{code:newest.enter.code,token:newest.enter.token})).snapshot.mySeat).toBe(newest.enter.playerId);
  } finally {sockets.forEach(s=>s.disconnect());await new Promise<void>(done=>io.close(()=>done()));rmSync(dir,{recursive:true,force:true});}
});
