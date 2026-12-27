import { chromium } from "playwright";
import * as sets from "./gifts.mjs";
import { svg } from "./pen.mjs";
const browser = await chromium.launch(),
  p = await browser.newPage();
for (const size of [110, 48, 74]) {
  const blind = size === 74,
    width = size + 38;
  await p.setViewportSize({ width: width * 10, height: 900 });
  await p.setContent(
    "<style>body{margin:0;font:14px Microsoft YaHei}section{display:flex;flex-wrap:wrap;padding:10px 0}div{text-align:center}svg{display:block;background:#fff9ec;margin:4px auto;border-radius:6px}</style>" +
      ["base", "pop", "incognito"]
        .map(
          (d, i) =>
            '<section style="background:' +
            ["#f6b52e", "#ffb3cd", "#ff8a63"][i] +
            '">' +
            Object.entries(sets[d])
              .map(
                ([n, v], j) =>
                  '<div style="width:' +
                  width +
                  'px">' +
                  svg(v, n, d).replace("<svg", '<svg width="' + size + '"') +
                  (blind ? j + 1 : n) +
                  "</div>",
              )
              .join("") +
            "</section>",
        )
        .join(""),
  );
  await p.screenshot({
    path: blind
      ? "blind.png"
      : "docs/mz/check/第一阶段/牌面总图" + (size === 48 ? "48" : "") + ".png",
    fullPage: true,
  });
}
await browser.close();
