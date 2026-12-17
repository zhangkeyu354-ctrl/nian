import type { PartyAdapter } from "../party.ts";

/**
 * 炸弹猫的派对接入层。适配器本体由 ek-rooms.ts 通过通用 private-table 的
 * privateTableParty 生成（与普通房共用同一套房间、计时和人机），这里只做登记与核对。
 */
const expected = { game: "ek" } as const;
export function ekParty(store: { adapter: PartyAdapter }): PartyAdapter {
  if (store.adapter.game !== expected.game) throw Error("炸弹猫派对接入层代号不符");
  return store.adapter;
}
