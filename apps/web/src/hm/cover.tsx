/** 自然和弦大厅封面：自绘 2.5D 标记组成的小风景（不使用原版美术）。 */
import { Stack, Defs } from "./tokens.tsx";
export function HarmoniesCover() {
  const tokens: [number, number, number[]][] = [[40, 80, [1]], [78, 64, [2, 2, 2]], [116, 80, [3, 3, 4]], [154, 64, [5]], [192, 80, [3, 6]], [97, 104, [1]], [135, 104, [3, 4]], [59, 104, [5]], [173, 104, [2, 2]]];
  return (
    <svg viewBox="0 0 232 150" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block", background: "radial-gradient(120% 90% at 50% 10%,#fbf3d8,#e4d39e)" }}>
      <Defs />
      {tokens.sort((a, b) => a[1] - b[1]).map(([x, y, st], i) => <Stack key={i} stack={st} x={x} y={y} size={17} />)}
      <text x="116" y="138" textAnchor="middle" fontSize="18" fontWeight="800" letterSpacing="6" fill="#4a5f2a">自然和弦</text>
    </svg>
  );
}
