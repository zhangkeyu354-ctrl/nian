import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
try {
  await page.goto("http://127.0.0.1:5178/");
  const cover = page.locator('img[src*="sc-card.webp"]').first();
  await cover.scrollIntoViewIfNeeded();
  await cover.waitFor({ state: "visible" });
  await cover.evaluate((image) => image.decode());
  await page.screenshot({ path: "docs/so-clover/cover-hall-390.png" });
  console.log(JSON.stringify({ loaded: await cover.evaluate((image) => image.naturalWidth > 0), src: await cover.getAttribute("src") }));
} finally {
  await browser.close();
}
