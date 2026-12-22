/** 结算时的成品画：把玩家拼好的那面墙镶进深蓝瓷砖框里，一块块落上去，再打一道窗光；也能存成图片。
 *  五款各自只交代「哪一格在哪、贴了什么砖」（Edition.art），画法全在这里。 */
import React, { useEffect, useRef, useState } from "react";
import { Sheet, useBox } from "./kit.tsx";
import { GRID, METRIC, type Sprite } from "./Tile.tsx";
import { clack } from "./sfx.ts";
import { calm } from "./stage.ts";

/** 坐标单位是一块砖的边长，x、y 是中心 */
export interface Art {
  w: number; h: number; /** 底板染什么色（正片叠底） */ tone?: string; tiles: { t: Sprite; x: number; y: number }[];
  /** 空位和底板，按顺序画。img 是图集里的一格（印花、空花圃），pts 是多边形，r 是圆 */
  beds: { x: number; y: number; img?: "base-print" | "duel-print" | "gce"; i?: number; size?: number; alpha?: number; pts?: [number, number][]; r?: number; path?: string; scale?: number; fill?: string; line?: string; flat?: boolean }[];
}
const COLS = { "base-print": 6, "duel-print": 5, gce: 5 } as const;
const bank = new Map<string, Promise<HTMLImageElement>>();
const load = (name: string) => { if (!bank.has(name)) bank.set(name, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { bank.delete(name); no(new Error(name)); }; i.src = `/assets/az/${name}.webp`; })); return bank.get(name)!; };
type Pics = Record<string, HTMLImageElement>;
async function pics(art: Art): Promise<Pics> { const names = [...new Set(["stone", "plaster", ...art.tiles.map(t => t.t.s), ...art.beds.flatMap(b => b.img ?? [])])]; return Object.fromEntries(await Promise.all(names.map(async n => [n, await load(n)] as const))); }

function shape(b: Art["beds"][number], u: number) {
  const p = new Path2D();
  if (b.path) { const m = new DOMMatrix().scale(u * (b.scale ?? 1)); p.addPath(new Path2D(b.path), m); }
  else if (b.pts) { b.pts.forEach(([x, y], i) => i ? p.lineTo((x - b.x) * u, (y - b.y) * u) : p.moveTo((x - b.x) * u, (y - b.y) * u)); p.closePath(); }
  else if (b.r) p.arc(0, 0, b.r * u, 0, 7);
  else { const s = (b.size ?? 1) * u; p.roundRect(-s / 2, -s / 2, s, s, s * .07); }
  return p;
}
function bed(c: CanvasRenderingContext2D, b: Art["beds"][number], u: number, pic: Pics) {
  c.save(); c.translate(b.x * u, b.y * u);
  if (b.img === "gce") { const im = pic.gce, n = im.width / 5, s = 1.3 * u; c.globalAlpha = b.alpha ?? 1; c.drawImage(im, (b.i ?? 0) * n, 0, n, im.height, -s / 2, -s / 2 + .023 * u, s, s); c.restore(); return; }
  const p = shape(b, u);
  if (b.fill) { c.globalAlpha = b.alpha ?? 1; c.fillStyle = b.fill; c.fill(p); }
  if (b.img) { const im = pic[b.img], n = im.width / COLS[b.img], s = (b.size ?? 1) * u; c.save(); c.clip(p); c.globalAlpha = b.alpha ?? .34; c.drawImage(im, (b.i ?? 0) * n, 0, n, im.height, -s / 2, -s / 2, s, s); c.restore(); }
  c.globalAlpha = 1;
  if (b.line) { c.strokeStyle = b.line; c.lineWidth = u * .035; c.stroke(p); }
  if (!b.flat) {   // 凹进石灰泥里：上沿落影，下沿受光
    c.save(); c.clip(p); c.shadowColor = "#3a260cb0"; c.shadowBlur = u * .09; c.shadowOffsetY = u * .07; c.shadowOffsetX = u * .02; c.lineWidth = u * .06; c.strokeStyle = "#5a3f1c80"; c.stroke(p); c.restore();
  }
  c.restore();
}
function piece(c: CanvasRenderingContext2D, t: Sprite, x: number, y: number, u: number, pic: Pics, up = 0) {
  const [cols] = GRID[t.s], im = pic[t.s], n = im.width / cols, { fr, off } = METRIC[t.s], s = fr * u, k = 1 + up * .22;
  const put = (i: number, dx: number, dy: number, z: number) => c.drawImage(im, i % cols * n, Math.floor(i / cols) * n, n, n, x * u - s * z / 2 + dx, y * u - s * z / 2 + off * u * z + dy, s * z, s * z);
  c.globalAlpha = (1 - up * .55) * .95; put(t.sh, up * u * .3, up * u * .55, 1 - up * .05); c.globalAlpha = Math.min(1, (1 - up) * 3); put(t.i, 0, -up * u * .9, k); c.globalAlpha = 1;
}
/** 白底蓝彩的花边瓷框：一圈双线，中间一朵四瓣花隔一粒菱形，像手绘的围边砖 */
function border(c: CanvasRenderingContext2D, W: number, H: number, f: number) {
  const base = c.createLinearGradient(0, 0, W, H), ink = "#24558c"; base.addColorStop(0, "#fffdf6"); base.addColorStop(1, "#e9dfca"); c.save(); c.fillStyle = base; c.fillRect(0, 0, W, H);
  c.strokeStyle = ink; c.lineWidth = f * .16; c.strokeRect(f * .08, f * .08, W - f * .16, H - f * .16); c.lineWidth = f * .045; c.strokeRect(f * .25, f * .25, W - f * .5, H - f * .5); c.lineWidth = f * .07; c.strokeRect(f * .86, f * .86, W - f * 1.72, H - f * 1.72); c.fillStyle = ink;
  const flower = (x: number, y: number, r: number, turn = 0) => { for (let i = 0; i < 4; i++) { c.save(); c.translate(x, y); c.rotate(turn + i * Math.PI / 2); c.beginPath(); c.moveTo(0, -r * .12); c.bezierCurveTo(r * .62, -r * .45, r * .3, -r * .95, 0, -r); c.bezierCurveTo(-r * .3, -r * .95, -r * .62, -r * .45, 0, -r * .12); c.fill(); c.restore(); } };
  const gem = (x: number, y: number, r: number) => { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.fill(); };
  const m = f * .555, run = (len: number, at: (d: number) => [number, number]) => { const n = Math.max(2, Math.round((len - 2 * m) / (f * .78) / 2) * 2), step = (len - 2 * m) / n; for (let i = 1; i < n; i++) i % 2 ? gem(...at(m + i * step), f * .09) : flower(...at(m + i * step), f * .25); };
  run(W, d => [d, m]); run(W, d => [d, H - m]); run(H, d => [m, d]); run(H, d => [W - m, d]);
  for (const [x, y] of [[m, m], [W - m, m], [m, H - m], [W - m, H - m]]) { flower(x, y, f * .27, Math.PI / 4); gem(x, y, f * .06); }
  c.restore();
}
/** 框、壁龛和空位：不动的部分只画一次 */
function ground(art: Art, W: number, pic: Pics) {
  const f = W * .055, pad = W * .032, u = (W - 2 * (f + pad)) / art.w, H = Math.round(art.h * u + 2 * (f + pad)), el = document.createElement("canvas"); el.width = W; el.height = H; const c = el.getContext("2d")!;
  border(c, W, H, f);
  const x = f, w = W - 2 * f, h = H - 2 * f, r = W * .008; c.save(); c.shadowColor = "#000a"; c.shadowBlur = W * .012; c.fillStyle = "#caa15c"; c.beginPath(); c.roundRect(x - W * .006, x - W * .006, w + W * .012, h + W * .012, r); c.fill(); c.restore();
  c.save(); c.beginPath(); c.roundRect(x, x, w, h, r); c.clip(); const mud = c.createPattern(pic.plaster, "repeat")!; mud.setTransform(new DOMMatrix().scale(W / 1500)); c.fillStyle = mud; c.fillRect(x, x, w, h); if (art.tone) { c.globalCompositeOperation = "multiply"; c.fillStyle = art.tone; c.fillRect(x, x, w, h); c.globalCompositeOperation = "source-over"; }
  c.shadowColor = "#2a1a06c0"; c.shadowBlur = W * .03; c.shadowOffsetY = W * .012; c.shadowOffsetX = W * .006; c.lineWidth = W * .012; c.strokeStyle = "#7d5f34"; c.strokeRect(x - W * .006, x - W * .006, w + W * .012, h + W * .012); c.restore();
  c.translate(f + pad, f + pad); art.beds.forEach(b => bed(c, b, u, pic)); return { el, c, u, f, pad };
}
/** 从左上的窗子斜照进来的两道光 */
function daylight(c: CanvasRenderingContext2D, W: number, H: number) {
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "soft-light"; const g = c.createLinearGradient(0, 0, W * .92, W * .92 * .62);
  for (const [a, k] of [[0, .25], [.22, .55], [.30, .75], [.46, .75], [.50, .12], [.56, .12], [.60, .62], [.72, .62], [.77, 0], [1, 0]]) g.addColorStop(a, `rgba(255,236,196,${k})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const d = c.createLinearGradient(W * .3, 0, W, H); d.addColorStop(0, "#0000"); d.addColorStop(1, "#3a28144d"); c.fillStyle = d; c.fillRect(0, 0, W, H); c.restore();
}
const inOrder = (art: Art) => [...art.tiles].sort((a, b) => a.y - b.y || a.x - b.x);

export function Mosaic({ art, id }: { art: Art; id: string }) {
  const [ref, box] = useBox<HTMLDivElement>(), cv = useRef<HTMLCanvasElement>(null), ratio = art.h / art.w, w = Math.floor(Math.min(box.w, box.h / (.174 + .826 * ratio))), built = useRef("");
  useEffect(() => {
    const el = cv.current; if (!el || w < 40) return; let stop = false, raf = 0;
    void pics(art).then(pic => {
      if (stop) return; const W = Math.round(w * Math.min(3, devicePixelRatio || 1)), g = ground(art, W, pic), c = el.getContext("2d")!, list = inOrder(art); el.width = W; el.height = g.el.height; el.style.height = g.el.height * w / W + "px";
      const all = () => { daylight(g.c, W, el.height); c.drawImage(g.el, 0, 0); el.dataset.ready = "1"; };
      if (built.current === id || calm()) { list.forEach(t => piece(g.c, t.t, t.x, t.y, g.u, pic)); built.current = id; return all(); }
      const gap = Math.min(85, 2100 / Math.max(1, list.length)), T = 330, t0 = performance.now() + 250; let done = 0, rang = -9;
      const tick = (now: number) => {
        if (stop) return; const t = now - t0;
        while (done < list.length && t >= done * gap + T) { const p = list[done++]; piece(g.c, p.t, p.x, p.y, g.u, pic); if (done - rang > Math.ceil(70 / gap)) { clack(.4); rang = done; } }
        c.drawImage(g.el, 0, 0); c.save(); c.translate(g.f + g.pad, g.f + g.pad);
        for (let i = done; i < list.length && t > i * gap; i++) { const k = Math.min(1, (t - i * gap) / T); piece(c, list[i].t, list[i].x, list[i].y, g.u, pic, 1 - k * k); } c.restore();
        if (done < list.length) raf = requestAnimationFrame(tick); else { built.current = id; c.globalAlpha = 1; all(); }
      }; raf = requestAnimationFrame(tick);
    }).catch(() => {});
    return () => { stop = true; cancelAnimationFrame(raf); };
  }, [id, w]);
  return <div className="az-mosaic" ref={ref}><canvas ref={cv} style={{ width: w > 40 ? w : 0 }} role="img" aria-label="拼好的成品" /></div>;
}

/** 存成图片：成品画加上名字和分数 */
async function poster(art: Art, title: string, name: string, score: number) {
  const pic = await pics(art); await document.fonts?.ready; const W = 1080, m = 56, g = ground(art, W - 2 * m, pic); inOrder(art).forEach(t => piece(g.c, t.t, t.x, t.y, g.u, pic)); daylight(g.c, g.el.width, g.el.height);
  const top = 176, H = top + g.el.height + 190, el = document.createElement("canvas"); el.width = W; el.height = H; const c = el.getContext("2d")!, wall = c.createPattern(pic.stone, "repeat")!; wall.setTransform(new DOMMatrix().scale(.70)); c.fillStyle = wall; c.fillRect(0, 0, W, H);
  const v = c.createRadialGradient(W * .35, H * .3, 100, W / 2, H / 2, H * .75); v.addColorStop(0, "#fffaf0d0"); v.addColorStop(1, "#ecdcbe9c"); c.fillStyle = v; c.fillRect(0, 0, W, H);
  const serif = '"Songti SC","Noto Serif SC","STSong",serif'; c.textAlign = "center"; c.fillStyle = "#1f4f86"; c.shadowColor = "#fffc"; c.shadowBlur = 2; c.shadowOffsetY = 3; c.font = `700 76px ${serif}`; c.fillText("花砖物语", W / 2, 104); c.font = `500 32px ${serif}`; c.fillStyle = "#8a4f16"; c.fillText(title, W / 2, 152);
  c.shadowColor = "#4a321a90"; c.shadowBlur = 40; c.shadowOffsetY = 18; c.drawImage(g.el, m, top); c.shadowColor = "#fffc"; c.shadowBlur = 2; c.shadowOffsetY = 3;
  const d = new Date(); c.fillStyle = "#17395b"; c.font = `700 54px ${serif}`; c.fillText(`${name}　${score} 分`, W / 2, top + g.el.height + 90, W - 120); c.font = `500 28px ${serif}`; c.fillStyle = "#4a5f75"; c.fillText(`${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · 再来一局`, W / 2, top + g.el.height + 142);
  return new Promise<Blob>((ok, no) => el.toBlob(b => b ? ok(b) : no(new Error("图片没有生成")), "image/jpeg", .92));
}
export function SaveArt({ art, title, name, score }: { art: Art; title: string; name: string; score: number }) {
  const [pic, setPic] = useState<{ url: string; file: File } | null>(null), [bad, setBad] = useState(false);
  useEffect(() => () => { if (pic) URL.revokeObjectURL(pic.url); }, [pic]);
  const make = () => poster(art, title, name, score).then(b => setPic({ url: URL.createObjectURL(b), file: new File([b], `花砖物语_${name}.jpg`, { type: "image/jpeg" }) }), () => setBad(true));
  const share = !!pic && !!navigator.canShare?.({ files: [pic.file] });
  return <><button type="button" className="az-btn sm az-save" onClick={() => void make()}>{bad ? "没做出来，再试一次" : "存成图片"}</button>
    {pic && <Sheet title={matchMedia("(hover: hover)").matches ? "保存成品图" : "长按图片可以保存"} onClose={() => setPic(null)} wide><div className="az-poster"><img src={pic.url} alt={`${name}的成品`} /><div className="az-two">{share && <button type="button" className="az-btn main" onClick={() => void navigator.share({ files: [pic.file] }).catch(() => {})}>发给朋友</button>}<a className={"az-btn" + (share ? "" : " main")} href={pic.url} download={pic.file.name}>下载图片</a></div></div></Sheet>}</>;
}
