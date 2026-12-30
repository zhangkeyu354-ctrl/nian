import type { IncomingMessage } from "node:http";
import { isIP } from "node:net";

type Request = { headers: IncomingMessage["headers"]; socket: Pick<IncomingMessage["socket"], "remoteAddress"> };
const local = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function exactHttps(s: string): boolean {
  try {
    const u = new URL(s);
    return s === u.origin && u.protocol === "https:" && !u.hostname.includes("*");
  } catch { return false; }
}

export function entryPolicy(primary = "", aliases = "", verifiedIngress = "") {
  const allowed = new Set(aliases ? aliases.split(",").map(s => s.trim()) : []);
  if (allowed.size || verifiedIngress) {
    if (!exactHttps(primary) || verifiedIngress !== "1" || !allowed.size ||
        [...allowed].some(o => !exactHttps(o) || o === primary))
      throw new Error("Backup entry requires canonical HTTPS origins and explicit verified local ingress");
  }
  function hop(req: Request) {
    const peer = req.socket.remoteAddress || "unknown";
    const xff = req.headers["x-forwarded-for"];
    return local.has(peer) && typeof xff === "string" && xff
      ? xff.split(",").at(-1)!.trim().slice(0,128) : peer;
  }
  function isEdge(req: Request) {
    // Only the dedicated mTLS-authenticated ingress may inject this marker.
    // The public ingress strips it (and both alias headers) unconditionally.
    return verifiedIngress === "1" && local.has(req.socket.remoteAddress ?? "") &&
      req.headers["x-zl-verified-entry"] === "1";
  }
  function alias(req: Request): string | undefined {
    const value = req.headers["x-zl-entry-origin"], ip = req.headers["x-zl-client-ip"];
    return isEdge(req) && req.headers.host === new URL(primary).host &&
      typeof ip === "string" && !!isIP(ip) && typeof value === "string" && allowed.has(value) ? value : undefined;
  }
  function claimed(req: Request) {
    return req.headers["x-zl-verified-entry"] !== undefined || req.headers["x-zl-entry-origin"] !== undefined || req.headers["x-zl-client-ip"] !== undefined;
  }
  function originOK(req: Request, socket = false) {
    if (allowed.size && req.headers.host !== new URL(primary).host) return false;
    const edge = claimed(req);
    const target = edge ? alias(req) : primary;
    if ((edge && !target) || req.headers["sec-fetch-site"] === "cross-site") return false;
    const origin = req.headers.origin;
    // Same-origin polling GETs omit Origin. Bind only on the verified route;
    // mutating account HTTP requests must always send Origin.
    if (!origin) {
      if (!socket) return false;
      if (!edge || req.headers["sec-fetch-site"] === "same-origin") return true;
      // Older WebViews do not send Fetch Metadata. A same-origin Referer is
      // an acceptable browser signal for a polling handshake, never for POST.
      const ref = req.headers.referer;
      try { return typeof ref === "string" && new URL(ref).origin === target; }
      catch { return false; }
    }
    try {
      const u = new URL(origin);
      if (origin !== u.origin || (u.protocol !== "https:" &&
          !(u.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(u.hostname)))) return false;
      return target ? origin === new URL(target).origin : u.host === req.headers.host;
    } catch { return false; }
  }
  return {
    enabled: allowed.size > 0, claimed, alias, originOK,
    clientIP: (req: Request) => alias(req) ? String(req.headers["x-zl-client-ip"]) : hop(req),
  };
}

// A typo in optional pilot settings must not take the primary's games offline.
// If there is no canonical primary either, keep guest games, disable account
// mutations/socket attribution rather than deriving a trusted host from input.
export function deployedEntryPolicy(primary: string, aliases?: string, verifiedIngress?: string, warn: (s:string)=>void = console.warn) {
  try { return entryPolicy(primary, aliases, verifiedIngress); }
  catch {
    warn("Invalid backup configuration; backup trust disabled.");
    const single = entryPolicy(primary);
    return exactHttps(primary) ? single : { ...single, originOK: () => false };
  }
}
