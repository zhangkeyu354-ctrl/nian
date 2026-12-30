// Immutable, same-origin player notice history. Build-time data only: the
// newest real player notice is available immediately, the rest is fetched on
// demand. The separate developer status route keeps its existing full catalog.
import { createHash } from "node:crypto";
import type { Plugin } from "vite";
import { PLAYER_NOTICES } from "./src/update-notices.ts";
export function playerNoticeAssets(offline = false): { plugin: Plugin; define: Record<string, string> } {
  const body = JSON.stringify(PLAYER_NOTICES);
  const hash = createHash("sha256").update(body).digest("hex").slice(0, 16);
  const fileName = `${offline ? "app" : "assets"}/player-notices-${hash}.json`;
  const path = (offline ? "/offline/" : "/") + fileName;
  return {
    define: {
      __LATEST_PLAYER_NOTICE__: JSON.stringify(PLAYER_NOTICES[0] ?? null),
      // The existing HTTP static policy caches /assets/?v= immutable for one
      // year. The offline service worker caches the hashed path itself.
      __PLAYER_NOTICE_HISTORY_URL__: JSON.stringify(offline ? path : `${path}?v=${hash}`),
    },
    plugin: {
      name: "player-notice-history",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url?.split("?")[0] !== path) return next();
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.end(body);
        });
      },
      generateBundle() { this.emitFile({ type: "asset", fileName, source: body }); },
    },
  };
}
