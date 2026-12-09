import { DCRoom } from "../apps/server/src/dc-rooms.ts";
import { encryptorOf, viewForDC } from "../packages/decrypto/src/index.ts";
let t = 1e6; const clock = () => t;
const ok = (c: unknown, m: string) => { if (!c) throw Error("失败：" + m); };
for (const n of [4, 5, 6, 7, 8]) for (const mode of ["win", "miss", "tie"]) {
  const r = DCRoom.create("ABCD", "/tmp/dcr", { clock, allowFixedSeed: true });
  r.file.settings.count = n;
  const tok = Array.from({ length: n }, (_, i) => r.claim("P" + i).token);
  const seq = Array(n).fill(0);
  const act = (i: number, a: any) => r.action(tok[i], ++seq[i], a, t);
  const teams = r.file.players.map((p) => p.team);
  ok(teams.filter((x) => x === 0).length >= 2 && teams.filter((x) => x === 1).length >= 2, "自动分队");
  act(0, { type: "SHUFFLE_TEAMS" });
  for (let i = 0; i < n; i++) act(i, { type: "READY" });
  act(0, { type: "START", seed: 7 + n });
  const st = () => r.file.state!;
  const seatOf = (id: string) => r.file.players.findIndex((p) => p.id === id);
  let rounds = 0;
  while (st().phase !== "FINISHED" && st().phase !== "TIEBREAK") {
    rounds++;
    for (const tm of [0, 1] as const) act(encryptorOf(st(), tm), { type: "CLUE", clues: ["a", "b", "c"] });
    ok(st().phase === "GUESS", "进入猜测");
    for (const tm of [0, 1] as const) {
      const dec = st().teams[tm].members.find((m) => m !== encryptorOf(st(), tm))!;
      const code = st().codes[tm];
      const wrong = [code[1], code[0], code[2]];
      // 隐私：对手看不到本队密码
      for (const m of st().teams[1 - tm].members) { const vv = viewForDC(st(), m); ok(vv.myCode === null || vv.myCode === st().codes[1 - tm] || vv.myCode.join() === st().codes[1 - tm].join(), "隐私：只能看到本队密码"); ok(!JSON.stringify(vv).includes(JSON.stringify(st().teams[tm].words)), "隐私：看不到对手关键词"); }
      act(dec, { type: "DRAFT", kind: "decode", guess: [code[0], 0, 0] });
      act(dec, { type: "GUESS", kind: "decode", guess: mode === "miss" && tm === 1 ? wrong : code });
      if (st().round > 1) {
        const oc = st().codes[1 - tm];
        act(st().teams[tm].members[0], { type: "GUESS", kind: "intercept", guess: mode === "win" && tm === 0 ? oc : [oc[1], oc[0], oc[2]] });
      }
    }
    ok(st().phase === "RESULT", "揭晓 " + st().phase);
    if (rounds % 2) { t += 91_000; r.tick(t); } else for (let i = 0; i < n; i++) act(i, { type: "NEXT_ROUND" });
  }
  if (st().phase === "TIEBREAK") { act(0, { type: "TIEBREAK", words: ["x", "y", "z", "w"] }); t += 181_000; r.tick(t); }
  ok(st().phase === "FINISHED", "结束");
  const exp = mode === "win" ? 0 : mode === "miss" ? 0 : null;
  ok(st().winner === exp, `${n}人 ${mode} 胜者 ${st().winner} 预期 ${exp}`);
  ok(r.snapshot(tok[0], t).view!.allWords, "终局公开关键词");
  act(0, { type: "REMATCH" });
  ok(r.file.state === null && r.file.players.length === n, "再来一局");
  act(0, { type: "KICK", target: n - 1 });
  ok(r.file.players.length === n - 1, "踢人");
  console.log(`✓ ${n} 人 ${mode}：${rounds} 轮，${st === undefined ? "" : "结算正常"}`);
}
