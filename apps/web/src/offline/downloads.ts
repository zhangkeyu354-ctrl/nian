/** 图片和音效存进手机：网页程序由 sw.js 自动存，这里管各游戏的素材，可以一款款下，断了接着下。 */
type File = [path: string, size: number, hash: string];
export type Files = { hall: File[]; games: Record<string, File[]> };
const MEDIA = "off-media";
export const loadFiles = async (): Promise<Files> => (await fetch("/offline/files.json")).json();
export const sizeOf = (files: File[]) => files.reduce((n, f) => n + f[1], 0);

export type CachedSnapshot = { have: Map<string, string>; real: Set<string> };

/** 一次性读取已下载清单与 CacheStorage 键集，避免逐款检查时反复扫描数千条缓存 */
export async function cachedSnapshot(): Promise<CachedSnapshot> {
  const have = new Map((JSON.parse(localStorage.getItem("off:have") ?? "[]")) as [string, string][]);
  const cache = await caches.open(MEDIA), real = new Set((await cache.keys()).map(r => decodeURI(new URL(r.url).pathname)));
  return { have, real };
}

/** 结合已读取的快照判断还没存好（或内容已更新）的文件 */
export function missingIn(files: File[], snap: CachedSnapshot): File[] {
  return files.filter(([p, , h]) => snap.have.get(p) !== h || !snap.real.has(p));
}

/** 还没存好（或内容已更新）的文件 */
export async function missingOf(files: File[]): Promise<File[]> {
  return missingIn(files, await cachedSnapshot());
}
/** 素材平时由 GitHub 提供；那边打不开（或给的不完整）时改由网站自己给 */
async function get([path, size]: File): Promise<Response> {
  for (const url of [path, path, path + "?direct=1", path + "?direct=1"]) {
    try {
      const r = await fetch(encodeURI(url), { cache: "no-cache", signal: AbortSignal.timeout(40_000) });
      if (!r.ok) continue;
      const body = await r.blob();
      if (body.size === size) return new Response(body, { headers: { "content-type": r.headers.get("content-type") ?? body.type, "content-length": String(size) } });
    } catch { /* 换下一条路 */ }
  }
  throw new Error("下载中断了，已经下好的不会丢，再点一次接着下。");
}
export async function download(files: File[], onBytes: (done: number) => void) {
  const snap = await cachedSnapshot(), todo = [...missingIn(files, snap)], cache = await caches.open(MEDIA), have = snap.have;
  let done = sizeOf(files) - sizeOf(todo); onBytes(done);
  const note = () => localStorage.setItem("off:have", JSON.stringify([...have]));
  let failed: unknown = null, n = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f = todo.shift(); f && !failed; f = todo.shift()) {
      try { await cache.put(encodeURI(f[0]), await get(f)); have.set(f[0], f[2]); done += f[1]; onBytes(done); if (++n % 50 === 0) note(); } catch (e) { failed = e; }
    }
  }));
  note();
  if (failed) throw failed;
}
/** 网页程序本身存好没有 */
export async function appReady(): Promise<boolean> {
  if (!("serviceWorker" in navigator)) return false;
  const reg = await navigator.serviceWorker.getRegistration("/offline/");
  return !!reg?.active;
}
