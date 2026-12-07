import React, { useLayoutEffect, useRef, useState } from "react";

/** 效果文字自动缩小到放得下为止（不同手机、不同牌尺寸都不会把最后一行切掉） */
function FitText({ className, children }: { className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = "";
      let size = parseFloat(getComputedStyle(el).fontSize);
      for (let i = 0; i < 20 && el.scrollHeight > el.clientHeight + 1 && size > 6; i++) {
        size -= 0.5;
        el.style.fontSize = size + "px";
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  });
  return <span ref={ref} className={className}>{children}</span>;
}
import { CARDS, colorOf, isAbsolute } from "../../../../packages/presages/src/index.ts";

/**
 * 奥秘小队卡牌。边框、数字、名称、效果文字由网页绘制（任何尺寸都清晰、中文可读）；
 * 牌面底图取 /assets/presages/art/<号>.webp（700×1200，Codex 按原版逐张复刻的「无文字牌面」，见 docs/presages/美术需求_Codex.md）：
 * 有底图时只在它的名称条、文字框位置叠中文；没有时网页自己画边框和中性占位（只有金色细线圆环），不冒充原版插画。
 */
export const SUIT_HEX = { green: "#3fae6c", yellow: "#f0a51f", red: "#e2364d", blue: "#36a0e0", all: "#9a7be0" } as const;

function SuitIcon({ n }: { n: number }) {
  const c = colorOf(n);
  if (c === "all")
    return (
      <span className="ps-suit all">
        <i style={{ background: SUIT_HEX.green }} />
        <i style={{ background: SUIT_HEX.yellow }} />
        <i style={{ background: SUIT_HEX.red }} />
        <i style={{ background: SUIT_HEX.blue }} />
      </span>
    );
  return (
    <span className={"ps-suit " + c}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {c === "green" && <path d="M10 18V9M10 11c-3 0-5-2-5-5 3 0 5 2 5 5zm0-2c0-3 2-5 5-5 0 3-2 5-5 5z" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
        {c === "yellow" && (
          <g fill="#fff">
            <circle cx="10" cy="10" r="3.2" />
            {Array.from({ length: 8 }, (_, i) => (
              <circle key={i} cx={10 + 6 * Math.cos((i * Math.PI) / 4)} cy={10 + 6 * Math.sin((i * Math.PI) / 4)} r="1.4" />
            ))}
          </g>
        )}
        {c === "red" && <path d="M10 3c3 3 4 5 4 8a4 4 0 0 1-8 0c0-3 1-5 4-8zM8 16h4v2H8z" fill="#fff" />}
        {c === "blue" && <path d="M10 2l1.6 3v8h-3.2V5zM6 13h8v1.8H6zM9 15h2v3H9z" fill="#fff" />}
      </svg>
    </span>
  );
}

const Bolt = () => (
  <svg viewBox="0 0 16 20" className="ps-timing-ic" aria-label="立即生效">
    <path d="M10 1L2 11h5l-2 8 9-11H9z" fill="currentColor" />
  </svg>
);
const Glass = () => (
  <svg viewBox="0 0 16 20" className="ps-timing-ic" aria-label="回合结束生效">
    <path d="M3 2h10M3 18h10M4 2c0 5 8 5 8 8s-8 3-8 8M12 2c0 5-8 5-8 8s8 3 8 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export function Card({
  n,
  size = "md",
  className = "",
  style,
  onClick,
  selected,
  dim,
  testid,
}: {
  n: number;
  size?: "xs" | "sm" | "tr" | "md" | "lg";
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
  selected?: boolean;
  dim?: boolean;
  testid?: string;
}) {
  const d = CARDS[n];
  const c = colorOf(n);
  const [art, setArt] = useState(true);
  // 中文名称与效果文字叠在底图的空白名称条 / 文字框里
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      className={`ps-card ${size} ${c}${art ? " has-art" : ""}${selected ? " sel" : ""}${dim ? " dim" : ""} ${className}`}
      style={{ ...style, ["--suit" as string]: SUIT_HEX[c] }}
      onClick={onClick}
      data-testid={testid}
      aria-label={`${n} ${d.name}`}
    >
      <span className="ps-frame" />
      <span className="ps-num l">{n}</span>
      <span className="ps-num r">{n}</span>
      <SuitIcon n={n} />
      <span className="ps-art">
        {art ? (
          <img src={`/assets/presages/art/${n}.webp`} alt="" draggable={false} onError={() => setArt(false)} />
        ) : (
          <span className="ps-art-ph" />
        )}
      </span>
      <span className="ps-name">{d.name}</span>
      {size !== "xs" && (
        <FitText className="ps-text">
          {d.timing === "now" ? <Bolt /> : <Glass />}
          <span>{d.text}</span>
        </FitText>
      )}
    </Tag>
  );
}

export function CardBack({ size = "sm", className = "", style }: { size?: "xs" | "sm" | "md"; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`ps-back ${size} ${className}`} style={style}>
      <span className="ps-back-eye" />
    </div>
  );
}

/** 大厅封面（Codex 的 hall/ps-*.webp 到位前的临时封面） */
export function PresagesCover() {
  return (
    <div className="ps-hall-cover" aria-hidden="true">
      <span className="ps-hall-title">
        <b>奥秘小队</b>
        <small>PRÉSAGES</small>
      </span>
    </div>
  );
}
