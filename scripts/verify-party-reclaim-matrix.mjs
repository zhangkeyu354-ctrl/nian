import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io } from "socket.io-client";

const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3256";
const candidates = io(base);
const deferredRotation = new Set(["ek", "itb"]);
const call = (socket, event, request) => socket.timeout(5000).emitWithAck(event, request);
const ok = (r, label) => { assert(r.ok, `${label}: ${r.error}`); return r; };
function next(socket, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, receive); reject(Error(`Timed out: ${event}`)); }, 5000);
    function receive(value) { clearTimeout(timer); resolve(value); }
    socket.once(event, receive);
  });
}
const joinEvents = { dbd: "room:join", tp: "dp:join", fa: "dp:join", di: "di:enter" };
const deferredCopy = /^请等本局结束后再认领(?:房间座位|派对座位)$/;
const viewOf = reply => reply.snapshot ?? reply.data;
const connect = socket => {
  const connected = next(socket, "connect");
  socket.connect();
  return connected;
};
async function joinChild(game, socket, seat) {
  if (game !== "itb") {
    const event = joinEvents[game] ?? `${game}:join`;
    return ok(await call(socket, event, { code: seat.code, token: seat.token }), game);
  }
  // ITB has a pushed snapshot rather than room:version / an inline join view.
  const view = next(socket, "itb:snapshot");
  ok(await call(socket, "itb:join", { code: seat.code, token: seat.token }), game);
  const snapshot = await view;
  assert.equal(snapshot.code, seat.code, game);
  assert.equal(snapshot.self, seat.playerId, game);
  return { snapshot };
}
const player = snapshot => snapshot?.mySeat ?? snapshot?.me ?? snapshot?.self ?? null;
const activeGames = new Set(["rr", "kb", "bf", "ta", "dm", "ba", "cs", "tp", "fa", "xb", "wt"]);
async function startGame(game, host, hostSeat, old, oldSeat, snapshot) {
  const { code, token } = hostSeat;
  if (["rr", "kb", "bf", "ta"].includes(game)) {
    if (game === "bf") {
      ok(await call(host, "bf:lobby", { code, token, action: { type: "PICK", race: "troll", cls: "warrior" } }), game);
      ok(await call(old, "bf:lobby", { code, token: oldSeat.token, action: { type: "PICK", race: "elf", cls: "mage" } }), game);
    }
    ok(await call(host, `${game}:lobby`, { code, token, action: { type: "START" } }), game);
  } else if (game === "dm") {
    ok(await call(host, "dm:action", { code, token, version: snapshot.version, action: { type: "START" } }), game);
  } else if (game === "cs") {
    ok(await call(host, "cs:lobby", { code, token, action: { type: "start" } }), game);
  } else if (game === "tp" || game === "fa") {
    ok(await call(host, "dp:action", { code, token, op: randomUUID(), scope: "lobby", action: { type: "START" } }), game);
  } else if (game === "xb") {
    ok(await call(host, "xb:command", { command: { type: "START" } }), game);
  } else if (game === "wt") {
    ok(await call(host, "wt:action", { code, request: { requestId: randomUUID(), version: snapshot.version, action: { type: "START" } } }), game);
  }
}
let games;
try {
  games = ok(await call(candidates, "party:create", { name: "Probe" }), "candidate registry").snapshot.games.map(entry => entry.game);
} finally { candidates.disconnect(); }
const selected = process.argv.slice(2);
assert(selected.every(game => games.includes(game)), "未知或未接入房间的游戏代号");
const expected = [...new Set(selected.length ? selected : games)];
const summary = { requested: expected.length, protectedRotations: 0, withheldWithOriginalSeat: 0, activeRotations: 0, failed: [] };
for (const game of expected) {
  const trace = stage => { if (process.env.RECLAIM_TRACE === "1") console.log(game, stage); };
  const host = io(base), old = io(base), replacement = io(base);
  const fillers = [];
  try {
    const party = ok(await call(host, "party:create", { name: "Host" }), game);
    trace("party created");
    const member = ok(await call(old, "party:join", { code: party.code, name: "Guest" }), game);
    trace("guest joined");
    const active = process.env.ACTIVE_MATCH === "1" && activeGames.has(game);
    const option = party.snapshot.games.find(config => config.game === game);
    if (active && !option.bots) for (let i = 2; i < option.min; i++) {
      const filler = io(base);
      fillers.push(filler);
      ok(await call(filler, "party:join", { code: party.code, name: `Test ${i}` }), game);
    }
    const hostEntry = next(host, "party:enter"), guestEntry = next(old, "party:enter");
    ok(await call(host, "party:start", { code: party.code, token: party.token, game, addBots: active && option.bots }), game);
    trace("game started");
    const [hostSeat, oldSeat] = await Promise.all([hostEntry, guestEntry]);
    trace("entries received");
    const event = joinEvents[game] ?? `${game}:join`;
    const hostRoom = await joinChild(game, host, hostSeat);
    const snapshot = viewOf(hostRoom);
    assert.notEqual(player(snapshot), null, `${game}: host is seated`);
    let previous = await joinChild(game, old, oldSeat);
    assert.notEqual(player(viewOf(previous)), null, `${game}: guest is seated`);
    if (game === "itb") {
      const blocked = await call(replacement, "itb:join", { code: hostSeat.code, name: "未入原房测试者" });
      assert.equal(blocked.ok, false, `${game}: legacy join must not bypass room membership`);
      assert.match(blocked.error, /^请从原(?:房间|派对房)进入这桌$/, game);
    } else {
      const version = ok(await call(host, `room:version:${game}`, { code: hostSeat.code }), game);
      assert.equal(typeof version.version, "number", `${game}: lightweight version`);
      const dissolve = game === "hd" ? "hd:dissolve" : `room:dissolve:${game}`;
      for (const [actor, seat] of [[old, oldSeat], [host, hostSeat]]) {
        const blocked = await call(actor, dissolve, { code: seat.code, token: seat.token, version: version.version });
        assert.equal(blocked.ok, false, `${game}: direct child dissolve must be refused for guest and host`);
        assert.match(blocked.error, /房|派对|解散/, game);
      }
      // Do not reduce a protection test to matching an error string: the room and both valid seats must survive.
      const after = await joinChild(game, old, oldSeat);
      assert.equal(player(viewOf(after)), player(viewOf(previous)), `${game}: ordinary dissolve left the expected active seat`);
      previous = after;
    }
    for (const [socket, owner, originalSeat] of [[host, party, hostSeat], [old, member, oldSeat]]) {
      const bound = ok(await call(socket, "party:sync", { code: party.code, token: owner.token }), game);
      assert.equal(bound.enter.code, originalSeat.code, game);
      assert.equal(bound.enter.playerId, originalSeat.playerId, game);
    }
    if (active) {
      await startGame(game, host, hostSeat, old, oldSeat, snapshot);
      if (game === "xb") await new Promise(resolve => setTimeout(resolve, 50));
      previous = await joinChild(game, old, oldSeat);
      const match = previous.snapshot ?? previous.data;
      assert(match.view || (game === "ba" && match.round), `${game}: actual match must be running`);
    }
    // 2026-12-12：本人在线时不再弹框，直接告诉申请人名字被占用；同名加入要明确选择「接回」
    const busy = ok(await call(replacement, "party:join", { code: party.code, name: " gUeSt " }), game);
    assert.equal(busy.nameTaken, "gUeSt", game);
    assert.equal((await call(replacement, "party:join", { code: party.code, name: " gUeSt ", reclaim: true })).ok, false, game);
    old.disconnect();
    await new Promise(resolve => setTimeout(resolve, 300));
    if (deferredRotation.has(game)) {
      const offers = [], results = [];
      const recordOffer = v => { offers.push(v); };
      const recordResult = v => { results.push(v); };
      host.on("seat:reclaim-offer", recordOffer);
      replacement.on("seat:reclaim-result", recordResult);
      try {
        const denied = await call(replacement, "party:join", { code: party.code, name: " gUeSt ", reclaim: true });
        assert.equal(denied.ok, false, `${game}: active child without rotation adapter must refuse cross-device replacement`);
        assert.match(denied.error, deferredCopy, game);
        await connect(old);
        const original = ok(await call(old, "party:join", { code: party.code, token: member.token }), game);
        assert.equal(original.memberId, member.memberId, game);
        assert.equal(original.enter.playerId, oldSeat.playerId, game);
        assert.equal(original.enter.token, oldSeat.token, game);
        const child = await joinChild(game, old, original.enter);
        assert.equal(player(viewOf(child)), player(viewOf(previous)), game);
        assert.deepEqual(offers, [], `${game}: refusing replacement does not ask the host`);
        assert.deepEqual(results, [], `${game}: refusing replacement does not hand out a result`);
      } finally {
        host.off("seat:reclaim-offer", recordOffer);
        replacement.off("seat:reclaim-result", recordResult);
      }
      // The non-rotatable child is no longer bound after the host takes everyone back; reclaim may then be approved.
      const back = { code: party.code, token: party.token };
      if (game === "ek") {
        const noConfirmation = await call(host, "party:back", back);
        assert.equal(noConfirmation.ok, false, game);
        assert.match(noConfirmation.error, /^请先确认结束整桌炸弹猫/, game);
        ok(await call(host, "party:back", { ...back, endEkCode: hostSeat.code }), game);
      } else {
        ok(await call(host, "party:back", back), game);
      }
      const parentOnly = ok(await call(old, "party:sync", { code: party.code, token: member.token }), game);
      assert.equal(parentOnly.enter, null, game);
      old.disconnect();
      await new Promise(resolve => setTimeout(resolve, 300));
      const parentOffer = next(host, "seat:reclaim-offer");
      assert(ok(await call(replacement, "party:join", { code: party.code, name: " gUeSt ", reclaim: true }), game).pending, game);
      const offered = await parentOffer;
      assert.equal(offered.originalDevice, false, game);
      assert.equal((await call(replacement, "seat:reclaim-decide:party", { ...offered, allow: true })).ok, false, game);
      const done = next(replacement, "seat:reclaim-result");
      ok(await call(host, "seat:reclaim-decide:party", { ...offered, allow: true }), game);
      const { token } = await done;
      assert(token && token !== member.token, game);
      const fromLobby = ok(await call(replacement, "party:join", { code: party.code, token }), game);
      assert.equal(fromLobby.memberId, member.memberId, game);
      assert.equal(fromLobby.enter, null, game);
      await connect(old);
      assert.equal((await call(old, "party:join", { code: party.code, token: member.token })).ok, false, game);
      summary.withheldWithOriginalSeat++;
      console.log(`PASS_POLICY ${game}: cross-device replacement refused while child is bound, original child seat preserved, approved lobby reclaim works after returning`);
      continue;
    }
    const offer = next(host, "seat:reclaim-offer");
    assert(ok(await call(replacement, "party:join", { code: party.code, name: " gUeSt ", reclaim: true }), game).pending, game);
    const offered = await offer;
    assert.equal(offered.originalDevice, false, game);
    assert.equal((await call(replacement, "seat:reclaim-decide:party", { ...offered, allow: true })).ok, false, `${game}: applicant cannot approve their own request`);
    const approved = next(replacement, "seat:reclaim-result");
    ok(await call(host, "seat:reclaim-decide:party", { ...offered, allow: true }), game);
    const { token } = await approved;
    assert(token && token !== member.token, game);
    const current = ok(await call(replacement, "party:join", { code: party.code, token }), game);
    assert.equal(current.memberId, member.memberId, game);
    assert.equal(current.enter.playerId, oldSeat.playerId, game);
    assert.notEqual(current.enter.token, oldSeat.token, game);
    const recovered = ok(await call(replacement, event, { code: current.enter.code, token: current.enter.token }), game);
    assert.notEqual(player(recovered.snapshot ?? recovered.data), null, game);
    assert.equal(player(recovered.snapshot ?? recovered.data), player(previous.snapshot ?? previous.data), game);
    await connect(old);
    assert.equal((await call(old, "party:join", { code: party.code, token: member.token })).ok, false, game);
    const revoked = await call(old, event, { code: oldSeat.code, token: oldSeat.token });
    assert(!revoked.ok || revoked.replaced || player(revoked.snapshot ?? revoked.data) === null, game);
    if (active) {
      const before = previous.snapshot ?? previous.data;
      const after = recovered.snapshot ?? recovered.data;
      if (before.version === after.version) assert.deepEqual(after.view ?? after.round, before.view ?? before.round, `${game}: same private view`);
    }
    summary.protectedRotations++;
    if (active) summary.activeRotations++;
    console.log(`PASS_ROTATION ${game}: ${active ? "active match, " : ""}child protected, both credentials revoked, both seat IDs preserved`);
  } catch (error) {
    summary.failed.push(game);
    console.error(`FAIL ${game}: ${error?.stack ?? error}`);
  } finally { for (const socket of [host, old, replacement, ...fillers]) socket.disconnect(); }
}

console.log(`SUMMARY ${JSON.stringify(summary)}`);
if (summary.failed.length || summary.protectedRotations + summary.withheldWithOriginalSeat !== summary.requested) process.exitCode = 1;
