import type { Beat } from "./engine.ts";
/** 每件事演多久（毫秒）。画面照这个演，服务器照这个等，两边对得上。 */
export const BEAT = { land: 420, look: 380, scoop: 620, fill: 420, rest: 220, draw: 720, flock: 1500, empty: 1700, deal: 1300, steal: 1300 } as const;
export function beatMs(b: Beat): number {
  switch (b.t) {
    case "lay": return BEAT.land + (b.top ? 260 : 0) + (b.took.length ? BEAT.look + BEAT.scoop : 0) + b.fill.length * BEAT.fill + BEAT.rest;
    case "draw": return BEAT.draw; case "flock": return BEAT.flock; case "empty": return BEAT.empty; case "deal": return BEAT.deal; case "steal": return BEAT.steal;
    case "fill": return b.cards.length * BEAT.fill + BEAT.rest; case "win": return 600;
  }
}
