import type { Server } from "socket.io";

const callbacks = new WeakMap<object, Set<() => void>>();

/** Room modules share one Engine.IO close listener while retaining their own cleanup. */
export function onEngineClose(io: Server, close: () => void) {
  const engine = io.engine;
  let group = callbacks.get(engine);
  if (!group) {
    group = new Set();
    callbacks.set(engine, group);
    const listeners = group;
    engine.once("close", () => {
      for (const callback of listeners) callback();
      listeners.clear();
      callbacks.delete(engine);
    });
  }
  group.add(close);
}
