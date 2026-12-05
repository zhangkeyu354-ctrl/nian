// 派对房「房主 vs 玩家」全游戏检查（两部 390×844 竖屏手机）。
// 每款游戏：房主在派对房选游戏开局 → 两人进游戏房间（第一屏）→ 尝试补人机、准备、开局 → 进入对局（第二屏）。
// 每一屏检查：
//  A. 遮挡：每个看得见的按钮/输入框，在它中心点上最上层的元素必须是它自己（否则记录是谁挡住了它，派对房的横幅/语音条/返回键尤其要查）
//  B. 房主与玩家可点的按钮差异（列出只有一方有的按钮，人工判断是否合理）
//  C. 控制台报错
// 截图放在 OUT 目录，文件名 游戏_第几屏_身份.png
// 用法：npm run build && PORT=3105 npm run server；PW_CHROME=/usr/bin/google-chrome npx tsx scripts/verify-party-roles.ts [ONLY=fl,hd]
import { chromium, type Page } from "playwright";
import { io, type Socket } from "socket.io-client";
import type { DCAck } from "../packages/shared/src/dc-protocol.ts";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const OUT = process.env.OUT ?? "party-roles-out";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.PW_CHROME, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--no-sandbox"] });
async function phone(label: string) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["microphone"], isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript("window.__name = (f) => f");
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errs: string[] = [];
  p.on("pageerror", (e) => errs.push(`${label} 页面错误：${String(e).slice(0, 120)}`));
  p.on("console", (m) => m.type() === "error" && !/Failed to load resource|WebRTC|getUserMedia|ICE|TURN|AudioContext/i.test(m.text()) && errs.push(`${label} 控制台：${m.text().slice(0, 120)}`));
  return { p, errs };
}
const H = await phone("房主"), G = await phone("玩家");

type Scan = { covered: string[]; buttons: string[] };
async function scan(p: Page): Promise<Scan> {
  return p.evaluate(() => {
    const frame = document.querySelector(".party-game-frame") ?? document.body;
    const vis = (e: Element) => {
      const b = e.getBoundingClientRect(), s = getComputedStyle(e);
      if (b.width < 8 || b.height < 8 || s.visibility === "hidden" || s.display === "none" || Number(s.opacity) < 0.05) return false;
      if (b.bottom <= 0 || b.top >= innerHeight || b.right <= 0 || b.left >= innerWidth) return false;
      if (e.closest("[aria-hidden=true],[inert]")) return false;
      const d = e.closest("details"); if (d && !(d as HTMLDetailsElement).open && !e.closest("summary")) return false;
      // 被祖先裁掉（滚动区外）的不算
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        const st = getComputedStyle(a);
        if (st.overflow !== "visible" || st.overflowY !== "visible") { const r = a.getBoundingClientRect(); if (b.top >= r.bottom - 1 || b.bottom <= r.top + 1 || b.left >= r.right - 1 || b.right <= r.left + 1) return false; }
      }
      return true;
    };
    const name = (e: Element | null) => {
      if (!e) return "?";
      const host = e.closest("[class]");
      const cls = (host?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean).slice(0, 2).join(".");
      const t = (e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 10);
      return `${e.tagName.toLowerCase()}.${cls}${t ? "「" + t + "」" : ""}`;
    };
    const targets = [...frame.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [role=button]")].filter(vis);
    const covered: string[] = [];
    for (const t of targets) {
      const b = t.getBoundingClientRect();
      // 在中心点和四分之一处各测一次：只要两处都被别人压着才算挡住
      const pts = [[b.left + b.width / 2, b.top + b.height / 2], [b.left + b.width * 0.3, b.top + b.height * 0.35]];
      const hits = pts.filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight).map(([x, y]) => document.elementFromPoint(x, y));
      const bad = hits.filter((h) => h && h !== t && !t.contains(h) && !h.contains(t));
      if (hits.length && bad.length === hits.length) {
        const by = bad[0]!;
        const inParty = !frame.contains(by);
        covered.push(`${name(t)} 被${inParty ? "【派对房】" : ""}${name(by)}挡住`);
      }
    }
    const buttons = [...new Set(targets.filter((t) => t.matches("button,[role=button]")).map((t) => (t.getAttribute("aria-label") || t.textContent || "").trim().replace(/\s+/g, " ").replace(/\d+/g, "#").slice(0, 16)).filter(Boolean))];
    return { covered, buttons };
  });
}

async function clickText(p: Page, re: RegExp, max = 1) {
  let n = 0;
  for (let k = 0; k < max; k++) {
    const ok = await p.evaluate((src) => {
      const re = new RegExp(src);
      const frame = document.querySelector(".party-game-frame") ?? document.body;
      const b = [...frame.querySelectorAll<HTMLButtonElement>("button")].find((x) => !x.disabled && re.test((x.textContent ?? "").trim()) && x.getBoundingClientRect().width > 0);
      if (!b) return false;
      b.scrollIntoView({ block: "center" });
      b.click();
      return true;
    }, re.source);
    if (!ok) break;
    n++;
    await p.waitForTimeout(450);
  }
  return n;
}

const report: Record<string, unknown> = {};
const problems: string[] = [];
await H.p.goto(base + "/?party=new");
await H.p.locator(".party-lobby").waitFor({ timeout: 20000 });
const games = process.env.ONLY ? process.env.ONLY.split(",") : await H.p.locator(".party-games button[data-game]").evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.game!));
for (const g of games) {
  const res: Record<string, unknown> = {};
  const fillers: Socket[] = [];
  const dcSeats = new Map<Socket, { code: string; token: string }>();
  const addFiller = () => {
    const socket = io(base);
    fillers.push(socket);
    if (g === "dc") socket.on("party:enter", ({ code, token }) => dcSeats.set(socket, { code, token }));
    return socket;
  };
  try {
    await H.p.goto(base + "/?party=new");
    await H.p.locator(".party-lobby").waitFor({ timeout: 20000 });
    await G.p.goto(base + "/?party=" + new URL(H.p.url()).searchParams.get("party"));
    await G.p.locator(".party-lobby").waitFor({ timeout: 20000 });
    if (process.env.PARTY_FILL === "1") {
      const code = new URL(H.p.url()).searchParams.get("party");
      const observer = addFiller();
      const first = await observer.timeout(5000).emitWithAck("party:join", { code, name: "测试座位3" });
      if (!first.ok) throw Error(first.error);
      const minimum = first.snapshot.games.find((game: { game: string }) => game.game === g).min;
      for (let number = 4; number <= minimum; number++) {
        const client = addFiller();
        const joined = await client.timeout(5000).emitWithAck("party:join", { code, name: `测试座位${number}` });
        if (!joined.ok) throw Error(joined.error);
      }
    }
    await H.p.locator(`.party-games button[data-game="${g}"]`).click();
    await H.p.locator(".party-start-button").click();
    for (const w of [H, G]) await w.p.locator(".party-game-frame > *").first().waitFor({ timeout: 15000 });
    // 像真人一样点「我看懂了」收起规则速览
    const closeBrief = async (p: Page) => {
      const button = p.locator(".party-brief-bar button").first();
      const visible = await button.waitFor({ timeout: 2500 }).then(() => true, () => false);
      if (!visible) return;
      await button.click({ timeout: 5000 });
      await p.locator(".party-brief-bar").waitFor({ state: "hidden" });
    };
    const dismissTutorial = async (p: Page) => {
      const skip = p.getByRole("button", { name: /^(跳过|跳过教学)$/ });
      if (await skip.count() === 1 && await skip.isVisible()) await skip.click({ timeout: 3000 });
      const story = p.getByTestId("bf-scene-before");
      if (await story.isVisible()) {
        const done = story.getByTestId("bf-scene-done");
        for (let step = 0; step < 10 && !await done.isVisible(); step++) await story.locator("img").tap();
        await done.tap();
      }
    };
    await closeBrief(H.p); await closeBrief(G.p);
    await dismissTutorial(H.p); await dismissTutorial(G.p);
    for (const stage of [1, 2]) {
      if (stage === 2) {
        // 尝试开局：玩家准备；房主补人机、准备、开始（找不到对应按钮就跳过）
        const startPattern = /^(开始|随机发牌并开始|开局)/;
        if (g === "cn" && process.env.PARTY_FILL === "1") await H.p.getByTestId("cn-shuffle").click();
        if (g === "dc" && fillers.length) {
          await H.p.getByRole("button", { name: "随机分队" }).click();
          for (const client of fillers) {
            const seat = dcSeats.get(client);
            if (!seat) throw Error("截码战测试座位未收到入座信息");
            const joined: DCAck = await client.timeout(5000).emitWithAck("dc:join", seat);
            if (!joined.ok || !joined.snapshot?.nextSeq) throw Error(joined.error ?? "截码战测试座位未入座");
            const ready: DCAck = await client.timeout(5000).emitWithAck("dc:action", { ...seat, seq: joined.snapshot.nextSeq, action: { type: "READY" } });
            if (!ready.ok) throw Error(ready.error ?? "截码战测试座位未准备");
          }
          for (const { p } of [H, G]) await p.getByRole("button", { name: "准备", exact: true }).click();
        }
        const started = process.env.PARTY_FILL === "1" && await clickText(H.p, startPattern);
        for (let round = 0; !started && round < 3; round++) {
          await clickText(G.p, /^(准备|我准备好了|准备好了)$/);
          await clickText(H.p, /人机/, 8);
          await clickText(H.p, /^(准备|我准备好了|准备好了)$/);
          await clickText(G.p, /^(准备|我准备好了|准备好了)$/);
          await H.p.waitForTimeout(500);
          if (await clickText(H.p, startPattern)) break;
        }
        await H.p.waitForTimeout(3500);
        await closeBrief(H.p); await closeBrief(G.p);
        await dismissTutorial(H.p); await dismissTutorial(G.p);
        if (process.env.PARTY_FILL === "1") {
          for (const { p } of [H, G]) {
            if (g === "ps") await p.getByTestId("ps-teams-ok").click();
            if (g === "ps") await p.getByTestId("ps-table").waitFor();
            if (g === "cn") await p.getByTestId("cn-board").waitFor();
            if (g === "dc") await p.locator(".dc-game").waitFor();
          }
        }
      } else await H.p.waitForTimeout(1500);
      const sh = await scan(H.p), sg = await scan(G.p);
      await H.p.screenshot({ path: `${OUT}/${g}_${stage}_host.png` });
      await G.p.screenshot({ path: `${OUT}/${g}_${stage}_guest.png` });
      const onlyHost = sh.buttons.filter((b) => !sg.buttons.includes(b));
      const onlyGuest = sg.buttons.filter((b) => !sh.buttons.includes(b));
      res[stage] = { hostCovered: sh.covered, guestCovered: sg.covered, onlyHost, onlyGuest };
      const line = `${g} 第${stage}屏：房主遮挡 ${sh.covered.length}，玩家遮挡 ${sg.covered.length}；只有房主有 [${onlyHost.join(" | ")}]；只有玩家有 [${onlyGuest.join(" | ")}]`;
      console.log(line);
      for (const c of sh.covered) problems.push(`${g} 第${stage}屏 房主：${c}`);
      for (const c of sg.covered) problems.push(`${g} 第${stage}屏 玩家：${c}`);
    }
  } catch (e) {
    const errors = await Promise.all([H, G].map(async ({ p }) => (await p.locator('.party-error, [role="alert"]').allTextContents()).join(" / ")));
    const message = `${g}：未能完成（${String(e).split("\n")[0]}）${errors.some(Boolean) ? ` ${errors.filter(Boolean).join(" / ")}` : ""}`;
    console.log(message);
    problems.push(message);
    await Promise.all([H, G].map(({ p }, index) => p.screenshot({ path: `${OUT}/${g}_error_${index}.png` }).catch(() => {})));
  }
  report[g] = res;
  await H.p.locator(".party-back-mini").click({ timeout: 3000 }).catch(() => {});
  fillers.forEach(socket => socket.disconnect());
}
const errors = [...H.errs, ...G.errs];
writeFileSync(`${OUT}/report.json`, JSON.stringify({ report, problems, errors }, null, 1));
console.log(problems.length ? "\n遮挡与异常：\n" + problems.join("\n") : "\n无遮挡");
console.log(errors.length ? "\n报错：\n" + [...new Set(errors)].join("\n") : "\n无报错");
await browser.close();
