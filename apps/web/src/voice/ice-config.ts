/** ICE fetch is deliberately scoped to one voice hook. Coalesce only concurrent
 * requests: each new join/retry can retrieve fresh servers and no credentials are
 * written to browser storage. Older Safari/WebViews lack AbortSignal.timeout. */
export function createIceFetcher(fetcher: typeof fetch = (...args) => fetch(...args), timeoutMs = 3500) {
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
