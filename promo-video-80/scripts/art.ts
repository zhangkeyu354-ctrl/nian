/** 传情画意测试用：几位用联机协议直接操作的假玩家，会选主题、写题、画画、猜、投票；浏览器只留两个来点。 */
import { io, type Socket } from "socket.io-client";
import { gameScope, type Point } from "../../packages/drawing-party/src/index.ts";

const SAY = ["骑着恐龙去上班的外卖小哥", "猫", "下雨天忘带伞还笑得很开心的企鹅先生和它的十二个好朋友们一起去春游啦", "披萨火箭", "三只小猪开火锅店", "月亮掉进了杯子", "会飞的拖鞋", "熊猫打太极"];
const circle = (x: number, y: number, r: number, ry = r, n = 30): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * 6.29) * r, y + Math.sin((i / n) * 6.29) * ry]);
const line = (...p: [number, number][]) => p.flatMap(([x, y], i) => (i ? Array.from({ length: 8 }, (_, k): [number, number] => [p[i - 1][0] + ((x - p[i - 1][0]) * (k + 1)) / 8, p[i - 1][1] + ((y - p[i - 1][1]) * (k + 1)) / 8]) : [[x, y] as [number, number]]));
/** 几幅看得出是什么的小画：猫、火箭、下雨的房子 */
export const ART: { c: number; w: number; p: [number, number][] }[][] = [
  [{ c: 0, w: 8, p: circle(512, 540, 210, 260) }, { c: 0, w: 8, p: line([330, 400], [350, 160], [470, 295]) }, { c: 0, w: 8, p: line([694, 400], [674, 160], [554, 295]) }, { c: 3, w: 28, p: circle(435, 480, 12, 18, 10) }, { c: 3, w: 28, p: circle(590, 480, 12, 18, 10) }, { c: 1, w: 16, p: line([490, 580], [512, 610], [534, 580]) }, { c: 0, w: 4, p: line([400, 600], [220, 560]) }, { c: 0, w: 4, p: line([400, 630], [220, 660]) }, { c: 0, w: 4, p: line([624, 600], [804, 560]) }, { c: 0, w: 4, p: line([624, 630], [804, 660]) }],
  [{ c: 4, w: 16, p: line([400, 760], [400, 380], [512, 150], [624, 380], [624, 760], [400, 760]) }, { c: 1, w: 8, p: circle(512, 430, 60, 80) }, { c: 1, w: 16, p: line([400, 600], [290, 800], [400, 760]) }, { c: 1, w: 16, p: line([624, 600], [734, 800], [624, 760]) }, { c: 2, w: 28, p: line([450, 800], [480, 960], [512, 830], [545, 960], [575, 800]) }, { c: 5, w: 8, p: circle(180, 250, 40, 53) }, { c: 2, w: 8, p: circle(850, 300, 60, 80) }],
  [{ c: 6, w: 16, p: line([280, 900], [280, 480], [512, 250], [744, 480], [744, 900], [280, 900]) }, { c: 0, w: 8, p: line([450, 900], [450, 660], [570, 660], [570, 900]) }, { c: 7, w: 8, p: line([200, 120], [170, 230]) }, { c: 7, w: 8, p: line([400, 80], [370, 190]) }, { c: 7, w: 8, p: line([660, 90], [630, 200]) }, { c: 7, w: 8, p: line([860, 140], [830, 260]) }, { c: 9, w: 28, p: line([60, 930], [240, 920]) }, { c: 9, w: 28, p: line([790, 920], [980, 930]) }],
];
export class TpBot {
  s: any = null; token = ""; busy = false; hold = false; op = 0; peeked: string[] = [];
  constructor(public socket: Socket, public name: string, public code: string, public n: number) {}
  static async join(url: string, code: string, name: string, n: number) {
    const socket = io(url, { transports: ["websocket"], forceNew: true });
    await new Promise<void>((ok) => socket.on("connect", () => ok()));
    const b = new TpBot(socket, name, code, n);
    socket.on("dp:update", (s: any) => { b.take(s); void b.think(); });
    await b.req("dp:join", { code });
    const a = await b.req("dp:claim", { code, name });
    b.token = a.token; b.take(a.snapshot);
    return b;
  }
  async req(e: string, p: object) { const r = await this.socket.timeout(8000).emitWithAck(e, p); if (!r.ok) throw Error(r.error); return r; }
  take(s: any) {
    this.s = s; const v = s.view;
    if (v?.phase === "TASK" && v.albums?.some((a: any) => a.entries.length)) this.peeked.push("没揭晓就收到了传话本");
  }
  async act(action: object) {
    const a = await this.req("dp:action", { code: this.code, token: this.token, op: `b${++this.op}`, scope: this.s?.view ? gameScope(this.s.view) : "lobby", action });
    if (a.snapshot) this.take(a.snapshot);
  }
  async draw(scope: string, id: string) {
    const art = ART[(this.n + Number(id.split("-").at(-1))) % ART.length]; let k = 0;
    for (const s of art) {
      const points = s.p.map(([x, y], i): Point => [Math.round(x), Math.round(y), i * 16]);
      await this.req("dp:stroke", { code: this.code, token: this.token, scope, chunk: { id: `${id}-${k++}`, seq: 0, color: s.c, width: s.w, points, end: true } });
      await new Promise((r) => setTimeout(r, 70));
    }
  }
  /** 该自己出手就出一手；hold 时停手 */
  async think() {
    const v = this.s?.view, me = this.s?.me;
    if (!v || !me || this.busy || this.hold) return;
    let c: object | null = null;
    if (v.phase === "THEME" && v.myThemeVote === undefined) c = { type: "THEME_VOTE", theme: 6 };
    else if (v.phase === "PROMPT" && !v.submitted) c = { type: "TEXT", text: SAY[this.n % SAY.length] };
    else if (v.phase === "TASK" && !v.submitted) c = v.task.kind === "drawing" ? { type: "SUBMIT" } : { type: "TEXT", text: SAY[(this.n + v.step) % SAY.length] };
    else if (v.phase === "VERDICT" && !(me in (v.verdictVotes ?? {}))) c = { type: "VERDICT_VOTE", chain: v.awardChain, choice: this.n % 3 ? "offtrack" : "success" };
    else if (v.phase === "AWARD" && !v.myAwardVote) { const o = v.awardCandidates.filter((x: string) => x !== me); c = { type: "AWARD_VOTE", chain: v.awardChain, mvp: o[0], dud: o.at(-1) }; }
    if (!c) return;
    this.busy = true;
    try {
      await new Promise((r) => setTimeout(r, 200));
      if (!this.hold) { if ((c as any).type === "SUBMIT") await this.draw(gameScope(v), v.task.id); await this.act(c); }
    } catch {}
    this.busy = false;
    if (!this.hold) setTimeout(() => void this.think(), 150);
  }
}
