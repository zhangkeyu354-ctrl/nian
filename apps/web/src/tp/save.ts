/** 把一整本传话链拼成一张长图，在页面上打开，微信里长按也能存 */
import { COLORS, emptyDrawing, type Drawing, type Player } from "../../../../packages/drawing-party/src/index.ts";
import { paint } from "../drawing/render.ts";
import type { Album } from "./tp-net.ts";
const FONT = '"ZCOOL KuaiLe", "PingFang SC", "Microsoft YaHei", sans-serif';
const wrap = (g: CanvasRenderingContext2D, t: string, w: number) => { const out = [""]; for (const c of t) if (g.measureText(out.at(-1)! + c).width > w) out.push(c); else out[out.length - 1] += c; return out; };
export async function albumImage(a: Album, players: Player[], arts: Record<string, Drawing>, seal?: string): Promise<string> {
  const W = 1000, text = a.entries.map((e) => e.text ?? "").join(""), c = document.createElement("canvas"), g = c.getContext("2d")!;
  try { await document.fonts.load(`40px "ZCOOL KuaiLe"`, text + a.owner.name + "的传话本传情画意出题画猜到了跑偏一半"); } catch {}
  g.font = `44px ${FONT}`;
  const rows = a.entries.map((e) => { const d = e.kind === "drawing" ? e.drawing ?? arts[e.drawingId ?? ""] ?? emptyDrawing(4 / 3) : null, lines = d ? [] : wrap(g, e.missing ? "（没来得及写）" : e.text ?? "", 760); return { e, d, lines, h: d ? Math.round(840 / (d.aspect ?? 2)) : lines.length * 58 + 56 }; });
  c.width = W; c.height = 190 + rows.reduce((n, r) => n + r.h + 100, 0) + 30;
  g.fillStyle = "#5b3bae"; g.fillRect(0, 0, W, c.height); g.strokeStyle = "rgba(190,165,255,.22)"; g.lineWidth = 2;
  for (let i = 0; i <= W; i += 50) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, c.height); g.stroke(); } for (let i = 0; i <= c.height; i += 50) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
  g.fillStyle = "#fff6dd"; g.font = `58px ${FONT}`; g.fillText(a.owner.name + "的传话本", 60, 100); g.font = `28px ${FONT}`; g.fillStyle = "#d9c9ff"; g.fillText("传情画意", 60, 146);
  let y = 190;
  for (const [i, { e, d, lines, h }] of rows.entries()) {
    const at = players.findIndex((p) => p.id === e.author), name = players[at]?.name ?? "";
    g.fillStyle = COLORS[Math.max(0, at) % 10]; g.beginPath(); g.arc(80, y + 24, 20, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "bold 22px sans-serif"; g.textAlign = "center"; g.fillText(String(i + 1), 80, y + 32); g.textAlign = "left";
    g.font = `34px ${FONT}`; g.fillText(name + (i === 0 ? " 出题" : d ? " 画" : " 猜"), 114, y + 36);
    g.fillStyle = "#fffaf0"; g.beginPath(); g.roundRect(60, y + 60, 880, h + 20, 14); g.fill();
    if (d) { const p = document.createElement("canvas"); p.width = 840; p.height = h; paint(p, d); g.drawImage(p, 80, y + 70); } else { g.fillStyle = "#33214f"; g.font = `44px ${FONT}`; lines.forEach((t, k) => g.fillText(t, 110, y + 122 + k * 58)); }
    y += h + 100;
  }
  if (seal) { g.save(); g.translate(840, 90); g.rotate(-0.16); g.strokeStyle = g.fillStyle = seal === "传到了" ? "#8ff0b8" : "#ffb0a8"; g.lineWidth = 6; g.strokeRect(-105, -44, 210, 84); g.font = `52px ${FONT}`; g.textAlign = "center"; g.fillText(seal, 0, 18); g.restore(); }
  return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : no(Error("图片太大，存不了"))), "image/jpeg", 0.92));
}
