// Focused browser regression. Build first, then use local temporary room data;
// real engines finish matches under simulated bot actions, and two actual browser
// seats exercise return/settings/reconnect/next-start. No production connection.
import { chromium } from "playwright";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { UNRoomStore } from "../apps/server/src/un-rooms.ts";
import { CBRoomStore } from "../apps/server/src/cb-rooms.ts";
import { NMRoomStore } from "../apps/server/src/nm-rooms.ts";
import { KBRoomStore } from "../apps/server/src/kb-rooms.ts";
import { LTRoomStore } from "../apps/server/src/lt-rooms.ts";
import { LCRoomStore } from "../apps/server/src/lc-rooms.ts";
import { FcRooms } from "../apps/server/src/fc-rooms.ts";

const root = mkdtempSync(join(tmpdir(), "rematch-browser-"));
const out = process.env.REMATCH_OUT || "/tmp/rematch-shots";
mkdirSync(out, { recursive: true });
type Fixture = { id: string; code: string; tokens: string[]; control: string; checked: string };
const games = [
  { id: "un", Store: UNRoomStore, n: 3, settings: { type: "SET_RULES", rules: { target: 0 } }, control: 'button.un-mode.m-flip', checked: "aria-pressed" },
  { id: "cb", Store: CBRoomStore, n: 3, settings: { type: "SET_RULES", rules: { target: 50 } }, control: '[data-testid="cb-penalty-20"]', checked: "aria-pressed" },
  { id: "nm", Store: NMRoomStore, n: 4, settings: { type: "SET_END", end: { kind: "rounds", rounds: 1 } }, control: '[data-testid="nm-variant-expert"]', checked: "aria-pressed" },
  { id: "kb", Store: KBRoomStore, n: 4, settings: { type: "SET_SECONDS", seconds: 0 }, control: '[data-testid="kb-mode-team"]', checked: "aria-pressed" },
  { id: "lt", Store: LTRoomStore, n: 4, settings: { type: "SET_SECONDS", seconds: 0 }, control: '[data-testid="lt-mode-dice"]', checked: "aria-pressed" },
  { id: "lc", Store: LCRoomStore, n: 3, settings: { type: "SET_RULES", rules: { short: true } }, control: '[data-testid="lc-rule-blind"]', checked: "aria-checked" },
] as const;
const wanted = process.env.REMATCH_ONLY?.split(",");
const fixtures: Fixture[] = [];
for (const g of games) {
  if (wanted && !wanted.includes(g.id)) continue;
  const store = new g.Store(join(root, g.id)), r = store.create();
  // Shared adapter union: each chosen options action is paired with its own game.
  const act = (token: string, action: object) => r.lobby(token, action as never);
  const tokens = Array.from({ length: g.n }, (_, i) => r.claim("测试玩家" + (i + 1)));
  act(tokens[0], g.settings); act(tokens[0], { type: "START" });
  const people = structuredClone(r.file.players);
  // Only in this test fixture: execute the same legal server bot functions as
  // in production, then restore real players & tokens before loading UI.
  for (const p of r.file.players) Object.assign(p, { bot: g.id === "kb" ? "normal" : true });
  let t = Date.now();
  const a = r as typeof r & { tick?: (now: number) => boolean };
  for (let i = 0; i < 25000 && r.state!.phase !== "FINISHED"; i++) {
    t += 100000;
    if (!(a.tick?.(t))) r.botTick(t);
  }
  assert.equal(r.state!.phase, "FINISHED", g.id + " fixture incomplete");
  (r.file as { players: typeof people }).players = people;
  (store as any).save(r);
  fixtures.push({ id: g.id, code: r.code, tokens, control: g.control, checked: g.checked });
  console.log(g.id, "finished fixture", r.file.commands.length);
}
if (!wanted || wanted.includes("fc")) {
  let now = Date.now();
  const store = new FcRooms(join(root, "fc"), () => now), r = store.create(), seats = ["测试玩家1", "测试玩家2"].map(n => r.claim(n));
  r.connections.set(seats[0].playerId, 1);
  r.addBots(4); // six-player layout from the actual player report
  r.command(seats[0].playerId, { type: "SETTINGS", settings: { clock: 60 } }, false);
  r.command(seats[0].playerId, { type: "START" }, false);
  for (let i = 0; i < 60000 && r.phase !== "over"; i++) { now += 250; r.tick(); }
  assert.equal(r.phase, "over");
  r.save(); r.stop();
  fixtures.push({ id: "fc", code: r.code, tokens: seats.map(s => s.token), control: '[data-testid="fc-clock-150"]', checked: "aria-pressed" });
  console.log("fc finished fixture");
}
const finder = createServer(); finder.listen(0, "127.0.0.1"); await once(finder, "listening");
const port = (finder.address() as { port: number }).port; finder.close(); await once(finder, "close");
const base = "http://127.0.0.1:" + port;
const dataEnv = Object.fromEntries([...games.map(g => g.id), "fc"].map(id => [id.toUpperCase() + "_DATA_DIR", join(root, id)]));
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), args: ["--no-sandbox"] });
const child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(root, "dbd"), PARTY_DATA_DIR: join(root, "party"), WT_DISABLE: "1", ...dataEnv }, stdio: ["ignore", "ignore", "inherit"] });
let passed = 0;
try {
  let healthy = false;
  for (let i = 0; i < 160; i++) { try { if ((await fetch(base + "/api/health")).ok) { healthy = true; break; } } catch {} await new Promise(r => setTimeout(r, 250)); }
  assert(healthy, "local server failed to start");
  for (const f of fixtures) {
    const errors: string[] = [], A = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), B = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const contexts = [A, B];
    try {
      const pages = await Promise.all(contexts.map(async (c,i) => {
        await c.addInitScript(({id, code, token}) => { localStorage.setItem(id + "-seat-" + code, token); }, { id:f.id,code:f.code,token:f.tokens[i] });
        const p = await c.newPage(); p.on("pageerror", e => errors.push(e.message)); p.setDefaultTimeout(15000);
        await p.goto(base + "/?game=" + f.id + "&room=" + f.code);
        return p;
      }));
      const [a,b] = pages, opener = a.getByTestId(f.id === "fc" ? "fc-lobby" : f.id + "-reopen");
      await opener.waitFor(); await opener.scrollIntoViewIfNeeded();
      const direct = a.getByTestId(f.id+"-again"); await direct.waitFor();
      const check = async () => {
        const rect = await opener.boundingBox(), d = await direct.boundingBox();
        assert(rect && d && rect.width >= 44 && rect.height >= 40 && d.width >= 44 && d.height >= 40, "button hit targets");
        const {width,height} = a.viewportSize()!; assert(rect.x >= -1 && rect.x+rect.width <= width+1 && d.x >= -1 && d.x+d.width <= width+1, "button horizontally clipped");
        assert(rect.y >= -1 && rect.y+rect.height <= height+1 && d.y >= -1 && d.y+d.height <= height+1, "result controls not visible together");
      };
      await check(); await a.screenshot({path:join(out,f.id+"-result-390.png")});
      await a.setViewportSize({width:360,height:640}); await opener.scrollIntoViewIfNeeded(); await check(); await a.screenshot({path:join(out,f.id+"-result-360.png")});
      assert.equal(await b.getByTestId(f.id === "fc" ? "fc-lobby" : f.id+"-reopen").count(),0,"guest can reopen");
      await opener.click(); await a.getByTestId(f.id+"-start").waitFor();
      const sel = f.id === "fc" ? a.getByRole("button",{name:"2 分半",exact:true}) : a.locator(f.control);
      const peer = f.id === "fc" ? b.getByRole("button",{name:"2 分半",exact:true}) : b.locator(f.control);
      await peer.waitFor(); await sel.click();
      await a.waitForFunction(({id,ctrl,attr}) => {
        const el = id === "fc" ? [...document.querySelectorAll("button")].find(e=>e.textContent?.trim()==="2 分半") : document.querySelector(ctrl);
        return el?.getAttribute(attr)==="true";
      },{id:f.id,ctrl:f.control,attr:f.checked});
      await b.reload(); await peer.waitFor(); assert.equal(await peer.getAttribute(f.checked),"true");
      assert.equal(new URL(a.url()).searchParams.get("room"), f.code); assert.equal(new URL(b.url()).searchParams.get("room"),f.code);
      await a.screenshot({path:join(out,f.id+"-settings-360.png")});
      await a.getByTestId(f.id+"-start").click(); await a.getByTestId(f.id+"-start").waitFor({state:"hidden"});
      if (f.id === "fc") {
        await b.getByTestId("fc-table").waitFor();
        for (const [w,h] of [[1366,650],[1366,550],[1280,500],[1920,1080],[844,390],[390,844]]) {
          await b.setViewportSize({width:w,height:h}); await b.waitForTimeout(500);
          const past = b.getByTestId("fc-past");
          const box = await past.boundingBox();
          await b.screenshot({path:join(out,"fc-history-"+w+"x"+h+".png")});
          assert(box && box.y >= 0 && box.y+box.height <= h && box.x >= 0 && box.x+box.width <= w, "history button clipped at "+w+"x"+h+" "+JSON.stringify(box));
          const action = b.getByTestId("fc-go");
          if (await action.count()) { const r = await action.boundingBox(); assert(r && r.y >= 0 && r.y+r.height <= h && r.x >= 0 && r.x+r.width <= w, "game action clipped at "+w+"x"+h); }
          await past.click(); await b.getByRole("dialog",{name:"说过的话"}).waitFor();
          await b.getByRole("dialog",{name:"说过的话"}).getByRole("button",{name:"关闭"}).click();
          console.log("PASS fc history", w+"x"+h);
        }
      }
      assert.deepEqual(errors,[],"uncaught browser errors"); console.log("PASS",f.id,"two seats, 390/360 mobile; room & settings restored; next start");
      passed++;
    } finally { await A.close(); await B.close(); }
  }
} finally { await browser.close(); if (child.exitCode === null && child.signalCode === null) { child.kill("SIGTERM"); await once(child, "exit").catch(()=>{}); } rmSync(root,{recursive:true,force:true}); }
console.log("Passed",passed,"/",fixtures.length);
