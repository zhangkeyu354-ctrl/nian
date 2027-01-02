import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
/** 单机试玩和录片用的本地页：npx vite --config scripts/first-contact/rig/vite.config.ts */
export default defineConfig({ root: fileURLToPath(new URL(".", import.meta.url)), publicDir: fileURLToPath(new URL("../../../apps/web/public", import.meta.url)), server: { port: 5198, host: "127.0.0.1", hmr: false, fs: { strict: false } }, cacheDir: "/tmp/vite-fc" });
