// Explicit local launcher for the site integration candidate. Never point it
// at an existing production data directory or transport tunnel.
import { mkdtempSync } from "node:fs";
import { tmpdir, networkInterfaces } from "node:os";
import os from "node:os";
import { join } from "node:path";
import { syncBuiltinESMExports } from "node:module";

if (
  process.env.NODE_ENV === "production" ||
  process.env.DBD_PUBLIC_URL ||
  process.env.RENDER_EXTERNAL_URL
)
  throw Error("开发预览不能用于生产或外网入口");
process.env.HOST = "127.0.0.1";
process.env.PORT ??= "3503";
process.env.EK_LOCAL_PREVIEW = "1";
process.env.ASSET_CDN_BASE = "off";
process.env.DBD_DATA_DIR =
  process.env.EK_LOCAL_DATA_DIR ||
  join(mkdtempSync(join(tmpdir(), "ek-site-preview-")), "rooms");
try {
  networkInterfaces();
} catch (e) {
  if (
    (e as { info?: { syscall?: string } })?.info?.syscall !==
    "uv_interface_addresses"
  )
    throw e;
  const list = os.networkInterfaces;
  os.networkInterfaces = () => {
    try {
      return list();
    } catch (err) {
      if (
        (err as { info?: { syscall?: string } })?.info?.syscall ===
        "uv_interface_addresses"
      )
        return {};
      throw err;
    }
  };
  syncBuiltinESMExports();
}
await import("../apps/server/src/main.ts");
