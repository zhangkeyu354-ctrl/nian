export type RoomCapacity = {
  maxRooms: number;
  idleMs: number;
  isProtected: (code: string) => boolean;
};

export class RoomCapacityError extends Error {
  constructor() {
    super("服务器上的房间太多了，请稍后再试。");
  }
}

type RoomStore = {
  rooms: ReadonlyMap<string, unknown>;
  prune(maxIdleMs: number, busy: (code: string) => boolean, now: number, limit?: number): number;
};

export function reserveRoomSlot(store: RoomStore, capacity?: RoomCapacity) {
  if (!capacity || store.rooms.size < capacity.maxRooms) return;
  const { maxRooms, idleMs, isProtected } = capacity;
  const now = Date.now();
  store.prune(idleMs, isProtected, now);
  if (store.rooms.size >= maxRooms) {
    // 只有满房时才能提前回收，且只腾出新房所需的空位。
    store.prune(10 * 60_000, isProtected, now, store.rooms.size - maxRooms + 1);
  }
  if (store.rooms.size >= maxRooms) throw new RoomCapacityError();
}
