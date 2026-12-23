/** 纸雕灯：一层层剪纸围成的月夜。三种灯光淡入淡出，月亮、星星、鲸鱼和热气球是单独的剪纸，会自己动。 */
export type Mood = "night" | "hush" | "gold";
const at = (n: string) => `/assets/hua-wu-yu/stage/${n}.webp`;
/** 吊着的星星：[左边距 %, 线长 %, 大小 px, 摇摆周期 s] */
const STARS = [[9, 15, 26, 7], [23, 8, 18, 5.5], [77, 9, 20, 6.2], [91, 17, 28, 7.6], [35, 5, 14, 5], [66, 5.5, 13, 5.8]];

/** moon：0 到 1，月亮有多圆（跟着最高分走） */
export function Scene({ mood = "night", moon = 1 }: { mood?: Mood; moon?: number }) {
  return (
    <div className="hw-scene" data-mood={mood} aria-hidden="true">
      <i className="lit night" /><i className="lit hush" /><i className="lit gold" />
      <div className="hw-moon" style={{ "--wax": 0.16 + 0.84 * Math.max(0, Math.min(1, moon)) } as React.CSSProperties}>
        <span><img src={at("moon")} alt="" /><b /></span>
      </div>
      <img className="hw-drift cloud a" src={at("cloud")} alt="" /><img className="hw-drift cloud b" src={at("cloud")} alt="" />
      <img className="hw-drift whale" src={at("whale")} alt="" /><img className="hw-drift balloon" src={at("balloon")} alt="" />
      {STARS.map(([x, y, s, d], i) => (
        <i key={i} className="hw-hang" style={{ left: x + "%", height: `calc(${y} * var(--app-vh, 1dvh))`, "--s": s + "px", animationDuration: d + "s", animationDelay: -i * 1.3 + "s" } as React.CSSProperties}><img src={at("star")} alt="" /></i>
      ))}
    </div>
  );
}
