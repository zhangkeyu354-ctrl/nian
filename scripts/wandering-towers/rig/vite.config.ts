import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
/** 摆局面看画面用的本地页：npx vite --config scripts/wandering-towers/rig/vite.config.ts */
export default defineConfig({ root: fileURLToPath(new URL(".", import.meta.url)), publicDir: fileURLToPath(new URL("../../../apps/web/public", import.meta.url)), server: { port: 5199, host: "127.0.0.1", fs: { strict: false } }, cacheDir: "/tmp/vite-wft" });
