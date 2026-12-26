import type { Server } from "socket.io";
export function attachClever(
  io: Server,
  dir: string,
  maxRooms: number,
  idleMs: number,
): Map<string, unknown>;
