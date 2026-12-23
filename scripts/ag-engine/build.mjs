// 把 vendor/open-agricola 的规则源码打成一个文件，服务器只在有人开农场主时才加载。
// 改过 vendor/open-agricola 之后重跑：node scripts/ag-engine/build.mjs
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
const result = await build({
  entryPoints: [root + "vendor/open-agricola/entry.ts"], outfile: root + "packages/agricola/engine/index.mjs",
  bundle: true, format: "esm", platform: "node", target: "node22", minifyWhitespace: true, minifySyntax: true, metafile: true, legalComments: "none",
  banner: { js: "/* Open Agricola (c) 2026 titanxxh, Apache-2.0. 源码与许可见 vendor/open-agricola。由 scripts/ag-engine/build.mjs 生成，请勿手改。 */" },
});
const ui = await build({
  entryPoints: [root + "vendor/open-agricola/client/entry.tsx"], outfile: root + "apps/web/src/ag/words.mjs", jsx: "automatic", external: ["react", "react/jsx-runtime"],
  bundle: true, format: "esm", platform: "browser", target: "es2020", minifyWhitespace: true, minifySyntax: true, metafile: true, legalComments: "none",
  banner: { js: "/* Open Agricola (c) 2026 titanxxh, Apache-2.0. 源码与许可见 vendor/open-agricola。由 scripts/ag-engine/build.mjs 生成，请勿手改。 */" },
});
console.log(Object.entries({ ...result.metafile.outputs, ...ui.metafile.outputs }).map(([k, v]) => k + " " + (v.bytes / 1e6).toFixed(2) + "MB").join("\n"));
