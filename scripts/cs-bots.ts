/** 犯罪现场测试用：用联机协议直接出手的假玩家凑够一桌，想看哪个身份就把那个座位交给真浏览器。 */
import { io, type Socket } from "socket.io-client";
import { CS_EVENTS as E } from "../packages/shared/src/cs-protocol.ts";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
export class CsBot {
  s: Any = null; token = "";
  constructor(public socket: Socket, public name: string, public code: string) {}
  get v() { return this.s?.view; }
  get role(): string { return this.v?.myRole; }
  get seat(): number { return this.s?.mySeat; }
  static async join(url: string, code: string, name: string) {
    const socket = io(url, { transports: ["websocket"], forceNew: true });
    await new Promise<void>((ok) => socket.on("connect", () => ok()));
    const b = new CsBot(socket, name, code);
    socket.on(E.update, (s: Any) => { b.s = s; });
    const a = await socket.emitWithAck(E.claim, { code, name });
    if (!a.ok) throw Error(a.error);
    b.token = a.token; b.s = a.snapshot;
    return b;
  }
  private async send(event: string, body: object) {
    const a = await this.socket.emitWithAck(event, { code: this.code, token: this.token, ...body });
    if (!a.ok) throw Error(`${this.name}：${a.error}`);
    if (a.snapshot) this.s = a.snapshot;
    return a;
  }
  act(command: object) { return this.send(E.command, { command }); }
  lobby(action: object) { return this.send(E.lobby, { action }); }
  assist(action: object) { return this.send(E.nightAssist, { action }); }
  chat(text: string) { return this.send(E.chat, { text }); }
}
export async function openRoom(url: string) {
  const socket = io(url, { transports: ["websocket"], forceNew: true });
  await new Promise<void>((ok) => socket.on("connect", () => ok()));
  const { code } = await socket.emitWithAck(E.create, {});
  socket.disconnect();
  return code as string;
}
export const NAMES = ["阿哲", "小满", "老周", "Momo", "橘子", "大宝", "林夕", "阿May", "石头", "可乐", "七七", "小北"];
/** 一桌人：0 号默认是鉴证专家兼房主 */
export async function table(url: string, count: number, setup: object = {}) {
  const code = await openRoom(url), bots: CsBot[] = [];
  for (let i = 0; i < count; i++) bots.push(await CsBot.join(url, code, NAMES[i]));
  if (Object.keys(setup).length) await bots[0].lobby({ type: "configure", ...setup });
  const by = (role: string) => bots.find((b) => b.role === role);
  const expert = () => by("forensic")!;
  const wait = async (ok: () => boolean, ms = 20_000) => { for (const end = Date.now() + ms; !ok();) { if (Date.now() > end) throw Error("等太久：" + bots[0].v?.phase); await new Promise((r) => setTimeout(r, 60)); } };
  /** 专家把还没标的板都标上 */
  const mark = async (gap = 0) => { const b = expert(); for (const t of b.v.board.tiles) if (b.v.board.markers[t] === undefined) { await b.act({ type: "mark", tile: t, option: Math.floor(Math.random() * 6) }); if (gap) await new Promise((r) => setTimeout(r, gap)); } };
  return { code, bots, by, expert, wait, mark };
}
