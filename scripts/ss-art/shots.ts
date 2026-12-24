/** 截各阶段的画面，不用真的打一局。先 npm run build。
 *  N=5 SIZE=390x844,844x390 ONLY=bribe,pack OUT=/tmp/ss PW_CHROME=... npx tsx scripts/ss-art/shots.ts */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { SSRoom } from "../../apps/server/src/ss-rooms.ts";
import { createSS, reduceSS, type EventId, type SSState } from "../../packages/soda-smugglers/src/index.ts";

const n = Number(process.env.N ?? 5), out = process.env.OUT ?? "output/playwright/ss-shots", port = 4100 + (process.pid % 800);
const sizes = (process.env.SIZE ?? "390x844").split(",").map((x) => x.split("x").map(Number)), only = process.env.ONLY?.split(",");
const NAMES = ["无根生", "阿青", "老猫", "小满同学", "大橘", "Momo", "九月", "豆包"].slice(0, n);
const root = mkdtempSync(join(tmpdir(), "ss-shots-")), data = join(root, "ss");
mkdirSync(data); mkdirSync(out, { recursive: true });

type Step = (s: SSState, act: (type: string, actor: number, more?: object) => void) => void;
/** 每个场面：谁在看、怎么走到那一步、进页面后再点什么 */
const packAll: Step = (s, act) => { for (let i = 1; i < n; i++) { const h = s.players[i].hand; act("SUBMIT", i, { luggage: h.slice(0, 2), bribe: h[2] }); } };
const toArrest: Step = (s, act) => { packAll(s, act); act("ADVANCE", 0); act("INSPECT", 0, { target: 1, index: 0 }); act("TO", 0, { phase: "ARREST" }); };
const scenes: Record<string, { seat: number; go?: Step; event?: EventId; lobby?: boolean; click?: string[]; wait?: number; frames?: number[] }> = {
  lobby: { seat: 0, lobby: true },
  intro: { seat: 0, wait: 900 },
  pack: { seat: 1, click: ["intro"] },
  packing: { seat: 1, click: ["intro", ".ss-card >> nth=0", ".ss-card >> nth=1"] },
  watch: { seat: 0, click: ["intro"] },
  bribe: { seat: 0, go: packAll, click: ["ss-public-bribe-2"] },
  event: { seat: 0, go: packAll, event: "night" },
  inspect: { seat: 0, go: (s, act) => { packAll(s, act); act("ADVANCE", 0); }, click: ["ss-box-2-0"] },
  inspectShow: { seat: 0, go: (s, act) => { packAll(s, act); act("ADVANCE", 0); }, click: ["ss-box-2-0", ".ss-primary"], frames: [700, 1900] },
  traveler: { seat: 1, go: toArrest },
  arrest: { seat: 0, go: toArrest, click: ["ss-public-bribe-2", ".ss-primary"], frames: [500, 1500, 3000] },
  bribeShow: { seat: 0, go: packAll, click: ["ss-public-bribe-2", ".ss-primary"], frames: [600, 2700] },
  roundEnd: { seat: 0, go: (s, act) => { toArrest(s, act); act("ARREST", 0, { target: 2 }); act("TO", 0, { phase: "ROUND_END" }); } },
  final: { seat: 0, go: (s, act) => { toArrest(s, act); act("TO", 0, { phase: "ROUND_END" }); }, wait: 1500 },
};
const rooms: { name: string; code: string; token: string; at: number }[] = [];
// 点过按钮的房间会往前走，所以每种屏幕各开一间
sizes.forEach((_, at) => Object.entries(scenes).forEach(([name, sc], k) => {
  if (only && !only.includes(name)) return;
  const code = "SH" + "ABCDEFGHJKLMNPQRST"[k] + (at + 2), room = SSRoom.create(code, data);
  room.file.count = n;
  const seats = NAMES.map((x) => room.claim(x));
  if (sc.lobby) room.file.players.forEach((p, i) => { p.ready = i % 2 === 1; });
  else {
    let s = createSS(NAMES, { seed: 7, seconds: 60, firstGuard: 0, now: Date.now() });
    if (sc.event) for (let seed = 1; s.event !== sc.event; seed++) s = createSS(NAMES, { seed, seconds: 60, events: true, firstGuard: 0, now: Date.now() });
    const act = (type: string, actor: number, more: { phase?: string } = {}): void => {
      if (type === "TO") { if (s.phase !== more.phase) { act("ADVANCE", actor); act("TO", actor, more); } return; }
      s = reduceSS(s, { type, actor, seq: (s.seq[actor] ?? 0) + 1, now: Date.now(), ...more } as never); };
    sc.go?.(s, act);
    if (name === "final") s.phase = "FINISHED";
    s.deadline = name === "final" ? null as never : Date.now() + 600_000;
    room.file.state = s; room.file.seconds = 60; room.file.events = !!sc.event;
  }
  room.save();
  rooms.push({ name, code, token: seats[sc.seat].token, at });
}));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", SS_DATA_DIR: data, DBD_DATA_DIR: join(root, "dbd"), WT_DISABLE: "1" }, stdio: "ignore" });
const base = `http://127.0.0.1:${port}`;
try {
  for (let i = 0; i < 400; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
  await Promise.all(sizes.map(async ([width, height], k) => { for (const { name, code, token } of rooms.filter((r) => r.at === k)) {
    const sc = scenes[name], c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 900 ? 2 : 1 });
    await c.addInitScript(({ code, token }) => localStorage.setItem("ss:" + code, token), { code, token });
    const p = await c.newPage();
    p.setDefaultTimeout(6000);
    p.on("pageerror", (e) => console.error(name, String(e)));
    try {
      await p.goto(`${base}/?game=ss&room=${code}`);
      await p.waitForTimeout(sc.wait ?? 700);
      for (const x of sc.click ?? []) { await (x === "intro" ? p.getByTestId("ss-identity-close") : /[. ]/.test(x) ? p.locator(x) : p.getByTestId(x)).click(); await p.waitForTimeout(150); }
      let at = 0;
      for (const f of sc.frames ?? [500]) { await p.waitForTimeout(f - at); at = f; await p.screenshot({ path: `${out}/${name}${sc.frames ? "-" + f : ""}_${width}x${height}_${n}.png` }); }
    } catch (e) { console.error("失败", name, width, String(e).split("\n")[0]); await p.screenshot({ path: `${out}/${name}-fail_${width}x${height}_${n}.png` }); }
    await c.close();
  } }));
  await browser.close();
} finally { server.kill(); }
