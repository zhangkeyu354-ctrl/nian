import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { io, type Socket } from "socket.io-client";
import type { SCSnapshot } from "../packages/shared/src/sc-protocol.ts";
const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3210";
const out = "docs/so-clover/screens";
mkdirSync(out, { recursive: true });
type Reply = {
  ok: boolean;
  error?: string;
  code?: string;
  token?: string;
  snapshot?: SCSnapshot;
};
async function peer() {
  const s = io(base, { transports: ["websocket"], reconnection: false });
  await new Promise<void>((ok, fail) => {
    s.once("connect", ok);
    s.once("connect_error", fail);
  });
  return s;
}
async function ask(s: Socket, e: string, data: object) {
  const r = (await s.timeout(8000).emitWithAck(e, data)) as Reply;
  assert(r.ok, `${e}: ${r.error}`);
  return r;
}
const sockets = await Promise.all([peer(), peer(), peer()]);
const names = ["春芽", "小林", "阿叶"];
const created = await ask(sockets[0], "sc:create", {});
const code = created.code!;
const auth = [] as { code: string; token: string }[];
for (let i = 0; i < 3; i++)
  auth.push({
    code,
    token: (await ask(sockets[i], "sc:claim", { code, name: names[i] })).token!,
  });
async function state(i: number) {
  return (await ask(sockets[i], "sc:join", auth[i])).snapshot!;
}
async function act(i: number, action: object) {
  const before = await state(i);
  return (
    await ask(sockets[i], "sc:action", {
      ...auth[i],
      version: before.version,
      seq: before.nextSeq,
      action,
    })
  ).snapshot!;
}
const browser = await chromium.launch({ executablePath: process.env.SC_CHROME ?? undefined });
const contexts = await Promise.all(
  [0, 1, 2].map(async (i) => {
    const c = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await c.addInitScript(
      ([key, value]) => localStorage.setItem(key, value),
      ["sc:" + code, auth[i].token],
    );
    return c;
  }),
);
const pages = await Promise.all(
  contexts.map(async (c) => {
    const p = await c.newPage();
    await p.goto(base + "/?game=sc&room=" + code);
    return p;
  }),
);
const errors: string[] = [];
pages.forEach((p) => p.on("pageerror", (e) => errors.push(e.message)));
try {
  await pages[0].getByText("等待伙伴入座").waitFor();
  await pages[0].screenshot({ path: out + "/lobby-host-390x844.png" });
  await pages[1].screenshot({ path: out + "/lobby-guest-390x844.png" });
  for (let i = 0; i < 3; i++) await act(i, { type: "READY_LOBBY" });
  await act(0, { type: "START" });
  await pages[0].getByText("旋转卡牌，给四片叶子各写一个提示词").waitFor();
  await pages[0].screenshot({ path: out + "/clue-own-390x844.png" });
  await pages[1].screenshot({ path: out + "/clue-other-390x844.png" });
  await pages[0].locator(".sc-leaf").first().click();
  await pages[0].getByText("对应：").waitFor();
  await pages[0].locator(".sc-leaf input").waitFor();
  assert.equal(await pages[0].locator(".sc-grid .sc-w.hot").count(), 2, "clue leaf should highlight two words");
  await pages[0].screenshot({ path: out + "/clue-pair-390x844.png" });
  const pairWord = (await state(0)).view!.own!.cards[0].words[0];
  await pages[0].locator(".sc-leaf input").fill(pairWord);
  await pages[0].locator(".sc-leaf input").press("Enter");
  await pages[0].locator(".sc-input-pair .sc-error").waitFor();
  await pages[0].locator(".sc-leaf input").fill("联想测试");
  await pages[0].locator(".sc-leaf input").press("Enter");
  await pages[0].waitForFunction(() => !document.querySelector(".sc-leaf input"));
  assert.equal((await state(0)).view?.own?.clues[0], "联想测试");
  await pages[0].reload();
  await pages[0].getByText("旋转卡牌，给四片叶子各写一个提示词").waitFor();
  await pages[0].locator(".sc-slot").first().click();
  assert.equal(
    (await state(0)).view?.own?.rotations[0],
    1,
    "own rotation click",
  );
  for (let i = 0; i < 3; i++) {
    for (let leaf = 0; leaf < 4; leaf++)
      await act(i, { type: "CLUE", leaf, text: `联想${i}${leaf}` });
    await act(i, { type: "READY", done: true });
  }
  await pages[0].getByText("这是你的四叶草，请不要给任何提示").waitFor();
  await pages[0].screenshot({ path: out + "/solve-owner-390x844.png" });
  await pages[1].waitForTimeout(650);
  await pages[1].screenshot({ path: out + "/solve-decider-390x844.png" });
  await pages[2].screenshot({ path: out + "/solve-regular-390x844.png" });
  await pages[1].locator(".sc-leaf").first().click();
  await pages[1].getByText("第 1 片叶子：").waitFor();
  const candidateMetrics = await pages[1].evaluate(() => {
    const cards = [...document.querySelectorAll<HTMLElement>(".sc-candidate")];
    return { rows: new Set(cards.map((c) => Math.round(c.getBoundingClientRect().top))).size,
      minFont: Math.min(...cards.map((c) => parseFloat(getComputedStyle(c.querySelector(".sc-wt")!).fontSize))),
      overflow: document.querySelector(".sc-candidate-strip")!.scrollWidth > document.querySelector(".sc-candidate-strip")!.clientWidth + 1 };
  });
  assert.ok(candidateMetrics.rows <= 2, "candidate cards should fit in two rows of three");
  assert(candidateMetrics.minFont >= 13, "candidate words too small");
  assert.equal(candidateMetrics.overflow, false, "candidate strip overflows horizontally");
  assert.equal(
    await pages[1].evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    ),
    false,
    "solve horizontal overflow",
  );
  await pages[1].setViewportSize({ width: 360, height: 740 });
  await pages[1].screenshot({ path: out + "/solve-360x740.png" });
  const shortScreen = await pages[1].evaluate(() => {
    const cards = [...document.querySelectorAll<HTMLElement>(".sc-candidate")];
    return { bottom: Math.max(...cards.map((c) => c.getBoundingClientRect().bottom)),
      minFont: Math.min(...cards.map((c) => parseFloat(getComputedStyle(c.querySelector(".sc-wt")!).fontSize))) };
  });
  assert(shortScreen.bottom <= 740, "short phone should show all candidate cards");
  assert(shortScreen.minFont >= 13, "short phone candidate words too small");
  await pages[1].setViewportSize({ width: 844, height: 390 });
  await pages[1].screenshot({ path: out + "/solve-844x390.png" });
  assert.equal(
    await pages[1].evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    ),
    false,
    "solve landscape horizontal overflow",
  );
  await pages[1].setViewportSize({ width: 390, height: 844 });
  const b = (await state(1)).view!;
  assert.equal(b.candidates.length, 5);
  assert(!JSON.stringify(b).includes("SC000"), "card IDs leaked");
  await pages[1].locator(".sc-candidate").first().click();
  await pages[1].locator(".sc-slot").first().click();
  await pages[0].waitForFunction(
    () => !!document.querySelector(".sc-slot .sc-word-card"),
  );
  assert((await state(0)).view?.placements[0], "placement not synced");
  const candidate = pages[1].locator(".sc-candidate").first();
  const destination = pages[1].locator(".sc-slot").nth(1);
  const a = await candidate.boundingBox(),
    z = await destination.boundingBox();
  assert(a && z);
  await pages[1].evaluate(
    ({ sx, sy, ex, ey }) => {
      const source = document.elementFromPoint(sx, sy)!;
      const first = new Touch({
        identifier: 1,
        target: source,
        clientX: sx,
        clientY: sy,
      });
      const last = new Touch({
        identifier: 1,
        target: source,
        clientX: ex,
        clientY: ey,
      });
      source.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          touches: [first],
          changedTouches: [first],
          targetTouches: [first],
        }),
      );
      source.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          touches: [],
          changedTouches: [last],
          targetTouches: [],
        }),
      );
    },
    {
      sx: a.x + a.width / 2,
      sy: a.y + a.height / 2,
      ex: z.x + z.width / 2,
      ey: z.y + z.height / 2,
    },
  );
  await pages[0].waitForFunction(
    () => !!document.querySelectorAll(".sc-slot .sc-word-card")[1],
  );
  assert((await state(0)).view?.placements[1], "touch drag not synced");
  await pages[1].screenshot({ path: out + "/solve-click-sync-390x844.png" });
  await pages[1].locator(".sc-leaf").first().click();
  assert.equal(await pages[1].locator(".sc-grid .sc-w.hot").count(), 2, "solve leaf should highlight two words");
  assert.equal(await pages[1].locator(".sc-rotate-hint").count(), 2, "placed cards need rotation hints");
  await pages[1].screenshot({ path: out + "/solve-leaf-pair-390x844.png" });
  for (let round = 0; round < 3; round++) {
    const decider = (round + 1) % 3;
    let s = await state(decider),
      v = s.view!;
    if (round === 0) {
      const saved = JSON.parse(readFileSync((process.env.SC_DATA_DIR ?? "data/sc-rooms") + "/" + code + ".json", "utf8"));
      const answer = saved.state.boards[0] as { cards: { id: string }[]; rotations: number[]; candidates: { card: { id: string }; token: number }[] };
      for (let slot = 0; slot < 4; slot++) {
        if (v.placements[slot]) { s = await act(decider, { type: "MOVE", token: v.placements[slot]!.token, slot: null }); v = s.view!; }
      }
      for (let slot = 0; slot < 4; slot++) {
        const token = answer.candidates.find((c) => c.card.id === answer.cards[slot].id)!.token;
        s = await act(decider, { type: "MOVE", token, slot }); v = s.view!;
        while (v.placements[slot]!.rotation !== answer.rotations[slot]) { s = await act(decider, { type: "ROTATE", token }); v = s.view!; }
      }
    }
    for (let slot = 0; slot < 4; slot++) {
      if (v.placements[slot]) continue;
      const token = v.candidates.find(
        (c) => !v.placements.some((p) => p?.token === c.token),
      )!.token;
      s = await act(decider, { type: "MOVE", token, slot });
      v = s.view!;
    }
    const submitted = await act(decider, { type: "SUBMIT" });
    if (round === 1 && submitted.view?.phase === "SOLVE") {
      await pages[1].waitForFunction(() => !!document.querySelector(".sc-ghost-card"), { timeout: 2000 });
      await pages[1].screenshot({ path: out + "/wrong-return-390x844.png" });
    }
    s = await state(decider);
    v = s.view!;
    if (v.phase === "SOLVE") {
      for (let slot = 0; slot < 4; slot++)
        if (!v.placements[slot]) {
          const token = v.candidates.find(
            (c) => !v.placements.some((p) => p?.token === c.token),
          )!.token;
          s = await act(decider, { type: "MOVE", token, slot });
          v = s.view!;
        }
      await act(decider, { type: "SUBMIT" });
    }
    if (round === 0) {
      await pages[1].getByText("正确摆法已公布，下一轮即将开始").waitFor();
      assert.equal((await state(1)).view?.score, 6, "first-round perfect score");
      const animation = await pages[1].locator(".sc-board.perfect").evaluate((el) => getComputedStyle(el, "::after").animationName);
      assert.equal(animation, "sc-celebrate", "perfect animation did not start");
      await pages[1].screenshot({ path: out + "/perfect-animation-390x844.png" });
      await pages[1].screenshot({ path: out + "/reveal-390x844.png" });
    }
    if (round < 2) {
      for (let tries = 0; tries < 20; tries++) {
        const next = (await state(0)).view!;
        if (next.phase === "SOLVE" && next.round === round + 1) break;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
  }
  await pages[0].locator(".sc-finish").waitFor({ timeout: 8000 });
  await pages[0].screenshot({ path: out + "/finish-390x844.png" });
  await pages[0].setViewportSize({ width: 360, height: 740 });
  await pages[0].screenshot({ path: out + "/finish-360x740.png" });
  await pages[0].setViewportSize({ width: 844, height: 390 });
  await pages[0].screenshot({ path: out + "/finish-844x390.png" });
  const horizontalOverflow = await pages[0].evaluate(
    () => document.documentElement.scrollWidth > innerWidth + 1,
  );
  assert.equal(horizontalOverflow, false, "landscape horizontal overflow");
  assert.equal((await state(0)).view?.phase, "FINISHED");
  await act(0, { type: "REMATCH" });
  await act(0, { type: "SET_SETTINGS", distractors: 2 });
  for (let i = 0; i < 3; i++) await act(i, { type: "READY_LOBBY" });
  await act(0, { type: "START" });
  for (let i = 0; i < 3; i++) {
    for (let leaf = 0; leaf < 4; leaf++) await act(i, { type: "CLUE", leaf, text: `联想${i}${leaf}` });
    await act(i, { type: "READY", done: true });
  }
  await pages[1].locator(".sc-candidate").first().waitFor();
  await pages[1].waitForTimeout(700);
  await pages[1].screenshot({ path: out + "/solve-six-390x844.png" });
  const sixCards = await pages[1].evaluate(() => {
    const cards = [...document.querySelectorAll<HTMLElement>(".sc-candidate")];
    return { count: cards.length, rows: new Set(cards.map((c) => Math.round(c.getBoundingClientRect().top))).size,
      minFont: Math.min(...cards.map((c) => parseFloat(getComputedStyle(c.querySelector(".sc-wt")!).fontSize))),
      overflow: document.querySelector(".sc-candidate-strip")!.scrollWidth > document.querySelector(".sc-candidate-strip")!.clientWidth + 1 };
  });
  assert.ok(sixCards.count === 6 && sixCards.rows <= 2 && sixCards.minFont >= 13 && !sixCards.overflow, JSON.stringify(sixCards));
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      code,
      stages: ["lobby", "clue", "solve", "reveal", "finish"],
      synced: true,
      errors,
      screenshots: 18,
      candidateMetrics,
      sixCards,
      perfectAnimation: true,
      horizontalOverflow,
    }),
  );
} finally {
  sockets.forEach((s) => s.disconnect());
  await Promise.all(contexts.map((c) => c.close()));
  await browser.close();
}
