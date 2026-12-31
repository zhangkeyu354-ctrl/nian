// 照着一步走法在网页上点出来，录屏和验收共用。只点屏幕，不直接发消息。
import type { Page } from "playwright";
import type { Move } from "../../packages/eternal-decks/src/engine.ts";
/** pause：每点一下停多久（毫秒），录屏时慢一点 */
export async function doMove(p: Page, m: Move, pause = 60): Promise<void> {
  const at = (q: string) => p.locator(q).first(), hit = async (q: string) => { await at(q).click({ timeout: 2500 }); await p.waitForTimeout(pause); }, id = (t: string) => `[data-testid="${t}"]`, hand = async (c: number) => { await at(`[data-testid="ed-card"][data-c="${c}"]:not([data-on])`).click({ timeout: 2500, position: { x: 15, y: 30 } }); /* 牌多时叠着，点露出来的左边 */ await p.waitForTimeout(pause); }, on = async (q: string) => await p.locator(`${q}[data-on]`).count() > 0, go = () => hit(id("ed-go"));
  switch (m.type) {
    case "FIRST": return hit(id("ed-first"));
    case "STOP": return go();
    case "PLAY": await hand(m.card); await hit(m.to === "river" ? id("v") : id("ed-row-" + m.to)); return go();
    case "GIVE": await hand(m.card); await hit(id("d" + m.to)); return go();
    case "JEWEL": { await hit(id("ed-gem")); for (const c of m.cards) await hand(c); const j = id("j:" + m.recipe), e = id("e:" + m.target); if (!await on(j)) await hit(j); if (!await on(e)) await hit(e); return go(); }
    case "STORE": await hand(m.card); await hit(id("ed-keep")); return go();
    case "GEM": await hit(id("ed-gem")); await hit(id("ed-gift-" + m.from)); if (!await on(id("e:" + m.target))) await hit(id("e:" + m.target)); return go();
    case "DISC": { await hit(id("ed-discs")); await hit(id("ed-use-" + m.use)); if (m.use === "river") await hit(`.ed-water [data-c="${m.cards![0]}"]`); else for (const c of m.cards ?? []) await hand(c); if (m.to !== undefined) await hit(id("d" + m.to)); if (m.row !== undefined) await hit(m.use === "sweep" ? `[data-testid^="f${m.row}-"]` : id("ed-row-" + m.row)); if (m.use === "draw" && m.from) { const own = m.from.filter(x => x === "own").length, w = own === m.from.length ? "自己的牌库" : own ? "各一张" : "随机牌堆", o = `.ed-mine .ed-seg button:has-text("${w}")`; if (await p.locator(o).count()) await hit(o); } return go(); }
    case "ABILITY": await hand(m.card); if (m.row !== undefined) await hit(id(`f${m.row}-${m.i}`)); for (const c of m.cards ?? []) { const w = `.ed-water [data-c="${c}"]`, r = `.ed-rares [data-c="${c}"]`; if (await p.locator(w).count()) await hit(w); else if (await p.locator(r).count()) await hit(r); } if (m.recipe) await hit(id("j:" + m.recipe)); if (m.target && !await on(id("e:" + m.target))) await hit(id("e:" + m.target)); return go();
    case "ANSWER": { if (m.own) await hit('.ed-ask .ed-seg button:has-text("放进我自己的")'); const k = String(m.e ?? m.row ?? m.card ?? m.from ?? m.c ?? m.b ?? m.task ?? m.recipe ?? "no"), o = `[data-testid="ed-opt"][data-opt="${k}"]`; if (await p.locator(o + '[aria-pressed="false"]').count()) await hit(o); return hit(id("ed-answer")); }
  }
}
