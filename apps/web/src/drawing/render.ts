import {
  COLORS,
  type Drawing,
  type Stroke,
} from "../../../../packages/drawing-party/src/index.ts";
export function paint(canvas: HTMLCanvasElement, d: Drawing, limit = Infinity) {
  const g = canvas.getContext("2d")!;
  g.setTransform(canvas.width / 1024, 0, 0, canvas.width / 1024, 0, 0);
  g.fillStyle = "white";
  g.fillRect(0, 0, 1024, 1024);
  let used = 0;
  for (const s of d.strokes) {
    const pts = s.points
      .slice(0, Math.max(0, limit - used))
      .map((p) => [p[0], (p[1] * canvas.height) / canvas.width, p[2]]);
    used += s.points.length;
    if (!pts.length) continue;
    g.strokeStyle = COLORS[s.color] ?? COLORS[0];
    g.fillStyle = g.strokeStyle;
    g.lineWidth = s.width;
    g.lineCap = "round";
    g.lineJoin = "round";
    if (pts.length === 1) {
      g.beginPath();
      g.arc(pts[0][0], pts[0][1], s.width / 2, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++)
      g.quadraticCurveTo(
        pts[i][0],
        pts[i][1],
        (pts[i][0] + pts[i + 1][0]) / 2,
        (pts[i][1] + pts[i + 1][1]) / 2,
      );
    g.lineTo(pts.at(-1)![0], pts.at(-1)![1]);
    g.stroke();
  }
}
/** 作画时只补画笔画最新的一小段（与 paint 的平滑曲线一致，最后一段直线在整幅重画时补上）。 */
export function paintTail(canvas: HTMLCanvasElement, s: Stroke, n = s.points.length) {
  if (n < 2) return;
  const g = canvas.getContext("2d")!;
  g.setTransform(canvas.width / 1024, 0, 0, canvas.width / 1024, 0, 0);
  const k = canvas.height / canvas.width,
    p = (i: number) => [s.points[i][0], s.points[i][1] * k];
  const mid = (i: number) => [(p(i)[0] + p(i + 1)[0]) / 2, (p(i)[1] + p(i + 1)[1]) / 2];
  g.strokeStyle = COLORS[s.color] ?? COLORS[0];
  g.lineWidth = s.width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  if (n === 2) {
    g.moveTo(p(0)[0], p(0)[1]);
    g.lineTo(mid(0)[0], mid(0)[1]);
  } else {
    const from = n === 3 ? p(0) : mid(n - 3);
    g.moveTo(from[0], from[1]);
    g.quadraticCurveTo(p(n - 2)[0], p(n - 2)[1], mid(n - 2)[0], mid(n - 2)[1]);
  }
  g.stroke();
}
/**
 * 观看别人作画：新画作只是在旧画作后面追加了点或笔画时，只补画新增部分并返回 true；
 * 其他情况（撤销、清空、换画、某笔刚抬笔需要补最后一段）返回 false，由调用方整幅重画。
 * 依赖“写时复制”：没变的笔画对象保持同一个引用。
 */
export function paintAppended(canvas: HTMLCanvasElement, old: Drawing, next: Drawing) {
  if (old === next) return true;
  const a = old.strokes,
    b = next.strokes;
  if ((old.aspect ?? 2) !== (next.aspect ?? 2) || b.length < a.length || next.revision < old.revision)
    return false;
  for (let i = 0; i < a.length - 1; i++) if (a[i] !== b[i]) return false;
  const work: (() => void)[] = [];
  if (a.length) {
    const was = a[a.length - 1],
      now = b[a.length - 1];
    if (was !== now) {
      if (
        now.id !== was.id ||
        was.closed ||
        now.closed ||
        now.points.length < was.points.length ||
        now.color !== was.color ||
        now.width !== was.width
      )
        return false;
      for (let n = was.points.length + 1; n <= now.points.length; n++) {
        const k = n;
        work.push(() => paintTail(canvas, now, k));
      }
    }
  }
  for (let i = a.length; i < b.length; i++) {
    const s = b[i];
    if (s.closed || s.points.length < 2) return false;
    for (let n = 2; n <= s.points.length; n++) {
      const k = n;
      work.push(() => paintTail(canvas, s, k));
    }
  }
  work.forEach((f) => f());
  return true;
}
export function downloadDrawing(d: Drawing, name = "画作") {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = Math.round(c.width / (d.aspect ?? 2));
  paint(c, d);
  c.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }, "image/png");
}
