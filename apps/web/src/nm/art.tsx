/** 牛头王原创美术：牛头图标、数字牌、素材图。全部原创，不用官方卡面。 */
import { bullheads } from "../../../../packages/six-nimmt/src/index.ts";

/** 原创美术素材目录（Codex 绘制，见 docs/handoff/CODEX_牛头王原创美术_2026-12-10.md） */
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

/** 牛头数 → 卡面色调（本项目自定配色） */
export const TONE: Record<number, string> = { 1: "t1", 2: "t2", 3: "t3", 5: "t5", 7: "t7" };

export function Card({ n, size = "md", dim = false, flipped, className = "" }: { n: number; size?: "sm" | "md" | "lg"; dim?: boolean; flipped?: number; className?: string }) {
  const h = bullheads(n);
  return (
    <span className={`nm-card ${size} ${TONE[h]} ${dim ? "dim" : ""} ${className}`} data-card={n} aria-label={`${n}（${h} 个牛头）`}>
      <span className="nm-heads">
        {Array.from({ length: h }, (_, i) => <BullIcon key={i} size={size === "sm" ? 7 : size === "lg" ? 11 : 9} />)}
      </span>
      {<img className="nm-face" src={nmArt("face-" + h)} alt="" aria-hidden="true" decoding="async" draggable={false} />}
      <b className="nm-num">{n}</b>
      {flipped !== undefined && <i className="nm-flipped">当 {String(flipped).padStart(2, "0")}</i>}
    </span>
  );
}

export function SlotCard({ trigger }: { trigger: boolean }) {
  return <span className={"nm-slot" + (trigger ? " trigger" : "")}>{trigger ? <BullIcon size={14} /> : null}</span>;
}

/** 大厅封面：四排牌 + 一头探头的牛（原创） */
export function SixNimmtCover() {
  const rows = [[7, 12, 33], [41, 45], [55, 60, 62, 64], [88]];
  return (
    <svg viewBox="0 0 320 240" width="100%" height="100%" role="img" aria-label="牛头王 原创封面" style={{ display: "block" }}>
      <defs>
        <linearGradient id="nmbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f7c948" /><stop offset="1" stopColor="#e9893b" /></linearGradient>
      </defs>
      <rect width="320" height="240" fill="url(#nmbg)" />
      {rows.map((r, y) => r.map((n, x) => {
        const h = bullheads(n);
        const fill = { 1: "#fff7ea", 2: "#dff1ff", 3: "#ffe7b3", 5: "#ffd2c8", 7: "#e6d6ff" }[h];
        return (
          <g key={`${y}-${x}`} transform={`translate(${18 + x * 44 + y * 6} ${22 + y * 50}) rotate(${(x - 1) * 2})`}>
            <rect width="38" height="46" rx="6" fill={fill} stroke="#5a3a24" strokeWidth="2" />
            <text x="19" y="32" textAnchor="middle" fontSize="18" fontWeight="800" fill="#4a2c1a" fontFamily="system-ui, sans-serif">{n}</text>
            {Array.from({ length: h }, (_, i) => <circle key={i} cx={19 - (h - 1) * 3 + i * 6} cy="10" r="2.2" fill="#7b4a2a" />)}
          </g>
        );
      }))}
      <g transform="translate(220 92)">
        <path d="M-6 20c-16-8-18-30-6-40M106 20c16-8 18-30 6-40" fill="none" stroke="#fff3dc" strokeWidth="11" strokeLinecap="round" />
        <path d="M2 30c0-24 22-38 48-38s48 14 48 38l-6 58c-3 24-20 40-42 40s-39-16-42-40z" fill="#7b4a2a" />
        <ellipse cx="50" cy="96" rx="30" ry="22" fill="#f6dcc0" />
        <circle cx="40" cy="96" r="5" fill="#3a2a22" />
        <circle cx="60" cy="96" r="5" fill="#3a2a22" />
        <path d="M40 112q10 10 20 0" fill="none" stroke="#c7962c" strokeWidth="5" strokeLinecap="round" />
        <circle cx="32" cy="48" r="9" fill="#fff" /><circle cx="34" cy="50" r="4.5" fill="#2b1d16" />
        <circle cx="68" cy="48" r="9" fill="#fff" /><circle cx="66" cy="50" r="4.5" fill="#2b1d16" />
      </g>
      <text x="22" y="226" fontSize="30" fontWeight="900" fill="#4a2c1a" fontFamily="system-ui, sans-serif">牛头王</text>
      <text x="130" y="226" fontSize="16" fontWeight="800" fill="#4a2c1a" fontFamily="system-ui, sans-serif">6 nimmt!</text>
    </svg>
  );
}
