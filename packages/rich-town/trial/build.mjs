// 把试玩版打成一个网页文件：node trial/build.mjs <输出路径>
import { execFileSync } from "node:child_process"; import { readFileSync, writeFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const d = dirname(fileURLToPath(import.meta.url)); const js = execFileSync(process.env.ESBUILD ?? "npx", [...(process.env.ESBUILD ? [] : ["esbuild"]), join(d, "main.ts"), "--bundle", "--minify", "--charset=utf8", "--target=es2020"], { encoding: "utf8", maxBuffer: 1 << 26 });
writeFileSync(process.argv[2], readFileSync(join(d, "index.html"), "utf8").replace("/*FONT*/", readFileSync(join(d, "stage/font.woff2")).toString("base64")).replace("/*BUNDLE*/", () => js.replace(/<\/script/g, "<\\/script")));
