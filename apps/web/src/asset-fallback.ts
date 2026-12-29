/**
 * 图片备用线路（2026-12-03）：素材默认由 GitHub Pages 提供（不占 Render 流量），
 * 但部分网络（国内微信等）打不开 github.io。失败时依次改用：
 *   1. jsDelivr 镜像（同样免费、不占 Render 流量）
 *   2. 网站自己提供（?direct=1，占 Render 流量，最后兜底）
 */
declare const __ASSET_SHA__: string;
const SHA = typeof __ASSET_SHA__ === "string" ? __ASSET_SHA__ : "main";
const MIRROR = `https://gcore.jsdelivr.net/gh/zhangkeyu354-ctrl/nian@${SHA}/apps/web/public`;

/** Server runtime marker: the new Tencent site deliberately serves assets itself. */
export function usesDirectAssets() {
  return typeof document !== "undefined" && !!document.querySelector('meta[name="site-asset-policy"][content="same-origin"]');
}

/** 第 n 次重试的地址；没有更多备用时返回 null */
export function assetRetryUrl(original: string, n: number): string | null {
  let u: URL;
  try { u = new URL(original, location.href); } catch { return null; }
  if (u.origin !== location.origin || !/^\/(assets|fonts)\//.test(u.pathname)) return null;
  if (usesDirectAssets()) {
    if (n !== 1 && n !== 2) return null;
    u.searchParams.set("direct", "1");
    u.searchParams.set("retry", String(n));
    return u.pathname + u.search;
  }
  if (n === 1) return MIRROR + decodeURI(u.pathname).split("/").map(encodeURIComponent).join("/");
  if (n === 2) { u.searchParams.set("direct", "1"); return u.pathname + u.search; }
  return null;
}

export function installAssetFallback() {
  document.addEventListener("error", (e) => {
    const t = e.target as HTMLImageElement | null;
    if (!t || t.tagName !== "IMG" || t.classList.contains("hall-cover-img") || t.classList.contains("party-cover-img")) return;
    const orig = t.dataset.origSrc ?? t.getAttribute("src") ?? "";
    const n = Number(t.dataset.retry ?? 0) + 1;
    const next = assetRetryUrl(orig, n);
    if (!next) return;
    t.dataset.origSrc = orig;
    t.dataset.retry = String(n);
    t.src = next;
  }, true);
}
