// 把试玩版打成一个网页文件：node trial/build.mjs <输出路径>
import { buildSync } from "esbuild"; import { readFileSync, writeFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const d = dirname(fileURLToPath(import.meta.url)); const js = buildSync({ entryPoints: [join(d, "main.ts")], bundle: true, minify: true, write: false, charset: "utf8", target: "es2020" }).outputFiles[0].text;
writeFileSync(process.argv[2], readFileSync(join(d, "index.html"), "utf8").replace("/*STYLE*/", () => readFileSync(join(d, "style.css"), "utf8").replace("stage/font.woff2", `data:font/woff2;base64,${readFileSync(join(d, "stage/font.woff2")).toString("base64")}`)).replace("/*BUNDLE*/", () => js.replace(/<\/script/g, "<\\/script")));
