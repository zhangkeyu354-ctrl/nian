/** 把一组图拼成一张大图，画的时候自己看用：node scripts/woodland-art/sheet.mjs beasts /tmp/a.png */
import { chromium } from "playwright";
import { FILTERS, reseed } from "./kit.mjs";
const [, , mod, out, only] = process.argv, set = Object.values(await import(`./${mod}.mjs`))[0], names = Object.keys(set).filter(n => !only || only.split(",").includes(n)), W = mod === "trees" ? 520 : 400, H = mod === "trees" ? 640 : 400, cols = Math.min(6, names.length), z = mod === "trees" ? .6 : .68;
const cells = names.map(n => { reseed(7); return `<svg viewBox="${mod === "trees" ? "0 0 520 640" : "-10 -22 420 420"}" width="${W * z}" height="${H * z}"><g filter="url(#stand)"><g filter="url(#paint)">${set[n]()}</g></g></svg>`; }).join("");
const b = await chromium.launch({ executablePath: process.env.PW_CHROME }), p = await b.newPage({ viewport: { width: Math.ceil(cols * W * z), height: 100 } }); await p.setContent(`<body style="margin:0;background:#55705a;display:flex;flex-wrap:wrap"><svg width="0" height="0" style="position:absolute"><defs>${FILTERS}</defs></svg>${cells}`); await p.screenshot({ path: out, fullPage: true }); await b.close();
