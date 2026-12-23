/** 灵感实验室的背景：三种灯光淡入淡出。白天写卡排序，揭晓时熄灯打一束光，闯关成功全场亮起来。 */
import { stage } from "./parts.tsx";
export type Mood = "day" | "hush" | "glow";
export function Scene({ mood = "day" }: { mood?: Mood }) {
  return (
    <div className="nd-scene" data-mood={mood} aria-hidden="true">
      <i className="lit day" /><i className="lit hush" /><i className="lit glow" />
      <div className="nd-dust">{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 9) % 96}%`, animationDuration: `${11 + (i * 5) % 9}s`, animationDelay: `${-i * 2.3}s` }} />)}</div>
    </div>
  );
}
/** 全队的灯泡：亮着的是还能错的次数。breaking 是正在碎掉的那盏，lighting 是正在重新点亮的 */
export function Bulbs({ lit, total, breaking, lighting, big }: { lit: number; total: number; breaking?: boolean; lighting?: boolean; big?: boolean }) {
  return (
    <div className={"nd-bulbs" + (big ? " big" : "")} role="img" aria-label={`还亮着 ${lit} 盏灯，一共 ${total} 盏`}>
      {Array.from({ length: total }, (_, i) => {
        const on = i < lit, cls = breaking && i === lit ? " break" : lighting && i === lit - 1 ? " relight" : "";
        return <span key={i} className={"nd-bulb" + (on ? " on" : "") + cls} style={{ animationDelay: `${-i * 0.7}s` }}>
          <img src={stage("bulb-off")} alt="" draggable={false} /><img className="lit" src={stage("bulb-on")} alt="" draggable={false} />
          {cls === " break" && <em>{Array.from({ length: 8 }, (_, k) => <i key={k} style={{ "--a": `${k * 45 + 12}deg` } as React.CSSProperties} />)}</em>}
        </span>;
      })}
    </div>
  );
}
