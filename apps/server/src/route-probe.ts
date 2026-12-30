import type { IncomingMessage, ServerResponse } from "node:http";

// Only this deliberately public, uncredentialed signal is CORS-enabled. It
// contains neither health/admin details nor any account/device/room data.
export const ROUTE_PROBE_PATH = "/route-probe/v1";
export const PRIMARY_ROUTE_ORIGIN = "https://43-132-188-224.sslip.io";
const playerOrigins = new Set([PRIMARY_ROUTE_ORIGIN,
  "https://152-175-245-117.sslip.io", "https://152.175.245.117.nip.io"]);
const callerOrigins = new Set([...playerOrigins, "https://dbd-boardgame-8qky.onrender.com"]);
type Policy = {
  claimed(req: IncomingMessage): boolean;
  alias(req: IncomingMessage): string | undefined;
  clientIP(req: IncomingMessage): string;
};

export function createRouteProbe(publicOrigin: string, entry: Policy, now = Date.now) {
  let minute = -1, total = 0;
  const buckets = new Map<string, number>();
  return (req: IncomingMessage, res: ServerResponse, url: URL) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Vary", "Origin");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const reject = (status: number) => { res.statusCode = status; res.end(""); };
    // No dynamic host trust. The app must be the known canonical deployment;
    // on a verified relay, only the authenticated alias is a valid target.
    const target = publicOrigin === PRIMARY_ROUTE_ORIGIN &&
      req.headers.host === new URL(PRIMARY_ROUTE_ORIGIN).host
      ? entry.claimed(req) ? entry.alias(req) : PRIMARY_ROUTE_ORIGIN
      : undefined;
    if (!target || !playerOrigins.has(target)) return reject(404);
    const source = req.headers.origin;
    if (source !== undefined) {
      if (typeof source !== "string" || !callerOrigins.has(source)) return reject(403);
      res.setHeader("Access-Control-Allow-Origin", source);
      // No ACA-Credentials; no preflight methods/headers; no wildcard.
    }
    if (req.method !== "GET") return reject(405);
    const nonce = url.searchParams.get("n");
    if (!nonce || !/^[0-9a-f]{32}$/.test(nonce) ||
        [...url.searchParams.keys()].length !== 1) return reject(400);
    // Bounded, short-lived IP buckets reuse the verified ingress policy. Not
    // persisted, not used as visitor IDs, and never returned to callers.
    const t = Math.floor(now() / 60_000);
    if (t !== minute) { minute = t; total = 0; buckets.clear(); }
    const ip = entry.clientIP(req);
    const count = buckets.get(ip) ?? 0;
    if (total >= 3000 || count >= 120 || (!buckets.has(ip) && buckets.size >= 3000)) {
      res.setHeader("Retry-After", "60");
      return reject(429);
    }
    total++; buckets.set(ip, count + 1);
    // A fresh random challenge prevents a cached success or SPA HTML fallback
    // from being mistaken for a working path to the game backend.
    res.end("zl-route-v1:" + nonce);
  };
}