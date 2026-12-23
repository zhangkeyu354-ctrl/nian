/** 立体赛道用的棋盘数据和贴图：原版棋盘图 + 正着看的数字。位置只用于显示。 */
import { TRACKS, type TrackId } from "../../../../packages/magical-athlete/src/index.ts";
import { SECOND_WIND_MAPS } from "../../../../packages/magical-athlete/src/second-wind-maps.ts";
import coords from "../../public/assets/magical-athlete/boards/coordinates.json" with { type: "json" };
import { BOARD_W } from "./camera3.ts";

const ART = "/assets/magical-athlete";
export interface Cell { x: number; y: number; w: number; h: number }
export interface Board3 { id: TrackId; src: string; long: number; cells: Cell[]; podium: { x: number; y: number } }
const make = (id: TrackId, src: string, [w, h]: readonly [number, number], cells: Cell[], podium: { x: number; y: number }): Board3 => {
  const long = (w / h) * BOARD_W;
  return { id, src: `${ART}/${src}`, long, podium: { x: podium.x * long, y: podium.y * BOARD_W }, cells: cells.map((c) => ({ x: c.x * long, y: c.y * BOARD_W, w: c.w * long, h: c.h * BOARD_W })) };
};
export const BOARD3 = new Map<TrackId, Board3>();
for (const b of coords.boards) BOARD3.set(b.id as TrackId, make(b.id as TrackId, b.assets.webp, b.canvas as [number, number], b.spaces.map((s) => ({ x: s.x, y: s.y, w: s.width, h: s.height })), { x: 0.057, y: 0.52 }));
for (const m of Object.values(SECOND_WIND_MAPS)) {
  const [w, h] = m.canvas;
  BOARD3.set(m.id as TrackId, make(m.id as TrackId, `boards/second-wind/${m.id}.webp`, m.canvas, m.spaces.map((s) => ({ x: (s.x + s.width / 2) / w, y: (s.y + s.height / 2) / h, w: s.width / w, h: s.height / h })), { x: 0.068, y: 0.52 }));
}
/** 每条赛道一套平涂底色：地面两色、场内草地、立牌位置（x, y, 高度） */
export const SCENE: Record<TrackId, { turf: [string, string]; infield: string; props: Array<{ k: string; x: number; y: number; h: number }>; sign: number }> = {
  mild: { turf: ["#3f9a4b", "#48a655"], infield: "#8ea03c", sign: 0.92, props: [{ k: "b", x: 0.8, y: 0.5, h: 0.95 }, { k: "c", x: 0.6, y: 0.42, h: 0.42 }, { k: "a", x: 0.47, y: 0.55, h: 0.66 }] },
  wild: { turf: ["#5c3a86", "#664392"], infield: "#7f4aa0", sign: 0.92, props: [{ k: "b", x: 0.8, y: 0.5, h: 0.98 }, { k: "c", x: 0.6, y: 0.6, h: 0.4 }, { k: "a", x: 0.47, y: 0.42, h: 0.8 }] },
  "twisty-twirl": { turf: ["#1f9fae", "#2aabb9"], infield: "#f70b79", sign: 0.96, props: [{ k: "b", x: 0.79, y: 0.5, h: 0.98 }, { k: "a", x: 0.48, y: 0.5, h: 0.8 }] },
  "whirly-world": { turf: ["#e08a1e", "#e8952c"], infield: "#d6187a", sign: 0.98, props: [{ k: "b", x: 0.79, y: 0.5, h: 0.95 }, { k: "a", x: 0.48, y: 0.5, h: 0.8 }] },
};
const props = import.meta.glob<string>("./props/*.webp", { eager: true, query: "?url", import: "default" });
export const propUrl = (track: TrackId, k: string) => props[`./props/${track.split("-")[0]}-${k}.webp`];

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/** 把棋盘画进画布。竖屏时棋盘是竖着看的：场内换成草地，数字和图案转正，箭头保持沿赛道方向。 */
export async function paintBoard(canvas: HTMLCanvasElement, id: TrackId, tall: boolean) {
  const b = BOARD3.get(id)!, img = await load(b.src).catch(() => null);
  const W = Math.min(2400, img?.naturalWidth || 2400), H = Math.round((W / b.long) * BOARD_W), u = W / b.long;
  await document.fonts?.load?.("40px MaTitle", "0123456789").catch(() => {});
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.save(); g.beginPath(); g.roundRect(0, 0, W, H, u * 0.46); g.clip();
  g.fillStyle = "#0b0a10"; g.fillRect(0, 0, W, H);
  if (img) g.drawImage(img, 0, 0, W, H);
  g.restore();
  if (tall) {
    const l = (b.cells[27].x - b.cells[27].w * 0.25) * u, r = (b.cells[13].x - b.cells[13].w / 2 - 0.1) * u, t = (b.cells[5].y + b.cells[5].h / 2 + 0.1) * u, e = (b.cells[20].y - b.cells[20].h / 2 - 0.1) * u;
    if (id !== "whirly-world") {
      g.fillStyle = SCENE[id].infield; g.strokeStyle = "#fff8e8"; g.lineWidth = u * 0.03;
      g.beginPath(); g.roundRect(l, t, r - l, e - t, u * 0.12); g.fill(); g.stroke();
    } else {
      // 螺旋世界的管道伸进场内：只盖住中间的标题，留下管道
      g.fillStyle = SCENE[id].infield; g.beginPath(); g.roundRect(l, t + u * 0.24, r - l, e - t - u * 0.44, u * 0.12); g.fill();
    }
  }
  const specials = TRACKS[id].specials;
  b.cells.forEach((c, i) => {
    if (!i) return;
    const sp = specials[i], cx = c.x * u, cy = c.y * u, s = Math.min(c.w, c.h) * u;
    if (tall && img && (i % 5 === 0 || sp) && sp?.kind !== "arrow" && id !== "whirly-world") {
      // 印在格子里的数字 / 图案转 90°，顺着镜头方向
      const k = 0.8, q = s * k, sx = img.naturalWidth / W;
      g.save(); g.translate(cx, cy); g.rotate(Math.PI / 2); g.drawImage(img, (cx - q / 2) * sx, (cy - q / 2) * sx, q * sx, q * sx, -q / 2, -q / 2, q, q); g.restore();
    }
    // 格子编号：朝向镜头，放在离镜头近的角上（格子里已经印着 5、10、15 的就不重复写）
    if (i % 5 === 0 && !sp && !(tall && id === "whirly-world")) return;
    const f = u * 0.17, ox = c.w * u * 0.5 - f * 0.72, oy = c.h * u * 0.5 - f * 0.62;
    g.save();
    if (tall) { g.translate(cx - ox, cy - oy); g.rotate(Math.PI / 2); } else g.translate(cx - ox, cy + oy);
    g.font = `${f * 1.12}px MaTitle, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.strokeStyle = "#0b0a10"; g.lineWidth = f * 0.32; g.strokeText(String(i), 0, 0); g.fillStyle = "#fff"; g.fillText(String(i), 0, 0);
    g.restore();
  });
}
