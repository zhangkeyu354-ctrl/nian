/**
 * 大厅 / 派对房封面图加载（2026-12-11，Claude）。
 *
 * 1. 状态按封面 id 记，换了游戏就从头来。不能「挂载后在 effect 里重置 loaded」：
 *    iPhone/微信（WebKit）里图片很快加载完时，load 事件会先于那次重置，
 *    结果图片已经好了却一直显示纯色占位（用户 2026-12-11 截图；WebKit 可复现）。
 * 2. 封面进入屏幕后 COVER_STALL_MS 还没加载出来就换下一条线路
 *    （素材 CDN → jsDelivr → 网站自己）。国内打不开 github.io 时请求常常是挂住而不是报错，
 *    只靠 onError 要等很久。
 * 3. 记住这台设备上能用的线路，下次直接从那条开始，3 天后再试默认线路。
 */
import { useEffect, useRef, useState } from "react";
import { assetRetryUrl, usesDirectAssets } from "./asset-fallback.ts";

export const COVER_STALL_MS = 7000;
const ROUTE_KEY = "hall:coverRoute";
const DAY = 86_400_000;

export function savedCoverRoute(): number {
  if (usesDirectAssets()) return 0;
  try {
    const v = JSON.parse(localStorage.getItem(ROUTE_KEY) ?? "null");
    return v && v.n > 0 && v.n < 3 && Date.now() - v.t < 3 * DAY ? v.n : 0;
  } catch {
    return 0;
  }
}
function saveRoute(n: number) {
  if (usesDirectAssets()) return;
  try {
    if (n !== savedCoverRoute()) localStorage.setItem(ROUTE_KEY, JSON.stringify({ n, t: Date.now() }));
  } catch {}
}

/** 第 stage 条线路的地址：0 = 原地址（服务器可能转去素材 CDN），1 = jsDelivr，2 = 网站自己 */
export function coverSrcAt(src: string, stage: number) {
  return stage === 0 ? src : assetRetryUrl(src, stage) ?? `${src}${src.includes("?") ? "&" : "?"}retry=${stage}`;
}

export function useCoverImage(id: string, eager = true) {
  const [st, setSt] = useState(() => ({ id, stage: savedCoverRoute(), loaded: false }));
  const cur = st.id === id ? st : { id, stage: savedCoverRoute(), loaded: false };
  if (st.id !== id) setSt(cur);
  const ref = useRef<HTMLImageElement | null>(null);
  // Native lazy loading often prefetches several screens of images on a slow
  // connection. Gate non-eager URLs close to the viewport on every supporting
  // browser (including Safari 14, which can ignore loading="lazy"). This also
  // avoids polling off-screen images which have not started loading.
  const manualLazy = typeof IntersectionObserver === "function";
  const [visible, setVisible] = useState(!manualLazy || eager);
  const canLoad = !manualLazy || eager || visible || cur.loaded;
  useEffect(() => {
    const img = ref.current;
    if (canLoad || !img) return;
    const io = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setVisible(true);
    }, { rootMargin: "200px" });
    io.observe(img);
    return () => io.disconnect();
  }, [id, canLoad]);
  const onLoad = () => {
    setSt((s) => (s.id === id && !s.loaded ? { ...s, loaded: true } : s));
    saveRoute(cur.stage);
  };
  const next = (from: number) => setSt((s) => (s.id === id && s.stage === from ? { ...s, stage: s.stage + 1, loaded: false } : s));
  const onError = () => next(cur.stage);
  useEffect(() => {
    const img = ref.current;
    if (!img || cur.loaded || !canLoad) return;
    // 已经从缓存里加载好了（load 事件可能在挂上监听前就发生过）
    if (img.complete && img.naturalWidth > 0) {
      onLoad();
      return;
    }
    // WebKit 偶尔不发 load 事件（缓存命中的懒加载图），定时看一眼图片是不是其实已经好了
    const poll = setInterval(() => {
      if (img.complete && img.naturalWidth > 0) onLoad();
    }, 400);
    // 最后一条线路（网站自己提供）不设超时，慢也让它加载完
    if (cur.stage >= 2 || usesDirectAssets()) return () => clearInterval(poll);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      if (!timer) timer = setTimeout(() => next(cur.stage), COVER_STALL_MS);
    };
    // 懒加载的封面滚到之前不会开始下载，进入屏幕附近才开始计时
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === "function") {
      io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) arm(); }, { rootMargin: "200px" });
      io.observe(img);
    } else arm();
    return () => {
      clearInterval(poll);
      io?.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [id, cur.stage, cur.loaded, canLoad]);
  return { stage: cur.stage, loaded: cur.loaded, failed: cur.stage >= 3, canLoad, ref, onLoad, onError };
}
