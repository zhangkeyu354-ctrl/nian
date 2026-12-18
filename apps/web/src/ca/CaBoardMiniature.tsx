import type { Cell } from "../../../../packages/shared/src/ca/types.ts";
import { center } from "./CaMap.tsx";
import { hex, ink, vertices } from "./ca-art.tsx";

const miniatureColors = { bear: "#f3d1a2", elk: "#f0cb79", salmon: "#edb2ce", hawk: "#b2d9e3", fox: "#f4af7c" };

export function CaBoardMiniature({ board, label, className }: {
  board: readonly Cell[]; label?: string; className?: string;
}) {
  if (!board.length) return null;
  const spots = board.map(cell => ({ cell, ...center(cell) }));
  const x = Math.min(...spots.map(p => p.x)) - 32, y = Math.min(...spots.map(p => p.y)) - 35;
  const width = Math.max(...spots.map(p => p.x)) - x + 32, height = Math.max(...spots.map(p => p.y)) - y + 35;
  return <svg className={className} data-ca-board-miniature data-ca-board-miniature-cells={spots.length}
    viewBox={`${x} ${y} ${width} ${height}`} role={label ? "img" : undefined}
    aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      {spots.map(({ cell, x: left, y: top }) => <g key={cell.q + "," + cell.r} transform={`translate(${left} ${top})`}>
        {vertices.map((point, i) => {
          const color = ink[cell.tile.edges[(i - cell.rotation + 6) % 6]];
          return <path key={i} d={`M0 0 L${point} L${vertices[(i + 1) % 6]}Z`} fill={color} stroke={color} strokeWidth="1"/>;
        })}
        <polygon points={hex} fill="none" stroke="#3b5241" strokeWidth="3" strokeLinejoin="round" />
        {cell.animal && <circle r="10" fill={miniatureColors[cell.animal]} stroke="#2a392d" strokeWidth="4" />}
        {cell.landmark && <path d="M0 -13 13 0 0 13-13 0Z" fill="#f6daad" stroke="#64482e" strokeWidth="4" />}
      </g>)}
  </svg>;
}
