// 深海任务：几个人同一瞬间点「同意」「传牌」都要算数，过期的旧票不能算。DS_URL 指服务地址
import assert from "node:assert/strict";
import { io } from "socket.io-client";
import { setTimeout as pause } from "node:timers/promises";
const url = new URL("/deep-sea", process.env.DS_URL ?? "http://127.0.0.1:3311").href, seats = Array.from({ length: 3 }, () => io(url, { autoConnect: false, forceNew: true })), st: any[] = [];
let code = "";
const until = async (t: () => boolean) => { for (let i = 0; i < 160; i++) { if (t()) return; await pause(50); } throw Error("等不到"); };
const act = (i: number, action: string, card = "", from = st[i]) => seats[i].timeout(8000).emitWithAck("act", { version: from.version, step: from.step, action, card });
try {
  for (const [i, s] of seats.entries()) { s.on("table", (d) => (st[i] = d)); s.connect(); code = (await s.timeout(8000).emitWithAck("enter", { code, n: 3 })).code; }
  await until(() => st.filter((x) => x?.game).length === 3);
  while (st[0].game.phase === "draft") { const v = st[0].version, t = st[0].game.turn; assert(await act(t, "accept")); await until(() => st.every((x) => x.version > v)); }
  assert.equal(st[0].game.phase, "play");
  assert(await act(0, "rescue", "left")); await until(() => st.every((x) => x.game.phase === "vote"));
  const old = st.map((x) => x);
  assert.deepEqual(await Promise.all([act(1, "cancel"), act(2, "play", "x1")]), [true, false]); await until(() => st.every((x) => x.game.phase === "play"));
  assert(await act(0, "rescue", "right")); await until(() => st.every((x) => x.game.phase === "vote"));
  assert.equal(await act(1, "agree", "", old[1]), false, "上一次提议的票不能算到这一次");
  assert.deepEqual(await Promise.all([act(1, "agree"), act(2, "agree")]), [true, true]); await until(() => st.every((x) => x.game.phase === "exchange"));
  const give = st.map((x) => x.game.hand.find((c: string) => c[0] !== "s"));
  assert.deepEqual(await Promise.all(give.map((c, i) => act(i, "give", c))), [true, true, true]); await until(() => st.every((x) => x.game.phase === "play"));
  for (const [i, c] of give.entries()) assert(!st[i].game.hand.includes(c));
  console.log("PASS 同时同意、同时传牌都成，旧票不算");
} finally { seats.forEach((s) => s.disconnect()); }
