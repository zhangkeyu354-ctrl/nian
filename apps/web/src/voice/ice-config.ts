/** WebKit can report a document-teardown fetch as a page-level CORS exception
 * even when same-origin requests work. XHR exposes navigation cancellation
 * through its normal abort/error callbacks. The server returns no-store. */
function requestIce(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof XMLHttpRequest !== "function") return fetch(url, init);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(), signal = init?.signal;
    const cleanup = () => signal?.removeEventListener("abort", abort);
    const abort = () => { xhr.abort(); cleanup(); reject(new Error("ICE lookup cancelled")); };
    const fail = () => { cleanup(); reject(new Error("ICE lookup failed")); };
    xhr.open("GET", "/api/voice/ice", true);
    xhr.onload = () => {
      cleanup();
      if (xhr.status < 200 || xhr.status > 599) { reject(new Error("ICE lookup failed")); return; }
      try { resolve(new Response(xhr.responseText, { status: xhr.status })); } catch (error) { reject(error); }
    };
    xhr.onerror = fail; xhr.onabort = fail; xhr.ontimeout = fail;
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener("abort", abort, { once: true });
    try { xhr.send(); } catch (error) { cleanup(); reject(error); }
  });
}
/** ICE fetch is deliberately scoped to one voice hook. Coalesce only concurrent
 * requests: each new join/retry can retrieve fresh servers and no credentials are
 * written to browser storage. Older Safari/WebViews lack AbortSignal.timeout. */
export function createIceFetcher(fetcher: typeof fetch = requestIce, timeoutMs = 3500) {
  let pending: Promise<RTCIceServer[] | null> | null = null;
  let cancelPending: (()=>void) | null = null;
  let suspended = false;
  const load = () => {
    if (suspended) return Promise.resolve(null);
    if (pending) return pending;
    pending = (async () => {
      const controller = typeof AbortController === "function" ? new AbortController() : undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<null>(resolve => {
          cancelPending = () => { controller?.abort(); resolve(null); };
          timer = setTimeout(cancelPending, timeoutMs);
        });
        const fetchIce = async () => {
          const response = await fetcher("/api/voice/ice", { ...(controller ? { signal: controller.signal } : {}), cache: "no-store" });
          if (!response.ok) return null;
          const body = await response.json() as { iceServers?: RTCIceServer[] };
          return Array.isArray(body.iceServers) && body.iceServers.length ? body.iceServers : null;
        };
        return await Promise.race([fetchIce(), timeout]);
      } catch { return null; }
      finally { if (timer !== undefined) clearTimeout(timer); }
    })().finally(() => { pending = null; cancelPending = null; });
    return pending;
  };
  return Object.assign(load, {
    cancel: () => cancelPending?.(),
    suspend: () => { suspended = true; cancelPending?.(); },
    resume: () => { suspended = false; },
  });
}
