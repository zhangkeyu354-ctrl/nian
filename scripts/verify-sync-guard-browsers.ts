import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.env.BASE ?? "http://127.0.0.1:3334";
const out = process.env.OUT ?? "tmp/sync-guard-browsers";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const context = async () => browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const hostContext = await context(), guestContext = await context();
const host = await hostContext.newPage(), guest = await guestContext.newPage();
const errors: string[] = [];
for (const page of [host, guest]) page.on("pageerror", e => errors.push(e.message));
let dropNext = false, dropped = 0;
await guest.routeWebSocket(/socket\.io/, route => {
  const server = route.connectToServer();
  server.onMessage(message => {
    if (dropNext && typeof message === "string" && message.startsWith('42["ps:update"')) {
      dropNext = false;
      dropped++;
      return;
    }
    route.send(message);
  });
});
const snap = (page: typeof host) => page.evaluate(() => JSON.parse(window.render_game_to_text?.() ?? "null"));
const version = async (page: typeof host) => (await snap(page)).version as number;
const catchesUp = async (target: number) => {
  await guest.waitForFunction(v => {
    const s = JSON.parse(window.render_game_to_text?.() ?? "null");
    return s?.version >= v;
  }, target, { timeout: 6_000 });
};
try {
  await host.goto(base + "/?game=ps");
  await host.getByTestId("ps-name").fill("房主");
  await host.getByTestId("ps-create").click();
  const code = (await host.getByTestId("ps-room-code").textContent())!.trim();
  await guest.goto(base + "/?game=ps&room=" + code);
  await guest.getByTestId("ps-name").fill("玩家");
  await guest.getByTestId("ps-claim").click();
  await guest.waitForFunction(() => JSON.parse(window.render_game_to_text?.() ?? "null")?.mySeat);

  dropNext = true;
  await host.getByTestId("ps-add-bot").click();
  await guest.waitForTimeout(500);
  if (dropped !== 1) throw Error(`expected one dropped push, got ${dropped}`);
  await catchesUp(await version(host));
  await host.screenshot({ path: `${out}/host-after-drop.png` });
  await guest.screenshot({ path: `${out}/guest-after-drop.png` });

  dropNext = true;
  await guest.evaluate(() => Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" }));
  await host.getByTestId("ps-ready").click();
  await guest.waitForTimeout(30_000);
  await guest.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" }); document.dispatchEvent(new Event("visibilitychange")); });
  await catchesUp(await version(host));

  await guestContext.setOffline(true);
  await host.getByTestId("ps-ready").click();
  await guest.waitForTimeout(10_000);
  await guestContext.setOffline(false);
  await catchesUp(await version(host));
  if (errors.length) throw Error(errors.join("\n"));
  console.log(JSON.stringify({ passed: ["drop-push", "visibility", "offline-10s"], dropped, hostVersion: await version(host), guestVersion: await version(guest) }));
} finally {
  await browser.close();
}
