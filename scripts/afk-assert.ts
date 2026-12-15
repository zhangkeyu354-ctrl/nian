import type { Browser, Page } from "playwright";

export function createChecker() {
  const failed: string[] = [];
  let count = 0;
  return {
    check(label: string, ok: boolean) {
      count++;
      console.log(`${label}: ${ok}`);
      if (!ok) failed.push(label);
    },
    finish(pageErrors: string[], minChecks = 6) {
      console.log("页面报错:", pageErrors.length ? pageErrors.join("; ") : "无");
      if (count < minChecks) failed.push(`断言数量不足(${count} < ${minChecks})`);
      if (pageErrors.length > 0) failed.push(`页面报错(${pageErrors.length}): ${pageErrors.join("; ")}`);
      if (failed.length > 0) {
        console.error("AFK_ASSERT_FAILED:", failed.join(" | "));
        process.exitCode = 1;
      }
    },
  };
}

export async function runPartyAfkTest(
  browser: Browser,
  base: string,
  opts: {
    game: string;
    players: number;
    waitReady: string;
    startGame?: (pps: Page[]) => Promise<void>;
    tapSeat: (hostPage: Page) => Promise<void>;
    takeoverBtn: string;
    kickedSelector: string;
    outPath: string;
    errors: string[];
  },
): Promise<boolean> {
  const ctxs = await Promise.all(
    Array.from({ length: opts.players }, () =>
      browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }),
    ),
  );
  const pps = await Promise.all(ctxs.map((c) => c.newPage()));
  pps.forEach((p, i) => p.on("pageerror", (e) => opts.errors.push(`party-p${i}: ${e.message}`)));
  try {
    await pps[0].goto(`${base}/?party=new`);
    await pps[0].locator(".party-lobby").waitFor({ timeout: 25_000 });
    const pCode = new URL(pps[0].url()).searchParams.get("party")!;
    for (const p of pps.slice(1)) {
      await p.goto(`${base}/?party=${pCode}`);
      await p.locator(".party-lobby").waitFor({ timeout: 25_000 });
    }
    await pps[0].locator(`.party-games button[data-game="${opts.game}"]`).click();
    await pps[0].locator(".party-detail .party-start-button").click();
    await Promise.all(pps.map((p) => p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {})));
    if (opts.startGame) await opts.startGame(pps);
    await Promise.all(pps.map((p) => p.locator(opts.waitReady).first().waitFor({ timeout: 25_000 })));
    await opts.tapSeat(pps[0]);
    await pps[0].locator(opts.takeoverBtn).first().click({ timeout: 10_000 });
    const kickedIdx = await Promise.race(
      pps.slice(1).map((p, i) =>
        p.locator(opts.kickedSelector).first().waitFor({ timeout: 15_000 }).then(() => i + 1),
      ),
    );
    const kp = pps[kickedIdx];
    const kctx = ctxs[kickedIdx];
    const noLink = (await kp.locator(opts.kickedSelector).locator("a").count()) === 0;
    const hasVoice = await kp.getByText("语音不受影响", { exact: false }).isVisible();
    await kp.screenshot({ path: opts.outPath });
    // 刷新 + 断网重连
    await kp.reload();
    await kp.locator(opts.kickedSelector).first().waitFor({ timeout: 12_000 });
    await kctx.setOffline(true);
    await kp.waitForTimeout(500);
    await kctx.setOffline(false);
    await kp.waitForTimeout(1200);
    const stillKicked = await kp.locator(opts.kickedSelector).first().isVisible();
    const hostAlive = await pps[0].locator(opts.waitReady).first().isVisible();
    const ok = Boolean(noLink && hasVoice && stillKicked && hostAlive);
    if (!ok) {
      console.log("PARTY_AFK_DETAIL:", { game: opts.game, kickedIdx, noLink, hasVoice, stillKicked, hostAlive, hostUrl: pps[0].url() });
    }
    return ok;
  } finally {
    await Promise.all(ctxs.map((c) => c.close()));
  }
}
