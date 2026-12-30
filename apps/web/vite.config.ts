import { playerNoticeAssets } from "./notice-assets.ts";
import { defineConfig, type Plugin } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

// 大厅封面的内容指纹：封面换图后地址自动变（…/nn-card.webp?v=指纹），
// 手机不会再显示缓存了 7 天的旧图（2026-12-01 忍者之夜/奥秘小队换封面后用户看到旧图）。
const hallDir = fileURLToPath(new URL("./public/assets/hall", import.meta.url));
const hallCoverVersions = Object.fromEntries(
  readdirSync(hallDir)
    .filter((f) => f.endsWith(".webp"))
    .map((f) => [f.replace(/\.webp$/, ""), createHash("sha1").update(readFileSync(`${hallDir}/${f}`)).digest("hex").slice(0, 8)]),
);
// 弱网优先下载入口代码和样式；封面由大厅挂载后按可见范围下载。
const browserCompat: Plugin = {
  name: "browser-compat-inline",
  transformIndexHtml(html) {
    const compat = readFileSync(fileURLToPath(new URL("./public/browser-compat.js", import.meta.url)), "utf8");
    return html.replace("</head>", () => `<script>${compat}</script></head>`);
  },
};
// 开屏动画不等样式表：样式表放在 <head> 里时，浏览器要等它下载完才肯画第一笔，网慢时开屏迟迟不出来。
// 挪到页面最后，开屏先画；入口脚本仍会等样式表到齐才执行，大厅不会没样式就露出来。
const bootBeforeCss: Plugin = {
  name: "boot-before-css",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html, ctx) {
      if (!ctx.path.endsWith("/index.html")) return html;
      const links = html.match(/[ \t]*<link rel="stylesheet"[^>]*>\n?/g) ?? [];
      if (!links.length || !html.includes("</body>")) throw new Error("开屏：没找到样式表或 </body>，请检查 index.html");
      return links.reduce((h, l) => h.replace(l, ""), html).replace("</body>", () => `${links.map((l) => l.trim()).join("")}</body>`);
    },
  },
};
// 主样式在页面最后，按需加载的游戏样式也得接在它后面。
// Vite 默认把后者加进 <head>，会排到主样式前面，同级选择器全被主样式盖掉（反馈 #3825：花砖飞砖看不见、Flip 7 的牌变小）。
// 改预加载函数的源码而不是改产物，文件名里的内容指纹才会跟着变。
const lazyCssAfterMain: Plugin = {
  name: "lazy-css-after-main",
  apply: "build",
  enforce: "post",
  transform(code, id) {
    if (!id.includes("vite/preload-helper")) return;
    const find = "document.head.appendChild(link)";
    if (code.split(find).length !== 2) this.error("样式顺序：Vite 的预加载函数变了，请核对 lazy-css-after-main");
    return { code: code.replace(find, '(link.rel === "stylesheet" ? document.body : document.head).appendChild(link)'), map: null };
  },
};
// 似帽非帽的牌桌页在 public 里，Vite 不给它的脚本加指纹；服务器让脚本缓存 7 天，不加的话更新后玩家还在跑旧脚本。
const mzStamp: Plugin = {
  name: "mz-stamp",
  apply: "build",
  writeBundle(options) {
    const dir = `${options.dir}/mz`, page = `${dir}/online.html`; if (!existsSync(page)) return;
    const stamp = (name: string) => `${name}?v=${createHash("sha1").update(readFileSync(`${dir}/${name}`)).digest("hex").slice(0, 8)}`;
    let n = 0; const html = readFileSync(page, "utf8").replace(/\b(art\.js|table\.js|control\.js|online\.css|hand\.woff2)\b(\?v=\w+)?/g, (_, name: string) => { n++; return stamp(name); });
    if (n !== 5) this.error(`似帽非帽：牌桌页应有 5 处引用，找到 ${n} 处`); writeFileSync(page, html);
  },
};
// 针对最终浏览器产物（含延迟加载 chunk）：避免图鉴误导入服务端整副牌。
const pkmBrowserPayload: Plugin = {
  name: "pkm-browser-payload-boundary",
  apply: "build",
  generateBundle(_options, bundle) {
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== "chunk") continue;
      for (const [id, mod] of Object.entries(chunk.modules)) {
        const path = id.replaceAll(String.fromCharCode(92), "/").split("?")[0];
        const key = "/packages/splendor-pokemon/src/";
        const i = path.lastIndexOf(key);
        if (i >= 0 && mod.renderedLength > 0 && path.slice(i + key.length) !== "pokedex.ts") {
          this.error("宝可梦浏览器产物含服务端模块：" + path.slice(i + key.length));
        }
      }
    }
  },
};
const noticeAssets = playerNoticeAssets();
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [noticeAssets.plugin, tailwindcss(), browserCompat, bootBeforeCss, lazyCssAfterMain, mzStamp, pkmBrowserPayload],
  // 版本号：Render 构建时取提交号，本地为 local（设置页面底部显示）
  define: {
    ...noticeAssets.define,
    __HALL_COVER_V__: JSON.stringify(hallCoverVersions),
    // 图片备用 CDN（jsDelivr 镜像 GitHub 仓库）固定到本次构建的提交，内容和线上一致
    __ASSET_SHA__: JSON.stringify(process.env.RENDER_GIT_COMMIT || "main"),
    __APP_VERSION__: JSON.stringify(
      (process.env.RENDER_GIT_COMMIT ?? "").slice(0, 7) || "local",
    ),
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // 开发时把联机请求转发到本地服务器（npm run server）
    proxy: {
      "/socket.io": { target: "http://127.0.0.1:3000", ws: true },
      "/api": "http://127.0.0.1:3000",
    },
    fs: {
      allow: [fileURLToPath(new URL("../..", import.meta.url))],
      deny: ["**/reference/**", "**/.git/**", "**/.env*"],
    },
  },
  // cssTarget 保持旧语法（min-height 而非 height>=），兼容 iPad 旧版 Safari
  build: { rollupOptions: { input: { main: fileURLToPath(new URL("./index.html", import.meta.url)), "rich-town": fileURLToPath(new URL("./rich-town.html", import.meta.url)) } }, outDir: "../../dist/web", emptyOutDir: true, target: ["safari14", "chrome80", "firefox79", "edge80"], cssTarget: ["safari12", "chrome80"] },
});
