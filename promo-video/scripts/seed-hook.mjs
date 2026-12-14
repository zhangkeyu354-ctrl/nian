import crypto from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const originalRandomInt = crypto.randomInt;

crypto.randomInt = function patchedRandomInt(minOrMax, maybeMax, maybeCb) {
  const file = process.env.PROMO_SEED_FILE;
  if (file && maybeMax === undefined && maybeCb === undefined && typeof minOrMax === "number" && existsSync(file)) {
    try {
      const cfg = JSON.parse(readFileSync(file, "utf8"));
      if (typeof cfg.start === "number" && typeof cfg.players === "number" && minOrMax === cfg.players) {
        const val = cfg.start;
        delete cfg.start;
        delete cfg.players;
        if (cfg.seed === undefined) rmSync(file, { force: true });
        else writeFileSync(file, JSON.stringify(cfg));
        return val;
      }
      if (typeof cfg.seed === "number" && minOrMax >= 0x40000000) {
        const val = cfg.seed;
        delete cfg.seed;
        if (cfg.start === undefined) rmSync(file, { force: true });
        else writeFileSync(file, JSON.stringify(cfg));
        return val;
      }
    } catch {
      // Fallback to original randomInt on any parse/race error
    }
  }
  return originalRandomInt.apply(this, arguments);
};

syncBuiltinESMExports();
