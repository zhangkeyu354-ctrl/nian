// Opt-in observation only. Never enable an enforced CSP in this module.
import type { IncomingMessage, ServerResponse } from "node:http";

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const DIRECTIVES = new Set([
  "default-src", "script-src", "script-src-elem", "script-src-attr", "style-src",
  "style-src-elem", "style-src-attr", "img-src", "font-src", "media-src",
  "connect-src", "worker-src", "child-src", "frame-src", "frame-ancestors",
  "object-src", "base-uri", "form-action", "manifest-src",
]);
const REPORT_PATH = "/api/security/csp-report";
const BASE = new URL("https://local.invalid");
const limit = 8192;
type Options = { enabled: boolean; trustedOrigins?: string[]; assetCdnBase?: string; hstsTrial?: boolean; now?: () => number; warn?: (s: string) => void };
type Finding = { kind: "unknown-origin" | "invalid-location" | "unsafe-protocol" | "credentialed-location"; origin?: string };

function parseTrusted(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password ? u : null;
  } catch { return null; }
}

export function createSecurityObservation(options: Options) {
  const { enabled, hstsTrial = false } = options;
  const now = options.now ?? Date.now;
  const warn = options.warn ?? console.warn;
  const origins = new Set((options.trustedOrigins ?? []).map(parseTrusted).filter((u): u is URL => u !== null).map(u => u.origin));
  const cdn = parseTrusted(options.assetCdnBase ?? "");
  let redirects = 0, unexpectedRedirects = 0, cspReports = 0, rejectedReports = 0, droppedReports = 0;
  const directiveCounts: Record<string, number> = Object.create(null);
  let minute = -1, reportCount = 0, warningCount = 0;

  function rotate() {
    const next = Math.floor(now() / 60000);
    if (next !== minute) { minute = next; reportCount = 0; warningCount = 0; }
  }
  function classify(location: unknown): Finding | null {
    if (typeof location !== "string" || !location || /[\u0000-\u001f\u007f\\]/.test(location)) return { kind: "invalid-location" };
    try {
      const u = new URL(location, BASE);
      // A relative reference is safe only if the URL parser really keeps it local.
      if (!/^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/.test(location.trimStart()) && u.origin === BASE.origin) return null;
      if (u.protocol !== "https:") return { kind: "unsafe-protocol" };
      if (u.username || u.password) return { kind: "credentialed-location" };
      if (origins.has(u.origin)) return null;
      if (cdn && u.origin === cdn.origin) {
        const prefix = cdn.pathname.replace(/\/$/, "");
        if (u.pathname.startsWith(prefix + "/assets/")) return null;
      }
      return { kind: "unknown-origin", origin: u.origin };
    } catch { return { kind: "invalid-location" }; }
  }
  function observe(status: number, location: unknown) {
    if (!enabled || !REDIRECTS.has(status)) return;
    redirects++;
    const finding = classify(location);
    if (!finding) return;
    unexpectedRedirects++;
    rotate();
    if (warningCount < 5) {
      warningCount++;
      warn(JSON.stringify({ event: "security-unexpected-redirect", status, ...finding }));
    }
  }
  function attachResponse(res: ServerResponse, _pathname: string) {
    if (!enabled) return;
    let captured: unknown;
    const original = res.writeHead;
    // Explicit writeHead(headers) may not populate getHeader(); capture Location
    // from that overload, then wait for the actual final response status.
    res.writeHead = function (this: ServerResponse, status: number, ...args: unknown[]) {
      const headers = args.find(a => a && typeof a === "object");
      if (Array.isArray(headers)) {
        for (let i = 0; i < headers.length - 1; i += 2)
          if (String(headers[i]).toLowerCase() === "location") captured = headers[i + 1];
      } else if (headers && typeof headers === "object") {
        for (const [key, val] of Object.entries(headers))
          if (key.toLowerCase() === "location") captured = val;
      }
      return Reflect.apply(original, this, [status, ...args]);
    } as typeof res.writeHead;
    res.once("finish", () => observe(res.statusCode, captured ?? res.getHeader("location")));
  }
  function applyHtmlHeaders(res: ServerResponse) {
    if (!enabled) return;
    const assetSource = cdn ? " " + cdn.origin : "";
    res.setHeader("Content-Security-Policy-Report-Only",
      "default-src 'self'; script-src 'self'" + assetSource +
      "; style-src 'self' 'unsafe-inline'" + assetSource +
      "; img-src 'self' data: blob:" + assetSource +
      "; font-src 'self' data:" + assetSource +
      "; media-src 'self' blob: data:" + assetSource +
      "; connect-src 'self' https: wss:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'; report-uri " + REPORT_PATH);
    // Tiny, separate, explicitly enabled trial only. No preload or subdomains.
    if (hstsTrial) res.setHeader("Strict-Transport-Security", "max-age=300");
  }
  function handleReport(req: IncomingMessage, res: ServerResponse, pathname: string): boolean {
    if (!enabled || pathname !== REPORT_PATH) return false;
    const respond = (status: number) => { if (!res.writableEnded && !res.destroyed) { res.statusCode = status; res.setHeader("cache-control","no-store"); res.end(); } };
    if (req.method !== "POST") { respond(405); return true; }
    rotate();
    if (reportCount >= 60) { droppedReports++; respond(429); req.resume(); return true; }
    reportCount++;
    const type = String(req.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
    const declared = Number(req.headers["content-length"] ?? 0);
    if (!["application/csp-report","application/json","application/reports+json"].includes(type) || declared > limit) {
      rejectedReports++; respond(declared > limit ? 413 : 415); req.resume(); return true;
    }
    const parts: Buffer[] = [];
    let bytes = 0, done = false;
    const timer = setTimeout(() => finish(408), 5000); timer.unref();
    function finish(status: number) { if (done) return; done = true; clearTimeout(timer); if (status !== 204) rejectedReports++; respond(status); }
    req.on("data", (chunk: Buffer | string) => {
      if (done) return;
      const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk); bytes += b.length;
      if (bytes > limit) { finish(413); return; }
      parts.push(b);
    });
    req.on("end", () => {
      if (done) return;
      try {
        const payload = JSON.parse(Buffer.concat(parts).toString("utf8"));
        const r = Array.isArray(payload) ? payload[0]?.body : payload?.["csp-report"] ?? payload;
        const d = r?.["effective-directive"] ?? r?.effectiveDirective;
        if (typeof d !== "string" || !DIRECTIVES.has(d)) { finish(400); return; }
        cspReports++; directiveCounts[d] = (directiveCounts[d] ?? 0) + 1;
        finish(204);
      } catch { finish(400); }
    });
    req.on("aborted", () => finish(400)); req.on("error", () => finish(400));
    return true;
  }
  const snapshot = () => ({ enabled, mode: enabled ? "report-only" : "off", hstsTrial: enabled && hstsTrial, redirects, unexpectedRedirects, cspReports, rejectedReports, droppedReports, directives: { ...directiveCounts } });
  return { observe, attachResponse, applyHtmlHeaders, handleReport, snapshot };
}
