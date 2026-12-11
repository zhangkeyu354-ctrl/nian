import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { io } from "socket.io-client";

const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3256";
const candidates = io(base);
const call = (socket, event, request) => socket.timeout(5000).emitWithAck(event, request);
const ok = (r, label) => { assert(r.ok, `${label}: ${r.error}`); return r; };
function next(socket, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, receive); reject(Error(`Timed out: ${event}`)); }, 5000);
    function receive(value) { clearTimeout(timer); resolve(value); }
    socket.once(event, receive);
  });
}
const joinEvents = { dbd: "room:join", tp: "dp:join", fa: "dp:join" };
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
for (const game of selected.length ? selected : games) {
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
    const hostRoom = ok(await call(host, event, { code: hostSeat.code, token: hostSeat.token }), game);
    const version = ok(await call(host, `room:version:${game}`, { code: hostSeat.code }), game);
    assert.equal(typeof version.version, "number", `${game}: lightweight version`);
    const snapshot = hostRoom.snapshot ?? hostRoom.data;
    assert.notEqual(player(snapshot), null, `${game}: host is seated`);
    const blocked = await call(host, game === "hd" ? "hd:dissolve" : `room:dissolve:${game}`, { code: hostSeat.code, token: hostSeat.token });
    assert.equal(blocked.ok, false, `${game}: party game must not dissolve`);
    assert.match(blocked.error, /派对房/, game);
    let previous = ok(await call(old, event, { code: oldSeat.code, token: oldSeat.token }), game);
    if (active) {
      await startGame(game, host, hostSeat, old, oldSeat, snapshot);
      if (game === "xb") await new Promise(resolve => setTimeout(resolve, 50));
      previous = ok(await call(old, event, { code: oldSeat.code, token: oldSeat.token }), game);
      const match = previous.snapshot ?? previous.data;
      assert(match.view || (game === "ba" && match.round), `${game}: actual match must be running`);
    }
    // 2026-12-12：本人在线时不再弹框，直接告诉申请人名字被占用；同名加入要明确选择「接回」
    const busy = ok(await call(replacement, "party:join", { code: party.code, name: " gUeSt " }), game);
    assert.equal(busy.nameTaken, "gUeSt", game);
    assert.equal((await call(replacement, "party:join", { code: party.code, name: " gUeSt ", reclaim: true })).ok, false, game);
    old.disconnect();
    await new Promise(resolve => setTimeout(resolve, 300));
    const offer = next(host, "seat:reclaim-offer");
    assert(ok(await call(replacement, "party:join", { code: party.code, name: " gUeSt ", reclaim: true }), game).pending, game);
    const offered = await offer;
    assert(!offered.originalDevice, game);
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
    old.connect();
    await new Promise(resolve => old.once("connect", resolve));
    assert.equal((await call(old, "party:join", { code: party.code, token: member.token })).ok, false, game);
    const revoked = await call(old, event, { code: oldSeat.code, token: oldSeat.token });
    assert(!revoked.ok || revoked.replaced || player(revoked.snapshot ?? revoked.data) === null, game);
    if (active) {
      const before = previous.snapshot ?? previous.data;
      const after = recovered.snapshot ?? recovered.data;
      if (before.version === after.version) assert.deepEqual(after.view ?? after.round, before.view ?? before.round, `${game}: same private view`);
    }
    console.log(`PASS ${game}: ${active ? "active match, " : ""}party game protects room, rotates both credentials and preserves both seat IDs`);
  } finally { for (const socket of [host, old, replacement, ...fillers]) socket.disconnect(); }
}
