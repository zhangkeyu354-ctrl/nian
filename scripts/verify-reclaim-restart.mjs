import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";

const probe = createServer().listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
const base = `http://127.0.0.1:${port}`;
const data = join(await mkdtemp(join(tmpdir(), "seat-reclaim-restart-")), "dbd");
let child;
let clients = [];
async function stop() {
  clients.forEach(socket => socket.disconnect());
  clients = [];
  if (child && child.exitCode === null) {
    const exited = once(child, "exit");
    child.kill();
    await exited;
  }
}
async function boot() {
  child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: data, DD_ALLOW_FIXED_SEED: "1" },
    stdio: ["ignore", "ignore", "inherit"], windowsHide: true,
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw Error(`Server exited ${child.exitCode}`);
    try { if ((await fetch(base + "/api/health")).ok) return; } catch { /* server still starting */ }
    await delay(100);
  }
  throw Error("Server did not start");
}
function client() {
  const socket = io(base, { reconnection: false });
  clients.push(socket);
  return socket;
}
const send = (socket, event, body) => socket.timeout(5000).emitWithAck(event, body);
const ok = reply => { assert(reply.ok, reply.error); return reply; };
// 2026-12-12：本人在线时不弹框；原设备先离线，再由房主确认，最后原设备重新连上
async function reclaim(original, approver, requester, code) {
  original.disconnect();
  await delay(300);
  const offered = once(approver, "seat:reclaim-offer", { signal: AbortSignal.timeout(5000) });
  assert(ok(await send(requester, "dd:claim", { code, name: " Guest " })).pending);
  const [offer] = await offered;
  const result = once(requester, "seat:reclaim-result", { signal: AbortSignal.timeout(5000) });
  ok(await send(approver, "seat:reclaim-decide:dd", { code, id: offer.id, allow: true }));
  const [{ token }] = await result;
  assert(token);
  original.connect();
  await once(original, "connect", { signal: AbortSignal.timeout(5000) });
  return token;
}
try {
  await boot();
  const host = client(), old = client(), fresh = client();
  const { code } = ok(await send(host, "dd:create", {}));
  const owner = ok(await send(host, "dd:claim", { code, name: "Host" }));
  const guest = ok(await send(old, "dd:claim", { code, name: "Guest" }));
  const act = async (socket, token, type, options = {}) => {
    const { snapshot } = ok(await send(socket, "dd:join", { code, token }));
    ok(await send(socket, "dd:action", { code, token, seq: snapshot.nextSeq, version: snapshot.version, action: { type, ...options } }));
  };
  for (let filled = 2; filled < guest.snapshot.count; filled++) await act(host, owner.token, "ADD_BOT");
  await act(host, owner.token, "READY");
  await act(old, guest.token, "READY");
  await act(host, owner.token, "START", { seed: 3 });
  const token = await reclaim(old, host, fresh, code);
  const before = ok(await send(fresh, "dd:join", { code, token })).snapshot;
  await stop();
  await boot();
  const hostAfter = client(), restored = client(), second = client();
  ok(await send(hostAfter, "dd:join", { code, token: owner.token }));
  const after = ok(await send(restored, "dd:join", { code, token })).snapshot;
  assert.equal(after.mySeat, before.mySeat);
  assert.equal(after.nextSeq, before.nextSeq);
  const denied = await send(second, "dd:join", { code, token: guest.token });
  assert.equal(denied.replaced, true);
  const nextToken = await reclaim(restored, hostAfter, second, code);
  const next = ok(await send(second, "dd:join", { code, token: nextToken })).snapshot;
  assert.equal(next.mySeat, before.mySeat);
  assert.notEqual(nextToken, token);
  assert.equal(next.view.guesser, 1);
  assert.equal(next.view.phase, "PICK");
  const pick = { code, token: nextToken, seq: next.nextSeq, version: next.version, action: { type: "PICK", number: 1 } };
  assert.equal((await send(restored, "dd:action", { ...pick, token })).ok, false);
  const applied = ok(await send(second, "dd:action", pick));
  const duplicate = ok(await send(second, "dd:action", pick));
  assert.equal(applied.snapshot.view.phase, "DRAW");
  assert.equal(applied.snapshot.nextSeq, next.nextSeq + 1);
  assert.equal(duplicate.consumed, false);
  assert.equal(duplicate.snapshot.view.drawStart, applied.snapshot.view.drawStart);
  console.log("PASS restart: rotated credentials persist; current player acts after second handover; duplicate action keeps original timer");
} finally { await stop(); }
