// 摆局面用的本地页：npx vite --config scripts/modern-art/rig/vite.config.ts --port 7777，不进网站
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({ root: at("."), publicDir: at("../../../apps/web/public"), cacheDir: "/tmp/moa-rig-cache", server: { fs: { strict: false }, hmr: false }, esbuild: { jsx: "automatic" } });
