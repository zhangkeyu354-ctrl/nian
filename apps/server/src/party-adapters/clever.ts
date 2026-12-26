import type { PartyAdapter } from "../party.ts";
import { attachClever, cleverResult } from "../clever.mjs";

export function cleverParty(store: ReturnType<typeof attachClever>): PartyAdapter {
  return {
    game: "clever", min: 2, max: 4, bots: false,
    start(members, opts) {
      if (!members.length || members.length > 4) throw Error("聪明绝顶需要 2–4 名玩家");
      const board = (opts.settings as { board?: unknown } | undefined)?.board;
      return store.createParty(members.map(m => m.name), opts.hostIndex ?? 0, Number.isInteger(board) && Number(board) >= 0 && Number(board) <= 8 ? Number(board) : 0);
    },
    /** 再来一局：接着用同一张计分盘 */
    replaySettings: code => ({ board: store.rooms.get(code)?.id }),
    join: (code, name) => store.joinParty(code, name),
    syncHostSeat: (code, id) => store.setPartyHost(code, id),
    prepareWaitingLeave: seat => store.leaveParty(seat),
    result(code) {
      const end = cleverResult(store.rooms.get(code));
      return end && { finished: true, ...end };
    },
  };
}
