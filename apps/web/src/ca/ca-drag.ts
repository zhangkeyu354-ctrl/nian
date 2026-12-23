/** 拖拽：按住移开几像素才算拖，跟手的小图浮在手指上方，松手时报告最近的落点。轻点照常走原来的点击。 */
type Options = {
  ghosts: (SVGSVGElement | Element | null | undefined)[];
  spots: () => NodeListOf<SVGGElement>;
  start: () => void;
  over: (spot: SVGGElement | null) => void;
  end: (spot: SVGGElement | null) => void;
};
export function bindDrag(down: PointerEvent, o: Options): () => void {
  if (down.button > 0) return () => {};
  const { clientX: sx, clientY: sy, pointerId } = down, lift = down.pointerType === "touch" ? 46 : 0;
  const boxes = o.ghosts.map(g => g?.getBoundingClientRect());
  let live = false, hold: HTMLElement | null = null, near: SVGGElement | null = null, tick = 0, px = sx, py = sy;
  function pick() {
    let best: SVGGElement | null = null, score = Infinity;
    for (const s of o.spots()) {
      const b = (s.querySelector("polygon") ?? s).getBoundingClientRect(), d = Math.hypot(b.x + b.width / 2 - px, b.y + b.height / 2 - (py - lift));
      if (d < Math.max(30, b.width * .72) && d < score) { best = s; score = d; }
    }
    return best;
  }
  function paint() {
    tick = 0; if (!live) return;
    if (hold) hold.style.transform = `translate(${px}px,${py - lift}px)`;
    near = pick(); if (hold) hold.dataset.snap = near ? "on" : "off";
    o.over(near);
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== pointerId) return;
    px = e.clientX; py = e.clientY;
    if (!live) {
      if (Math.hypot(px - sx, py - sy) < 9) return;
      live = true;
      if (o.ghosts.some(Boolean)) {
        hold = document.createElement("div"); hold.className = "ca-hand";
        o.ghosts.forEach((g, i) => {
          if (!g) return; const s = document.createElement("span"), b = boxes[i]!;
          s.append(g.cloneNode(true)); s.style.width = b.width * 1.25 + "px"; s.style.height = b.height * 1.25 + "px"; hold!.append(s);
        });
        document.body.append(hold);
      }
      document.documentElement.classList.add("ca-dragging");
      o.start();
    }
    e.preventDefault();
    if (!tick) tick = requestAnimationFrame(paint);
  }
  function stop() {
    cancelAnimationFrame(tick); hold?.remove(); document.documentElement.classList.remove("ca-dragging");
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel);
  }
  function up(e: PointerEvent) {
    if (e.pointerId !== pointerId) return;
    if (live) { px = e.clientX; py = e.clientY; near = pick(); o.over(near); o.end(near); }
    stop();
  }
  function cancel(e: PointerEvent) { if (e.pointerId === pointerId) { if (live) o.end(null); stop(); } }
  addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", up); addEventListener("pointercancel", cancel);
  return stop;
}
