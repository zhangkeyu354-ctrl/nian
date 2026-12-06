import { chromium } from "playwright";

const BASE = process.env.BASE ?? "http://127.0.0.1:3340";
const GAMES = [
  "ba","bf","cn","cs","dbd","dc","dd","dm","du","fa","fl","hd","jx","kb","ma","md",
  "nd","nn","ps","rk","rr","sc","sk","sp","ss","ta","tc","tp","tw","wt","ww","xb",
];

async function main() {
  const browser = await chromium.launch();
  const perfResults: Array<{
    id: string;
    fcpMs: number;
    interactiveMs: number;
    totalBytes: number;
    imageBytes: number;
    jsBytes: number;
    cssBytes: number;
    failed404: string[];
    consoleErrors: string[];
    pageErrors: string[];
    over8s: boolean;
  }> = [];

  try {
    const targets = ["home", ...GAMES];
    for (const id of targets) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      // Slow 3G + 300ms latency (500 kbps down = 62500 B/s, 250 kbps up = 31250 B/s)
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 300,
        downloadThroughput: 62500,
        uploadThroughput: 31250,
      });

      let totalBytes = 0, imageBytes = 0, jsBytes = 0, cssBytes = 0;
      const failed404: string[] = [];
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const reqTypes = new Map<string, string>();
      cdp.on("Network.responseReceived", (ev: any) => {
        reqTypes.set(ev.requestId, ev.type || "");
        if (ev.response.status >= 400) failed404.push(`${ev.response.status} ${ev.response.url}`);
      });
      cdp.on("Network.loadingFinished", (ev: any) => {
        const len = ev.encodedDataLength || 0;
        totalBytes += len;
        const t = reqTypes.get(ev.requestId);
        if (t === "Image") imageBytes += len;
        else if (t === "Script") jsBytes += len;
        else if (t === "Stylesheet") cssBytes += len;
      });
      page.on("console", m => { if (m.type() === "error") consoleErrors.push(m.text()); });
      page.on("pageerror", e => pageErrors.push(e.message));

      const url = id === "home" ? BASE + "/" : id === "cs" ? BASE + "/?game=crime-scene" : BASE + `/?game=${id}`;
      const t0 = Date.now();
      try {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.locator("button:visible, a:visible").first().waitFor({ timeout: 20000 });
        const interactiveMs = Date.now() - t0;
        await page.waitForTimeout(1200);
        const fcpMs = await page.evaluate(() => {
          const p = performance.getEntriesByName("first-contentful-paint")[0];
          return p ? Math.round(p.startTime) : 0;
        });
        perfResults.push({
          id,
          fcpMs: fcpMs || interactiveMs,
          interactiveMs,
          totalBytes: Math.round(totalBytes),
          imageBytes: Math.round(imageBytes),
          jsBytes: Math.round(jsBytes),
          cssBytes: Math.round(cssBytes),
          failed404,
          consoleErrors,
          pageErrors,
          over8s: interactiveMs > 8000,
        });
      } catch (e: any) {
        perfResults.push({
          id,
          fcpMs: -1,
          interactiveMs: Date.now() - t0,
          totalBytes: Math.round(totalBytes),
          imageBytes: Math.round(imageBytes),
          jsBytes: Math.round(jsBytes),
          cssBytes: Math.round(cssBytes),
          failed404,
          consoleErrors,
          pageErrors: [...pageErrors, e?.message ?? String(e)],
          over8s: true,
        });
      }
      await ctx.close();
    }

    const top5Bytes = [...perfResults].sort((a, b) => b.totalBytes - a.totalBytes).slice(0, 5);
    const over8s = perfResults.filter(r => r.over8s);
    const any404 = perfResults.filter(r => r.failed404.length > 0);
    const anyErr = perfResults.filter(r => r.consoleErrors.length > 0 || r.pageErrors.length > 0);
    console.log(JSON.stringify({ summary: { count: perfResults.length, over8sCount: over8s.length, with404: any404.length, withErrors: anyErr.length }, top5Bytes, over8s, any404, anyErr, perfResults }, null, 2));
  } finally {
    await browser.close();
  }
}
void main();
