import { expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo } from "socket.io-client";
import { attachParty } from "../src/party.ts";
import { attachVoice, serveIce } from "../src/voice.ts";
import { iceServers } from "../src/voice.ts";

it("returns STUN when TURN environment is unavailable", async () => {
  const servers = await iceServers({}, async () => { throw Error("should not fetch"); });
  expect(servers).toEqual([
    { urls: "stun:stun.cloudflare.com:3478" },
    { urls: "stun:stun.miwifi.com:3478" },
    { urls: "stun:stun.qq.com:3478" },
  ]);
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
    expect(await emit(1, "party:entry-mode", { code: text.code })).toEqual({ ok: true, mode: "text" });
    expect((await emit(0, "voice:join", { code: text.code, token: text.token })).ok).toBe(false);
    expect(await emit(1, "party:join", { code: text.code, name: "客人", expectedMode: "voice" })).toEqual({ ok: true, modeChanged: true, mode: "text" });
    expect((await emit(0, "party:sync", { code: text.code, token: text.token })).snapshot.members).toHaveLength(1);
    const a = await emit(0, "party:create", { name: "甲", mode: "voice" });
    const b = await emit(1, "party:create", { name: "乙", mode: "voice" });
    expect((await emit(2, "voice:join", { code: a.code, token: "invalid" })).ok).toBe(false);
    expect((await emit(0, "voice:join", { code: a.code, token: a.token })).ok).toBe(true);
    expect((await emit(1, "voice:join", { code: b.code, token: b.token })).ok).toBe(true);
    expect((await emit(0, "voice:signal", { to: clients[1].id, data: { type: "offer" } })).ok).toBe(false);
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
    expect((await emit(0,"voice:join",{code,token:host.token})).ok).toBe(true);
    expect((await emit(1,"voice:join",{code,token:original.token})).ok).toBe(true);
    const resumed = await emit(2,"party:join",{code,token:original.token,name:"来客"});
    expect(resumed.memberId).toBe(original.memberId);
    const result = await emit(2,"voice:join",{code,token:resumed.token});
    expect(result.peers.map((p:{peerId:string}) => p.peerId)).toEqual([clients[0].id]);
    expect([...voice.keys()].sort()).toEqual([clients[0].id,clients[2].id].sort());
  } finally {
    clients.forEach(c => c.disconnect()); await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, {recursive:true,force:true});
  }
});
