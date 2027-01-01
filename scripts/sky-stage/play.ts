/** 照着一步走法去点画面：和人一样先点骰子、再点位置、再确认 */
import type { Page } from "playwright";
import { BLACK, dieAt, TOKEN, type Move, type Seat, type State } from "../../packages/sky-team/src/engine.ts";
export async function doMove(p: Page, s: State, me: Seat, m: Move, gap = 0) {
  const tap = async (id: string) => { await p.getByTestId(id).first().click({ timeout: 6000 }); if (gap) await p.waitForTimeout(gap); }, die = async (id: number) => { if (id === BLACK && s.step === "reroll") return tap("sky-black"); if (id === BLACK || id === TOKEN) return; await p.getByTestId("sky-die").nth(s.hands[me].findIndex(d => d.id === id)).click({ timeout: 6000 }); if (gap) await p.waitForTimeout(gap); };
  switch (m.type) {
    case "READY": return tap("sky-ready"); case "ANTIC": if (m.die === null) return tap("sky-antic-no"); await die(m.die); return tap("sky-yes"); case "REROLL": await tap("sky-reroll"); return tap("sky-reroll-yes"); case "PICK": for (const d of m.dice) await die(d); return tap("sky-picked");
    case "FLIP": await tap("sky-flip"); await die(m.die); return tap("sky-yes"); case "SWAP": if (s.step !== "swap") await tap("sky-swap"); await die(m.die); return tap("sky-yes"); case "PASS": await die(m.die); return tap("sky-pass");
    case "PLACE": { await die(m.die); await tap("sky-spot-" + m.at); const face = dieAt(s, me, m.die)!.v, want = m.v ?? face; for (let k = 0; k < 6; k++) { const now = Number(await p.locator(".sky-step b").textContent({ timeout: 200 }).catch(() => want)); if (now === want) break; await p.getByLabel(now < want ? "加一点" : "减一点").click({ timeout: 3000 }); } return tap("sky-confirm"); }
  }
}
