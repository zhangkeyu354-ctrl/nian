/** 画角色表情表和场景：npx tsx scripts/ss-art/cast/render.ts fox frog hall-night-tall …，写到 art-originals/soda-smugglers/（或 SS_SRC）。 */
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const here = dirname(fileURLToPath(import.meta.url)), out = process.env.SS_SRC ?? join(here, "../../../art-originals/soda-smugglers");
mkdirSync(out, { recursive: true });
const who = process.argv.slice(2), b = await chromium.launch({ executablePath: process.env.PW_CHROME });
await Promise.all(who.map(async (name) => {
  const p = await b.newPage({ viewport: { width: 100, height: 100 } });
  p.on("pageerror", (e) => console.error(name, String(e)));
  await p.route("http://ink.local/**", (r) => { const f = new URL(r.request().url()).pathname.slice(1); return f ? r.fulfill({ contentType: "text/javascript", body: readFileSync(join(here, f), "utf8") }) : r.fulfill({ contentType: "text/html", body: "<body style='margin:0;background:transparent'>" }); });
  await p.goto("http://ink.local/");
  const url = await p.evaluate(async (name) => {
    const { reseed } = await import("http://ink.local/ink.js" as string), c = document.createElement("canvas"), g = c.getContext("2d")!;
    const scene = { belt: [1536, 394], desk: [1536, 768], props: [730, 316], "hall-night-tall": [1024, 1536], "hall-dawn-tall": [1024, 1536], "hall-night-wide": [1536, 1024], "hall-dawn-wide": [1536, 1024] }[name];
    if (scene) {
      const [w, h] = scene, k = 1.4, m = await import("http://ink.local/hall.js" as string);
      c.width = w * k; c.height = h * k; g.scale(k, k); reseed(5);
      if (name.startsWith("hall")) m.hall(g, w, h, name.includes("dawn")); else m[name](g, w, h);
    } else {
      // 每格 528×561，画两倍大；六张脸用同一个取景框，第三排是单独的两只手
      const draw = (await import(`http://ink.local/${name}.js`)).default, W = 960, H = 1020, k = W / 528;
      c.width = W * 3; c.height = H * 3;
      ["calm", "sweat", "smug", "caught", "guard", "guard-smug", "hands", "guard-hands"].forEach((mood, i) => { g.save(); g.beginPath(); g.rect((i % 3) * W, Math.floor(i / 3) * H, W, H); g.clip(); g.translate((i % 3) * W + 8 * k, Math.floor(i / 3) * H + 49 * k); g.scale(k, k); reseed(5); (g as any).handsOnly = i > 5; draw(g, ["calm", "guard"][i - 6] ?? mood); g.restore(); });
    }
    return c.toDataURL("image/png");
  }, name);
  (await import("node:fs")).writeFileSync(join(out, `${name}.png`), Buffer.from(url.split(",")[1], "base64"));
  await p.close();
}));
await b.close();
