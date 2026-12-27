// 一位真人带电脑打完一局，每个阶段按六种屏幕各截一张，并检查按钮有没有被挤出屏幕。
// npx tsx scripts/rose-gallery.ts 10 [输出目录]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import marks from "../apps/web/src/rose/marks.js";
const n = Number(process.argv[2] || 10),
  out = process.argv[3] || "docs/rose/gallery";
mkdirSync(out, { recursive: true });
const sizes = [
  [390, 844],
  [360, 640],
  [844, 390],
  [667, 375],
  [1366, 768],
  [1920, 1080],
];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
p.setDefaultTimeout(9000);
// 记下实际播放了哪些音效（按在 sound.mp3 里的起点辨认）
await p.addInitScript(() => {
  const w = window as any;
  w.heard = JSON.parse(sessionStorage.heard || "[]"); // 中途会刷新一次，跨刷新保留
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a: any[]) {
    w.heard.push(this.loop ? "waltz" : a[1]);
    sessionStorage.heard = JSON.stringify(w.heard);
    return start.apply(this, a as any);
  };
});
const bad: string[] = [];
p.on("pageerror", (e) => bad.push(e.message));
const done = new Set<string>();
async function shots(stage: string) {
  if (done.has(stage)) return;
  done.add(stage);
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await p.evaluate(async () => {
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
      document.getAnimations().forEach((a) => {
        if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish();
      });
    });
    await p.waitForTimeout(80);
    const cut = await p.evaluate(() => {
      const scope = document.querySelector(".rshade section") || document.querySelector(".rose")!;
      return [...scope.querySelectorAll("button, h2, .verdict, .rcast > div")].filter((e) => !e.closest(".rbook, .rlist") && scope.scrollHeight <= scope.clientHeight + 2 || scope.className === "rose")
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width && (r.left < -2 || r.right > innerWidth + 2 || r.top < -2 || r.bottom > innerHeight + 2);
        })
        .map((e) => (e.className || e.tagName) + ":" + (e.textContent || "").slice(0, 12));
    });
    const broken = await p.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src));
    if (cut.length || broken.length) bad.push(`${stage} ${width}x${height} 越界 ${cut.join("、")} 缺图 ${broken}`);
    await p.screenshot({ path: `${out}/${n}-${stage}-${width}.png` });
  }
}
try {
  await p.goto((process.env.HALL_URL || "http://127.0.0.1:5173") + "/?game=rose", { waitUntil: "domcontentloaded", timeout: 60000 });
  await p.locator(".rform input").first().waitFor({ timeout: 60000 });
  await p.locator(".rform input").first().fill("深夜漫游的白山茶");
  await shots("entry");
  await p.getByText("规则", { exact: true }).click();
  await shots("rules");
  await p.getByRole("button", { name: "角色", exact: true }).click();
  await shots("rules-roles");
  await p.getByRole("button", { name: "水晶", exact: true }).click();
  await shots("rules-crystals");
  await p.locator(".rclose").click();
  await p.getByText("开一桌", { exact: false }).click();
  for (let i = 1; i < n; i++) {
    await p.locator(".rlist").waitFor();
    await p.getByText("加电脑", { exact: false }).click();
    await p.locator(".rlist button").nth(i).waitFor();
  }
  await shots("lobby");
  await p.getByText("开始 " + n).click();
  await p.locator(".intro .ropts button").waitFor();
  await shots("night");
  await p.locator(".intro .ropts button").click();
  for (let step = 0; step < 400; step++) {
    if (await p.locator(".finished").count()) break;
    const phase = await p.locator(".rboard article > small").first().innerText().catch(() => "");
    // 点牌的瞬间刚好换了阶段，会变成打开看牌窗口，关掉继续
    if ((await p.locator(".rshade").count()) && !(await p.locator(".rshade .primary").count())) {
      await p.locator(".rclose").click({ timeout: 3000 }).catch(() => {});
      continue;
    }
    if (await p.locator(".reveal .ropts button").count()) {
      const cards = await p.locator(".rflip > div:not(.rshuffle)").count();
      if (await p.locator(".rflip .rose-card").count()) {
        // 白蔷薇现身或遇刺的大演出，抓最后停住的一帧
        await p.setViewportSize(n > 5 ? { width: 1366, height: 768 } : { width: 390, height: 844 });
        await p.locator(".theatre").waitFor({ timeout: 4000 }).catch(() => {});
        await p.waitForTimeout(650);
        if (await p.locator(".theatre").count()) await p.screenshot({ path: `${out}/${n}-theatre-rose.png` });
      }
      if (cards) {
        await p.waitForTimeout(60);
        await shots(cards > 5 ? "reveal-many" : "reveal");
      }
      await p.locator(".reveal .ropts button").click({ timeout: 3000 }).catch(() => {});
    } else if (await p.locator(".rshade .primary").count()) {
      await shots((await p.locator(".rbig").count()) ? "confirm" : "confirm-seat");
      await p.locator(".rshade .primary").click({ timeout: 3000 }).catch(() => {});
    } else if (await p.locator(".rseats button:enabled").count()) {
      await shots("choose-seat");
      await p.locator(".rseats button:enabled").first().click({ timeout: 3000 }).catch(() => {});
    } else if (await p.locator(".rh[data-can-play=true] button").count()) {
      await shots("play");
      if (!done.has("hidden")) {
        await p.getByText("扣牌", { exact: true }).click();
        await shots("hidden");
        await p.getByText("翻开", { exact: true }).first().click();
        await p.locator("footer .rline").getByText(/^(身份|线索)/).click();
        await shots("identity");
        await p.locator(".rclose").click();
        await p.reload({ waitUntil: "domcontentloaded" });
        await p.locator(".rh button").first().waitFor({ timeout: 60000 });
      }
      await p.locator(".rh button").last().click({ timeout: 3000 }).catch(() => {});
    } else if (await p.locator(".ropts button").count()) {
      await p.locator(".ropts button").first().click({ timeout: 3000 }).catch(() => {});
    } else {
      if (/传金币/.test(phase)) await shots("wait");
      await p.waitForTimeout(120);
    }
  }
  await p.locator(".finished").waitFor();
  if (await p.locator(".theatre").count()) await p.screenshot({ path: `${out}/${n}-theatre-end.png` });
  await p.locator(".theatre").waitFor({ state: "detached" });
  await shots("end");
  await p.getByText("记录", { exact: true }).click();
  await shots("ledger");
  console.log([...done].join(" "));
  const heard: any[] = await p.evaluate(() => (window as any).heard);
  const names = new Set(heard.map((x) => (x === "waltz" ? x : Object.entries(marks.fx).find(([, v]) => v[0] === x)?.[0])));
  console.log("声音", [...names].join(" "));
  for (const need of ["waltz", "night", "seal", "deal"]) if (!names.has(need)) bad.push("没有播放 " + need);
  if (bad.length) throw Error("\n" + bad.join("\n"));
  console.log("PASS", n);
} finally {
  await b.close();
}
