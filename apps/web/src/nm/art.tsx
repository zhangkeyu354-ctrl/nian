/** 牛头王原创美术：卡牌、牛头图标、素材图、头像。全部原创（Codex 绘制，见 docs/handoff/CODEX_牛头王原创美术_2026-12-10.md），不用官方卡面。 */
import { useRef } from "react";
import { bullheads } from "../../../../packages/six-nimmt/src/index.ts";
import { useFlyIn } from "./stage.ts";

export const NM_ART = "/assets/six-nimmt/";
export const nmArt = (name: string) => `${NM_ART}${name}.webp`;

/** 罚分牛头图标 */
export function BullIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return <img className={"nm-head " + className} src={nmArt("head")} width={size} height={size} alt="" aria-hidden="true" decoding="async" draggable={false} />;
}

/** 素材小图（标记、特殊牌、水牛等） */
export function Pic({ name, size, className = "" }: { name: string; size?: number; className?: string }) {
  return <img className={"nm-pic " + className} src={nmArt(name)} width={size} height={size} alt="" aria-hidden="true" decoding="async" draggable={false} />;
}

/** 牛头数 → 卡面色调 */
export const TONE: Record<number, string> = { 1: "t1", 2: "t2", 3: "t3", 5: "t5", 7: "t7" };

/** 数字牌：顶上一条色带标牛头数，中间大数字，下半是插画。sm 用在桌上，md 用在手牌。 */
export function Card({ n, size = "md", dim = false, flipped, className = "" }: { n: number; size?: "sm" | "md" | "lg"; dim?: boolean; flipped?: number; className?: string }) {
  const h = bullheads(n);
  return (
    <span className={`nm-card ${size} ${TONE[h]}${dim ? " dim" : ""} ${className}`} data-card={n} aria-label={`${n}（${h} 个牛头）`}>
      <img className="nm-face" src={nmArt("face-" + h)} alt="" aria-hidden="true" decoding="async" draggable={false} />
      <span className="nm-band">{Array.from({ length: h }, (_, i) => <i key={i} />)}</span>
      <b className="nm-num">{n}</b>
      {flipped !== undefined && <i className="nm-flipped">当 {String(flipped).padStart(2, "0")}</i>}
    </span>
  );
}

/** 桌上的一张牌：第一次出现时从登记的起点飞过来 */
export function TableCard({ n, className = "", onClick }: { n: number; className?: string; onClick?: (e: React.MouseEvent) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useFlyIn("c" + n, ref);
  return (
    <span ref={ref} className={"nm-rc " + className} onClick={onClick}>
      <Card n={n} size="sm" />
    </span>
  );
}

/** 会飞的标记（奇偶、登山、奶牛） */
export function FlyMark({ kind, className = "", title, children }: { kind: string; className?: string; title?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useFlyIn("mk-" + kind, ref);
  return <i ref={ref} className={className} data-mark={kind} title={title}>{children}</i>;
}

/** 牌背 */
export function CardBack({ className = "" }: { className?: string }) {
  return <span className={"nm-back " + className} aria-hidden="true" />;
}

/** 玩家头像：按座位配色 + 名字首字 */
const HUES = [24, 200, 140, 330, 48, 265, 170, 0, 90, 300];
export function Avatar({ name, seat, size = 30, className = "", children }: { name: string; seat: number; size?: number; className?: string; children?: React.ReactNode }) {
  const ch = Array.from(name.trim())[0] ?? "?";
  return (
    <span className={"nm-ava " + className} style={{ ["--hue" as string]: HUES[seat % HUES.length], ["--s" as string]: size + "px" }} aria-hidden="true">
      <span className="nm-ava-ch">{ch}</span>
      {children}
    </span>
  );
}

/** 大厅封面（大厅优先用 /assets/hall/nm-card.webp，这里只是备用） */
export function SixNimmtCover() {
  return <img src="/assets/hall/nm-card.webp" alt="牛头王" width={720} height={540} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} />;
}
