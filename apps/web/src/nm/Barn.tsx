/** 牧场谷仓：三维渲染的白天、点灯两版叠在一起（scripts/nm-stage），一轮打 10 张，天色就从下午走到点灯。 */
import { useEffect, useState } from "react";
import { NM_ART } from "./art.tsx";

const pic = (n: string) => `${NM_ART}barn/${n}.webp`;
const isWide = () => innerWidth > innerHeight * 0.95;
export function Barn({ night }: { night: number }) {
  const [wide, setWide] = useState(isWide);
  useEffect(() => {
    const f = () => setWide(isWide());
    addEventListener("resize", f);
    return () => removeEventListener("resize", f);
  }, []);
  const k = wide ? "w" : "p";
  return (
    <div className={"nm-scene k-" + k} aria-hidden="true">
      <div className="nm-scene-in">
        <img src={pic(k + "-day")} alt="" draggable={false} />
        <img className="nm-dark" src={pic(k + "-night")} alt="" draggable={false} style={{ opacity: night }} />
        <i className="nm-lamp a" style={{ opacity: 0.15 + night * 0.85 }} /><i className="nm-lamp b" style={{ opacity: 0.15 + night * 0.85 }} />
      </div>
    </div>
  );
}
