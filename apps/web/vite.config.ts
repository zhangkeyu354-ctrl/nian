import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

// 大厅封面的内容指纹：封面换图后地址自动变（…/nn-card.webp?v=指纹），
// 手机不会再显示缓存了 7 天的旧图（2026-12-01 忍者之夜/奥秘小队换封面后用户看到旧图）。
const hallDir = fileURLToPath(new URL("./public/assets/hall", import.meta.url));
const hallCoverVersions = Object.fromEntries(
  readdirSync(hallDir)
    .filter((f) => f.endsWith(".webp"))
    .map((f) => [f.replace(/\.webp$/, ""), createHash("sha1").update(readFileSync(`${hallDir}/${f}`)).digest("hex").slice(0, 8)]),
);
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [tailwindcss()],
  // 版本号：Render 构建时取提交号，本地为 local（设置页面底部显示）
  define: {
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
  build: { outDir: "../../dist/web", emptyOutDir: true },
});
