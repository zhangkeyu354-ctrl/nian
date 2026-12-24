import { useEffect, useState } from "react";
import { turnNumbers, type State } from "../../../../packages/grand-hotel/src/engine.ts";
import { Die } from "./art.tsx";
import { seatStyle, Sheet } from "./parts.tsx";
import { TIME } from "./Scene.tsx";

export type Slot = { p: number; k: number; state: "done" | "now" | "next" | "passed" };
/** 这一轮从头到尾谁先谁后。拿了骰子还没按结束回合的，仍算正在行动。 */
export function turnPlan(s: State): Slot[] {
  if (s.phase !== "turn") return [];
  return s.players.flatMap((x, p) => turnNumbers(s, x).map((n, k) => {
    const now = p === s.actor && k === x.dice.length - (s.turn.die ? 1 : 0);
    return { n, p, k, state: now ? "now" : k < x.dice.length ? "done" : x.passed ? "passed" : "next" } as Slot & { n: number };
  })).sort((a, b) => a.n - b.n).map(({ p, k, state }) => ({ p, k, state }));
}
/** 等别人的时候，告诉我什么时候到我。 */
export function whenMine(s: State, me: number): string {
  if (me < 0) return "";
  const ahead = (n: number) => n < 0 ? "" : n === 0 ? "下一个就是你" : `再等 ${n} 次就到你`;
  if (s.phase === "guest0") return ahead(s.order.indexOf(me) - 1);
  if (s.phase === "rooms0" || s.phase === "emperor") return s.players[me].todo.length ? "" : "你已经弄好了";
  if (s.phase !== "turn" || s.actor === me) return "";
  const at = turnPlan(s).filter(x => x.state === "next").findIndex(x => x.p === me);
  if (at >= 0) return ahead(at);
  if (s.players[me].dice.length < 2) return "你先过了，等重掷";
  return s.round === 7 ? "你都行动完了" : "你要等下一轮";
}

/** 一排最多要放 8 个，只写名字的头两个字，座位颜色帮着认。 */
const short = (name: string) => Array.from(name.replace("电脑·", "")).slice(0, 2).join("");
/** 这轮的先后，一眼看到现在是谁、什么时候到自己；点开有完整说明。 */
export function TurnRow({ s, names, me, open }: { s: State; names: string[]; me: number; open: () => void }) {
  const list = turnPlan(s).filter(x => x.state === "now" || x.state === "next"); if (list.length < 2) return null;
  return <button type="button" className="gh-turns" onClick={open} aria-label={`这轮接下来：${list.map(x => names[x.p]).join("、")}。点开看轮次说明`}>
    <small>先后</small><span>{list.map(x => <b key={x.p + ":" + x.k} data-now={x.state === "now" || undefined} data-me={x.p === me || undefined} style={seatStyle(x.p)}>{short(names[x.p])}</b>)}</span>
  </button>;
}
export function TurnSheet({ s, names, me, close }: { s: State; names: string[]; me: number; close: () => void }) {
  const plan = turnPlan(s), when = whenMine(s, me), first = s.opts.m4 && s.key != null ? s.key : (s.start + 1) % s.n;
  return <Sheet title={`第 ${s.round} 轮，${TIME[s.round]}`} close={close}>
    {when && <p className="gh-note"><b>{when}</b></p>}
    {plan.length > 0 && <><h3>这一轮的先后</h3><ol className="gh-plan">{plan.map((x, i) => <li key={i} data-state={x.state} style={seatStyle(x.p)}><i>{i + 1}</i><b>{names[x.p]}</b>
      {x.state === "done" ? <span>{s.players[x.p].dice[x.k] ? <>拿了<Die v={s.players[x.p].dice[x.k]} size={18}/></> : "拿了钥匙"}</span> : <span>{x.state === "now" ? "正在行动" : x.state === "passed" ? "先过了，等重掷" : `第 ${x.k + 1} 颗骰子`}</span>}</li>)}</ol></>}
    <h3>怎么轮</h3>
    <p>一局 7 轮，每人每轮行动 2 次，每次拿 1 颗骰子。{s.opts.m4 ? "大家按顺序走一圈，再走一圈。" : "先从头走到尾，再从尾走回头，所以最后一位会连着行动两次。"}</p>
    {s.round < 7 && <p>下一轮由{names[first]}先手{s.opts.m4 && s.key == null ? "；有人拿走万能钥匙，就改成拿钥匙的人先手" : ""}。</p>}
    <p>第 3、5、7 轮结束，皇帝来访。</p>
  </Sheet>;
}

/** 自己这步停了太久、同桌还在等：该提醒了。key 变了就重新算。 */
export function useLate(on: boolean, key: string, ms = 30_000) {
  const [late, setLate] = useState("");
  useEffect(() => { if (!on) return; const t = setTimeout(() => setLate(key), ms); return () => clearTimeout(t); }, [on, key]);
  return on && late === key;
}
