import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";

const base = new URL(process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3400");
assert(base.hostname === "127.0.0.1" || base.hostname === "localhost");
const b = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ["--no-sandbox"] });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const deck = (p: Page) => p.locator(".mc-hand-card").evaluateAll(cards => cards.map(c => c.getAttribute("data-id")));
const state = (p: Page) => p.locator(".mc-layout").getAttribute("data-revision");
const tracks = new Map<Page, { mode: "dropSend" | "dropAck" | null; sendLost: number; ackLost: number }>();
async function browserSeat(name: string) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await c.addInitScript(n => {localStorage.setItem("zl:nickname", n);localStorage.setItem("scout-sound","off");}, name);
  const p = await c.newPage();
  const record = { mode: null, sendLost: 0, ackLost: 0 } as NonNullable<ReturnType<typeof tracks.get>>;
  tracks.set(p, record);
  // Local resilience fixture only: one normal outgoing game action or its receipt is dropped.
  // This does not mutate play data, intercept production, or hold any subsequent requests.
  await p.routeWebSocket(url => url.hostname === base.hostname && url.pathname.startsWith("/socket.io"), ws => {
    const server = ws.connectToServer();
    let receipt: string | undefined;
    ws.onMessage(frame => {
      const match = typeof frame === "string" ? /^42(\d+)\["scout:action",/.exec(frame) : null;
      if (record.mode && match) {
        const mode = record.mode; record.mode = null;
        if (mode === "dropSend") { record.sendLost++; return; }
        receipt = match[1];
      }
      server.send(frame);
    });
    server.onMessage(frame => {
      const ack = typeof frame === "string" ? /^43(\d+)\[/.exec(frame) : null;
      if (receipt && ack?.[1] === receipt) { receipt = undefined; record.ackLost++; return; }
      ws.send(frame);
    });
  });
  return p;
}
try {
  const host=await browserSeat("验证甲"),guest=await browserSeat("验证乙");
  await host.goto(base.origin+"/?game=scout");
  await host.getByLabel("你的昵称").fill("验证甲");
  await button(host,"创建马戏房").tap();
  const code = await host.getByTestId("scout-code").innerText();
  await guest.goto(base.origin+"/?game=scout&room="+code);
  await guest.getByLabel("入座昵称").fill("验证乙");
  await button(guest,"加入本桌").tap();
  await button(guest,"我准备好了").tap();
  await button(host,"开始演出").tap();
  await Promise.all([host,guest].map(p=>button(p,"锁定方向").tap()));
  await host.locator('.mc-layout[data-phase="play"]').waitFor();
  const isHost=await host.getByText("轮到你",{exact:true}).isVisible();
  const actor=isHost?host:guest;
  const other=isHost?guest:host;
  const record=tracks.get(actor)!;
  const before=await deck(actor);const rev=Number(await state(actor));
  await actor.locator(".mc-hand-card").first().tap();
  record.mode="dropSend";
  await button(actor,"演出").tap();
  try{await actor.locator(".mc-error").filter({hasText:"牌桌尚未确认这次操作"}).waitFor({timeout:14000})}
  catch(e){console.error({record, revision:await state(actor),status:await actor.locator(".mc-command").innerText(),error:await actor.locator(".mc-error").allTextContents()});throw e}
  assert.equal(record.sendLost,1);assert.deepEqual(await deck(actor),before);
  assert.equal(Number(await state(actor)),rev);
  assert.equal(await actor.locator(".mc-hand-card[aria-pressed=true]").count(),1,"操作失败不能悄悄丢掉选择");
  record.mode="dropAck";
  await button(actor,"演出").tap();
  await other.getByText("轮到你",{exact:true}).waitFor();
  await actor.getByText("动作已发送 · 等牌桌确认…",{exact:true}).waitFor({state:"hidden",timeout:14000});
  assert.equal(record.ackLost,1);assert.equal(Number(await state(actor)),rev+1);
  assert.deepEqual(await deck(actor),before.slice(1));
  assert.equal(await actor.locator(".mc-error").count(),0,"已生效的动作补读后不能继续误报失败");
  assert.equal(await other.locator(".mc-show-flight").evaluate(x=>x.getAnimations().length),0,"减动不播放飞牌");
  console.log(JSON.stringify({lostSend:record.sendLost,lostReceipt:record.ackLost,selectedAfterUnsent:1,showVersionDelta:1,drawAnimationsWithReduce:0,stableHand:true,secondClientTurn:true}));
} finally { await b.close(); }
