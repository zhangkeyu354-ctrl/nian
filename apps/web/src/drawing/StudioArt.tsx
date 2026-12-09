import React, { useId } from "react";
import { COLORS } from "../../../../packages/drawing-party/src/index.ts";
export function Portrait({
  index = 0,
  tale = false,
}: {
  index?: number;
  tale?: boolean;
}) {
  const skin = [
    "#f6c393",
    "#b97850",
    "#f0bc8b",
    "#d69b72",
    "#8b503d",
    "#e9ae89",
    "#f4c8a7",
    "#c58d66",
  ][index % (tale ? 8 : COLORS.length)];
  const hair = [
    "#29344a",
    "#412737",
    "#a64b31",
    "#2d272f",
    "#222837",
    "#704127",
    "#db8b31",
    "#37303b",
  ][index % (tale ? 8 : COLORS.length)];
  return (
    <svg className="st-portrait" viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="38" fill={COLORS[index % COLORS.length]} />
      <path
        d="M12 80Q14 58 40 59Q66 58 69 80"
        fill={index % 2 ? "#ffc840" : "#f5f4ed"}
      />
      <path d="M31 53v11q9 9 18 0V53" fill={skin} />
      <ellipse cx="40" cy="34" rx="23" ry="27" fill={hair} />
      <circle cx="20" cy="39" r="5" fill={skin} />
      <circle cx="60" cy="39" r="5" fill={skin} />
      <path d="M20 27q20-20 40 0v15q0 19-20 19T20 42Z" fill={skin} />
      <path
        d={
          index % 3 === 0
            ? "M17 30Q14 4 42 8Q65 8 63 33L54 27L47 18Q37 34 17 30"
            : index % 3 === 1
              ? "M17 30Q14 4 42 8Q65 8 64 33L52 21Q32 31 17 30"
              : "M17 31Q13 7 39 8Q65 5 65 32L54 24L49 29L42 20L33 28L26 21Z"
        }
        fill={hair}
      />
      <path
        d="M28 35q4-3 8 0M45 35q4-3 8 0"
        fill="none"
        stroke={hair}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <ellipse cx="32" cy="40" rx="2.2" ry="3" fill="#2f2632" />
      <ellipse cx="49" cy="40" rx="2.2" ry="3" fill="#2f2632" />
      <path d="M39 40l-2 6h5" fill="none" stroke="#b77552" strokeWidth="1.6" />
      <path d="M31 49q10 14 20-1" fill="#713647" />
      <path d="M33 49h16l-2 4H36Z" fill="white" />
      <circle cx="26" cy="46" r="3.5" fill="#e8877b" opacity=".6" />
      <circle cx="54" cy="46" r="3.5" fill="#e8877b" opacity=".6" />
      <circle
        cx="40"
        cy="40"
        r="38"
        fill="none"
        stroke="white"
        strokeWidth="3"
      />
    </svg>
  );
}
export function PaintBrush({
  index = 0,
  number,
  cursor = false,
  mirrored = false,
}: {
  index?: number;
  number?: number;
  cursor?: boolean;
  mirrored?: boolean;
}) {
  const id = useId().replaceAll(":", ""),
    color = COLORS[index % COLORS.length];
  return cursor ? (
    <svg viewBox="0 0 180 75" aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#6b4726" />
          <stop offset=".3" stopColor="#e7c786" />
          <stop offset=".7" stopColor="#a4793f" />
          <stop offset="1" stopColor="#f3dfaa" />
        </linearGradient>
        <linearGradient id={id + "m"} x2="0" y2="1">
          <stop stopColor="#fbffff" />
          <stop offset=".4" stopColor="#58616a" />
          <stop offset=".75" stopColor="#dce5e5" />
          <stop offset="1" stopColor="#62686b" />
        </linearGradient>
      </defs>
      <path
        d="M37 56L173 3q5-1 4 4L48 65Z"
        fill={"url(#" + id + ")"}
        stroke="#9e763d"
      />
      <path
        d="M20 59L47 48L53 64L24 72Z"
        fill={"url(#" + id + "m)"}
        stroke="#71777a"
      />
      <path d="M1 73q4-17 20-17l7 16Z" fill="#d3b371" />
      <path d="M1 73q2-7 8-11l3 10Z" fill={color} />
      <path d="M11 62l8 9m-3-13 9 12" stroke="#9e783e" opacity=".6" />
    </svg>
  ) : (
    <svg viewBox="0 0 180 48" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#232931" />
          <stop offset=".23" stopColor="#f7f7ef" />
          <stop offset=".48" stopColor="#929b9d" />
          <stop offset=".62" stopColor="#2e3338" />
          <stop offset="1" stopColor="#cdd4ce" />
        </linearGradient>
        <linearGradient id={id + "b"} x2="0" y2="1">
          <stop stopColor="#efd69d" />
          <stop offset=".5" stopColor="#ba8d49" />
          <stop offset="1" stopColor="#f7dfa1" />
        </linearGradient>
      </defs>
      <path
        d="M8 12L123 5L126 43L8 35Z"
        fill={"url(#" + id + ")"}
        stroke="#50545b"
      />
      <path
        d="M119 5h40q9 0 9 9v20q0 9-9 9h-40Z"
        fill={"url(#" + id + "b)"}
        stroke="#a77b3f"
      />
      <path d="M148 6h14q6 0 6 8v20q0 9-6 9h-14Z" fill={color} />
      <path
        d="M125 7v34m5-34v34m6-34v34m5-34v34"
        stroke="#b29057"
        strokeWidth=".7"
      />
      <path d="M14 15l102-7" stroke="white" strokeWidth="2" opacity=".8" />
      {number && (
        <text
          transform={mirrored ? "translate(174 0) scale(-1 1)" : undefined}
          x="87"
          y="33"
          textAnchor="middle"
          fill="white"
          stroke="#222"
          strokeWidth=".8"
          paintOrder="stroke"
          fontSize="28"
          fontWeight="900"
        >
          {number}
        </text>
      )}
    </svg>
  );
}
export function Easel() {
  return (
    <div className="st-easel" aria-hidden="true">
      <i className="st-easel-spine" />
      <i className="st-easel-leg left" />
      <i className="st-easel-leg right" />
      <i className="st-easel-shelf" />
      <i className="st-easel-clip" />
    </div>
  );
}
export function TimerRing({ fraction }: { fraction: number }) {
  const r = 21,
    c = 2 * Math.PI * r,
    f = Math.max(0, Math.min(1, fraction));
  return (
    <svg className="st-ring" viewBox="0 0 50 50" aria-hidden="true">
      <circle className="st-ring-track" cx="25" cy="25" r={r} />
      <circle
        className="st-ring-fill"
        cx="25"
        cy="25"
        r={r}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - f)}
      />
    </svg>
  );
}
/** Line icons for the six Fake Artist themes (职业, 文具/工具, 家具/电器, 昆虫, 陆栖动物, 随机). */
export function CategoryIcon({ index }: { index: number }) {
  const paths = [
    // briefcase
    "M9 8V6.5A1.5 1.5 0 0 1 10.5 5h3A1.5 1.5 0 0 1 15 6.5V8M4.5 8h15A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5v-8A1.5 1.5 0 0 1 4.5 8ZM3 13h18M11 13v1.5h2V13",
    // pencil + ruler
    "M15.5 4.5l4 4L9 19H5v-4L15.5 4.5ZM13.5 6.5l4 4M3 21h18",
    // lamp + sofa
    "M8 3h8l2 6H6l2-6ZM12 9v4M5 21v-3a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 15.5a1.5 1.5 0 0 1 3 0V19h12v-3.5a1.5 1.5 0 0 1 3 0V21H3v-5.5Z",
    // bug
    "M9 7.5a3 3 0 0 1 6 0M8 10h8v5a4 4 0 0 1-8 0v-5ZM12 10v9M4 11l4 1M20 11l-4 1M4 18l4-2M20 18l-4-2M9 5L7.5 3M15 5l1.5-2",
    // paw
    "M7 10.5a1.8 2.3 0 1 0 0-.1M17 10.5a1.8 2.3 0 1 0 0-.1M10 6.5a1.8 2.3 0 1 0 0-.1M14 6.5a1.8 2.3 0 1 0 0-.1M12 12c-3 0-5.5 3.2-5.5 5.4 0 1.6 1.3 2.6 2.8 2.6 1 0 1.7-.5 2.7-.5s1.7.5 2.7.5c1.5 0 2.8-1 2.8-2.6C17.5 15.2 15 12 12 12Z",
    // dice
    "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01",
  ];
  return (
    <svg className="st-cat-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[index % paths.length]} />
    </svg>
  );
}

/** TP-only outline icons; deliberately separate from Fake Artist's existing set. */
export function ThemeIcon({ index }: { index: number }) {
  const paths = [
    "M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 16h4M16 8h4M16 16h4M8 12h8",
    "M6 4h12v14H8a2 2 0 1 1 0-4h10M6 4a2 2 0 0 0-2 2v10M9 8h6M9 11h4M18 18a2 2 0 0 0 2 2",
    "M3 20V9h5v11M16 20V9h5v11M8 20V6l4-3 4 3v14M3 9V6M8 9V6M16 9V6M21 9V6M10 20v-5h4v5",
    "M4 4h16v12H9l-5 4V4ZM12 6l1.3 3 3.2.3-2.4 2.2.7 3.1-2.8-1.7-2.8 1.7.7-3.1-2.4-2.2 3.2-.3Z",
    "M10 17V5l10-2v12M10 9l10-2M10 17c0 2-6 4-6 1s6-3 6-1ZM20 15c0 2-6 4-6 1s6-3 6-1Z",
    "M5 4h14v16H5ZM9 8h.01M15 8h.01M12 12h.01M9 16h.01M15 16h.01",
    "M4 20l1-5L16 4l4 4L9 19l-5 1ZM13 7l4 4M3 22h18",
    "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 8h6M9 12h6M9 16h3",
  ];
  return (
    <svg className="st-cat-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[index]} />
    </svg>
  );
}
export function AwardIcon({ kind }: { kind: "mvp" | "dud" }) {
  return (
    <svg
      className={"tp-award-icon is-" + kind}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      {kind === "mvp" ? (
        <path d="M5 10l5 5 6-10 6 10 5-5-3 15H8L5 10ZM9 28h14" />
      ) : (
        <>
          <ellipse cx="16" cy="23" rx="12" ry="5" />
          <path d="M12 19V7h9v12M10 7h13M16 7V3" />
        </>
      )}
    </svg>
  );
}
