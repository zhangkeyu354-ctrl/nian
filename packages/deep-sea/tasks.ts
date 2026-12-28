/** Completed tricks in play order, after winner determination. See docs/deep-sea/资料核验.md. */
export type Trick = {
  winner: number;
  winningRank: number;
  colorTotal: number;
  hasSubmarine: boolean;
};

export function achieved(task: number, seat: number, crew: 3 | 4 | 5, history: readonly Trick[]): boolean {
  const won = history.filter(t => t.winner === seat);
  switch (task) {
    // B · logbook_EN.pdf p21, mission 32. The first/last task allows other wins.
    case 74: return history.length===Math.floor(40/crew)&&!won.length;
    case 80: return history.length===Math.floor(40/crew)&&history[0].winner===seat&&history.at(-1)?.winner===seat;
    case 10: return won.some(t => !t.hasSubmarine && t.winningRank === 5);
    case 48: return won.some(t => !t.hasSubmarine && t.colorTotal > ({3: 23, 4: 28, 5: 31})[crew]);
    case 49: return won.some(t => !t.hasSubmarine && t.colorTotal < ({3: 8, 4: 12, 5: 16})[crew]);
    case 50: return won.some(t => !t.hasSubmarine && [22, 23].includes(t.colorTotal));
    case 85: case 86: case 88: case 89: {
      const length = task === 85 || task === 89 ? 2 : 3;
      if ((task === 88 || task === 89) && won.length !== length) return false;
      let run = 0;
      return history.some(t => {
        run = t.winner === seat ? run + 1 : 0;
        return run >= length;
      });
    }
    default: throw new Error(`CHECK_REQUIRED: task ${task}`);
  }
}
