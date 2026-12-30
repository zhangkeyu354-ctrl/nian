import { chromium, type WebSocketRoute } from "playwright";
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
let dropNext = false, dropped = 0, joinRequests = 0, incomingBytes = 0, outgoingBytes = 0, latency = 0, connections=0;
let currentRoute: WebSocketRoute | undefined, offline=false;
await guest.routeWebSocket(/socket\.io/, route => {
  if(offline){route.close({code:1001,reason:"test offline"}); return;}
  currentRoute=route; connections++;
  const server = route.connectToServer();
  route.onMessage(message => {
    outgoingBytes += typeof message === "string" ? Buffer.byteLength(message) : message.byteLength;
    if (typeof message === "string" && /\["ps:join"/.test(message)) joinRequests++;
    server.send(message);
  });
  server.onMessage(message => {
    incomingBytes += typeof message === "string" ? Buffer.byteLength(message) : message.byteLength;
    if (dropNext && typeof message === "string" && message.startsWith('42["ps:update"')) {
      dropNext = false;
      dropped++;
      return;
    }
    if(latency) setTimeout(()=>{ if(!offline && currentRoute===route) route.send(message); },latency); else route.send(message);
  });
});
const snap = (page: typeof host) => page.evaluate(() => JSON.parse(window.render_game_to_text?.() ?? "null"));
const version = async (page: typeof host) => (await snap(page)).version as number;
const catchesUp = async (target: number) => {
  await guest.waitForFunction(v => {
    const s = JSON.parse(window.render_game_to_text?.() ?? "null");
    return s?.version >= v;
  }, target, { timeout: 15_000 });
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

  const initialJoinRequests = joinRequests, initialIncomingBytes=incomingBytes, initialOutgoingBytes=outgoingBytes;
  latency=250;
  dropNext = true;
  const start=Date.now();
  await host.getByTestId("ps-add-bot").click();
  await guest.waitForTimeout(500);
  if (dropped !== 1) throw Error(`expected one dropped push, got ${dropped}`);
  await catchesUp(await version(host));
  const droppedRepairMs=Date.now()-start;
  await host.screenshot({ path: `${out}/host-after-drop.png` });
  await guest.screenshot({ path: `${out}/guest-after-drop.png` });

  dropNext = true;
  await guest.evaluate(() => Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" }));
  await host.getByTestId("ps-ready").click();
  await guest.waitForTimeout(30_000);
  await guest.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" }); document.dispatchEvent(new Event("visibilitychange")); });
  await catchesUp(await version(host));

  const beforeOfflineJoins=joinRequests, beforeOfflineConnections=connections, beforeOfflineIncoming=incomingBytes, beforeOfflineOutgoing=outgoingBytes;
  const oldSeat=(await snap(guest)).mySeat;
  offline=true;
  await guestContext.setOffline(true);
  await currentRoute?.close({code:1001,reason:"test network loss"});
  await host.getByTestId("ps-ready").click();
  await guest.waitForTimeout(10_000);
  const reconnectStart=Date.now();
  offline=false;
  await guestContext.setOffline(false);
  await catchesUp(await version(host));
  const reconnectMs=Date.now()-reconnectStart;
  await guest.waitForTimeout(750);
  if(connections<=beforeOfflineConnections) throw Error("network loss did not open a fresh websocket");
  if(joinRequests<=beforeOfflineJoins) throw Error("reconnect did not rejoin");
  if(process.env.EXPECT_SINGLE_JOIN==="1" && (initialJoinRequests!==1||joinRequests-beforeOfflineJoins!==1)) throw Error(`duplicate joins ${initialJoinRequests} / ${joinRequests-beforeOfflineJoins}`);
  if((await snap(guest)).mySeat!==oldSeat) throw Error("wrong reconnected seat");
  await guest.screenshot({path:`${out}/guest-after-network-recovery.png`});
  if (errors.length) throw Error(errors.join("\n"));
  console.log(JSON.stringify({ passed: ["drop-push", "visibility", "offline-10s"], dropped, initialJoinRequests, reconnectJoinRequests: joinRequests-beforeOfflineJoins,reconnectConnections:connections-beforeOfflineConnections,initialIncomingBytes,initialOutgoingBytes,reconnectIncomingBytes:incomingBytes-beforeOfflineIncoming,reconnectOutgoingBytes:outgoingBytes-beforeOfflineOutgoing, droppedRepairMs,reconnectMs,incomingBytes,outgoingBytes,hostVersion: await version(host), guestVersion: await version(guest) }));
} finally {
  await browser.close();
}
