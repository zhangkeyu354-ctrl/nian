import { chromium, type Page } from "playwright";
import { strict as assert } from "node:assert";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), headless: true, args: ["--no-sandbox"] });
const errors: string[] = [];
const open = (p: Page) => p.getByRole("button", { name: "房间聊天", exact: true }).click();
const close = (p: Page) => p.getByRole("button", { name: "关闭聊天", exact: true }).click();
const list = (p: Page) => p.locator(".party-chat-sheet .party-messages");
const send = async (p: Page, text: string) => {
  const panel = p.getByRole("dialog", { name: "房间聊天" });
  await panel.getByPlaceholder("说点什么…").fill(text);
  await panel.getByRole("button", { name: "发送", exact: true }).click();
};
const has = (p: Page, text: string) => list(p).locator("p").filter({ hasText: text }).waitFor({ timeout: 2000 });
const atBottom = (p: Page) => p.waitForFunction(() => {
  const e = document.querySelector(".party-chat-sheet .party-messages");
  return e && e.scrollHeight - e.clientHeight - e.scrollTop < 4;
});
try {
  for (const mode of ["text", "voice"] as const) {
    const ctxA = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const ctxB = await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
    try {
      const a = await ctxA.newPage(), b = await ctxB.newPage();
      await ctxA.addInitScript(() => localStorage.setItem("party-name", "聊天甲"));
      await ctxB.addInitScript(() => localStorage.setItem("party-name", "聊天乙"));
      for (const p of [a,b]) p.on("pageerror", e => errors.push(e.message));
      await a.goto(base + "/?party=new&choose=1");
      if(mode === "voice") await a.getByRole("radio", {name:/语音房/}).check();
      await a.getByRole("button", {name: mode === "text" ? "创建文字房" : "闭麦加入（只听）", exact:true}).click();
      await a.locator(".party-lobby").waitFor();
      const code = new URL(a.url()).searchParams.get("party"); assert(code);
      await b.goto(base + "/?party=" + code + "&invite=1");
      await b.getByRole("button", {name: mode === "text" ? "加入文字房" : "闭麦加入（只听）",exact:true}).click();
      await b.locator(".party-lobby").waitFor();
      await Promise.all([open(a), open(b)]);
      console.log(`JOINED ${mode} ${code}`);
      for (let i=1; i<=50; i++) {
        const text = `聊天编号 ${String(i).padStart(3,"0")}`;
        await send(i%2 ? a : b, text);
        await Promise.all([has(a,text),has(b,text)]);
      }
      await atBottom(a); await atBottom(b);
      await close(b);
      await send(a,"滚动记录五十一");
      await has(a,"滚动记录五十一");
      await b.locator(".party-chat-fab.has-unread").getByText("1",{exact:true}).waitFor({timeout:2000});
      await open(b); await has(b,"滚动记录五十一"); await atBottom(b);
      // Reading older messages should not jump to bottom when a new message arrives.
      await list(b).evaluate(e => {e.scrollTop = 0; e.dispatchEvent(new Event("scroll",{bubbles:true}));});
      await send(a,"滚动记录五十二");
      await has(a,"滚动记录五十二"); await has(b,"滚动记录五十二");
      assert((await list(b).evaluate(e=>e.scrollTop)) < 5);
      await close(b); await open(b); await atBottom(b);
      assert.equal(await list(b).locator("p").count(),50);
      await b.reload(); await b.locator(".party-lobby").waitFor(); await open(b);
      await has(b,"滚动记录五十二");
      await send(b,"重连后连续发言"); await Promise.all([has(a,"重连后连续发言"),has(b,"重连后连续发言")]);
      console.log(`PASS ${mode}: 53 sequential messages, both receive instantly, unread after cap, preserve reading position, reopen at latest, refresh`);
    } finally { await ctxA.close(); await ctxB.close(); }
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
