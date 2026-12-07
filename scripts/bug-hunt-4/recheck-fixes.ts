import { chromium, type Browser, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { io as clientIo, type Socket } from "socket.io-client";
import { auditPageUI, type UIAnomaly } from "./ui-audit.ts";

const BASE = process.env.BASE ?? "http://127.0.0.1:3353";
const OUT = "docs/bug-hunt-4/recheck";

interface GameDef { id: string; title: string; min: number; bots: boolean }

const TARGETS: GameDef[] = [
  { id: "ss", title: "汽水走私犯", min: 3, bots: false },
  { id: "wt", title: "女巫镇", min: 4, bots: false },
  { id: "dd", title: "秒懂", min: 3, bots: true },
  { id: "nd", title: "脑洞量表", min: 4, bots: false },
  { id: "hd", title: "犯人在跳舞", min: 3, bots: true },
  { id: "ps", title: "奥秘小队", min: 4, bots: true },
  { id: "tp", title: "传情画意", min: 3, bots: false },
  { id: "fa", title: "纽约伪画家", min: 3, bots: false },
  { id: "xb", title: "瞎掰王", min: 3, bots: false },
  { id: "ma", title: "魔法运动员", min: 2, bots: true },
  { id: "dc", title: "截码战", min: 4, bots: false },
  { id: "md", title: "妙语点睛", min: 3, bots: false },
  { id: "jx", title: "撞词大作战", min: 4, bots: false },
  { id: "fl", title: "Flip 7", min: 2, bots: true },
  { id: "cs", title: "犯罪现场", min: 4, bots: false },
  { id: "cn", title: "行动代号", min: 4, bots: false },
];

async function connectSocket(): Promise<Socket> {
  const s = clientIo(BASE, { transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error("connect timeout")), 6000);
    s.once("connect", () => { clearTimeout(t); res(); });
  });
  return s;
}

async function dismissIntroOnly(p: Page) {
  for (let i = 0; i < 4; i++) {
    let acted = false;
    for (const sel of ['button[aria-label="跳过教学"]', '[data-testid="xb-tutorial-skip"]', '.cs-tutorial .cs-close']) {
      const loc = p.locator(sel).first();
      if (await loc.isVisible().catch(() => false)) { await loc.click().catch(() => {}); acted = true; }
    }
    const btn = p.getByRole("button", { name: /^(我看懂了|跳过教学|跳过引导|我知道了|知道了|关闭教学)$/ }).first();
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); acted = true; }
    if (!acted) break;
    await p.waitForTimeout(200);
  }
}

async function clickStartAndDismiss(a: Page, b: Page) {
  for (let i = 0; i < 6; i++) {
    let acted = false;
    for (const p of [a, b]) {
      await dismissIntroOnly(p);
      const prep = p.getByRole("button", { name: /^(准备|我准备好了|开始这一局)$/ }).first();
      if (await prep.isVisible().catch(() => false) && !(await prep.isDisabled().catch(() => true))) {
        await prep.click().catch(() => {});
        acted = true;
      }
    }
    const startBtn = a.getByRole("button", { name: /^(开始|开始游戏|开始对局|开始牌局|开始发牌|开始比赛|开始\s*·.*|开始（.*）|开始游戏\s*→)$/ }).first();
    if (await startBtn.isVisible().catch(() => false) && !(await startBtn.isDisabled().catch(() => true))) {
      await startBtn.scrollIntoViewIfNeeded().catch(() => {});
      await startBtn.click().catch(() => {});
      acted = true;
    }
    await a.waitForTimeout(acted ? 500 : 250);
  }
}

async function newMobile(browser: Browser) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    permissions: ["microphone"],
  });
  ctx.setDefaultTimeout(5000);
  return ctx;
}

async function checkHallBackHiddenAndPartyBackWorks(a: Page, b: Page) {
  const strayBackVisible = await a.evaluate(() => {
    const els = [...document.querySelectorAll<HTMLElement>("a, button")];
    return els
      .filter((el) => {
        if (el.closest(".party-bar")) return false;
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        const t = (el.innerText || "").replace(/\s+/g, " ").trim();
        return /^[<‹←]\s*(大厅|桌游合集|合集)$/.test(t);
      })
      .map((el) => (el.innerText || "").trim());
  });
  let returnedToParty = false;
  const back = a.locator(".party-back-mini").first();
  if (await back.isVisible().catch(() => false)) {
    await back.click();
    const okA = await a.locator(".party-lobby").waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
    const okB = await b.locator(".party-lobby").waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
    returnedToParty = okA && okB;
  }
  return { strayBackVisible, returnedToParty };
}

async function main() {
  const browser = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  const results: any[] = [];
  try {
    for (const g of TARGETS) {
      const dir = `${OUT}/${g.id}`;
      mkdirSync(dir, { recursive: true });
      const ctxA = await newMobile(browser);
      const ctxB = await newMobile(browser);
      const a = await ctxA.newPage();
      const b = await ctxB.newPage();
      const errors: string[] = [];
      a.on("pageerror", (e) => errors.push(`H:${e.message}`));
      b.on("pageerror", (e) => errors.push(`G:${e.message}`));
      const extraSocks: Socket[] = [];
      let prepHostIssues: UIAnomaly[] = [];
      let prepGuestIssues: UIAnomaly[] = [];
      let midHostIssues: UIAnomaly[] = [];
      let midGuestIssues: UIAnomaly[] = [];
      let partyNav = { strayBackVisible: [] as string[], returnedToParty: false };
      try {
        await a.goto(BASE + "/?party=new", { waitUntil: "domcontentloaded" });
        await a.locator(".party-lobby").waitFor({ timeout: 10000 });
        const partyUrl = a.url();
        const partyCode = new URL(partyUrl).searchParams.get("party")!;
        await b.goto(partyUrl, { waitUntil: "domcontentloaded" });
        await b.locator(".party-lobby").waitFor({ timeout: 10000 });

        const needHumans = g.bots ? 2 : g.min;
        for (let i = 2; i < needHumans; i++) {
          const es = await connectSocket();
          extraSocks.push(es);
          await es.timeout(8000).emitWithAck("party:join", { code: partyCode, name: `派对${i}` });
        }

        const card = a.locator(`[data-game="${g.id}"]`);
        await card.scrollIntoViewIfNeeded();
        await card.click();
        await a.locator(".party-detail").waitFor({ timeout: 5000 });
        if (g.bots) {
          const botBox = a.getByLabel("用人机补位");
          if ((await botBox.isVisible().catch(() => false)) && !(await botBox.isChecked().catch(() => false))) {
            await botBox.check();
          }
        }
        await a.locator(".party-start-button").click();
        await a.locator(".party-game").waitFor({ timeout: 15000 });
        await b.locator(".party-game").waitFor({ timeout: 15000 });
        await a.waitForTimeout(700);
        await dismissIntroOnly(a);
        await dismissIntroOnly(b);
        await a.waitForTimeout(500);

        prepHostIssues = await auditPageUI(a, `${g.id}-prep-host`);
        prepGuestIssues = await auditPageUI(b, `${g.id}-prep-guest`);
        await a.screenshot({ path: `${dir}/01-prep-host.png` });
        await b.screenshot({ path: `${dir}/02-prep-guest.png` });

        await clickStartAndDismiss(a, b);
        await a.waitForTimeout(800);

        midHostIssues = await auditPageUI(a, `${g.id}-mid-host`);
        midGuestIssues = await auditPageUI(b, `${g.id}-mid-guest`);
        await a.screenshot({ path: `${dir}/03-mid-host.png` });
        await b.screenshot({ path: `${dir}/04-mid-guest.png` });

        partyNav = await checkHallBackHiddenAndPartyBackWorks(a, b);
      } catch (e: any) {
        errors.push(`flow:${e?.message?.slice(0, 120)}`);
      } finally {
        extraSocks.forEach((s) => s.disconnect());
        await ctxA.close();
        await ctxB.close();
      }
      results.push({
        game: g.id,
        title: g.title,
        prepHostIssues,
        prepGuestIssues,
        midHostIssues,
        midGuestIssues,
        partyNav,
        errors,
      });
      console.log(`[RECHECK ${g.id}] ${g.title}: prepH=${prepHostIssues.length} prepG=${prepGuestIssues.length} midH=${midHostIssues.length} midG=${midGuestIssues.length} strayBack=${JSON.stringify(partyNav.strayBackVisible)} backOk=${partyNav.returnedToParty} errs=${errors.length}`);
      for (const x of [...prepHostIssues, ...prepGuestIssues, ...midHostIssues, ...midGuestIssues]) {
        console.log(`   - [${x.severity} ${x.kind}] ${x.detail}`);
      }
    }
  } finally {
    await browser.close();
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/recheck-audit.json`, JSON.stringify(results, null, 2));
  console.log("=== RECHECK DONE ===", results.length);
}

void main();
