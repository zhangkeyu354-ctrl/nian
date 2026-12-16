/** Local preview invites advertise only launcher-selected, private IPv4s. No request headers or query values are trusted. */
export function isPrivateDIAddress(ip: string): boolean {
  const octets = ip.split(".");
  if (octets.length !== 4 || octets.some(s => !/^(0|[1-9]\d{0,2})$/.test(s) || Number(s) > 255)) return false;
  const [a, b] = octets.map(Number);
  return a === 10 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168);
}
export function diPreviewOrigins(addresses: string | undefined, port: number): string[] {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return [];
  return [...new Set((addresses ?? "").split(",").filter(isPrivateDIAddress))].slice(0, 8).map(ip => `http://${ip}:${port}`);
}
export function isDILoopbackPage(url: URL): boolean {
  return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}
export function isDILanOrigin(s: unknown): s is string {
  if (typeof s !== "string") return false;
  const match = /^http:\/\/([\d.]+):(\d{4,5})$/.exec(s);
  return !!match && isPrivateDIAddress(match[1]!) && Number(match[2]) >= 1024 && Number(match[2]) <= 65535;
}
export function diInvitation(site: URL, code: string, previewOrigin?: string): string | null {
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  if (isDILoopbackPage(site) && !isDILanOrigin(previewOrigin)) return null;
  const url = new URL("/", isDILoopbackPage(site) ? previewOrigin : site.origin);
  url.searchParams.set("game", "di");
  url.searchParams.set("room", code);
  return url.href;
}
