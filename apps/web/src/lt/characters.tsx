/**
 * 吹牛酒馆原创酒客（四位，按座位分配）：老绘本套色风，平涂、不描粗边。
 * 每位都有六种表情：idle 平常 / think 思考 / smug 得意 / shock 被拆穿 / dead 中毒 / win 赢了。
 * viewBox 0 0 100 110：头在上，肩膀在下，眼睛大约在 y=50，嘴在 y=68。
 */
import { BROWN, INK, OCHRE, PAPER, RED, TEAL } from "./art.tsx";

export type Mood = "idle" | "think" | "smug" | "shock" | "dead" | "win";
export const PATRONS = [
  { id: "captain", name: "老船长" },
  { id: "auntie", name: "卷毛婶" },
  { id: "gent", name: "高帽先生" },
  { id: "baker", name: "胖面包师" },
] as const;

const SKIN = ["#e9b98f", "#f0c7a0", "#dcae86", "#f2c9a6"];

function Eyes({ mood }: { mood: Mood }) {
  switch (mood) {
    case "think":
      return <g fill={INK}><circle cx="41" cy="50" r="3.2" /><circle cx="63" cy="50" r="3.2" /><path d="M33 42l12-2M55 40l12 3" stroke={INK} strokeWidth="2.6" strokeLinecap="round" /></g>;
    case "smug":
      return <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none"><path d="M33 51h10M55 51h10" /><path d="M33 44l10 2M55 46l10-2" strokeWidth="2.4" /></g>;
    case "shock":
      return <g><circle cx="39" cy="50" r="6" fill={PAPER} /><circle cx="61" cy="50" r="6" fill={PAPER} /><circle cx="39" cy="50" r="2.6" fill={INK} /><circle cx="61" cy="50" r="2.6" fill={INK} /><path d="M32 39l12 3M56 42l12-3" stroke={INK} strokeWidth="2.4" strokeLinecap="round" /></g>;
    case "dead":
      return <g stroke={INK} strokeWidth="3" strokeLinecap="round"><path d="M34 45l9 9M43 45l-9 9M56 45l9 9M65 45l-9 9" /></g>;
    case "win":
      return <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none"><path d="M33 52q5-7 10 0M55 52q5-7 10 0" /></g>;
    default:
      return <g fill={INK}><circle cx="39" cy="50" r="3.2" /><circle cx="61" cy="50" r="3.2" /></g>;
  }
}
function Mouth({ mood }: { mood: Mood }) {
  switch (mood) {
    case "think": return <circle cx="54" cy="69" r="2.6" fill={INK} />;
    case "smug": return <path d="M42 68q10 5 18-3" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />;
    case "shock": return <ellipse cx="50" cy="70" rx="5" ry="6.5" fill={INK} />;
    case "dead": return <g><path d="M42 69h16" stroke={INK} strokeWidth="3" strokeLinecap="round" /><path d="M52 69q2 8 6 0" fill={RED} /></g>;
    case "win": return <path d="M40 65q10 12 20 0z" fill={INK} />;
    default: return <path d="M44 68h12" stroke={INK} strokeWidth="3" strokeLinecap="round" />;
  }
}
function Cheeks({ mood }: { mood: Mood }) {
  if (mood === "dead") return <g fill={TEAL} opacity=".35"><circle cx="34" cy="61" r="5" /><circle cx="66" cy="61" r="5" /></g>;
  return <g fill={RED} opacity={mood === "win" || mood === "smug" ? 0.45 : 0.25}><circle cx="33" cy="61" r="5" /><circle cx="67" cy="61" r="5" /></g>;
}

/** 一位酒客的半身像 */
export function Patron({ who, mood = "idle", size = 72 }: { who: number; mood?: Mood; size?: number }) {
  const k = ((who % 4) + 4) % 4;
  const skin = SKIN[k];
  return (
    <svg viewBox="0 0 100 110" width={size} height={size * 1.1} className={"lt-patron m-" + mood} aria-hidden="true">
      {/* 肩膀和衣服 */}
      {k === 0 && <path d="M8 110c2-18 18-26 42-26s40 8 42 26z" fill={TEAL} />}
      {k === 1 && <g><path d="M8 110c2-18 18-26 42-26s40 8 42 26z" fill={BROWN} /><path d="M30 86q20 14 40 0l-4 10q-16 8-32 0z" fill={RED} /></g>}
      {k === 2 && <g><path d="M10 110c2-18 16-26 40-26s38 8 40 26z" fill={INK} /><path d="M44 86h12l-6 16z" fill={PAPER} /><path d="M45 88l5 4 5-4-5 5z" fill={RED} /></g>}
      {k === 3 && <g><path d="M4 110c2-20 20-28 46-28s44 8 46 28z" fill={PAPER} /><path d="M30 92h40v18H30z" fill={OCHRE} opacity=".9" /></g>}
      {/* 头 */}
      <g className="lt-patron-head">
        {k === 0 && <path d="M22 54c0-20 12-32 28-32s28 12 28 32-12 34-28 34-28-14-28-34z" fill={skin} />}
        {k === 1 && <ellipse cx="50" cy="56" rx="27" ry="30" fill={skin} />}
        {k === 2 && <path d="M28 50c0-18 10-26 22-26s22 8 22 26-8 38-22 38-22-20-22-38z" fill={skin} />}
        {k === 3 && <ellipse cx="50" cy="58" rx="31" ry="29" fill={skin} />}
        <Cheeks mood={mood} />
        <Eyes mood={mood} />
        <Mouth mood={mood} />
        {/* 各自的特征 */}
        {k === 0 && (
          <g>
            <path d="M24 62c4 22 14 32 26 32s22-10 26-32c-6 6-14 8-26 8s-20-2-26-8z" fill="#cfc6b8" />
            <path d="M40 66q10-6 20 0q-10 4-20 0z" fill="#b8ad9c" />
            {mood !== "shock" && mood !== "win" && mood !== "dead" ? null : <Mouth mood={mood} />}
            <path d="M22 40c2-16 14-24 28-24s26 8 28 24c-18-6-38-6-56 0z" fill={RED} />
            <rect x="20" y="36" width="60" height="8" rx="4" fill="#9c3320" />
          </g>
        )}
        {k === 1 && (
          <g fill={OCHRE}>
            <circle cx="28" cy="36" r="11" /><circle cx="42" cy="28" r="12" /><circle cx="58" cy="28" r="12" /><circle cx="72" cy="36" r="11" />
            <circle cx="22" cy="50" r="8" /><circle cx="78" cy="50" r="8" />
            <circle cx="24" cy="66" r="3.5" fill={RED} /><circle cx="76" cy="66" r="3.5" fill={RED} />
          </g>
        )}
        {k === 2 && (
          <g>
            <rect x="30" y="4" width="40" height="26" rx="3" fill={INK} />
            <rect x="30" y="22" width="40" height="5" fill={RED} />
            <rect x="20" y="28" width="60" height="6" rx="3" fill={INK} />
            <path d="M38 60q6-4 12 0q6-4 12 0q-6 3-12 0q-6 3-12 0z" fill={INK} />
          </g>
        )}
        {k === 3 && (
          <g>
            <path d="M24 38c4-12 14-16 26-16s22 4 26 16z" fill={PAPER} />
            <path d="M22 40c-6-14 6-24 14-18 2-10 22-12 28 0 8-6 20 4 14 18z" fill={PAPER} />
            <path d="M24 40h52v5H24z" fill="#e3d4b0" />
          </g>
        )}
      </g>
    </svg>
  );
}
