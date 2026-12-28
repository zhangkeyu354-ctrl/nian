/** Direct-only assets are configured at runtime; do not bake host-specific behavior into the build. */
export function htmlAssetPolicy(raw: Buffer, base: string | undefined, offline = false): Buffer {
  if (offline || base?.replace(/\/$/, "") !== "off") return raw;
  const html = raw.toString("utf8");
  const marked = html.replace(/<head(?:\s[^>]*)?>/i, head => head + '<meta name="site-asset-policy" content="same-origin">');
  return marked === html ? raw : Buffer.from(marked, "utf8");
}
