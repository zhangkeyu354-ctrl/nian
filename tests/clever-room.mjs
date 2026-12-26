import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { io } from "socket.io-client";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { attachClever } from "../apps/server/src/clever.mjs";
import { moves, level } from "../apps/web/public/clever/engine.js";
assert.equal(level(2, 320), "官方分档未列");
assert.equal(level(6, 179), "官方分档未列");
assert.equal(level(4, 450), "官方分档未列");
assert.match(level(0, 281), /9.*9/);
const dir = mkdtempSync(join(tmpdir(), "clever-"));
let server,
  base,
  clients = [];
async function boot() {
  const h = createServer();
  server = new Server(h);
  attachClever(server, dir, 200, 86400000);
  await new Promise((r) => h.listen(0, "127.0.0.1", r));
  base = "http://127.0.0.1:" + h.address().port + "/clever";
}
function socket() {
  let c = io(base, { forceNew: true, transports: ["websocket"] });
  clients.push(c);
  return c;
}
const ask = (c, data) => c.timeout(3000).emitWithAck("command", data);
async function stop() {
  clients.forEach((c) => c.close());
  clients = [];
  await server.close();
}
await boot();
try {
  const a = socket(),
    b = socket();
  assert.ok((await ask(a, { op: "create", id: 9, n: 2 })).error);
  const host = await ask(a, { op: "create", id: 0, n: 2, name: "乔" });
  const { code } = host;
  assert.ok(code && host.token);
  assert.ok((await ask(a, { op: "start" })).error);
  const guest = await ask(b, { op: "join", code, name: "李" });
  assert.equal(guest.seat, 1);
  let view = await ask(a, { op: "start" });
  assert.ok(view.state);
  assert.ok(!JSON.stringify(view).includes(guest.token));
  const act = { op: "play", rev: view.rev, index: 0 };
  assert.ok((await ask(b, act)).error);
  assert.ok((await ask(a, { ...act, index: 999 })).error);
  view = await ask(a, act);
  assert.ok((await ask(a, act)).error);
  await stop();
  await boot();
  const seats = [socket(), socket()];
  assert.ok(
    (await ask(socket(), { op: "resume", code, token: "invalid" })).error,
  );
  for (const [i, c] of seats.entries()) {
    let r = await ask(c, { op: "resume", code, token: [host, guest][i].token });
    assert.deepEqual(r.state, view.state);
  }
  for (let id = 0; id < 9; id++) {
    const pair = id ? [socket(), socket()] : seats;
    if (id) {
      const owner = await ask(pair[0], { op: "create", id, n: 2 });
      await ask(pair[1], { op: "join", code: owner.code });
      view = await ask(pair[0], { op: "start" });
    }
    for (let i = 0; i < 500 && view.state.phase !== "end"; i++) {
      const s = view.state;
      const command = {
        op: moves(s).length ? "play" : "next",
        rev: view.rev,
        index: 0,
      };
      const response = await ask(pair[s.who], command);
      if (response.error?.includes("操作太快")) {
        await new Promise((r) => setTimeout(r, 260));
        continue;
      }
      assert.ok(!response.error, response.error);
      view = response;
    }
    assert.equal(view.state.phase, "end");
    await new Promise((r) => setTimeout(r, 300));
    assert.equal((await ask(pair[0], { op: "start" })).state.round, 1);
    console.log("completed", id);
  }
  console.log(
    "PASS ratings, room authority, replay protection, restart, reconnection, full game, rematch",
  );
} finally {
  await stop();
}
