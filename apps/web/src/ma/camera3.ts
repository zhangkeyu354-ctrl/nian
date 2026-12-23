/**
 * 立体赛道的镜头：棋盘平铺在地上，纸板人站在上面。只有几何，没有规则。
 * 坐标：X 沿棋盘长边（起点在左），Y 沿短边（向下），Z 朝上；棋盘短边固定 3 个单位。
 * 竖屏时站在起点一侧顺着长边看（跑出去、再跑回来冲线）；横屏时站在下边正对棋盘。
 */
export const BOARD_W = 3;
/** 取景框：lo–hi 是要看清的纵深范围，mid 是左右中心，wide 是最近处能看到的宽度 */
export interface Shot { lo: number; hi: number; mid: number; wide: number }
export interface Inset { top: number; bottom: number }
export interface Lens { ex: number; ey: number; ez: number; fx: number; fy: number; fz: number; rx: number; ry: number; ux: number; uy: number; uz: number; f: number; cx: number; cy: number; pitch: number; tall: boolean }

const PITCH_MIN = 0.62, PITCH_MAX = 1.08, PITCH_WIDE = 1.26; // 约 36°–62°；横屏画面扁而宽，可以更俯视一些
/** 纵深坐标 → 棋盘坐标。竖屏：越远 X 越大；横屏：越远 Y 越小 */
const ground = (tall: boolean, depth: number, side: number): [number, number] => (tall ? [depth, side] : [side, BOARD_W - depth]);

export function lens(shot: Shot, w: number, h: number, inset: Inset, tall: boolean): Lens {
  const span = Math.max(0.5, shot.hi - shot.lo), c = shot.wide / w, room = Math.max(60, h - inset.top - inset.bottom), f = w * (tall ? 2 : 1.5);
  // 近处边线落在画面下方，按「纵深正好填满」反解俯角；放不满时垂直居中
  const rise = (p: number) => (f * span * Math.sin(p)) / (f * c + span * Math.cos(p));
  let lo = PITCH_MIN, hi = tall ? PITCH_MAX : PITCH_WIDE;
  if (rise(hi) > room) { if (rise(lo) >= room) hi = lo; else for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (rise(m) > room) hi = m; else lo = m; } }
  const pitch = hi, spare = Math.max(0, room - rise(pitch));
  const dist = f * c, cp = Math.cos(pitch), sp = Math.sin(pitch);
  const [nx, ny] = ground(tall, shot.lo, shot.mid);
  const hx = tall ? 1 : 0, hy = tall ? 0 : -1; // 水平朝向
  const fx = hx * cp, fy = hy * cp, fz = -sp;
  return { ex: nx - fx * dist, ey: ny - fy * dist, ez: -fz * dist, fx, fy, fz, rx: -hy, ry: hx, ux: hx * sp, uy: hy * sp, uz: cp, f, cx: w / 2, cy: h - inset.bottom - spare / 2, pitch, tall };
}
/** 世界坐标 → 屏幕坐标和这一处的比例（每单位多少像素） */
export function project(l: Lens, x: number, y: number, z = 0) {
  const dx = x - l.ex, dy = y - l.ey, dz = z - l.ez, d = Math.max(0.05, dx * l.fx + dy * l.fy + dz * l.fz), s = l.f / d;
  return { x: l.cx + (dx * l.rx + dy * l.ry) * s, y: l.cy - (dx * l.ux + dy * l.uy + dz * l.uz) * s, s, d };
}
/** 平铺在地面的图层（左上角在 x0,y0，每像素 a 单位）用的 CSS 矩阵 */
export function groundMatrix(l: Lens, x0: number, y0: number, a: number) {
  const col = (fv: number, rv: number, uv: number, k: number) => [k * (l.cx * fv + l.f * rv), k * (l.cy * fv - l.f * uv), 0, k * fv];
  const dx = x0 - l.ex, dy = y0 - l.ey, F = dx * l.fx + dy * l.fy - l.ez * l.fz, R = dx * l.rx + dy * l.ry, U = dx * l.ux + dy * l.uy - l.ez * l.uz;
  // 除以一个公共系数，避免数值过大（齐次坐标同乘不变）
  const m = [...col(l.fx, l.rx, l.ux, a), ...col(l.fy, l.ry, l.uy, a), 0, 0, 1, 0, l.cx * F + l.f * R, l.cy * F - l.f * U, 0, F].map((v) => v / F);
  m[10] = 1;
  return `matrix3d(${m.map((v) => (Math.abs(v) < 1e-9 ? 0 : +v.toPrecision(9))).join(",")})`;
}
export const sameShot = (a: Shot, b: Shot) => Math.abs(a.lo - b.lo) + Math.abs(a.hi - b.hi) + Math.abs(a.mid - b.mid) + Math.abs(a.wide - b.wide) < 0.004;
