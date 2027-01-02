// 单机试玩页：真的牌桌界面，规则在本页里跑，其余座位是电脑。?n=人数&seed=数字&auto=1 自己也由电脑打（录片时也算）
import { useEffect, useRef, useState } from "react"; import { createRoot } from "react-dom/client";
import { apply, setup, viewFor, waiting, type Move, type State } from "../../../packages/wandering-towers/src/engine.ts"; import { BASE, type Opts } from "../../../packages/wandering-towers/src/data.ts"; import { choose } from "../../../packages/wandering-towers/src/bot.ts";
import { Table } from "../../../apps/web/src/wft/Table.tsx"; import "../../../apps/web/src/wft/wft.css"; import { stageHero } from "./hero.ts";
const q = new URLSearchParams(location.search), n = +(q.get("n") ?? 4), seat = Number(q.get("seat") ?? 0); let sd = +(q.get("seed") ?? 5); const rng = (k: number) => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return Math.floor(sd / 0x7fffffff * k) % k; };
const opts: Opts = { ...BASE, ...JSON.parse(q.get("opts") ?? "{}") }; let state: State = setup(n, opts, rng, 0); if (q.get("hero")) state = stageHero(state);
const NAMES = ["阿满", "阿柚", "木子", "老周", "小满", "豆豆"];
function App() {
  const [v, set] = useState(() => viewFor(state, seat)), timer = useRef(0); const go = async (actor: number, m: Move) => { const old = structuredClone(state); try { apply(state, actor, m, rng); set(viewFor(state, seat)); return true; } catch (e) { state = old; console.log("拒绝：" + (e as Error).message); return false; } };
  const idle = () => { (window as never as Record<string, unknown>).idle = true; clearTimeout(timer.current); const w = waiting(state).filter(x => x || q.get("auto")); if (w.length && q.get("still") && q.get("auto")) { const S = (window as never as { S: { clock: { wait(ms: number): Promise<void> } } }).S; void S.clock.wait(450).then(() => { const m = choose(viewFor(state, w[0]), w[0], rng); if (m) void go(w[0], m); }); } else if (w.length && !q.get("still")) timer.current = window.setTimeout(() => { const m = choose(viewFor(state, w[0]), w[0], rng); if (m) void go(w[0], m); }, 350); };
  useEffect(() => { Object.assign(window, { /* 直接改局面，录终局用 */ poke: (f: (s: State) => void) => { f(state); set(viewFor(state, seat)); }, go, state: () => state, view: () => viewFor(state, seat) }); }, []);
  return <Table preferFlat={q.get("flat") === "1"} view={v} me={seat} names={NAMES.slice(0, n)} tints={[0, 1, 2, 3, 4, 5]} act={m => { (window as never as Record<string, unknown>).idle = false; return go(seat, m); }} onIdle={idle} menu={() => {}} expose={(s, sh) => { Object.assign(window, { S: s, show: sh }); s.auto = false; document.title = "ready"; }}/>;
}
createRoot(document.getElementById("root")!).render(<App/>);
