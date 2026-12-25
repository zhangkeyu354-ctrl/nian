// 离线版的后台脚本，只管 /offline/ 下面的页面，正常联机的网站不受影响。
// 版本号和文件清单在构建时填进来（vite.offline.config.ts）。
const APP = "off-app-__VERSION__", MEDIA = "off-media", FILES = __FILES__;

// 网页程序全部存好才算装上；中途断网就整个不算，下次打开重来，不会留下半套
self.addEventListener("install", (e) => e.waitUntil((async () => {
  const cache = await caches.open(APP), todo = [...FILES];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f = todo.shift(); f; f = todo.shift()) {
      if (await cache.match(f)) continue;
      const old = /-[\w-]{8}\.(js|css)$/.test(f) ? await caches.match(f) : null; // 文件名带指纹的没变就不用再下
      const r = old ?? await fetch(f, { cache: "no-cache" });
      if (!r.ok) throw new Error(f + " " + r.status);
      await cache.put(f, r);
    }
  }));
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("off-app-") && k !== APP) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("message", (e) => { if (e.data === "update") self.skipWaiting(); });

// iPhone 播放声音会分段要文件，必须按段给，否则没声音
async function ranged(req, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!m || (!m[1] && !m[2])) return res;
  const body = await res.arrayBuffer(), n = body.byteLength;
  const from = m[1] ? +m[1] : Math.max(0, n - +m[2]), to = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  if (from >= n) return new Response(null, { status: 416, headers: { "content-range": `bytes */${n}` } });
  return new Response(body.slice(from, to + 1), { status: 206, headers: { "content-type": res.headers.get("content-type") ?? "", "content-range": `bytes ${from}-${to}/${n}`, "content-length": String(to - from + 1), "accept-ranges": "bytes" } });
}
const json = (v) => new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const path = url.pathname;
  if (path.startsWith("/api/")) { // 离线版不和服务器说话
    e.respondWith(path === "/api/qr" ? new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', { headers: { "content-type": "image/svg+xml" } }) : json(/^\/api\/(locate|find-room)$/.test(path) ? { games: [] } : {}));
    return;
  }
  if (e.request.method !== "GET") return;
  if (path.startsWith("/offline")) {
    const key = e.request.mode === "navigate" && !path.endsWith("rich-town.html") ? "/offline/index.html" : path;
    e.respondWith((async () => (await (await caches.open(APP)).match(key)) ?? fetch(e.request))());
  } else if (/^\/(assets|fonts)\//.test(path)) {
    e.respondWith((async () => {
      const hit = await (await caches.open(MEDIA)).match(path);
      if (hit) return ranged(e.request, hit);
      try { return await fetch(e.request); } catch { return new Response(null, { status: 504, statusText: "not downloaded" }); }
    })());
  }
});
