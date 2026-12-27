import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { choose } from "../packages/collect/src/bot.ts";
import { BASE_OPTS, CRAB, CROC, HERMIT, kindOf, MANTIS, MONKEY, OCTO, PARROT, PEACOCK, type Opts } from "../packages/collect/src/data.ts";
import { apply, nextRound, setup, viewFor, type State } from "../packages/collect/src/engine.ts";
import { oneAway, wayText } from "../apps/web/src/dy/bits.tsx";
export const rng = (seed: number) => (m: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * m); };
export function step(s: State, r: (m: number) => number) { if (s.step === "round") nextRound(s, r); else apply(s, s.active, choose(viewFor(s), s.active, r)); }
function reach(n: number, o: Partial<Opts>, ok: (s: State) => boolean): State { for (let k = 1; k < 900; k++) { const r = rng(k * 7919), s = setup(n, { ...BASE_OPTS, ...o }, r); for (let i = 0; i < 900 && s.step !== "over"; i++) { if (ok(s)) return s; step(s, r); } if (ok(s)) return s; } throw Error("摆不出这个局面"); }
const mine = (s: State, step = "draw") => s.active === 0 && s.step === step, power = (s: State, k: number) => mine(s, "power") && kindOf(s.played!) === k, big = (s: State, n: number) => s.rows[0].length >= n;
/** 真规则走出来的各种局面，座位 0 是自己 */
export const LOOKS: Record<string, () => State> = {
  刚开局: () => reach(3, {}, s => mine(s) && s.turn < 4), 两人: () => reach(2, {}, s => mine(s) && big(s, 5)), 三人: () => reach(3, {}, s => mine(s, "choose") && big(s, 4)), 四人: () => reach(4, {}, s => mine(s) && big(s, 5)), 五人: () => reach(5, {}, s => mine(s, "choose") && big(s, 4)),
  两两一队: () => reach(4, { team: true }, s => mine(s) && big(s, 4) && s.round > 1), 必须收下: () => reach(4, {}, s => mine(s, "place") && big(s, 3)), 收下就凑成: () => reach(4, {}, s => mine(s, "choose") && !!(wayText([s.held!, ...s.rows[0]]) || wayText([...s.rows[0], s.held!]))), 两只变色龙: () => reach(4, {}, s => mine(s, "pair")),
  鳄鱼: () => reach(5, {}, s => power(s, CROC) && big(s, 4)), 鹦鹉: () => reach(4, {}, s => power(s, PARROT) && big(s, 4)), 猜错: () => reach(3, {}, s => mine(s, "put")), 螃蟹: () => reach(3, {}, s => power(s, CRAB) && big(s, 5)), 猴子: () => reach(5, {}, s => power(s, MONKEY) && big(s, 3)), 寄居蟹: () => reach(2, {}, s => power(s, HERMIT)), 孔雀: () => reach(4, { peacock: true }, s => power(s, PEACOCK) && big(s, 3)), 螳螂: () => reach(3, { mantis: true }, s => power(s, MANTIS) && big(s, 4)),
  长列: () => reach(4, {}, s => mine(s) && big(s, 11)), 别人差一张: () => reach(4, {}, s => mine(s) && s.rows.slice(1).filter(r => oneAway(r, s.opts)).length > 1), /** 电脑不会白送，把别人那列排一排凑出来 */ 别人凑成了: () => { const tidy = (r: number[]) => [...r].sort((a, b) => a - b), s = reach(4, {}, s => mine(s) && s.rows.slice(1).some(r => wayText(tidy(r)))); s.rows = s.rows.map((r, i) => i && wayText(tidy(r)) ? tidy(r) : r); return s; }, 等别人: () => reach(4, {}, s => s.active === 2 && s.step === "choose"),
  这轮打完: () => reach(4, {}, s => s.step === "round" && s.last!.seat === 1), 章鱼三对: () => reach(3, {}, s => s.step === "round" && s.last!.proofs[0]?.way === "octopus" && s.rows[0].some(c => kindOf(c) === OCTO)), 赢了: () => reach(4, {}, s => s.step === "over" && s.winners[0] === 0), 输了: () => reach(5, {}, s => s.step === "over" && s.winners[0] !== 0), 队友赢: () => reach(4, { team: true }, s => s.step === "over" && s.winners.includes(0) && s.full !== null),
};
const NAME = ["站长", "一只大眼睛猫头鹰", "小李", "Alexander", "阿珍"], CH = "ABCDEFGHJKLMNPQRSTUVWXYZ"; let made = 0;
/** 写成一间房的存档，服务器起来就能进。robots 是真的时，别人都是电脑 */
export function room(rooms: string, state: State, robots = false) {
  const code = "D" + CH[Math.floor(made / 576)] + CH[Math.floor(made / 24) % 24] + CH[made++ % 24], now = Date.now();
  writeFileSync(join(rooms, code + ".json"), JSON.stringify({ schema: 1, code, createdAt: now, updatedAt: now, version: 1, hostId: "p0", players: Array.from({ length: state.n }, (_, i) => ({ id: "p" + i, token: "seat-token-" + code + i, name: NAME[i], ...(robots && i ? { bot: true } : {}) })), state, settings: { ...state.opts, pace: "slow" }, match: 1, chat: [], said: 0 })); return code;
}
if (process.argv[1]?.endsWith("dy-fixtures.ts")) for (const k in LOOKS) { const s = LOOKS[k](); console.log(k, s.turn, s.rows.map(r => r.length).join()); }
