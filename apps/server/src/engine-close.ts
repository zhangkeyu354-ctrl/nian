import type { Server } from "socket.io";

const callbacks = new WeakMap<object, Set<() => void>>();

/** Room modules share one Engine.IO close listener while retaining their own cleanup. */
export function onEngineClose(io: Server, close: () => void) {
  const engine = io.engine;
  let group = callbacks.get(engine);
  if (!group) {
    group = new Set();
    callbacks.set(engine, group);
    engine.once("close", () => runEngineClose(io));
  }
  group.add(close);
}

/** 停机前把各房间的计时停下、没写完的存盘；不断开玩家的连接，免得大家被记成离线。 */
export function runEngineClose(io: Server) {
  const group = callbacks.get(io.engine);
  if (!group) return;
  callbacks.delete(io.engine);
  for (const callback of group)
    try { callback(); } catch (error) { console.warn("停机收尾失败", String(error)); }
}
