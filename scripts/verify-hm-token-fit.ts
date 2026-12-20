import { chromium } from "playwright";
import { buildSync } from "esbuild";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const output = process.env.HM_SCREENSHOTS || "tmp/hm-fit";
mkdirSync(output, { recursive: true });
const script = buildSync({
  stdin: {
    resolveDir: resolve("apps/web/src/hm"),
    loader: "tsx",
    contents: `
      import React from "react";
      import { createRoot } from "react-dom/client";
      import { Board, Landscape } from "./HmTable";
      const root = createRoot(document.querySelector("main"));
      window.draw = (side, count) => {
        const board = Array.from({length:23}, () => Array(count).fill(2));
        root.render(<Landscape.Provider value={false}><Board p={{board, cube:Array(23).fill(null)}} side={side} /></Landscape.Provider>);
      };
    `,
  },
  // 组件里 import 的 CSS 由下面 addStyleTag 单独注入，这里打包时忽略
  bundle: true, write: false, loader: { ".css": "empty", ".webp": "empty", ".png": "empty", ".svg": "empty" },
}).outputFiles[0].text;

async function verify() {
  const browser = await chromium.launch(process.env.HM_BROWSER === "chromium" ? {} : { channel: process.env.HM_BROWSER || "msedge" });
  try {
    for (const [width, height] of [[375,667],[390,844],[1440,900],[1920,1080]]) {
      const page = await browser.newPage({ viewport: { width, height } });
      await page.setContent("<main></main>");
      await page.addStyleTag({ path: "apps/web/src/hm/harmonies.css" });
      await page.addStyleTag({ content: "main { width:min(95vw,80vh); margin:auto } main .hm-board {width:100%}" });
      await page.addScriptTag({ content: script });
      for (const side of ["A","B"]) {
        for (const count of [1,2,3]) {
          await page.evaluate(([s,n]) => (window as any).draw(s,n), [side,count]);
          await page.waitForFunction(n => document.querySelectorAll(".hm-stack > g").length === 23*n, count);
          const errors = await page.evaluate(() => {
            const bases = document.querySelectorAll(".hm-stack-base");
            return Array.from(document.querySelectorAll(".hm-cell-face"), (cell,i) => {
              const a = cell.getBoundingClientRect(), b = bases[i].getBoundingClientRect();
              if (!a.width || !b.width) throw Error("Invisible geometry");
              return Math.hypot(a.x+a.width/2-b.x-b.width/2, a.y+a.height/2-b.y-b.height/2);
            });
          });
          const name = width + "-" + side + "-" + count;
          await page.locator(".hm-board").screenshot({path: resolve(output,name+".png")});
          console.log(name, errors.length, Math.max(...errors).toFixed(3));
          if (errors.length !== 23 || Math.max(...errors) > 2) throw Error(name);
        }
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
