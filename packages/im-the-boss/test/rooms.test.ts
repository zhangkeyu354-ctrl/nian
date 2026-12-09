import { afterAll, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { attachImTheBoss } from "../../../apps/server/src/itb-rooms.ts";
import { findDeal } from "../src/index.ts";

type Reply={ok:boolean;error?:string;code?:string;token?:string;id?:string};
const dir=mkdtempSync(join(tmpdir(),"itb-test-"));const http=createServer();const server=new Server(http);attachImTheBoss(server,dir);const clients:Socket[]=[];
const call=(s:Socket,event:string,payload:object)=>new Promise<Reply>(resolve=>s.emit(event,payload,resolve));
afterAll(async()=>{for(const c of clients)c.disconnect();await new Promise<void>(done=>server.close(()=>done()));rmSync(dir,{recursive:true,force:true});});

describe("我是大老板联机协议",()=>{
  it("三人房间开始、私有视图、非法座位与重复提交",async()=>{
    await new Promise<void>(done=>http.listen(0,"127.0.0.1",done));const port=(http.address() as {port:number}).port;
    for(let i=0;i<3;i++)clients.push(connect(`http://127.0.0.1:${port}`,{transports:["websocket"]}));
    await Promise.all(clients.map(c=>new Promise<void>(done=>c.on("connect",done))));
    const a=await call(clients[0],"itb:create",{name:"甲"});expect(a.ok).toBe(true);const code=a.code!;
    const b=await call(clients[1],"itb:join",{code,name:"乙"});const c=await call(clients[2],"itb:join",{code,name:"丙"});expect(b.ok&&c.ok).toBe(true);
    await call(clients[1],"itb:ready",{code,token:b.token,ready:true});await call(clients[2],"itb:ready",{code,token:c.token,ready:true});
    const start=await call(clients[0],"itb:start",{code,token:a.token});expect(start.ok).toBe(true);
    const seen=await new Promise<any>(resolve=>{clients[1].on("itb:snapshot",resolve);clients[1].emit("itb:join",{code,token:b.token},()=>{});});
    expect(seen.state.seats.filter((p:{hand:unknown[]})=>p.hand.length>0)).toHaveLength(1);expect(seen.state.deck).toEqual([]);expect(seen.state.seed).toBe(0);
    const spoof=await call(clients[2],"itb:command",{code,token:"wrong",version:1,requestId:"spoof-0001",command:{type:"ROLL"}});expect(spoof.ok).toBe(false);
    const placer=seen.state.seats[(seen.state.seats.findIndex((p:{id:string})=>p.id===seen.state.turn)+2)%3];const credentials=new Map([[a.id,a.token],[b.id,b.token],[c.id,c.token]]);
    const valid=await call(clients[0],"itb:command",{code,token:credentials.get(placer.id),version:1,requestId:"place-0001",command:{type:"PLACE",space:9}});expect(valid.ok).toBe(true);
    const duplicate=await call(clients[0],"itb:command",{code,token:credentials.get(placer.id),version:1,requestId:"place-0001",command:{type:"PLACE",space:0}});expect(duplicate.ok).toBe(true);
    const stale=await call(clients[0],"itb:command",{code,token:credentials.get(placer.id),version:1,requestId:"place-0002",command:{type:"PLACE",space:0}});expect(stale.ok).toBe(false);
  });

  it("停止牌窗口到时自动放行（断线玩家不会卡住）", async () => {
    const dir2 = mkdtempSync(join(tmpdir(), "itb-timeout-"));
    const http2 = createServer();
    const io2 = new Server(http2);
    attachImTheBoss(io2, dir2, { pendingTimeoutMs: 150, fixedSeed: 12345 });
    const cs: Socket[] = [];
    try {
      await new Promise<void>(done => http2.listen(0, "127.0.0.1", done));
      const port2 = (http2.address() as { port: number }).port;
      for (let i = 0; i < 3; i++) cs.push(connect(`http://127.0.0.1:${port2}`, { transports: ["websocket"] }));
      await Promise.all(cs.map(c => new Promise<void>(done => c.on("connect", done))));

      const a = await call(cs[0], "itb:create", { name: "甲" });
      const code2 = a.code!;
      const b = await call(cs[1], "itb:join", { code: code2, name: "乙" });
      const c = await call(cs[2], "itb:join", { code: code2, name: "丙" });
      await call(cs[1], "itb:ready", { code: code2, token: b.token, ready: true });
      await call(cs[2], "itb:ready", { code: code2, token: c.token, ready: true });

      const snaps: any[] = [null, null, null];
      cs.forEach((s, i) => s.on("itb:snapshot", v => { snaps[i] = v; }));
      await call(cs[0], "itb:start", { code: code2, token: a.token });
      await new Promise(r => setTimeout(r, 80));

      const creds = new Map([[a.id, a.token], [b.id, b.token], [c.id, c.token]]);
      const turnIdx = snaps[0].state.seats.findIndex((p: any) => p.id === snaps[0].state.turn);
      const placerId = snaps[0].state.seats[(turnIdx + 2) % 3].id;
      await call(cs[0], "itb:command", { code: code2, token: creds.get(placerId), version: snaps[0].version, requestId: "t-place-1", command: { type: "PLACE", space: 0 } });
      await new Promise(r => setTimeout(r, 50));

      const bossId = snaps[0].state.turn;
      await call(cs[0], "itb:command", { code: code2, token: creds.get(bossId), version: snaps[0].version, requestId: "t-open-1", command: { type: "OPEN" } });
      await new Promise(r => setTimeout(r, 50));

      // 固定种子 12345 下必然有玩家持有 boss 或 travel 牌，直接断言触发成功
      let triggered = false;
      for (let i = 0; i < 3 && !triggered; i++) {
        const me = snaps[i].state.seats.find((p: any) => p.id === snaps[i].self);
        const bossCard = me.id !== bossId ? me.hand.find((x: any) => x.kind === "boss") : null;
        if (bossCard) {
          const r = await call(cs[i], "itb:command", { code: code2, token: creds.get(me.id), version: snaps[i].version, requestId: "t-boss-1", command: { type: "BOSS", cardId: bossCard.id } });
          expect(r.ok).toBe(true);
          triggered = true;
          break;
        }
        const travelCard = me.hand.find((x: any) => x.kind === "travel");
        if (travelCard) {
          const fam = travelCard.family ?? snaps[i].state.seats[0].investors[0];
          const holder = snaps[i].state.seats.find((p: any) => p.investors.includes(fam));
          if (holder) {
            const r = await call(cs[i], "itb:command", { code: code2, token: creds.get(me.id), version: snaps[i].version, requestId: "t-travel-1", command: { type: "TRAVEL", cardId: travelCard.id, family: fam, target: holder.id } });
            expect(r.ok).toBe(true);
            triggered = true;
          }
        }
      }
      expect(triggered).toBe(true);
      await new Promise(r => setTimeout(r, 40));
      expect(snaps[0].state.pending).not.toBeNull();
      expect(snaps[0].pendingDeadline).toBeGreaterThan(0);
      // 模拟玩家断线不响应，等待超时自动 PASS 结算
      cs[1].disconnect();
      await new Promise(r => setTimeout(r, 320));
      expect(snaps[0].state.pending).toBeNull();
    } finally {
      for (const s of cs) s.disconnect();
      await new Promise<void>(done => io2.close(() => done()));
      rmSync(dir2, { recursive: true, force: true });
    }
  });

  it("1 真人 + 3 机器人可完整打完一整局到 finished 不卡局", async () => {
    const dir3 = mkdtempSync(join(tmpdir(), "itb-bots-"));
    const http3 = createServer();
    const io3 = new Server(http3);
    attachImTheBoss(io3, dir3, { pendingTimeoutMs: 120, botDelayMs: 5 });
    let client: Socket | null = null;
    try {
      await new Promise<void>(done => http3.listen(0, "127.0.0.1", done));
      const port3 = (http3.address() as { port: number }).port;
      client = connect(`http://127.0.0.1:${port3}`, { transports: ["websocket"] });
      await new Promise<void>(done => client!.on("connect", done));

      let snap: any = null;
      client.on("itb:snapshot", v => { snap = v; });

      const created = await call(client, "itb:create", { name: "真人房主" });
      const roomCode = created.code!;
      for (let i = 0; i < 3; i++) {
        const added = await call(client, "itb:add-bot", { code: roomCode, token: created.token });
        expect(added.ok).toBe(true);
      }
      const started = await call(client, "itb:start", { code: roomCode, token: created.token });
      expect(started.ok).toBe(true);

      const reqId = () => `human-req-${++seq}`;
      const deadline = Date.now() + 20000;
      let seq = 0;
      while (Date.now() < deadline) {
        await new Promise(r => setTimeout(r, 8));
        const st = snap?.state;
        if (!st) continue;
        if (st.phase === "finished") break;
        const myId = snap.self;
        const me = st.seats.find((p: any) => p.id === myId);
        if (st.pending) {
          if (st.pending.actor !== myId && !st.pending.passes.includes(myId)) {
            await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "PASS" } });
          }
          continue;
        }
        if (st.phase === "placement") {
          const idx = st.seats.findIndex((p: any) => p.id === st.turn);
          if (st.seats[(idx + st.seats.length - 1) % st.seats.length].id === myId) {
            await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "PLACE", space: 0 } });
          }
        } else if (st.phase === "turn" && st.turn === myId) {
          await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "ROLL" } });
        } else if (st.phase === "moved" && st.turn === myId) {
          await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "OPEN" } });
        } else if (st.phase === "discard" && st.turn === myId) {
          const extra = me.hand.length - 12;
          if (extra > 0) {
            await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "DISCARD", cardIds: me.hand.slice(0, extra).map((x: any) => x.id) } });
          }
        } else if (st.phase === "end-roll" && st.lastBoss === myId) {
          await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "END_ROLL" } });
        } else if (st.phase === "negotiation") {
          if (st.boss === myId) {
            const unaccepted = st.offers.find((o: any) => !o.accepted);
            if (unaccepted) {
              await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "ACCEPT", offerId: unaccepted.id } });
            } else {
              const dealIds = findDeal(st, myId);
              if (dealIds) {
                await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "CLOSE", offerIds: dealIds } });
              } else if (st.offers.length >= 3 || seq % 15 === 0) {
                await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "FAIL" } });
              } else {
                seq++;
              }
            }
          } else {
            for (const f of me.investors) {
              if (!st.traveled.includes(f) && !st.offers.some((o: any) => o.owner === myId && o.family === f && !o.cardId)) {
                await call(client, "itb:command", { code: roomCode, token: created.token, version: snap.version, requestId: reqId(), command: { type: "OFFER", family: f, ask: 1 } });
              }
            }
          }
        }
      }

      console.log(`1真+3机对局结束状态: phase=${snap?.state?.phase}, deal=${snap?.state?.deal}, closed=${snap?.state?.closed?.length}`);
      console.log("1真+3机完整对局最后20行日志:\n" + (snap?.state?.log?.slice(-20) ?? []).join("\n"));
      expect(snap?.state?.phase).toBe("finished");
    } finally {
      client?.disconnect();
      await new Promise<void>(done => io3.close(() => done()));
      rmSync(dir3, { recursive: true, force: true });
    }
  }, 25000);
});

describe("2026-12-09 复核修正", () => {
  it("谈判闲置超时自动谈崩；派对房可直接建 3 人局并补人机", async () => {
    const d = mkdtempSync(join(tmpdir(), "itb-idle-"));
    const h = createServer();
    const io4 = new Server(h);
    const store = attachImTheBoss(io4, d, { negotiationIdleMs: 150, botDelayMs: 100000 });
    try {
      const made = store.party.create(["甲", "乙"], 1);
      expect(made.seats).toHaveLength(2);
      const room = store.rooms.get(made.code)!;
      expect(room.players.filter(p => p.bot)).toHaveLength(1);
      expect(room.state?.phase).toBe("placement");
      expect(store.party.ranking(made.code)).toBeNull();
      // 直接驱动到谈判
      const { applyGame } = await import("../src/index.ts");
      const s0 = room.state!;
      const placer = s0.seats[(s0.seats.findIndex(p => p.id === s0.turn) + 2) % 3].id;
      room.state = applyGame(applyGame(s0, placer, { type: "PLACE", space: 0 }), s0.turn, { type: "OPEN" });
      room.version += 2;
      // 借一条非法指令触发 emit：用 socket 连接加入即可
      await new Promise<void>(done => h.listen(0, "127.0.0.1", done));
      const port = (h.address() as { port: number }).port;
      const c = connect(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
      await new Promise<void>(done => c.on("connect", done));
      const snaps: any[] = [];
      c.on("itb:snapshot", v => snaps.push(v));
      await call(c, "itb:join", { code: made.code, token: made.seats[0].token });
      await new Promise(r => setTimeout(r, 40));
      expect(snaps.at(-1).negotiationDeadline).toBeGreaterThan(Date.now());
      await new Promise(r => setTimeout(r, 300));
      expect(room.state!.phase).not.toBe("negotiation");
      expect(room.state!.log.join("|")).toContain("自动谈崩");
      c.disconnect();
    } finally {
      await new Promise<void>(done => io4.close(() => done()));
      rmSync(d, { recursive: true, force: true });
    }
  });
});
