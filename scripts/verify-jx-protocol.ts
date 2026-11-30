import { io } from "socket.io-client";
const url = "http://127.0.0.1:3911";
const N = 5;
const sockets = Array.from({ length: N }, () => io(url, { transports: ["websocket"] }));
const req = (s: any, ev: string, d: any): Promise<any> => new Promise((r) => { const t0 = Date.now(); if (process.env.TRACE) console.log("REQ", Date.now() % 100000, ev, d.action?.type ?? ""); const to = setTimeout(() => console.log("NOANSWER", ev, JSON.stringify(d).slice(0,200)), 3000); s.emit(ev, d, (x: any) => { clearTimeout(to); if (process.env.TRACE) console.log("ACK", Date.now() % 100000, ev, x?.ok, x?.error ?? ""); const dt = Date.now() - t0; if (dt > 100 && process.env.DBG) console.log("SLOW", ev, d.action?.type, dt); r(x); }); });
const tokens: string[] = []; const seqs: number[] = []; let code = "";
let snaps: any[] = [];
const settle = () => new Promise((r) => setTimeout(r, 15));
sockets.forEach((s, i) => { s.on("jx:update", (x: any) => (snaps[i] = x)); s.on("disconnect", (why: any) => console.log("DISCONNECT", i, why)); });
const act = async (i: number, action: any) => {
  const a = await req(sockets[i], "jx:action", { code, token: tokens[i], version: 0, seq: ++seqs[i], action });
  if (!a.ok) throw Error(`p${i} ${action.type}: ${a.error}`);
  snaps[i] = a.snapshot; return a.snapshot;
};
await new Promise((r) => setTimeout(r, 500));
code = (await req(sockets[0], "jx:create", {})).code;
for (let i = 0; i < N; i++) { await req(sockets[i], "jx:join", { code }); const c = await req(sockets[i], "jx:claim", { code, name: "玩家" + (i + 1) }); if (i === 0) { tokens[0] = c.token; seqs[0] = 0; await act(0, { type: "SET_SETTINGS", count: N }); } else { tokens[i] = c.token; seqs[i] = 0; } }
for (let i = 0; i < N; i++) await act(i, { type: "READY" });
await act(0, { type: "START", seed: 42 });
const common = ["苹果", "香蕉", "西瓜"];
for (let round = 1; round <= 3; round++) {
  for (let t = 0; t < 3; t++) {
    const v = (await settle(), snaps[0].view); await act(v.chooser, { type: "CHOOSE_TOPIC", index: 0 });
    for (let i = 0; i < N; i++) await act(i, { type: "SUBMIT", answers: [0, 1, 2].map((k) => ({ cell: t * 3 + k, text: t === 0 && k === 0 ? common[0] : t === 1 && k === 0 && i < 2 ? "番茄" : `r${round}p${i}t${t}k${k}` })) });
  }
  let guard = 0;
  while (guard++ < 200) {
    const cur = (await settle(), snaps[0].view);
        if (cur.phase === "ROUND_END" || cur.phase === "FINISHED") break;
    if (cur.phase === "CALL") {
      const a = cur.active;
      const sv = snaps[a].view;
      if (sv.callable.length) await act(a, { type: "CALL", cell: sv.callable[0] }); else await act(a, { type: "PASS_CALL" });
    } else if (cur.phase === "MATCH") {
      for (let i = 0; i < N; i++) if (i !== cur.call.seat && !cur.call.done.includes(i)) { await act(i, { type: "CLAIM", cell: null }); break; }
    }
  }
  const v = (await settle(), snaps[0].view);
  console.log("round", round, v.phase, "scores", v.scores[round - 1].map((x: any) => x.total).join(","), "totals", v.totals.join(","));
  if (round < 3) for (let i = 0; i < N; i++) await act(i, { type: "NEXT_ROUND" });
}
console.log("final", (await settle(), snaps[0].view).phase);
process.exit(0);
