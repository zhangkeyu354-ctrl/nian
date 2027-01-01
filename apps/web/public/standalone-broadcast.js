/* Online legacy tables outside the React shell. An embedded table leaves the
   broadcast to its parent (and never opens a duplicate /site connection). */
export function attachStandaloneBroadcast(io) {
  if (window.top !== window.self || !/^https?:$/.test(location.protocol) || window.__siteCastAttached) return;
  window.__siteCastAttached = true;
  const site = io("/site");
  let node, expiry, timer, dismissed, currentId;
  function clear() {
    clearTimeout(expiry); clearInterval(timer);
    if (node) node.remove();
    node = null;
  }
  site.on("broadcast", (b) => {
    clear();
    if (!b || typeof b.text !== "string" || !Number.isFinite(b.until) || b.until <= Date.now()) return;
    currentId = b.id || b.until;
    if (dismissed === currentId) return;
    const root = document.createElement("aside");
    root.dataset.testid = "standalone-broadcast";
    root.setAttribute("role", b.kind === "message" ? "status" : "alert");
    root.style.cssText = "position:fixed;z-index:2147483000;top:calc(6px + env(safe-area-inset-top,0px));left:8px;right:8px;display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:#f4c84a;color:#1f2b44;box-shadow:0 6px 20px #0005;font:700 13px/1.35 system-ui,sans-serif;text-align:left";
    const line = document.createElement("span");
    line.style.cssText = "flex:1;min-width:0;white-space:pre-line;overflow-wrap:anywhere;max-height:7em;overflow-y:auto";
    line.textContent = "📢 " + (b.kind === "message" && b.title ? b.title + "：" : "") + b.text;
    if (b.kind !== "message") {
      const time = document.createElement("b");
      time.style.cssText = "margin-left:8px;border-radius:6px;padding:1px 7px;background:#1f2b44;color:#f4c84a;font-variant-numeric:tabular-nums";
      const tick = () => {
        const left = Math.max(0, Math.floor((b.until - Date.now()) / 1000));
        time.textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
      };
      tick(); timer = setInterval(tick, 1000); line.appendChild(time);
    }
    const close = document.createElement("button");
    close.type = "button"; close.textContent = "×"; close.setAttribute("aria-label", "收起");
    close.style.cssText = "padding:6px 8px;border:0;background:transparent;color:#1f2b44;font-size:16px;flex:none";
    close.onclick = () => { dismissed = currentId; clear(); };
    root.appendChild(line); root.appendChild(close); document.body.appendChild(root); node = root;
    expiry = setTimeout(clear, Math.max(0, b.until - Date.now()));
  });
  // A game may have already made its shared manager with autoConnect: false.
  site.connect();
}
