import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PkxTable } from "../src/pkm/PkxTable.tsx";
import type { PkmNet } from "../src/pkm/pkm-net.ts";
import { loadPkmPrivateFan } from "../../server/src/pkm-fan-private.ts";
import type { PkmRoomSnapshot } from "../../../packages/shared/src/pkm-protocol.ts";
import { applyPkmAction, choosePkmAutoAction, createPkmGame, viewPkmGame } from "../../../packages/splendor-pokemon/src/index.ts";

function depleteToMegaOnly() {
  loadPkmPrivateFan("127.0.0.1", false);
  for (let seed = 1; seed <= 50; seed++) {
    let state = createPkmGame(["a", "b"], { seed, firstPlayerId: "a", fan: { mega: "classic", shop: false } });
    for (let i = 0; i < 180 && state.turnPlayerId; i++) {
      const actor = state.turnPlayerId;
      const view = viewPkmGame(state, actor);
      if (view.phase === "evolution" && !view.legal?.evolutions.length && view.fan?.legal?.evolve.length) return { state, actor };
      const move = choosePkmAutoAction(state, actor);
      if (!move) break;
      state = applyPkmAction(state, actor, move);
    }
  }
  throw Error("未从合法行动得到仅可超级进化的回合");
}
const noop = () => {};
describe("宝可梦牌桌仅超级进化窗口", () => {
  it("只有行动者能打开现有进化框，跳过不消耗球和代币、不改变队伍", () => {
    const { state, actor } = depleteToMegaOnly();
    const markup = (id: string) => {
      const view = viewPkmGame(state, id);
      const room: PkmRoomSnapshot = { code: "GAME", count: 2, version: 1, match: 1, hostId: "a",
        mySeat: id, phase: "playing", party: false, notes: [], deadline: 0, serverNow: 0, view,
        players: ["a", "b"].map((p, seat) => ({ id: p, seat, name: p === "a" ? "春山" : "青叶", connected: true, ready: true, bot: false, trainer: seat ? "misty" as const : "ash" as const })) };
      return renderToStaticMarkup(createElement(PkxTable, { room, view, left: null, selected: null,
        select: noop, open: noop, openMore: noop, showPlayer: noop, inspectCard: noop, capture: noop,
        reserve: noop, take: noop, flash: "", beat: null, motion: true, net: { busy: false, online: true } as PkmNet }));
    };
    expect(markup(actor)).toContain('data-pkm-main="evolution"');
    expect(markup(actor === "a" ? "b" : "a")).not.toContain('data-pkm-main="evolution"');
    const after = applyPkmAction(state, actor, { type: "skipEvolution" });
    const old = state.players.find(p => p.id === actor)!, next = after.players.find(p => p.id === actor)!;
    expect(after.turnNumber).toBe(state.turnNumber + 1);
    expect(next.balls).toEqual(old.balls);
    expect(next.fan?.token).toBe(old.fan?.token);
    expect(next.captured).toEqual(old.captured);
  });
});
