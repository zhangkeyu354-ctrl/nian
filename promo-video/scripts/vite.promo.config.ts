import { mergeConfig } from "vite";
import baseConfig from "../../apps/web/vite.config.ts";

const devPort = Number(process.env.PROMO_DEV_PORT ?? 5473);
const apiPort = Number(process.env.PROMO_API_PORT ?? 3473);
const apiTarget = `http://127.0.0.1:${apiPort}`;

export default mergeConfig(baseConfig, {
  server: {
    host: "127.0.0.1",
    port: devPort,
    strictPort: true,
    proxy: {
      "/socket.io": { target: apiTarget, ws: true },
      "/api": { target: apiTarget },
    },
  },
});
