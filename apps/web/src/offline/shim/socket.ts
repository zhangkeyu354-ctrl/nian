/**
 * 离线版：代替 socket.io。「服务器」就在同一个网页里，两头直接递消息，所以没网也能玩。
 * 只实现各游戏真正用到的部分；消息照样转一遍 JSON，两边不会共用同一个对象。
 */
type Fn = (...args: any[]) => any;
const copy = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const later = (f: () => void) => { queueMicrotask(f); };

class Emitter {
  private map = new Map<string, Fn[]>();
  private any: Fn[] = [];
  on(ev: string, f: Fn) { this.map.set(ev, [...(this.map.get(ev) ?? []), f]); return this; }
  addListener(ev: string, f: Fn) { return this.on(ev, f); }
  once(ev: string, f: Fn) { const g: Fn & { inner?: Fn } = (...a) => { this.off(ev, g); f(...a); }; g.inner = f; return this.on(ev, g); }
  off(ev?: string, f?: Fn) {
    if (!ev) this.map.clear();
    else if (!f) this.map.delete(ev);
    else this.map.set(ev, (this.map.get(ev) ?? []).filter((g: Fn & { inner?: Fn }) => g !== f && g.inner !== f));
    return this;
  }
  removeListener(ev: string, f: Fn) { return this.off(ev, f); }
  removeAllListeners(ev?: string) { return this.off(ev); }
  onAny(f: Fn) { this.any.push(f); return this; }
  offAny(f?: Fn) { this.any = f ? this.any.filter(g => g !== f) : []; return this; }
  listeners(ev: string) { return [...(this.map.get(ev) ?? [])]; }
  hasListeners(ev: string) { return this.listeners(ev).length > 0; }
  setMaxListeners() { return this; }
  fire(ev: string, args: any[]) {
    if (ev !== "connect" && ev !== "disconnect" && ev !== "connection") for (const f of [...this.any]) guard(() => f(ev, ...args));
    for (const f of this.listeners(ev)) guard(() => f(...args));
  }
}
function guard(f: () => void) { try { f(); } catch (e) { console.error(e); } }

let seq = 0;
class ServerSocket extends Emitter {
  data: Record<string, any> = {};
  connected = true;
  rooms: Set<string>;
  handshake = { headers: {} as Record<string, string>, address: "local", auth: {}, query: {} };
  constructor(readonly nsp: LocalServer, readonly id: string, readonly client: ClientSocket) { super(); this.rooms = new Set([id]); nsp.enter(id, id); }
  emit(ev: string, ...args: any[]) {
    const ack = typeof args.at(-1) === "function" ? args.pop() as Fn : null, body = copy(args);
    later(() => { if (this.connected) this.client.fire(ev, ack ? [...body, (...r: any[]) => later(() => ack(...copy(r)))] : body); });
    return true;
  }
  join(room: string | string[]) { for (const r of [room].flat()) { this.rooms.add(r); this.nsp.enter(r, this.id); } }
  leave(room: string) { this.rooms.delete(room); this.nsp.exit(room, this.id); }
  to(room: string | string[]) { return this.nsp.target([room].flat(), this.id); }
  in(room: string | string[]) { return this.to(room); }
  get broadcast() { return this.nsp.target(null, this.id); }
  get volatile() { return this; }
  compress() { return this; }
  use() { return this; }
  disconnect() { this.client.close("io server disconnect"); return this; }
}

export class LocalServer extends Emitter {
  sockets = { sockets: new Map<string, ServerSocket>(), adapter: { rooms: new Map<string, Set<string>>() } };
  engine = new Emitter();
  of(name: string) { return name === "/" ? this : new LocalServer(); }
  enter(room: string, id: string) { const m = this.sockets.adapter.rooms; if (!m.has(room)) m.set(room, new Set()); m.get(room)!.add(id); }
  exit(room: string, id: string) { const s = this.sockets.adapter.rooms.get(room); if (s?.delete(id) && !s.size) this.sockets.adapter.rooms.delete(room); }
  target(rooms: string[] | null, except?: string) {
    const ids = () => new Set(rooms ? rooms.flatMap(r => [...(this.sockets.adapter.rooms.get(r) ?? [])]) : this.sockets.sockets.keys());
    const socks = () => [...ids()].filter(id => id !== except).flatMap(id => this.sockets.sockets.get(id) ?? []);
    const it = {
      emit: (ev: string, ...a: any[]) => { for (const s of socks()) s.emit(ev, ...a); return true; },
      to: (r: string | string[]) => this.target([...(rooms ?? []), ...[r].flat()], except), in: (r: string | string[]) => it.to(r),
      except: (_r: string) => it, get volatile() { return it; },
      fetchSockets: async () => socks(), disconnectSockets: () => socks().forEach(s => s.disconnect()), socketsLeave: (r: string) => socks().forEach(s => s.leave(r)),
    };
    return it;
  }
  to(room: string | string[]) { return this.target([room].flat()); }
  in(room: string | string[]) { return this.to(room); }
  emit(ev: string, ...a: any[]) { return this.target(null).emit(ev, ...a); }
}
/** 网页里唯一的「服务器」 */
export const localServer = new LocalServer();

class ClientSocket extends Emitter {
  id: string | undefined;
  connected = false;
  private peer: ServerSocket | null = null;
  private wanted = false;
  private queue: (() => void)[] = [];
  constructor(private dead: boolean, auto: boolean) { super(); if (auto) this.connect(); }
  get disconnected() { return !this.connected; }
  get active() { return this.wanted; }
  get volatile() { return this; }
  compress() { return this; }
  readonly io = Object.assign(new Emitter(), { opts: {}, engine: Object.assign(new Emitter(), { transport: { name: "local" } }), reconnection: () => true });
  connect() {
    if (this.wanted) return this;
    this.wanted = true;
    if (!this.dead) setTimeout(() => {
      if (!this.wanted || this.connected) return;
      this.id = "local-" + ++seq;
      this.peer = new ServerSocket(localServer, this.id, this);
      localServer.sockets.sockets.set(this.id, this.peer);
      this.connected = true;
      localServer.fire("connection", [this.peer]);
      this.fire("connect", []);
      this.queue.splice(0).forEach(f => f());
    }, 0);
    return this;
  }
  open() { return this.connect(); }
  close(reason = "io client disconnect") {
    this.wanted = false; this.queue = [];
    const peer = this.peer;
    if (!peer) return this;
    this.peer = null; this.connected = false; this.id = undefined; peer.connected = false;
    localServer.sockets.sockets.delete(peer.id);
    for (const r of [...peer.rooms]) localServer.exit(r, peer.id);
    peer.rooms.clear();
    later(() => { peer.fire("disconnect", [reason]); this.fire("disconnect", [reason]); });
    return this;
  }
  disconnect() { return this.close(); }
  emit(ev: string, ...args: any[]) {
    const ack = typeof args.at(-1) === "function" ? args.pop() as Fn : null, body = copy(args);
    const send = () => { const peer = this.peer; if (!peer) return; later(() => peer.fire(ev, ack ? [...body, (...r: any[]) => { const v = copy(r); later(() => ack(...v)); }] : body)); };
    if (this.connected) send(); else this.queue.push(send);
    return this;
  }
  timeout(ms: number) {
    const run = (ev: string, args: any[], done: Fn) => {
      let over = false;
      const t = setTimeout(() => { if (!over) { over = true; done(new Error("operation has timed out")); } }, ms);
      this.emit(ev, ...args, (...r: any[]) => { if (!over) { over = true; clearTimeout(t); done(null, ...r); } });
    };
    return {
      emit: (ev: string, ...args: any[]) => { const done = typeof args.at(-1) === "function" ? args.pop() as Fn : () => {}; run(ev, args, done); return this; },
      emitWithAck: (ev: string, ...args: any[]) => new Promise<any>((ok, no) => run(ev, args, (e, v) => (e ? no(e) : ok(v)))),
    };
  }
  emitWithAck(ev: string, ...args: any[]) { return new Promise<any>(ok => this.emit(ev, ...args, ok)); }
}
/** 和 socket.io-client 的 io() 同名同用法。带路径的（全站提示频道）离线时永远连不上，不影响玩 */
export function io(a?: string | { autoConnect?: boolean }, b?: { autoConnect?: boolean }) {
  const opts = typeof a === "object" ? a : b;
  return new ClientSocket(typeof a === "string" && a.startsWith("/") && a !== "/", opts?.autoConnect !== false);
}
export type Socket = ClientSocket;
