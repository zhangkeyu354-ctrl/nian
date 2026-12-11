import assert from "node:assert/strict";
import { io } from "socket.io-client";

const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3253";
const games = process.argv.slice(2);
for (const game of games.length ? games : ["dd", "du", "nn", "ps", "sk", "sp", "tc", "dc", "jx", "md", "nd", "tw", "ww", "rk", "ss"]) {
  const host = io(base), original = io(base), replacement = io(base), probe = io(base);
  const fillers = [];
  const call = (socket, suffix, payload) => socket.timeout(5000).emitWithAck(`${game}:${suffix}`, payload);
  const common = (socket, event, payload) => socket.timeout(5000).emitWithAck(event, payload);
  const ok = reply => { assert(reply.ok, `${game}: ${reply.error}`); return reply; };
  function next(socket, event) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { socket.off(event, receive); reject(new Error(`${game}: timed out waiting for ${event}`)); }, 5000);
      function receive(data) { clearTimeout(timer); resolve(data); }
      socket.once(event, receive);
    });
  }
  try {
    const { code } = ok(await call(host, "create", {}));
    const owner = ok(await call(host, "claim", { code, name: "Host" }));
    const guest = ok(await call(original, "claim", { code, name: "Guest" }));
    async function act(socket, token, type, options = {}) {
      const { snapshot } = ok(await call(socket, "join", { code, token }));
      return ok(await call(socket, "action", { code, token, version: snapshot.version, seq: snapshot.nextSeq, action: { type, ...options } }));
    }
    const lobby = ok(await call(host, "join", { code, token: owner.token })).snapshot;
    for (let filled = 2; filled < (lobby.count ?? lobby.settings.count); filled++) {
      if (["dc", "jx", "md", "nd", "ss"].includes(game)) {
        const filler = io(base);
        fillers.push(filler);
        const { token } = ok(await call(filler, "claim", { code, name: `Test ${filled}` }));
        await act(filler, token, "READY");
      } else {
        await act(host, owner.token, "ADD_BOT", game === "rk" ? { level: "easy" } : {});
      }
    }
    await act(host, owner.token, "READY");
    await act(original, guest.token, "READY");
    await act(host, owner.token, "START");
    const before = ok(await call(original, "join", { code, token: guest.token })).snapshot;
    assert(before.view);
    // 2026-12-12：本人在线时不弹框，直接提示名字被占用；原设备离线后由房主确认
    assert.match((await call(replacement, "claim", { code, name: " guest " })).error, /正在线上/);
    original.disconnect();
    await new Promise(resolve => setTimeout(resolve, 300));
    const offered = next(host, "seat:reclaim-offer");
    assert(ok(await call(replacement, "claim", { code, name: " guest " })).pending);
    const offer = await offered;
    assert.equal(offer.originalDevice, false);
    const accepted = next(replacement, "seat:reclaim-result");
    ok(await common(host, `seat:reclaim-decide:${game}`, { code, id: offer.id, allow: true }));
    const { token } = await accepted;
    assert(token && token !== guest.token);
    const after = ok(await call(replacement, "join", { code, token })).snapshot;
    assert.equal(after.mySeat, before.mySeat);
    assert.equal(after.nextSeq, before.nextSeq);
    if (before.version === after.version) assert.deepEqual(after.view, before.view);
    original.connect();
    await new Promise(resolve => original.once("connect", resolve));
    const revoked = await call(original, "join", { code, token: guest.token });
    assert.equal(revoked.replaced, true);
    assert.equal(revoked.snapshot.view, null);
    assert.match((await common(replacement, `room:dissolve:${game}`, { code })).error, /只有房主/);
    replacement.disconnect();
    await new Promise(resolve => setTimeout(resolve, 300));
    const offerBeforeDissolve = next(host, "seat:reclaim-offer");
    assert(ok(await call(probe, "claim", { code, name: "Guest" })).pending);
    await offerBeforeDissolve;
    const closed = next(original, `room:dissolved:${game}`);
    const canceled = next(probe, "seat:reclaim-result");
    ok(await common(host, `room:dissolve:${game}`, { code }));
    assert.equal((await closed).code, code);
    assert.equal((await canceled).error, "房间已解散");
    assert.equal((await call(probe, "join", { code })).ok, false);
    console.log(`PASS ${game}: active reclaim (host approval after old device left), seat and action sequence preserved, old credential revoked, host-only dissolve`);
  } finally {
    for (const socket of [host, original, replacement, probe, ...fillers]) socket.disconnect();
  }
}
