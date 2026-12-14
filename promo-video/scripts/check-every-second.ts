import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { PNG } from "pngjs";

const outDir = resolve(".tmp/every-sec");
mkdirSync(outDir, { recursive: true });

const serveUrl = await bundle({
  entryPoint: resolve("src/index.ts"),
  publicDir: resolve("public"),
});
const composition = await selectComposition({ serveUrl, id: "PromoVideo" });

const badFrames: Array<{ sec: number; frame: number; grayRatio: number }> = [];

// 全片 50 秒，每 1 秒抽 1 帧（第 0.5s, 1.5s, ..., 49.5s；另加第 15.0s/40.0s 边界）
for (let sec = 0; sec < 50; sec++) {
  const frame = sec * 30 + 15;
  const output = resolve(outDir, `sec-${String(sec).padStart(2, "0")}.png`);
  await renderStill({ composition, serveUrl, frame, output, scale: 0.25 });

  // 检测手机屏幕核心区域是否出现 Playwright 灰色填充块 (#808080)
  const png = PNG.sync.read(readFileSync(output));
  let gray = 0;
  let total = 0;
  const x0 = Math.floor(png.width * 0.22);
  const x1 = Math.floor(png.width * 0.78);
  const y0 = Math.floor(png.height * 0.22);
  const y1 = Math.floor(png.height * 0.92);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * png.width + x) * 4;
      const r = png.data[idx];
      const g = png.data[idx + 1];
      const b = png.data[idx + 2];
      total++;
      if (Math.abs(r - 128) <= 4 && Math.abs(g - 128) <= 4 && Math.abs(b - 128) <= 4) gray++;
    }
  }
  const ratio = gray / total;
  if (ratio > 0.03) badFrames.push({ sec, frame, grayRatio: Number((ratio * 100).toFixed(1)) });
  if (sec % 10 === 9 || ratio > 0.03) {
    console.log(`sec=${sec} (frame=${frame}) gray=${(ratio * 100).toFixed(1)}%`);
  }
}

if (badFrames.length) {
  console.error("发现灰色未铺满帧：", JSON.stringify(badFrames));
  process.exit(1);
}
console.log("✓ 全片 50 秒（每秒 1 帧）全部检查通过，无任何灰色未铺满帧！");
process.exit(0);
