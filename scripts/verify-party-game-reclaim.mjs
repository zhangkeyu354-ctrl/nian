import assert from "node:assert/strict";
import { io } from "socket.io-client";

const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3252";
const host = io(base), oldDevice = io(base), newDevice = io(base), probe = io(base);
const call = (socket, event, request) => socket.timeout(5000).emitWithAck(event, request);
const ok = result => { assert(result.ok, result.error); return result; };
function next(socket, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, receive); reject(new Error(`Timed out: ${event}`)); }, 5000);
    function receive(data) { clearTimeout(timer); resolve(data); }
    socket.once(event, receive);
  });
}
try {
  const party = ok(await call(host, "party:create", { name: "Host" }));
  const guest = ok(await call(oldDevice, "party:join", { code: party.code, name: "Guest" }));
  const firstSeat = next(host, "party:enter");
  const originalSeat = next(oldDevice, "party:enter");
  ok(await call(host, "party:start", { code: party.code, token: party.token, game: "ma" }));
  const [hostSeat, oldSeat] = await Promise.all([firstSeat, originalSeat]);
  ok(await call(host, "ma:join", hostSeat));
  ok(await call(oldDevice, "ma:join", oldSeat));
  ok(await call(host, "ma:lobby", { ...hostSeat, action: { type: "START" } }));
  const before = ok(await call(oldDevice, "ma:join", oldSeat)).snapshot;
  assert.equal(before.stage, "game");
  const direct = await call(probe, "ma:claim", { code: oldSeat.code, name: " guest " });
  assert.equal(direct.ok, false);
  assert.match(direct.error, /从派对房认领/);

  // 2026-12-12：本人在线时不弹框；原设备离线后要明确选择「接回」，由房主确认
  assert.equal(ok(await call(newDevice, "party:join", { code: party.code, name: " guest " })).nameTaken, "guest");
  oldDevice.disconnect();
  await new Promise(resolve => setTimeout(resolve, 300));
  const offered = next(host, "seat:reclaim-offer");
  assert(ok(await call(newDevice, "party:join", { code: party.code, name: " guest ", reclaim: true })).pending);
  const offer = await offered;
  assert.equal(offer.originalDevice, false);
  const accepted = next(newDevice, "seat:reclaim-result");
  ok(await call(host, "seat:reclaim-decide:party", { ...offer, allow: true }));
  const { token } = await accepted;
  assert(token && token !== guest.token);
  const recovered = ok(await call(newDevice, "party:join", { code: party.code, token }));
  assert.equal(recovered.memberId, guest.memberId);
  assert.equal(recovered.enter.playerId, oldSeat.playerId);
  assert.notEqual(recovered.enter.token, oldSeat.token);
  const after = ok(await call(newDevice, "ma:join", recovered.enter)).snapshot;
  assert.equal(after.mySeat, before.mySeat);
  assert.deepEqual(after.view, before.view);
  oldDevice.connect();
  await new Promise(resolve => oldDevice.once("connect", resolve));
  assert.equal((await call(oldDevice, "party:join", { code: party.code, token: guest.token })).ok, false);
  const rejected = ok(await call(oldDevice, "ma:join", oldSeat));
  assert.equal(rejected.replaced, true);
  assert.equal(rejected.snapshot.mySeat, null);
  console.log("PASS active MA via party: host approval after the old device left, unchanged private view and seat, both old credentials revoked");
} finally {
  for (const socket of [host, oldDevice, newDevice, probe]) socket.disconnect();
}
