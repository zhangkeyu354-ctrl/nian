import { expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo } from "socket.io-client";
import { attachParty } from "../src/party.ts";
import { attachVoice, serveIce } from "../src/voice.ts";
import { iceServers, relayStatus, resetIceCache } from "../src/voice.ts";

it("returns STUN when TURN environment is unavailable", async () => {
  const servers = await iceServers({}, async () => { throw Error("should not fetch"); });
  expect(servers).toEqual([
    { urls: "stun:stun.cloudflare.com:3478" },
    { urls: "stun:stun.miwifi.com:3478" },
    { urls: "stun:stun.qq.com:3478" },
  ]);
});

it("uses TURN when configured, drops blocked port 53, and reports why it is unavailable", async () => {
  const env = { CF_TURN_KEY_ID: "k", CF_TURN_API_TOKEN: "t" } as NodeJS.ProcessEnv;
  const turn = { urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turn:turn.cloudflare.com:53?transport=udp"], username: "u", credential: "c" };
  resetIceCache();
  try {
    expect(await iceServers({})).toHaveLength(3);
    expect(relayStatus()).toBe("missing");
    const denied = (async () => new Response("", { status: 401 })) as typeof fetch;
    expect(await iceServers(env, denied)).toHaveLength(3);
    expect(relayStatus()).toBe("failed: Cloudflare 401");
    resetIceCache();
    let calls = 0;
    const granted = (async () => { calls++; return Response.json({ iceServers: [turn] }); }) as typeof fetch;
    const [servers] = await Promise.all([iceServers(env, granted), iceServers(env, granted)]);
    expect(servers).toEqual([{ ...turn, urls: ["turn:turn.cloudflare.com:3478?transport=udp"] }]);
    expect(calls).toBe(1);
    expect(relayStatus()).toBe("ok");
  } finally { resetIceCache(); }
});

it("serves STUN over GET /api/voice/ice without TURN environment", async () => {
  const oldKey = process.env.CF_TURN_KEY_ID, oldToken = process.env.CF_TURN_API_TOKEN;
  delete process.env.CF_TURN_KEY_ID; delete process.env.CF_TURN_API_TOKEN;
  const http = createServer((req, res) => { if (req.url === "/api/voice/ice") void serveIce(req, res); else { res.statusCode = 404; res.end(); } });
  try {
    await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
    const response = await fetch(`http://127.0.0.1:${(http.address() as { port: number }).port}/api/voice/ice`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ iceServers: [
      { urls: "stun:stun.cloudflare.com:3478" }, { urls: "stun:stun.miwifi.com:3478" }, { urls: "stun:stun.qq.com:3478" },
    ] });
  } finally {
    await new Promise<void>(resolve => http.close(() => resolve()));
    if (oldKey === undefined) delete process.env.CF_TURN_KEY_ID; else process.env.CF_TURN_KEY_ID = oldKey;
    if (oldToken === undefined) delete process.env.CF_TURN_API_TOKEN; else process.env.CF_TURN_API_TOKEN = oldToken;
  }
});

it("denies nonmembers and cross-channel signaling", async () => {
  const dir = mkdtempSync(join(tmpdir(), "voice-test-"));
  const http = createServer(); const io = new Server(http);
  const parties = attachParty(io, dir, []); attachVoice(io, parties);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const clients = [0, 1, 2].map(() => clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] }));
  try {
    await Promise.all(clients.map(c => new Promise<void>(resolve => c.once("connect", resolve))));
    const emit = (i: number, event: string, payload: unknown) => clients[i].timeout(2000).emitWithAck(event, payload) as Promise<any>;
    const text = await emit(0, "party:create", { name: "文字" });
    expect(text.snapshot.mode).toBe("text");
    expect(await emit(1, "party:entry-mode", { code: text.code })).toEqual({ ok: true, mode: "text", modeVersion: 1 });
    expect((await emit(0, "voice:join", { code: text.code, token: text.token, modeVersion: 1 })).ok).toBe(false);
    expect(await emit(1, "party:join", { code: text.code, name: "客人", expectedMode: "voice", expectedModeVersion: 1 })).toEqual({ ok: true, modeChanged: true, mode: "text", modeVersion: 1 });
    expect((await emit(0, "party:sync", { code: text.code, token: text.token, modeVersion: 1 })).snapshot.members).toHaveLength(1);
    const a = await emit(0, "party:create", { name: "甲", mode: "voice" });
    const b = await emit(1, "party:create", { name: "乙", mode: "voice" });
    expect((await emit(2, "voice:join", { code: a.code, token: "invalid", modeVersion: 1 })).ok).toBe(false);
    expect((await emit(0, "voice:join", { code: a.code, token: a.token, modeVersion: 1 })).ok).toBe(true);
    expect((await emit(1, "voice:join", { code: b.code, token: b.token, modeVersion: 1 })).ok).toBe(true);
    expect((await emit(0, "voice:signal", { to: clients[1].id, modeVersion: 1, data: { type: "offer" } })).ok).toBe(false);
  } finally {
    clients.forEach(c => c.disconnect());
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});

it("refreshing the same seat drops its old voice peer even if the previous tab has not disconnected yet", async () => {
  const dir = mkdtempSync(join(tmpdir(), "party-rejoin-audio-"));
  const http = createServer(); const io = new Server(http);
  const parties = attachParty(io, dir, []); const voice = attachVoice(io, parties);
  await new Promise<void>(resolve => http.listen(0,"127.0.0.1",resolve));
  const url = `http://127.0.0.1:${(http.address() as {port:number}).port}`;
  const clients = [0,1,2].map(() => clientIo(url, {transports:["websocket"],forceNew:true,autoConnect:false}));
  try {
    await Promise.all(clients.map(c => new Promise<void>(resolve => { c.once("connect",resolve); c.connect(); })));
    const emit = (i:number,event:string,payload:unknown) => clients[i].timeout(2000).emitWithAck(event,payload) as Promise<any>;
    const host = await emit(0,"party:create",{name:"房主",mode:"voice"});
    const code = host.code;
    const original = await emit(1,"party:join",{code,name:"来客"});
    expect((await emit(0,"voice:join",{code,token:host.token,modeVersion:1})).ok).toBe(true);
    expect((await emit(1,"voice:join",{code,token:original.token,modeVersion:1})).ok).toBe(true);
    const resumed = await emit(2,"party:join",{code,token:original.token,name:"来客"});
    expect(resumed.memberId).toBe(original.memberId);
    const result = await emit(2,"voice:join",{code,token:resumed.token,modeVersion:1});
    expect(result.peers.map((p:{peerId:string}) => p.peerId)).toEqual([clients[0].id]);
    expect([...voice.keys()].sort()).toEqual([clients[0].id,clients[2].id].sort());
  } finally {
    clients.forEach(c => c.disconnect()); await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, {recursive:true,force:true});
  }
});

it("changes party modes atomically in a live game and rejects stale invite, voice, and host actions", async () => {
  const dir = mkdtempSync(join(tmpdir(), "party-voice-generation-"));
  const http = createServer(), io = new Server(http);
  const parties = attachParty(io, dir, [{ game: "test", min: 2, max: 4, bots: false,
    start: members => ({ code: "GAME", seats: members.map((_, i) => ({ token: `test-token-${i}`, playerId: `test-id-${i}` })) }), result: () => null }]);
  const voice = attachVoice(io, parties);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(http.address() as {port:number}).port}`;
  const sockets = Array.from({length:4}, () => clientIo(url, {transports:["websocket"],forceNew:true,autoConnect:false}));
  const emit = (i:number,e:string,q:object) => sockets[i].timeout(2500).emitWithAck(e,q) as Promise<any>;
  const seen = (i:number,e:string) => new Promise<any>((resolve,reject) => { const timer=setTimeout(()=>reject(new Error(e)),1500);sockets[i].once(e,(v:any)=>{clearTimeout(timer);resolve(v);}); });
  try {
    await Promise.all(sockets.map(s=>new Promise<void>(resolve=>{s.once("connect",resolve);s.connect();})));
    const host=await emit(0,"party:create",{name:"房主",publicRoom:true}), code=host.code;
    const guest=await emit(1,"party:join",{code,name:"客人"});
    const hostReq={code,token:host.token}, guestReq={code,token:guest.token};
    sockets[3].emit("party:public-watch"); await emit(3,"party:entry-mode",{code});
    expect(await emit(2,"party:entry-mode",{code})).toMatchObject({mode:"text",modeVersion:1});
    expect((await emit(1,"party:settings",{...guestReq,mode:"voice",modeVersion:1,publicRoom:true,description:""})).ok).toBe(false);
    await emit(0,"party:chat",{...hostReq,text:"保留这条聊天"});
    expect((await emit(0,"party:start",{...hostReq,game:"test"})).ok).toBe(true);
    const identities=parties.get(code).members.map(m=>[m.id,m.seat,m.activeSeat]);
    const phase=parties.get(code).status;
    const settings=(mode:"voice"|"text",modeVersion:number)=>emit(0,"party:settings",{...hostReq,mode,modeVersion,publicRoom:true,description:""});
    for(let v=1;v<=9;v+=2){
      const entryBroadcast=seen(2,"party:mode"), peerBroadcast=seen(1,"party:mode"), publicBroadcast=seen(3,"party:public-changed");
      expect(await settings("voice",v)).toMatchObject({ok:true,modeVersion:v+1});
      expect(await entryBroadcast).toEqual({code,mode:"voice",modeVersion:v+1});
      expect(await peerBroadcast).toEqual({code,mode:"voice",modeVersion:v+1});
      await publicBroadcast;
      expect(parties.listPublic()[0]).toMatchObject({mode:"voice",modeVersion:v+1});
      expect(voice.size).toBe(0);
      expect((await emit(2,"party:join",{code,name:"迟到客",expectedMode:"text",expectedModeVersion:v}))).toMatchObject({ok:true,modeChanged:true,modeVersion:v+1});
      for(const [i,req] of [hostReq,guestReq].entries()) expect(await emit(i,"voice:join",{...req,modeVersion:v+1})).toMatchObject({ok:true,modeVersion:v+1});
      expect((await emit(0,"voice:signal",{to:sockets[1].id,modeVersion:v,data:{test:true}})).ok).toBe(false);
      expect((await emit(0,"voice:signal",{to:sockets[1].id,modeVersion:v+1,data:{test:true}})).ok).toBe(true);
      sockets[0].emit("voice:leave",{modeVersion:v});
      expect((await emit(0,"party:sync",hostReq)).snapshot.chat[0].text).toBe("保留这条聊天");
      expect(voice.size).toBe(2);
      const text=seen(1,"party:mode");
      expect(await settings("text",v+1)).toMatchObject({ok:true,modeVersion:v+2});
      expect(await text).toEqual({code,mode:"text",modeVersion:v+2});
      expect(voice.size).toBe(0);
      expect(io.sockets.adapter.rooms.has(`voice:${code}:${v+1}`)).toBe(false);
      expect((await emit(1,"voice:join",{...guestReq,modeVersion:v+1})).ok).toBe(false);
      expect((await settings("voice",v+1)).ok).toBe(false);
      expect(parties.get(code).members.map(m=>[m.id,m.seat,m.activeSeat])).toEqual(identities);
      expect(parties.get(code).status).toEqual(phase);
    }
    const returned=await emit(3,"party:join",{...guestReq,name:"客人"});
    expect(returned.memberId).toBe(guest.memberId);
    expect(returned.snapshot).toMatchObject({mode:"text",modeVersion:11});
    expect(returned.enter).toMatchObject({code:"GAME"});
  } finally { sockets.forEach(s=>s.disconnect()); await new Promise<void>(resolve=>io.close(()=>resolve()));rmSync(dir,{recursive:true,force:true}); }
});
