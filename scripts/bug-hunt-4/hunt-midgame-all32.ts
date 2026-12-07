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
}

const ALL_32: GameDef[] = [
  { id: "sc", title: "幸运四叶草", min: 3, bots: false },
  { id: "fl", title: "Flip 7", min: 2, bots: true },
  { id: "hd", title: "犯人在跳舞", min: 3, bots: true },
  { id: "sp", title: "狗运当骰", min: 2, bots: true },
  { id: "dc", title: "截码战", min: 4, bots: false },
  { id: "tw", title: "双胞胎", min: 3, bots: true },
  { id: "dd", title: "秒懂", min: 3, bots: true },
  { id: "nn", title: "忍者之夜", min: 4, bots: true },
  { id: "ps", title: "奥秘小队", min: 4, bots: true },
  { id: "tc", title: "巨嘴鸟", min: 2, bots: true },
  { id: "du", title: "反转王牌", min: 2, bots: true },
  { id: "sk", title: "骷髅王", min: 2, bots: true },
  { id: "ww", title: "一智千金", min: 3, bots: true },
  { id: "md", title: "妙语点睛", min: 3, bots: false },
  { id: "jx", title: "撞词大作战", min: 4, bots: false },
  { id: "ba", title: "黑A 510K", min: 4, bots: true },
  { id: "cs", title: "犯罪现场", min: 4, bots: false },
  { id: "bf", title: "魔王试炼", min: 2, bots: true },
  { id: "ta", title: "星际威胁", min: 4, bots: false },
  { id: "kb", title: "卡里巴湖", min: 2, bots: true },
  { id: "nd", title: "脑洞量表", min: 4, bots: false },
  { id: "ss", title: "汽水走私犯", min: 3, bots: false },
  { id: "rk", title: "拉密", min: 2, bots: true },
  { id: "xb", title: "瞎掰王", min: 3, bots: false },
  { id: "wt", title: "女巫镇", min: 4, bots: false },
  { id: "tp", title: "传情画意", min: 3, bots: false },
  { id: "fa", title: "纽约伪画家", min: 3, bots: false },
  { id: "rr", title: "眼疾手快", min: 2, bots: true },
  { id: "dm", title: "请留遗言", min: 4, bots: false },
  { id: "dbd", title: "黎明杀机", min: 3, bots: false },
  { id: "cn", title: "行动代号", min: 4, bots: false },
  { id: "ma", title: "魔法运动员", min: 2, bots: true },
];

async function connectSocket(): Promise<Socket> {
  const s = clientIo(BASE, { transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    const t = setTimeout(() => rej(new Error("connect timeout")), 6000);
    s.once("connect", () => { clearTimeout(t); res(); });
  });
  return s;
}

async function clickStartAndDismiss(a: Page, b: Page, game: string) {
  for (let round = 0; round < 6; round++) {
    let acted = false;
    for (const p of [a, b]) {
      const sels = [
        'button[aria-label="跳过教学"]',
        '[data-testid="xb-tutorial-skip"]',
        '[data-testid="tc-tut-next"]',
        '.cs-tutorial .cs-close',
        '.xb-tutorial .xb-tutorial-skip',
      ];
      for (const sel of sels) {
        const loc = p.locator(sel).first();
        if (await loc.isVisible().catch(() => false)) {
          await loc.click().catch(() => {});
          acted = true;
        }
      }
      // Click "我看懂了", "开始这一局", "跳过", or "准备"
      const prepBtn = p.getByRole("button", { name: /^(我看懂了|跳过教学|跳过引导|开始这一局|我知道了|知道了|关闭教学|准备|我准备好了)$/ }).first();
      if (await prepBtn.isVisible().catch(() => false) && !(await prepBtn.isDisabled().catch(() => true))) {
        await prepBtn.click().catch(() => {});
        acted = true;
      }
      // For bf cutscene, tap screen to advance
      if (game === "bf") {
        const scene = p.locator(".bf-scene, .bf-intro").first();
        if (await scene.isVisible().catch(() => false)) {
          await scene.click().catch(() => {});
          acted = true;
        }
      }
    }
    // Host clicks start button inside game lobby
    const startBtn = a.getByRole("button", { name: /^(开始|开始游戏|开始对局|开始牌局|开始发牌|开始比赛|开始\s*·.*|开始（.*）)$/ }).first();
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

async function main() {
  const browser = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  const results: { game: string; title: string; hostIssues: UIAnomaly[]; guestIssues: UIAnomaly[]; errors: string[] }[] = [];
  try {
    for (const g of ALL_32) {
      const dir = `docs/bug-hunt-4/screens/${g.id}`;
      mkdirSync(dir, { recursive: true });
      const ctxA = await newMobile(browser);
      const ctxB = await newMobile(browser);
      const a = await ctxA.newPage();
      const b = await ctxB.newPage();
      const errors: string[] = [];
      a.on("pageerror", (e) => errors.push(`H:${e.message}`));
      b.on("pageerror", (e) => errors.push(`G:${e.message}`));
      const extraSocks: Socket[] = [];
      let hostIssues: UIAnomaly[] = [];
      let guestIssues: UIAnomaly[] = [];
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

        await clickStartAndDismiss(a, b, g.id);
        await a.waitForTimeout(800);

        hostIssues = await auditPageUI(a, `${g.id}-mid-host`);
        guestIssues = await auditPageUI(b, `${g.id}-mid-guest`);
        await a.screenshot({ path: `${dir}/04-mid-host.png` });
        await b.screenshot({ path: `${dir}/05-mid-guest.png` });
      } catch (e: any) {
        errors.push(`flow:${e?.message?.slice(0, 120)}`);
      } finally {
        extraSocks.forEach((s) => s.disconnect());
        await ctxA.close();
        await ctxB.close();
      }
      results.push({ game: g.id, title: g.title, hostIssues, guestIssues, errors });
      const tot = hostIssues.length + guestIssues.length + errors.length;
      console.log(`[MID ${g.id}] ${g.title}: anomalies=${tot} (H=${hostIssues.length}, G=${guestIssues.length}, err=${errors.length})`);
      for (const x of [...hostIssues, ...guestIssues]) console.log(`   - [${x.severity} ${x.kind}] ${x.detail}`);
      for (const e of errors) console.log(`   - [ERR] ${e}`);
    }
  } finally {
    await browser.close();
  }
  writeFileSync("docs/bug-hunt-4/midgame-audit.json", JSON.stringify(results, null, 2));
  console.log("=== MIDGAME AUDIT DONE ===", results.length);
}

void main();
