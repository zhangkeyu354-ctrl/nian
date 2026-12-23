import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { chromium, type Locator } from "playwright";
import { io } from "socket.io-client";

const base = process.env.PARTY_TEST_URL ?? "http://localhost:3280";
const only = process.env.ONLY?.split(",");
const out = process.env.OUT ?? "output/party-phone-controls";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });

async function hit(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  assert(await target.evaluate(element => {
    const { left, width, top, height } = element.getBoundingClientRect();
    const topmost = document.elementFromPoint(left + width / 2, top + height / 2);
    return !!topmost && element.contains(topmost);
  }), `控件中心被遮挡 ${await target.textContent()}`);
}

try {
  for (const [width, height] of [[320, 568], [390, 844]]) {
    for (const [game, extras] of [["tp", 1], ["dc", 2], ["ma", 0], ["ps", 0], ["xb", 1]] as const) {
      if (only && !only.includes(game)) continue;
      const contexts = await Promise.all([1, 2].map(() => browser.newContext({
        viewport: { width, height }, isMobile: true, hasTouch: true, permissions: ["microphone"],
      })));
      const [host, guest] = await Promise.all(contexts.map(context => context.newPage()));
      const errors: string[] = [];
      for (const page of [host, guest]) page.on("pageerror", error => errors.push(error.message));
      const fillers: ReturnType<typeof io>[] = [];
      try {
        await host.goto(base + "/?party=new");
        await host.locator(".party-lobby").waitFor();
        await guest.goto(host.url());
        await guest.locator(".party-lobby").waitFor();
        const code = new URL(host.url()).searchParams.get("party");
        for (let i = 0; i < extras; i++) {
          const client = io(base);
          fillers.push(client);
          const joined = await client.timeout(5000).emitWithAck("party:join", { code, name: `测试成员${i + 3}` });
          assert(joined.ok, joined.error);
        }
        await host.locator(`[data-game="${game}"]`).click();
        if (game === "ps") await host.getByLabel("用人机补位").check();
        await host.getByRole("button", { name: "带大家进入游戏" }).click();
        for (const page of [host, guest]) await page.getByRole("button", { name: "我看懂了" }).click();

        let evidence = host;
        if (game === "tp") {
          await host.getByRole("button", { name: /开始游戏/ }).click();
          for (const [page, theme] of [[host, "影视"], [guest, "成语"]] as const) {
            const vote = page.locator(".tp-theme-grid").getByRole("button", { name: theme, exact: true });
            await hit(vote);
            await vote.tap();
            await page.locator('.tp-theme-grid button[aria-pressed="true"]').waitFor();
            assert.equal((await vote.textContent())?.trim(), theme);
            const tally = page.locator(".tp-theme-ballot .st-pill");
            await hit(tally);
          }
        } else if (game === "dc") {
          const dock = host.locator(".dc-dock-lobby");
          assert.equal(await dock.evaluate(element => getComputedStyle(element).position), "static");
          const ready = dock.getByRole("button", { name: "准备", exact: true });
          await hit(ready);
          assert(await dock.evaluate(dockElement => Array.from(dockElement.querySelectorAll("button")).every(button => {
            const range = document.createRange();
            range.selectNodeContents(button);
            const text = range.getBoundingClientRect();
            const box = button.getBoundingClientRect();
            return box.left >= 0 && box.right <= innerWidth && text.left >= box.left && text.right <= box.right;
          })), "截码战底栏按钮文字须完整留在按钮内");
          await ready.tap();
          await dock.getByRole("button", { name: "取消准备" }).waitFor();
        } else if (game === "ma") {
          await host.getByTestId("ma-start").tap();
          evidence = await Promise.any([host, guest].map(async page => {
            await page.locator(".mg-pick.yours").waitFor({ timeout: 5000 });
            return page;
          }));
          const pick = evidence.getByTestId(/^pick-/).first(), id = await pick.getAttribute("data-testid");
          await hit(pick);
          await pick.tap();
          const confirm = evidence.getByTestId("ma-confirm");
          await hit(confirm);
          await evidence.screenshot({ path: `${out}/${game}-draft-${width}.png` });
          await confirm.tap();
          await evidence.locator(`[data-testid="${id}"]`).waitFor({ state: "detached" });
        } else if (game === "ps") {
          await host.getByTestId("ps-start").tap();
          for (const page of [host, guest]) {
            const reveal = page.getByTestId("ps-teams");
            await reveal.waitFor();
            assert(await reveal.evaluate(element => {
              const heading = element.querySelector("h2")!.getBoundingClientRect();
              const card = element.querySelector(".ps-over-card")!.getBoundingClientRect();
              const area = element.getBoundingClientRect();
              return heading.top >= Math.max(area.top, card.top, 0) && heading.bottom <= card.bottom;
            }), "分队标题初始可见");
            const confirm = reveal.getByTestId("ps-teams-ok");
            await hit(confirm);
            if (width === 320) assert(await reveal.evaluate(element => {
              const heading = element.querySelector("h2")!.getBoundingClientRect();
              const box = element.querySelector(".ps-over-card")!.getBoundingClientRect();
              return heading.top >= box.top;
            }), "四人分队标题与确认键在短屏应同时可见");
            await page.screenshot({ path: `${out}/${game}-reveal-${width}-${page === host ? "host" : "guest"}.png` });
            await confirm.tap();
            await page.getByTestId("ps-table").waitFor();
          }
        } else {
          for (const page of [host, guest]) {
            const tutorial = page.getByTestId("xb-tutorial");
            if (await tutorial.isVisible()) await tutorial.getByRole("button", { name: /跳过/ }).tap();
          }
          await host.getByRole("button", { name: "开始游戏", exact: true }).tap();
          const banner = host.getByTestId("xb-channel-banner");
          await banner.waitFor();
          assert(await banner.evaluate(element => {
            const bounds = element.getBoundingClientRect();
            return bounds.left >= 0 && bounds.right <= innerWidth;
          }), "频道提示从动画开始就在视口内");
          await hit(host.getByTestId("xb-eyes-open"));
        }
        await evidence.screenshot({ path: `${out}/${game}-${width}.png` });
        assert.deepEqual(errors, []);
        console.log(`PASS ${game} ${width}×${height}`);
      } catch (error) {
        await Promise.all([host, guest].map((page, i) => page.screenshot({ path: `${out}/${game}-${width}-error-${i}.png` }).catch(() => {})));
        throw error;
      } finally {
        for (const client of fillers) client.disconnect();
        await Promise.all(contexts.map(context => context.close()));
      }
    }
  }
} finally {
  await browser.close();
}
