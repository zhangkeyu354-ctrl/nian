/** 一个人试玩：table.html?n=4&me=0&seed=3&side=human。加 film=1 时电脑不动，由录片脚本用 __do 替大家走 */
import { useEffect, useState } from "react"; import { createRoot } from "react-dom/client";
import { DEFAULT, ITEMS, WORDS, settings, type Color } from "../../../packages/first-contact/src/data.ts"; import { actors, advance, setup, viewFor, type Move, type State } from "../../../packages/first-contact/src/engine.ts"; import { botMove, newMind, note } from "../../../packages/first-contact/src/bot.ts"; import { paceOf } from "../../../packages/first-contact/src/pace.ts";
import { Table } from "../../../apps/web/src/fc/Table.tsx"; import { Finale } from "../../../apps/web/src/fc/Finale.tsx"; import { primeAudio } from "../../../apps/web/src/fc/sfx.ts"; import "../../../apps/web/src/fc/fc.css";
const q = new URLSearchParams(location.search), num = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, n = num("n", 4), me = num("me", 0), film = q.has("film");
let seed = num("seed", 3); const rand = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; }; for (let i = 0; i < 9; i++) rand();
const rules = settings({ ...(q.has("set") ? JSON.parse(q.get("set")!) : {}), clock: num("clock", 0) }, DEFAULT), W = (w: string) => WORDS.indexOf(w as never);
let S: State = setup(rules, n, rand, Array.from({ length: n }, (_, i) => i === me ? q.get("side") as never ?? null : null)), minds = Array.from({ length: n }, newMind), draw = () => {};
/** 摆局面：{roles:"hrhb", first:1, put:{猫:"R"}, taken:{r:["蛇"]}, notes:{0:["活的"]}, points:[1,0], round, phase, turn} */
if (q.has("at")) {
  const a = JSON.parse(q.get("at")!);
  if (a.roles) { S.roles = [...a.roles].map(c => c === "h" ? { side: "human" } : { side: "alien", color: c as Color }); S.humans = S.roles.flatMap((r, i) => r.side === "human" ? [i] : []); S.aliens = S.roles.flatMap((r, i) => r.side === "alien" ? [i] : []); if (a.order) S.aliens = a.order; }
  /** 只用最早的 25 件，短片剧本里的东西都在 */ if (a.first) { const b = ITEMS.slice(0, 25).map((_, i) => i); for (let i = 24; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } S.items = b; }
  const used = new Set<number>(); for (const [name, g] of Object.entries(a.put ?? {})) { const from = S.items.indexOf(ITEMS.findIndex(x => x.name === name)), to = [...S.goal].findIndex((c, i) => c === g && !used.has(i)); [S.items[from], S.items[to]] = [S.items[to], S.items[from]]; used.add(to); }
  for (const [c, l] of Object.entries(a.taken ?? {})) for (const x of l as string[]) S.taken[S.items.indexOf(ITEMS.findIndex(y => y.name === x))] = c as Color;
  for (const [p, l] of Object.entries(a.notes ?? {})) for (const w of l as string[]) S.notes[+p][W(w)] = [S.tongue[W(w)]];
  if (a.points) S.points = a.points; if (a.round) S.round = a.round; if (a.phase) { S.phase = a.phase; S.step = 9; } if (a.turn) S.turn = a.turn;
}
let on = !film, timer: ReturnType<typeof setTimeout> | undefined, at = -1;
const names = (q.get("names") ?? "站长,小林,阿北,大橘,木木,十一,老周").split(",");
/** ff=over：电脑先把整局打完，直接看结尾；ff=数字：先打这么多步 */
/** mix=1：给地球人先记错几个词，好看到误会 */
if (q.has("mix")) S.humans.forEach((h, k) => [[2, 12], [4, 16], [9, 8], [0, 15]].forEach(([w, t], i) => { if ((i + k) % 2 === 0) S.notes[h][w] = [S.tongue[t]]; }));
if (q.has("ff")) for (let i = 0; i < (+q.get("ff")! || 9999) && S.phase !== "over"; i++) { for (let p = 0; p < n; p++) for (;;) { const k = note(viewFor(S, p), minds[p], rand); minds[p] = k.mind; if (!k.move) break; S = advance(S, p, k.move, rand); } const w = actors(S)[0]; if (w === undefined) { S = advance(S, -1, null, rand); continue; } const r = botMove(viewFor(S, w), minds[w], rand); minds[w] = r.mind; S = advance(S, w, r.move, rand); }
function put(next: State) { S = next; draw(); arm(); }
function arm() {
  if (S.step !== at) { at = S.step; clearTimeout(timer); const t = paceOf(S, rules); if (t !== null) timer = setTimeout(() => put(advance(S, -1, null, rand)), t); }
  if (film) return; const who = [...actors(S), ...S.humans].find(p => p !== me); if (who === undefined) return; const step = S.step;
  setTimeout(() => { if (S.step !== step || S.phase === "over") return; for (const p of actors(S).filter(p => p !== me)) { const k = note(viewFor(S, p), minds[p], rand); minds[p] = k.mind; if (k.move) S = advance(S, p, k.move, rand); const r = botMove(viewFor(S, p), minds[p], rand); minds[p] = r.mind; if (r.move) { put(advance(S, p, r.move, rand)); return; } } }, num("slow", 1400));
}
const go = (p: number, m: Move) => { try { put(advance(S, p, m, rand)); return true; } catch (e) { console.log("拒绝", String(e)); return false; } };
Object.assign(globalThis, { S: () => S, cell: (x: string) => S.items.indexOf(ITEMS.findIndex(y => y.name === x)), word: W, __do: go });
function App() { const [, set] = useState(0); useEffect(() => { draw = () => set(x => x + 1); if (film) Object.assign(globalThis, { __arm: () => { on = true; draw(); arm(); } }); else arm(); document.title = "ready"; }, []); return !on ? <div className="fc-app"/> : <div className="fc-app" onPointerDown={primeAudio}>{S.phase === "over" ? <Finale view={viewFor(S, me)} names={names.slice(0, n)}><button type="button" className="fc-btn main">再来一局</button><button type="button" className="fc-btn">换人、换设置</button></Finale> : <Table menu={() => {}} view={viewFor(S, me)} names={names.slice(0, n)} left={rules.clock ? rules.clock * 1000 : null} act={m => go(me, m)}/>}</div>; }
createRoot(document.getElementById("root")!).render(<App/>);
