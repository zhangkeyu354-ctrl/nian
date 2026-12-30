// 照着人的办法点一局：给录屏、看版式、验收共用。只看页面收到的内容，用点击玩。
import type { Page } from "playwright";
import { pips, topo } from "../../packages/catan/src/board.ts";
import { sum, type View } from "../../packages/catan/src/engine.ts";
import type { CtSnapshot } from "../../packages/catan/src/protocol.ts";
export function listen(p: Page, set: (s: CtSnapshot) => void) { p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "ct:update" ? a[1] : a[0]?.snapshot; if (s?.settings) set(s); } catch { /* 别的消息 */ } })); }
const has = (p: Page, q: string) => p.locator(q).count().then(n => n > 0), tap = (p: Page, q: string, i = 0) => p.locator(q).nth(i).click({ timeout: 1200 }).then(() => true, () => false);
/** 点岛上的一处：k 是顶点、边还是地块 */
export async function touch(p: Page, k: "vert" | "edge" | "hex", id: number) {
  const q = await p.evaluate(([k, id]) => { const s = (window as unknown as { ctStage: { vert(i: number): { x: number; y: number }; edge(i: number): { x: number; y: number }; pos: { x: number; y: number }[]; at(x: number, y: number): { x: number; y: number }; host: HTMLElement } }).ctStage, a = k === "vert" ? s.vert(id as number) : k === "edge" ? s.edge(id as number) : s.pos[id as number], b = s.at(a.x, a.y), r = s.host.getBoundingClientRect(); return { x: b.x + r.left, y: b.y + r.top }; }, [k, id] as const); await p.mouse.click(q.x, q.y);
}
const worth = (v: View, vert: number) => topo(v.board.hexes).verts[vert].hs.reduce((n, h) => n + pips(v.board.hexes[h].n), 0);
/** 录屏脚本会把等待换成拨表 */
export const clock = { pause: (p: Page, ms: number): Promise<void> => p.waitForTimeout(ms) };
let asked = -1;
/** 看这一屏该做什么，点一步；返回做了什么 */
export async function step(p: Page, s: CtSnapshot, slow = 0): Promise<string | null> {
  const v = s.view, me = s.players.findIndex(x => x.id === s.mySeat), wait = (n: number) => clock.pause(p, n * slow + 40); if (!v || v.win !== null || me < 0 || await has(p, ".ct-load")) return null;
  if (await has(p, "[data-testid=ct-yes]")) { await wait(900); const ok = Math.random() < .6 && await p.getByTestId("ct-yes").isEnabled().catch(() => false); await tap(p, ok ? "[data-testid=ct-yes]" : "[data-testid=ct-no]"); return ok ? "答应交易" : "不换"; }
  if (!v.wait.includes(me) || !await has(p, ".ct-in[data-mine]")) return null; const ok = async () => { await wait(650); return tap(p, "[data-testid=ct-ok]:not(:disabled)"); }, best = (a: number[]) => a.reduce((x, y) => worth(v, y) > worth(v, x) ? y : x);
  if (v.phase === "setup") { await wait(700); if (v.last === null) { await touch(p, "vert", best(v.spots!.settle)); await ok(); return "摆村庄"; } await touch(p, "edge", v.spots!.road[0]); await ok(); return "摆路"; }
  if (v.phase === "discard") { for (let i = 0; i < 30 && !await p.getByTestId("ct-discard").isEnabled().catch(() => true); i++) { const n = await p.locator(".ct-hand .ct-res:not([data-none]):not(.ct-devs)").count(); await p.locator(".ct-hand .ct-res:not([data-none]):not(.ct-devs)").nth(i % Math.max(1, n)).click({ force: true, timeout: 1200 }).catch(() => {}); await wait(120); } await wait(400); await tap(p, "[data-testid=ct-discard]"); return "弃牌"; }
  if (v.phase === "robber") { const T = topo(v.board.hexes), val = (h: number) => T.hv[h].reduce((n, x) => { const b = v.builds.find(b => b.v === x); return n + (b ? b.by === me ? -30 : pips(v.board.hexes[h].n) : 0); }, 0), hs = v.board.hexes.map((_, i) => i).filter(h => h !== v.board.robber); await wait(600); await touch(p, "hex", hs.reduce((a, b) => val(b) > val(a) ? b : a)); await ok(); return "强盗"; }
  if (v.phase === "steal") { await wait(500); await tap(p, "[data-testid=ct-victim]"); return "偷"; }
  if (v.phase === "roll") { await wait(500); await tap(p, "[data-testid=ct-roll]"); return "掷骰"; }
  if (v.free) { await wait(400); await touch(p, "edge", v.spots!.road[Math.floor(Math.random() * v.spots!.road.length)]); await ok(); return "免费路"; }
  if (v.offer) { if (await has(p, "[data-testid=ct-deal]:not(:disabled)")) { await wait(500); await tap(p, "[data-testid=ct-deal]:not(:disabled)"); return "成交"; } if (v.offer.ans.some((a, i) => i !== me && a === null)) return null; await tap(p, "text=不换了"); return "撤价"; }
  for (const [k, on, kind] of [["city", v.spots!.city, "vert"], ["settle", v.spots!.settle, "vert"]] as const) if (await has(p, `[data-testid=ct-${k}]:not(:disabled)`)) { await wait(500); await tap(p, `[data-testid=ct-${k}]`); await wait(500); await touch(p, kind, best(on)); await ok(); return k; }
  const dev = v.hand.find(d => !d.fresh && d.k !== "vp"); if (dev && !v.played) { await tap(p, "[data-testid=ct-cards]"); await wait(500); await tap(p, `.ct-cards button:has(img[src*="dev-${dev.k}"])`); await wait(700); for (let i = 0; i < (dev.k === "plenty" ? 2 : dev.k === "mono" ? 1 : 0); i++) { await tap(p, ".ct-choose button", 3 + i); await wait(300); } if (await tap(p, "[data-testid=ct-use]:not(:disabled)")) return "用" + dev.k; await tap(p, ".ct-sheet [aria-label=关闭]"); }
  if (!v.spots!.settle.length && await has(p, "[data-testid=ct-road]:not(:disabled)")) { await tap(p, "[data-testid=ct-road]"); await wait(500); const T = topo(v.board.hexes), free = (e: number) => Math.max(...[T.edges[e].a, T.edges[e].b].flatMap(a => [a, ...T.verts[a].vs]).map(x => v.builds.some(b => b.v === x || T.verts[x].vs.includes(b.v)) ? 0 : worth(v, x))); await touch(p, "edge", v.spots!.road.reduce((a, b) => free(b) > free(a) ? b : a)); await ok(); return "路"; }
  if (await has(p, "[data-testid=ct-dev]:not(:disabled)")) { await wait(400); await tap(p, "[data-testid=ct-dev]"); return "买牌"; }
  const r = v.res!, much = r.findIndex((n, i) => n >= v.rates![i]), low = r.indexOf(Math.min(...r)); if (sum(r) > 3 && much >= 0 && low !== much && r[low] === 0) { await tap(p, "[data-testid=ct-trade]"); await wait(400); for (let i = 0; i < v.rates![much]; i++) { await tap(p, `[data-testid=ct-give${much}]`); await wait(150); } await tap(p, `[data-testid=ct-want${low}]`); await wait(500); if (await tap(p, "[data-testid=ct-bank]:not(:disabled)")) return "银行"; await tap(p, ".ct-sheet [aria-label=关闭]"); }
  const top = r.indexOf(Math.max(...r)); if (v.pair === null && asked !== v.tick && r[top] >= 2 && r[low] === 0) { asked = v.tick; await tap(p, "[data-testid=ct-trade]"); await wait(500); await tap(p, `[data-testid=ct-give${top}]`); await wait(300); await tap(p, `[data-testid=ct-want${low}]`); await wait(600); if (await tap(p, "[data-testid=ct-offer]:not(:disabled)")) return "喊价"; await tap(p, ".ct-sheet [aria-label=关闭]"); }
  await wait(400); await tap(p, "[data-testid=ct-end]"); return "结束";
}
