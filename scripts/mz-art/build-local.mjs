// node scripts/mz-art/build-local.mjs font.ttf (LXGW Marker Gothic v1.016)
import { readFileSync as read, writeFileSync as write } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { base } from "./gifts.mjs";
import { HATS, WINNER, ARROW } from "./hats.mjs";
import { svg, INK, PAPER, E, R } from "./pen.mjs";
const out = "apps/web/public/mz/",
  names = Object.keys(base);
const cards = JSON.parse(read("docs/mz/资料包/data/base.json")).cards;
const browser = await chromium.launch(),
  p = await browser.newPage();
const files = [];
async function render(ops, key) {
  const data = await p.evaluate(
    async (xml) => {
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      c.getContext("2d").drawImage(img, 0, 0, 256, 256);
      return c.toDataURL("image/webp", 0.88).split(",")[1];
    },
    svg(ops, key).replace("<svg", '<svg width="512" height="512"'),
  );
  const file = files.length + ".webp";
  write(out + file, Buffer.from(data, "base64"));
  files.push(file);
  return file;
}
const A = { pics: {}, hats: [], crown: [], arrow: {}, deck: {} };
for (const n of names) {
  A.pics[n] = await render(base[n], n);
  const c = cards.find((x) => x.concept_zh === n);
  A.deck[n] = [
    c.direction === "left" ? 1 : -1,
    c.back_color === "black" ? "b" : "w",
  ];
}
for (const [n, ops] of HATS) {
  A.hats.push(await render(ops, n));
  A.crown.push(await render([...ops.slice(0, 5), ...WINNER], n));
}
for (const [n, color] of [
  ["b", INK],
  ["w", PAPER],
])
  A.arrow[n] = await render(ARROW(color), n);
const sample = read("docs/mz/样张/牌桌样张.html", "utf8");
write(
  out + "cloth.png",
  Buffer.from(sample.match(/data:image\/png;base64,([\w+/=]+)/)[1], "base64"),
);
write(out + "art.js", "const A=" + JSON.stringify(A));
if (process.argv[2]) {
  const chars = read(out + "index.html", "utf8") + names.join("") + "这是帽子";
  execFileSync("python", [
    "-m",
    "fontTools.subset",
    process.argv[2],
    "--text=" + [...new Set(chars)].join(""),
    "--flavor=woff2",
    "--output-file=" + out + "hand.woff2",
  ]);
}
const present = [
  ["f", "a", R(39, 88, 178, 142, 12)],
  ["s", R(39, 88, 178, 142, 12)],
  ["s", "M126 82 C18 72 72 -21 127 74 C190 -25 225 73 126 82Z", 13],
  ["k", R(115, 88, 26, 139)],
  ["k", R(41, 126, 174, 23)],
];
const sleeve = [
  [
    "f",
    "c",
    "M44 246 Q21 68 127 76 Q192 82 188 172 L236 139 L249 184 L181 225 L164 246Z",
  ],
  [
    "s",
    "M44 246 Q21 68 127 76 Q192 82 188 172 L236 139 L249 184 L181 225 L164 246",
    10,
  ],
  ["s", "M115 182 Q149 239 188 219"],
];
for (const [width, height] of [
  [720, 540],
  [1120, 630],
]) {
  await p.setViewportSize({ width, height });
  await p.setContent(
    `<style>@font-face{font-family:h;src:url(data:font/woff2;base64,${read(out + "hand.woff2").toString("base64")})}body{margin:0;background:repeating-linear-gradient(90deg,#f6b52e 0 8vw,#ffc958 8vw 16vw);color:#1f1a1d;font:17vh h}main{width:130vh;position:relative;margin:auto}div{position:absolute}svg{width:100%}b{position:absolute;top:8vh;left:48vh;font-weight:400}aside{position:absolute;left:90vh;top:64vh;transform:rotate(9deg);background:#fff9ec;clip-path:polygon(10% 0,100% 0,100% 100%,10% 100%,0 50%);padding:1vh 3vh 1vh 6vh;font:7vh h}</style><main><div style="width:72vh;top:33vh">${svg(sleeve, "body")}</div><div style="width:71vh;top:0;transform:rotate(-11deg)">${svg(HATS[0][1], HATS[0][0])}</div><b>似帽非帽</b><div style="width:57vh;left:57vh;top:31vh;transform:rotate(7deg)">${svg(present, "box")}</div><aside>这是帽子</aside></main>`,
  );
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: out + "cover-" + width + ".png" });
}
await browser.close();
