import "./cat.css";
/** 原版盒子上的黑猫：大黄眼睛、竖瞳、一点诡笑。纯 SVG，不用图片。 */
export function Cat({ mood = "idle", size = 120 }: { mood?: "idle" | "happy" | "cursed" | "sleep"; size?: number }) {
  const eye = mood === "cursed" ? "#b6ff4a" : "#ffd23f";
  return (
    <svg className={"md-cat md-cat-" + mood} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <path className="md-cat-tail" d="M92 98c14-2 22-14 18-28-2-8-10-10-12-4" fill="none" stroke="#120a1c" strokeWidth="9" strokeLinecap="round" />
      <path d="M22 50 18 14l24 18M98 50l4-36-24 18" fill="#120a1c" />
      <path d="M26 20l12 11-11 6zM94 20 82 31l11 6z" fill="#5a2a5e" />
      <ellipse cx="60" cy="70" rx="42" ry="38" fill="#120a1c" />
      <ellipse cx="60" cy="104" rx="30" ry="10" fill="#120a1c" />
      {mood === "sleep" ? (
        <g stroke={eye} strokeWidth="3.5" strokeLinecap="round" fill="none">
          <path d="M36 62q8 6 16 0M68 62q8 6 16 0" />
        </g>
      ) : (
        <g className="md-cat-eyes">
          <ellipse cx="43" cy="62" rx="11" ry={mood === "happy" ? 7 : 12} fill={eye} />
          <ellipse cx="77" cy="62" rx="11" ry={mood === "happy" ? 7 : 12} fill={eye} />
          <ellipse cx="43" cy="62" rx="2.6" ry={mood === "happy" ? 6 : 10} fill="#120a1c" />
          <ellipse cx="77" cy="62" rx="2.6" ry={mood === "happy" ? 6 : 10} fill="#120a1c" />
          <circle cx="46" cy="57" r="2.2" fill="#fff" opacity=".85" />
          <circle cx="80" cy="57" r="2.2" fill="#fff" opacity=".85" />
        </g>
      )}
      <path d="M56 76h8l-4 4z" fill="#d9718f" />
      <path d={mood === "cursed" ? "M48 88q12-6 24 0" : "M50 84q5 5 10 0q5 5 10 0"} fill="none" stroke="#5a2a5e" strokeWidth="2.4" strokeLinecap="round" />
      <g stroke="#3b2340" strokeWidth="1.6" strokeLinecap="round">
        <path d="M30 78 12 74M30 82 12 86M90 78l18-4M90 82l18 4" />
      </g>
    </svg>
  );
}


/** 大厅封面：夜空、月亮、黑猫和两张词卡。 */
export function MiaoDianCover() {
  return (
    <div className="md-cover" style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", background: "radial-gradient(80% 60% at 75% 10%, rgba(233,180,76,.35), transparent 60%), linear-gradient(180deg,#1b0f2e,#3a1f55)" }}>
      <div style={{ position: "absolute", right: "14%", top: "12%", width: "18%", aspectRatio: "1", borderRadius: "50%", background: "radial-gradient(circle at 38% 38%,#fff5d6,#f0d48c 70%)", boxShadow: "0 0 30px 6px rgba(240,212,140,.3)" }} />
      <div style={{ position: "absolute", left: "8%", bottom: "8%", width: "52%" }}><Cat size={400} /></div>
      <div style={{ position: "absolute", right: "8%", bottom: "14%", display: "grid", gap: 6, transform: "rotate(6deg)" }}>
        {["鱼", "月亮"].map((w, i) => (
          <span key={w} style={{ padding: "6px 14px", borderRadius: 10, background: "#f7eedd", color: "#2a1a33", fontFamily: "'Songti SC','Noto Serif SC',serif", fontWeight: 900, fontSize: 20, boxShadow: "0 0 0 2px #e9b44c inset, 0 6px 14px rgba(0,0,0,.4)", transform: i ? "translateX(-14px) rotate(-10deg)" : "none" }}>{w}</span>
        ))}
      </div>
    </div>
  );
}
