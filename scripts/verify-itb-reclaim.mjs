import assert from "node:assert/strict";
import { io } from "socket.io-client";

// 2026-12-15：我是大老板普通房以前用同名再进会多开一个同名座位（刷新丢凭证就被算成第二、第三个人）。
// 现在和其他游戏同一套规则：本人在线直接说名字被占用；离线由房主确认接回原座位，人数不变。
const base = process.env.RECLAIM_TEST_URL ?? process.env.REJOIN_URL ?? "http://127.0.0.1:3271";
const call = (s, e, r) => s.timeout(5000).emitWithAck(e, r);
const next = (s, e) => new Promise((res, rej) => { const t = setTimeout(() => rej(Error("等不到 " + e)), 5000); s.once(e, v => { clearTimeout(t); res(v); }); });
const snapOf = async s => { const v = next(s, "itb:snapshot"); return v; };
const host = io(base), guest = io(base), again = io(base), stranger = io(base);
try {
  const room = await call(host, "itb:create", { name: "房主" });
  assert(room.ok, room.error);
  const seat = await call(guest, "itb:join", { code: room.code, name: "阿花" });
  assert(seat.ok, seat.error);
  // 同设备刷新：带凭证回原座位
  const back = await call(guest, "itb:join", { code: room.code, token: seat.token });
  assert.equal(back.id, seat.id);
  // 本人在线时同名再进：拒绝，不开新座位
  const busy = await call(again, "itb:join", { code: room.code, name: " 阿花 " });
  assert.equal(busy.ok, false); assert.match(busy.error, /正在线上/);
  // 本人离线后同名再进：等房主确认
  guest.disconnect();
  await new Promise(r => setTimeout(r, 300));
  const offer = next(host, "seat:reclaim-offer");
  const pending = await call(again, "itb:join", { code: room.code, name: "阿花" });
  assert(pending.ok && pending.pending, JSON.stringify(pending));
  const offered = await offer;
  const result = next(again, "seat:reclaim-result");
  assert((await call(host, "seat:reclaim-decide:itb", { code: room.code, id: offered.id, allow: true })).ok);
  const { token } = await result;
  assert(token && token !== seat.token);
  const snap = snapOf(again);
  const rejoined = await call(again, "itb:join", { code: room.code, token });
  assert.equal(rejoined.id, seat.id, "接回的是原座位");
  const view = await snap;
  assert.deepEqual(view.players.map(p => p.name), ["房主", "阿花"], "人数不变，没有第二个阿花");
  // 旧凭证作废
  guest.connect(); await new Promise(r => guest.once("connect", r));
  const old = await call(guest, "itb:join", { code: room.code, token: seat.token, name: "阿花" });
  assert.equal(old.ok, false, "旧凭证 + 同名不能再开座位（本人在线）");
  // 不同名字的新朋友照常入座
  const friend = await call(stranger, "itb:join", { code: room.code, name: "小明" });
  assert(friend.ok && friend.id !== seat.id);
  console.log("PASS itb: 同名不再多开座位，刷新回原座位，换设备需房主确认");
} finally { for (const s of [host, guest, again, stranger]) s.disconnect(); }
