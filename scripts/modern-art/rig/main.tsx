// 摆好一个局面，用真的牌桌组件和真的规则往下走。?s=暗标|同价|公开|季末|终局  &n=人数  &me=先手座位  &seed=数字
import { useEffect, useReducer, useRef } from "react";
import { createRoot } from "react-dom/client";
import { choose } from "../../../packages/modern-art/src/bot.ts";
import { artistOf, BASE, typeOf, type Type } from "../../../packages/modern-art/src/data.ts";
import { advance, apply, auto, finals, setup, viewFor, waiting, ready, type Move, type State } from "../../../packages/modern-art/src/engine.ts";
import { BEAT, openMs } from "../../../packages/modern-art/src/pace.ts";
import type { MoaAction, MoaSnapshot } from "../../../packages/modern-art/src/protocol.ts";
import { Table } from "../../../apps/web/src/moa/Table.tsx";
import { primeAudio } from "../../../apps/web/src/moa/sfx.ts";
import "../../../apps/web/src/moa/moa.css";
const q = new URLSearchParams(location.search), scene = q.get("s") ?? "暗标", N = +(q.get("n") ?? 3), NAMES = ["阿满", "小月", "老周", "青青", "大林"];
const rand = (seed: number) => (n: number) => { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * n); };
/** 让电脑先打到想要的局面 */
function find(): { s: State; rng: (n: number) => number } {
  for (let k = +(q.get("seed") ?? 1); ; k++) {
    const rng = rand(k * 977), s = setup(N, { ...BASE }, rng, 0), want: Type = scene === "公开" ? "open" : "sealed";
    for (let i = 0; i < 9000; i++) {
      if (s.step === "over") { if (scene === "终局" && finals(s).winners.join() === (q.get("win") ?? "0")) return { s, rng }; break; }
      if (scene === "季末" && s.step === "stop" && s.season === 0 && s.own[0].length > 1) return { s, rng };
      if (["暗标", "同价", "公开"].includes(scene) && s.step === "play" && s.ask === (scene === "公开" ? 1 : 0) && s.lots > 3 && s.cash.every(c => c > 50)) { const c = s.hands[s.ask!].find(c => typeOf(c) === want && s.counts[artistOf(c)] < 4); if (c !== undefined) { apply(s, s.ask!, { type: "PLAY", card: c }); return { s, rng }; } }
      const w = waiting(s); if (!w.length) { advance(s, rng); continue; } const p = w[0]; if (s.step === "season") ready(s, p); else apply(s, p, choose(viewFor(s, p), p, rng));
      if (s.step === "season" && !waiting(s).length) advance(s, rng);
    }
  }
}
const { s, rng } = find(), FIX = scene === "同价" ? [0, 24, 24, 11, 0] : [26, 17, 21, 0, 30], RAISE = [0, 6, 15, 28];
function Rig() {
  const [, draw] = useReducer(x => x + 1, 0), T = useRef<ReturnType<typeof setTimeout>>(undefined), ver = useRef(0), end = useRef(0), total = useRef(1);
  const step = () => {
    clearTimeout(T.current); ver.current++; draw(); const a = auto(s), w = waiting(s); let ms = 8000, f = () => { advance(s, rng); step(); };
    if (a) ms = a === "reveal" ? openMs(s.lot!.bids) + BEAT.sold : BEAT[a]; else if (s.step === "over") return;
    else if (s.step === "season") { ms = 45000; }
    else if (s.step === "bid" && s.lot!.type === "sealed") { const p = w.find(i => i); if (p) { ms = 900; f = () => { apply(s, p, { type: "BID", n: FIX[p] }); step(); }; } else ms = 40000; }
    else if (s.step === "bid" && s.lot!.type === "open") { const n = RAISE.find(x => x > s.lot!.bid); if (n && s.lot!.by !== (n === 15 ? 2 : 1) && (s.lot!.by === null || s.lot!.by === 0 || n === 15)) { ms = 1700; f = () => { apply(s, n === 15 ? 2 : 1, { type: "BID", n }); step(); }; } }
    else if (!w.includes(0)) { ms = 1500; f = () => { const p = w[0]; apply(s, p, choose(viewFor(s, p), p, rng)); step(); }; }
    end.current = performance.now() + ms; total.current = ms; T.current = setTimeout(f, ms); draw();
  };
  useEffect(() => { primeAudio(); step(); return () => clearTimeout(T.current); }, []);
  const go = async (a: MoaAction) => { if (a.type === "READY") { ready(s, 0); for (const i of waiting(s)) ready(s, i); advance(s, rng); } else apply(s, 0, a as Move); step(); return true; };
  const snap: MoaSnapshot = { code: "RIG1", version: ver.current, mySeat: "0", match: 1, settings: { ...BASE, pace: "normal" }, players: NAMES.slice(0, N).map((name, i) => ({ id: String(i), name, online: true, host: !i })), view: viewFor(s, 0), chat: [], wait: { left: Math.max(0, end.current - performance.now()), total: total.current, auto: !!auto(s), offline: null } };
  return <main className="moa-app" style={{ "--app-h": "100vh" } as never}><Table snap={snap} me={0} host party={false} busy={false} go={go} menu={() => {}}/></main>;
}
createRoot(document.getElementById("root")!).render(<Rig/>);
