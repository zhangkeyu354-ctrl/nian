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
/**
 * 每条赛道一套布景：地面两色、场内底色、场内左边从哪开始（占长边的比例）、立牌位置（x, y, 高度）、远处招牌高度。
 * 立牌只在竖着看时摆进场内：t1/t2 是标题大字，a–d 是从原版棋盘剪下来的小布景（见 scripts/ma-stage）。
 */
type Prop = { k: string; x: number; y: number; h: number };
const title = (h = 0.46): Prop[] => [{ k: "t2", x: 0.255, y: 0.5, h }, { k: "t1", x: 0.36, y: 0.5, h }];
export const SCENE: Record<TrackId, { turf: [string, string]; infield: string; inner: number; props: Prop[]; sign: number }> = {
  mild: { turf: ["#3f9a4b", "#48a655"], infield: "#8ea03c", inner: 0.098, props: [{ k: "b", x: 0.8, y: 0.5, h: 0.95 }, { k: "c", x: 0.68, y: 0.44, h: 0.42 }, { k: "d", x: 0.59, y: 0.58, h: 0.42 }, { k: "a", x: 0.485, y: 0.5, h: 0.72 }, ...title(), { k: "c", x: 0.155, y: 0.56, h: 0.4 }], sign: 0.92 },
  wild: { turf: ["#5c3a86", "#664392"], infield: "#7f4aa0", inner: 0.093, props: [{ k: "b", x: 0.8, y: 0.5, h: 0.98 }, { k: "d", x: 0.68, y: 0.58, h: 0.38 }, { k: "c", x: 0.595, y: 0.43, h: 0.36 }, { k: "a", x: 0.485, y: 0.5, h: 0.8 }, ...title(), { k: "d", x: 0.155, y: 0.56, h: 0.36 }], sign: 0.92 },
  "twisty-twirl": { turf: ["#1f9fae", "#2aabb9"], infield: "#f0197c", inner: 0.113, props: [{ k: "b", x: 0.79, y: 0.5, h: 0.98 }, { k: "d", x: 0.63, y: 0.55, h: 0.36 }, { k: "a", x: 0.49, y: 0.5, h: 0.8 }, ...title(), { k: "d", x: 0.165, y: 0.55, h: 0.34 }], sign: 0.96 },
  "whirly-world": { turf: ["#e08a1e", "#e8952c"], infield: "#d6187a", inner: 0.113, props: [{ k: "b", x: 0.79, y: 0.5, h: 0.95 }, { k: "d", x: 0.63, y: 0.44, h: 0.52 }, { k: "a", x: 0.49, y: 0.5, h: 0.8 }, ...title()], sign: 0.98 },
};
const props = import.meta.glob<string>("./props/*.webp", { eager: true, query: "?url", import: "default" });
export const propUrl = (track: TrackId, k: string) => props[`./props/${track.split("-")[0]}-${k}.webp`];

const once = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/** 网络抖一下就整块黑掉太难看：失败了隔一会儿再试两次 */
const load = async (src: string) => { for (const ms of [800, 2500]) { try { return await once(src); } catch { await new Promise((r) => setTimeout(r, ms)); } } return once(src); };
const latest = new WeakMap<HTMLCanvasElement, object>();
/** 把棋盘画进画布。竖屏时棋盘是竖着看的：场内换成铺满的地面，数字和图案转正，箭头保持沿赛道方向。 */
export async function paintBoard(canvas: HTMLCanvasElement, id: TrackId, tall: boolean) {
  const turn = {}; latest.set(canvas, turn);
  const b = BOARD3.get(id)!, [img, ground] = await Promise.all([load(b.src), tall ? load(propUrl(id, "ground")) : null].map((p) => p?.catch(() => null) ?? null));
  const W = Math.min(2400, img?.naturalWidth || 2400), H = Math.round((W / b.long) * BOARD_W), u = W / b.long;
  await document.fonts?.load?.("40px MaTitle", "0123456789").catch(() => {});
  if (latest.get(canvas) !== turn) return; // 等图的时候已经换了赛道或转了屏
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.save(); g.beginPath(); g.roundRect(0, 0, W, H, u * 0.46); g.clip();
  g.fillStyle = "#0b0a10"; g.fillRect(0, 0, W, H);
  if (img) g.drawImage(img, 0, 0, W, H);
  g.restore();
  if (tall) {
    // 原版场内的画是横着看的：换成铺满场内的手绘地面（右边、上下边四条赛道都一样）
    const x = SCENE[id].inner * W, y = 0.303 * H, w = 0.904 * W - x, h = 0.396 * H;
    g.fillStyle = SCENE[id].infield; g.fillRect(x, y, w, h);
    if (ground) g.drawImage(ground, x, y, w, h);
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
