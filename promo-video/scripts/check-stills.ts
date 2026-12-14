import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const outDir = resolve(".tmp/stills");
mkdirSync(outDir, { recursive: true });

const serveUrl = await bundle({
  entryPoint: resolve("src/index.ts"),
  publicDir: resolve("public"),
});

const composition = await selectComposition({ serveUrl, id: "PromoVideo" });

// 每段高潮帧（@ 30fps）
const frames: Array<[string, number]> = [
  ["00-hall-39", 265],  // 39 款桌游大字冲屏
  ["01-lt", 410],       // 骗子酒馆翻牌揭穿
  ["02-dbd", 565],      // 黎明杀机挂钩/检定
  ["03-ma", 700],       // 魔法运动员冲线/技能
  ["04-wm", 875],       // 文字麻将作文本整句展示
  ["05-dc", 980],       // 截码战截获揭晓
  ["06-un", 1082],      // UNO +8 / UNO!
  ["07-cb", 1175],      // 卡波翻牌结算
  ["08-party", 1310],   // 派对房语音与选游戏
];

for (const [name, frame] of frames) {
  const output = resolve(outDir, `${name}.png`);
  await renderStill({
    composition,
    serveUrl,
    frame,
    output,
    scale: 0.45,
  });
  console.log(`✓ still ${name} @ frame ${frame}`);
}
process.exit(0);
