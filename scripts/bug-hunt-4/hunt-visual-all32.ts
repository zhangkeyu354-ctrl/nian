import { chromium, type Browser, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { io as clientIo, type Socket } from "socket.io-client";
import { auditPageUI, type UIAnomaly } from "./ui-audit.ts";

const BASE = process.env.BASE ?? "http://127.0.0.1:3352";

interface GameDef {
  id: string;
  title: string;
  min: number;
  bots: boolean;
  route: string; // URL query for normal room lobby
}

const ALL_32: GameDef[] = [
  { id: "sc", title: "幸运四叶草", min: 3, bots: false, route: "/?game=sc" },
  { id: "fl", title: "Flip 7", min: 2, bots: true, route: "/?game=fl" },
  { id: "hd", title: "犯人在跳舞", min: 3, bots: true, route: "/?game=hd" },
  { id: "sp", title: "狗运当骰", min: 2, bots: true, route: "/?game=sp" },
  { id: "dc", title: "截码战", min: 4, bots: false, route: "/?game=dc" },
  { id: "tw", title: "双胞胎", min: 3, bots: true, route: "/?game=tw" },
  { id: "dd", title: "秒懂", min: 3, bots: true, route: "/?game=dd" },
  { id: "nn", title: "忍者之夜", min: 4, bots: true, route: "/?game=nn" },
  { id: "ps", title: "奥秘小队", min: 4, bots: true, route: "/?game=ps" },
  { id: "tc", title: "巨嘴鸟", min: 2, bots: true, route: "/?game=tc" },
  { id: "du", title: "反转王牌", min: 2, bots: true, route: "/?game=du" },
  { id: "sk", title: "骷髅王", min: 2, bots: true, route: "/?game=sk" },
  { id: "ww", title: "一智千金", min: 3, bots: true, route: "/?game=ww" },
  { id: "md", title: "妙语点睛", min: 3, bots: false, route: "/?game=md" },
  { id: "jx", title: "撞词大作战", min: 4, bots: false, route: "/?game=jx" },
  { id: "ba", title: "黑A 510K", min: 4, bots: true, route: "/?game=ba" },
  { id: "cs", title: "犯罪现场", min: 4, bots: false, route: "/?game=crime-scene" },
  { id: "bf", title: "魔王试炼", min: 2, bots: true, route: "/?game=bf" },
  { id: "ta", title: "星际威胁", min: 4, bots: false, route: "/?game=ta" },
  { id: "kb", title: "卡里巴湖", min: 2, bots: true, route: "/?game=kb" },
  { id: "nd", title: "脑洞量表", min: 4, bots: false, route: "/?game=nd" },
  { id: "ss", title: "汽水走私犯", min: 3, bots: false, route: "/?game=ss" },
  { id: "rk", title: "拉密", min: 2, bots: true, route: "/?game=rk" },
  { id: "xb", title: "瞎掰王", min: 3, bots: false, route: "/?game=xb" },
  { id: "wt", title: "女巫镇", min: 4, bots: false, route: "/?game=wt" },
  { id: "tp", title: "传情画意", min: 3, bots: false, route: "/?game=tp" },
  { id: "fa", title: "纽约伪画家", min: 3, bots: false, route: "/?game=fa" },
  { id: "rr", title: "眼疾手快", min: 2, bots: true, route: "/?game=rr" },
  { id: "dm", title: "请留遗言", min: 4, bots: false, route: "/?game=dm" },
  { id: "dbd", title: "黎明杀机", min: 3, bots: false, route: "/?online=1" },
  { id: "cn", title: "行动代号", min: 4, bots: false, route: "/?game=cn" },
  { id: "ma", title: "魔法运动员", min: 2, bots: true, route: "/?game=ma" },
];

async function connectSocket(): Promise<Socket> {
  const s = clientIo(BASE, { transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error("connect timeout")), 6000);
    s.once("connect", () => { clearTimeout(t); res(); });
  });
  return s;
}

async function dismissIntro(page: Page) {
  for (let round = 0; round < 5; round++) {
    let clicked = false;
    const sels = [
      'button[aria-label="跳过教学"]',
      '[data-testid="xb-tutorial-skip"]',
      '[data-testid="tc-tut-next"]',
      '.cs-tutorial .cs-close',
      '.xb-tutorial .xb-tutorial-skip',
    ];
    for (const sel of sels) {
      const loc = page.locator(sel).first();
      if (await loc.isVisible().catch(() => false)) {
        await loc.click().catch(() => {});
        clicked = true;
      }
    }
    const textBtn = page.getByRole("button", { name: /^(我看懂了|跳过教学|跳过引导|开始这一局|我知道了|知道了|关闭教学|跳过|进入对局)$/ }).first();
    if (await textBtn.isVisible().catch(() => false)) {
      await textBtn.click().catch(() => {});
      clicked = true;
    }
    if (!clicked) break;
    await page.waitForTimeout(220);
  }
}

async function testPartCButtons(page: Page): Promise<{ clicked: string[]; errors: string[] }> {
  const clicked: string[] = [];
  const errs: string[] = [];
  // Click safe non-destructive info/rules/sound buttons & test rapid double-click
  const candidates = await page.locator("button:visible").evaluateAll((els) =>
    els
      .map((el, idx) => ({
        idx,
        txt: (el.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim(),
        disabled: (el as HTMLButtonElement).disabled,
      }))
      .filter((x) => !x.disabled && /^(规则|怎么玩|规则说明|音效|静音|声音|菜单|≡|☰)$/.test(x.txt))
      .slice(0, 3),
  ).catch(() => []);

  for (const c of candidates) {
    try {
      const btn = page.locator("button:visible").nth(c.idx);
      await btn.click({ timeout: 2000 });
      await page.waitForTimeout(200);
      clicked.push(c.txt);
      // Close any opened sheet/dialog
      const closeBtn = page.getByRole("button", { name: /^(关闭|知道了|返回|×|✕)$/ }).first();
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(150);
      } else if (/^(音效|静音|声音|菜单|≡|☰)$/.test(c.txt)) {
        await btn.click({ timeout: 1500 }).catch(() => {});
      }
    } catch (e: any) {
      errs.push(`click(${c.txt}): ${e?.message?.slice(0, 80)}`);
    }
  }
  return { clicked, errors: errs };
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

interface GameAudit {
  game: string;
  title: string;
  lobbyIssues: UIAnomaly[];
  partyHostIssues: UIAnomaly[];
  partyGuestIssues: UIAnomaly[];
  afterRefreshGuestIssues: UIAnomaly[];
  partCClicked: string[];
  partCErrors: string[];
  pageErrors: string[];
  screenshots: string[];
}

async function auditOne(browser: Browser, g: GameDef): Promise<GameAudit> {
  const dir = `docs/bug-hunt-4/screens/${g.id}`;
  mkdirSync(dir, { recursive: true });
  const pageErrors: string[] = [];
  const screenshots: string[] = [];
  let lobbyIssues: UIAnomaly[] = [];
  let partyHostIssues: UIAnomaly[] = [];
  let partyGuestIssues: UIAnomaly[] = [];
  let afterRefreshGuestIssues: UIAnomaly[] = [];
  let partCClicked: string[] = [];
  let partCErrors: string[] = [];

  // 1. Normal Room Lobby screenshot & audit
  {
    const ctx = await newMobile(browser);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => pageErrors.push(`lobby:${e.message}`));
    await p.goto(BASE + g.route, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(900);
    await dismissIntro(p);
    lobbyIssues = await auditPageUI(p, `${g.id}-lobby`);
    const shot = `${dir}/01-lobby.png`;
    await p.screenshot({ path: shot });
    screenshots.push(shot);
    await ctx.close();
  }

  // 2. Party Room -> Enter Game (Host + Guest 390x844) + Part C clicks + Refresh
  {
    const ctxA = await newMobile(browser);
    const ctxB = await newMobile(browser);
    const a = await ctxA.newPage();
    const b = await ctxB.newPage();
    a.on("pageerror", (e) => pageErrors.push(`party-host:${e.message}`));
    b.on("pageerror", (e) => pageErrors.push(`party-guest:${e.message}`));
    const extraSocks: Socket[] = [];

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

      // Dismiss "我看懂了" & any game intro/tutorial on both
      await a.waitForTimeout(800);
      await dismissIntro(a);
      await dismissIntro(b);
      await a.waitForTimeout(900);
      await dismissIntro(a);
      await dismissIntro(b);
      await a.waitForTimeout(400);

      partyHostIssues = await auditPageUI(a, `${g.id}-party-host`);
      partyGuestIssues = await auditPageUI(b, `${g.id}-party-guest`);
      const sHost = `${dir}/02-party-host.png`;
      const sGuest = `${dir}/03-party-guest.png`;
      await a.screenshot({ path: sHost });
      await b.screenshot({ path: sGuest });
      screenshots.push(sHost, sGuest);

      // Part C: click visible safe buttons on Host
      const pc = await testPartCButtons(a);
      partCClicked = pc.clicked;
      partCErrors = pc.errors;

      // Part C: refresh Guest mid-game and re-audit
      await b.reload({ waitUntil: "domcontentloaded", timeout: 12000 });
      await b.waitForTimeout(1000);
      await dismissIntro(b);
      afterRefreshGuestIssues = await auditPageUI(b, `${g.id}-party-guest-refresh`);
    } catch (e: any) {
      pageErrors.push(`party-flow:${e?.message?.slice(0, 120)}`);
    } finally {
      extraSocks.forEach((s) => s.disconnect());
      await ctxA.close();
      await ctxB.close();
    }
  }

  return {
    game: g.id,
    title: g.title,
    lobbyIssues,
    partyHostIssues,
    partyGuestIssues,
    afterRefreshGuestIssues,
    partCClicked,
    partCErrors,
    pageErrors,
    screenshots,
  };
}

async function main() {
  const only = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;
  const targets = only ? ALL_32.filter((g) => only.has(g.id)) : ALL_32;
  const browser = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  const results: GameAudit[] = [];
  try {
    for (const g of targets) {
      const r = await auditOne(browser, g);
      results.push(r);
      const total = r.lobbyIssues.length + r.partyHostIssues.length + r.partyGuestIssues.length + r.afterRefreshGuestIssues.length + r.pageErrors.length + r.partCErrors.length;
      console.log(`[${g.id}] ${g.title}: anomalies=${total} (lobby=${r.lobbyIssues.length}, host=${r.partyHostIssues.length}, guest=${r.partyGuestIssues.length}, refresh=${r.afterRefreshGuestIssues.length}, errs=${r.pageErrors.length})`);
      if (total > 0) {
        for (const x of [...r.lobbyIssues, ...r.partyHostIssues, ...r.partyGuestIssues, ...r.afterRefreshGuestIssues]) {
          console.log(`   - [${x.severity} ${x.kind}] ${x.detail}`);
        }
        for (const e of [...r.pageErrors, ...r.partCErrors]) {
          console.log(`   - [ERR] ${e}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
  mkdirSync("docs/bug-hunt-4", { recursive: true });
  writeFileSync("docs/bug-hunt-4/visual-audit.json", JSON.stringify(results, null, 2));
  console.log("=== VISUAL AUDIT DONE ===", results.length, "games");
}

void main();
