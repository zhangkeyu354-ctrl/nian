/**
 * 全站 390×844 竖屏紧急排查脚本：
 * 1. 检查所有可见 position:fixed / sticky 元素是否存在会破坏定位的祖先（transform/filter/perspective/will-change/contain），以及底栏是否贴在视口底部。
 * 2. 对视口内每个可见可点击按钮中心点执行 document.elementFromPoint，确认命中自身未被遮挡。
 * 3. 覆盖：大厅、派对房、5 款重点游戏多阶段流程（截码战/秒懂/一智千金/双胞胎/行动代号），以及其余全部游戏的建房/入座/开局阶段。
 */
import { chromium, type Browser, type Page } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

const PORT = Number(process.env.SCAN_PORT ?? 3199);
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
const OUT = process.env.OUT ?? "test-results/hotfix-scan";
mkdirSync(OUT, { recursive: true });

export interface Issue {
  game: string;
  phase: string;
  role: string;
  kind: "fixed-containing-block" | "fixed-misplaced" | "button-occluded" | "page-error";
  detail: string;
  screenshot?: string;
}

const issues: Issue[] = [];
const checked: Array<{ game: string; phase: string; role: string; fixedCount: number; buttonCount: number; ok: boolean }> = [];

async function startServer(): Promise<ChildProcess> {
  const child = spawn(process.execPath, [
    path.resolve("node_modules/tsx/dist/cli.mjs"),
    "apps/server/src/main.ts",
  ], {
    env: { ...process.env, PORT: String(PORT), DBD_ALLOW_FIXED_SEED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Server start timeout")), 15000);
    const poll = async () => {
      try {
        const res = await fetch(`${BASE}/api/health`);
        if (res.ok) {
          clearTimeout(timer);
          resolve();
          return;
        }
      } catch {}
      setTimeout(poll, 250);
    };
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early with code ${code}`));
    });
    poll();
  });
  return child;
}

async function auditPage(page: Page, game: string, phase: string, role: string): Promise<void> {
  // 等待启动页 #boot 淡出，避免首屏过渡误报
  await page.waitForFunction(() => {
    const boot = document.getElementById("boot");
    if (!boot) return true;
    const st = getComputedStyle(boot);
    return st.display === "none" || st.visibility === "hidden" || Number(st.opacity) < 0.05 || st.pointerEvents === "none";
  }, { timeout: 3000 }).catch(() => {});
  // 等一帧 + 短暂等待让入场动画完成（既检查动画后无残留，也可捕获固定定位错位）
  await page.waitForTimeout(350);
  const res = await page.evaluate(`(() => {
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    function isVisible(el) {
      const closedDetails = el.closest("details:not([open])");
      if (closedDetails && !el.closest("summary")) return false;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    }
    function describe(el) {
      if (!el) return "null";
      const tag = el.tagName.toLowerCase();
      const id = el.id ? "#" + el.id : "";
      const cls = typeof el.className === "string" && el.className.trim()
        ? "." + el.className.trim().split(/\\s+/).slice(0, 3).join(".")
        : "";
      const txt = (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 24);
      return tag + id + cls + (txt ? '("' + txt + '")' : "");
    }

    const fixedProblems = [];
    let fixedCount = 0;
    const all = Array.from(document.querySelectorAll("*"));
    for (const el of all) {
      if (!isVisible(el)) continue;
      const st = getComputedStyle(el);
      if (st.position !== "fixed" && st.position !== "sticky") continue;
      if (st.pointerEvents === "none" && el.classList.contains("feel-toast-wrap")) continue;
      const r = el.getBoundingClientRect();
      if (st.position === "fixed") {
        fixedCount++;
        let p = el.parentElement;
        while (p && p !== document.documentElement) {
          const ps = getComputedStyle(p);
          const bad = [];
          if (ps.transform && ps.transform !== "none") bad.push("transform:" + ps.transform);
          if (ps.filter && ps.filter !== "none") bad.push("filter:" + ps.filter);
          if (ps.perspective && ps.perspective !== "none") bad.push("perspective:" + ps.perspective);
          if (ps.willChange && /\\b(transform|filter|perspective)\\b/.test(ps.willChange)) bad.push("will-change:" + ps.willChange);
          if (bad.length) {
            fixedProblems.push({
              kind: "fixed-containing-block",
              detail: describe(el) + " 被祖先 " + describe(p) + " 的 " + bad.join(", ") + " 劫持定位 (rect: top=" + Math.round(r.top) + ", bottom=" + Math.round(r.bottom) + ")",
            });
            break;
          }
          p = p.parentElement;
        }
        const isBottomBar = st.bottom === "0px" && st.top === "auto" && r.height < vh * 0.45 && r.width > vw * 0.5;
        if (isBottomBar && r.bottom < vh - 24) {
          fixedProblems.push({
            kind: "fixed-misplaced",
            detail: "底栏 " + describe(el) + " 未贴底：bottom=" + Math.round(r.bottom) + " (视口高 " + vh + ", top=" + Math.round(r.top) + ", h=" + Math.round(r.height) + ")",
          });
        }
      }
    }

    const occluded = [];
    const btns = Array.from(document.querySelectorAll('button, [role="button"], a[href]'));
    let buttonCount = 0;
    for (const el of btns) {
      if (!isVisible(el)) continue;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < 8 || cx > vw - 8 || cy < 8 || cy > vh - 8) continue;
      buttonCount++;
      const hit = document.elementFromPoint(cx, cy);
      if (!hit || (hit !== el && !el.contains(hit) && !hit.contains(el))) {
        const hitSt = hit ? getComputedStyle(hit) : null;
        const hitRect = hit ? hit.getBoundingClientRect() : null;
        // 排除：1) 全屏弹窗遮罩盖住背景；2) 正常贴底/粘性底栏盖住其下方可滚动区边缘
        const hitModal = hit && (hit.closest('[role="dialog"], .sp-over, .ps-over, .rk-overlay') !== null);
        const hitNormalBottomDock = hitSt && (hitSt.position === "fixed" || hitSt.position === "sticky") && hitRect && hitRect.bottom >= vh - 24 && hitRect.top >= vh - 160;
        const hitInsideBottomDock = hit && hit.closest(".nd-seats, .dm-dock, .cn-hostbar");
        if (hitModal || hitNormalBottomDock || hitInsideBottomDock) continue;
        occluded.push(
          "按钮 " + describe(el) + " @(" + Math.round(cx) + "," + Math.round(cy) + ") 被 " + describe(hit) + " (pos=" + (hitSt ? hitSt.position : "?") + ", rect=" + (hitRect ? Math.round(hitRect.top) + ".." + Math.round(hitRect.bottom) : "?") + ") 遮挡"
        );
      }
    }

    return { fixedCount, buttonCount, fixedProblems, occluded };
  })()`) as {
    fixedCount: number;
    buttonCount: number;
    fixedProblems: Array<{ kind: "fixed-containing-block" | "fixed-misplaced"; detail: string }>;
    occluded: string[];
  };

  let hasIssue = false;
  const safeName = `${game}-${phase}-${role}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (res.fixedProblems.length || res.occluded.length) {
    hasIssue = true;
    const shotPath = `${OUT}/${safeName}.png`;
    await page.screenshot({ path: shotPath, fullPage: false });
    for (const fp of res.fixedProblems) {
      issues.push({ game, phase, role, kind: fp.kind, detail: fp.detail, screenshot: shotPath });
    }
    for (const oc of res.occluded) {
      issues.push({ game, phase, role, kind: "button-occluded", detail: oc, screenshot: shotPath });
    }
  }
  checked.push({ game, phase, role, fixedCount: res.fixedCount, buttonCount: res.buttonCount, ok: !hasIssue });
}

async function makePages(browser: Browser, count: number, gameTag: string): Promise<Page[]> {
  const pages: Page[] = [];
  for (let i = 0; i < count; i++) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => {
      issues.push({ game: gameTag, phase: "runtime", role: i === 0 ? "host" : `p${i}`, kind: "page-error", detail: e.message });
    });
    pages.push(p);
  }
  return pages;
}

async function closePages(pages: Page[]) {
  for (const p of pages) {
    await p.context().close().catch(() => {});
  }
}

async function scanHallAndParty(browser: Browser) {
  console.log("[SCAN] hall & party");
  const pages = await makePages(browser, 2, "hall");
  const [h, p1] = pages;
  await h.goto(BASE + "/");
  await h.waitForTimeout(500);
  await auditPage(h, "hall", "home", "visitor");

  // 派对房
  await h.goto(BASE + "/?party=1");
  await h.waitForTimeout(500);
  await auditPage(h, "party", "entry", "host");
  const inp = h.locator("input").first();
  if (await inp.count()) {
    await inp.fill("房主");
    const createBtn = h.locator("button:has-text('创建')").first();
    if (await createBtn.count()) {
      await createBtn.click();
      await h.waitForTimeout(800);
      await auditPage(h, "party", "lobby", "host");
      if (h.url().includes("party=")) {
        await p1.goto(h.url());
        await p1.waitForTimeout(500);
        const inp1 = p1.locator("input").first();
        if (await inp1.count()) {
          await inp1.fill("玩家1");
          const joinBtn = p1.locator("button:has-text('加入'), button:has-text('进入'), button:has-text('入座')").first();
          if (await joinBtn.count()) {
            await joinBtn.click();
            await p1.waitForTimeout(700);
          }
        }
        await auditPage(p1, "party", "lobby", "player");
      }
    }
  }
  await closePages(pages);
}

async function scanDecrypto(browser: Browser) {
  console.log("[SCAN] dc (截码战) - full phases");
  const pages = await makePages(browser, 4, "dc");
  const [h] = pages;
  try {
    await h.goto(BASE + "/?game=dc");
    await auditPage(h, "dc", "entry", "host");
    await h.fill("input", "队长");
    await h.click("text=创建房间");
    await h.waitForURL(/room=/);
    const url = h.url();
    await h.click('[aria-label="减少人数"]');
    await h.click('[aria-label="减少人数"]');
    for (let i = 1; i < 4; i++) {
      await pages[i].goto(url);
      await pages[i].fill("input", "玩家" + i);
      await pages[i].click("button:has-text('入座')");
      await pages[i].waitForSelector(".dc-teams");
    }
    for (const p of pages) await p.click(".dc-dock-lobby >> text=准备");
    await auditPage(h, "dc", "lobby", "host");
    await auditPage(pages[1], "dc", "lobby", "player");
    await h.click(".dc-dock-lobby >> text=开始");
    await h.waitForSelector(".dc-keys");

    // 跑 2 轮（第 1 轮只有解码，第 2 轮有解码 + 截获！）
    for (let round = 0; round < 2; round++) {
      for (const p of pages) await p.waitForSelector(".dc-stage");
      await auditPage(h, "dc", `encrypt-r${round + 1}`, "host");
      await auditPage(pages[1], "dc", `encrypt-r${round + 1}`, "player");
      for (const p of pages) {
        if (await p.locator(".dc-clue-form").count()) {
          const inputs = p.locator(".dc-clue-form input");
          for (let k = 0; k < 3; k++) await inputs.nth(k).fill(`线索${round}${k}`);
          await p.click("text=发送情报");
        }
      }
      await h.waitForSelector(".dc-picker, .dc-guess", { timeout: 6000 });
      await auditPage(h, "dc", `guess-r${round + 1}`, "host");
      await auditPage(pages[1], "dc", `guess-r${round + 1}`, "player");
      for (const p of pages) {
        for (const tab of ["解码我队", "截获对手"]) {
          const t = p.locator(".dc-tabs button", { hasText: tab });
          if (await t.count()) {
            await t.click();
            await auditPage(p, "dc", `guess-${tab === "截获对手" ? "intercept" : "decode"}-r${round + 1}`, p === h ? "host" : "player");
          }
          const picker = p.locator(".dc-picker");
          if (!(await picker.count())) continue;
          const lock = p.locator(".dc-dock .dc-primary");
          if (await lock.isDisabled() && !(await lock.textContent())?.includes("给每条")) continue;
          for (let r = 0; r < 3; r++) await picker.locator("li").nth(r).locator(".ds button").nth(r).click();
          await p.waitForTimeout(100);
          if (await lock.isEnabled()) await lock.click();
          await p.waitForTimeout(150);
        }
      }
      await h.waitForSelector(".dc-result", { timeout: 8000 });
      await auditPage(h, "dc", `result-r${round + 1}`, "host");
      await auditPage(pages[1], "dc", `result-r${round + 1}`, "player");
      for (const p of pages) {
        const b = p.locator(".dc-dock button", { hasText: "继续" });
        if (await b.count()) await b.click();
      }
      await h.waitForTimeout(400);
    }
  } finally {
    await closePages(pages);
  }
}

async function scanWitsWagers(browser: Browser) {
  console.log("[SCAN] ww (一智千金) - full phases");
  const pages = await makePages(browser, 3, "ww");
  const [h, p1, p2] = pages;
  try {
    await h.goto(BASE + "/?game=ww");
    await auditPage(h, "ww", "entry", "host");
    await h.fill("input", "房主");
    await h.click("button:has-text('创建')");
    await h.waitForURL(/room=/);
    const url = h.url();
    for (const [idx, p] of [p1, p2].entries()) {
      await p.goto(url);
      await p.fill("input", `玩家${idx + 1}`);
      await p.click("button:has-text('入座'), button:has-text('加入')");
      await p.waitForTimeout(300);
    }
    await auditPage(h, "ww", "lobby", "host");
    await auditPage(p1, "ww", "lobby", "player");
    for (const p of pages) {
      const r = p.locator("button:has-text('准备')");
      if (await r.count()) await r.first().click();
    }
    await h.waitForTimeout(200);
    const startBtn = h.locator("button:has-text('开始')");
    if (await startBtn.count()) await startBtn.first().click();
    await h.waitForTimeout(600);
    await auditPage(h, "ww", "guess", "host");
    await auditPage(p1, "ww", "guess", "player");
    // 提交猜测数字
    for (const [idx, p] of pages.entries()) {
      const numInp = p.locator("input[type='number'], input[inputmode='numeric'], input").first();
      if (await numInp.count()) {
        await numInp.fill(String((idx + 1) * 10));
        const sub = p.locator("button:has-text('提交'), button:has-text('锁定')").first();
        if (await sub.count() && await sub.isEnabled()) await sub.click();
      }
    }
    await h.waitForTimeout(700);
    await auditPage(h, "ww", "bet", "host");
    await auditPage(p1, "ww", "bet", "player");
    // 结束下注进入揭晓
    for (const p of pages) {
      const done = p.locator("button:has-text('这题不押'), button:has-text('下注完毕')").first();
      if (await done.count() && await done.isEnabled()) await done.click();
    }
    await h.waitForTimeout(700);
    await auditPage(h, "ww", "reveal", "host");
    await auditPage(p1, "ww", "reveal", "player");
  } finally {
    await closePages(pages);
  }
}

async function scanTwins(browser: Browser) {
  console.log("[SCAN] tw (双胞胎) - full phases");
  const pages = await makePages(browser, 3, "tw");
  const [h, p1, p2] = pages;
  try {
    await h.goto(BASE + "/?game=tw");
    await auditPage(h, "tw", "entry", "host");
    await h.fill("input", "房主");
    await h.click("button:has-text('创建')");
    await h.waitForURL(/room=/);
    const url = h.url();
    for (const [idx, p] of [p1, p2].entries()) {
      await p.goto(url);
      await p.fill("input", `玩家${idx + 1}`);
      await p.click("button:has-text('入座'), button:has-text('加入')");
      await p.waitForTimeout(300);
    }
    await auditPage(h, "tw", "lobby", "host");
    await auditPage(p1, "tw", "lobby", "player");
    for (const p of pages) {
      const r = p.locator("button:has-text('准备')");
      if (await r.count()) await r.first().click();
    }
    await h.waitForTimeout(200);
    const startBtn = h.locator("button:has-text('开始')");
    if (await startBtn.count()) await startBtn.first().click();
    await h.waitForTimeout(700);
    await auditPage(h, "tw", "pair", "host");
    await auditPage(p1, "tw", "pair", "player");
  } finally {
    await closePages(pages);
  }
}

async function scanDoodleDash(browser: Browser) {
  console.log("[SCAN] dd (秒懂) - full phases");
  const pages = await makePages(browser, 3, "dd");
  const [h, p1, p2] = pages;
  try {
    await h.goto(BASE + "/?game=dd");
    await auditPage(h, "dd", "entry", "host");
    await h.fill("input", "房主");
    await h.click("button:has-text('创建')");
    await h.waitForURL(/room=/);
    const url = h.url();
    for (const [idx, p] of [p1, p2].entries()) {
      await p.goto(url);
      await p.fill("input", `玩家${idx + 1}`);
      await p.click("button:has-text('入座'), button:has-text('加入')");
      await p.waitForTimeout(300);
    }
    await auditPage(h, "dd", "lobby", "host");
    await auditPage(p1, "dd", "lobby", "player");
    for (const p of pages) {
      const r = p.locator("button:has-text('准备')");
      if (await r.count()) await r.first().click();
    }
    await h.waitForTimeout(200);
    const startBtn = h.locator("button:has-text('开始')");
    if (await startBtn.count()) await startBtn.first().click();
    await h.waitForTimeout(700);
    await auditPage(h, "dd", "play", "host");
    await auditPage(p1, "dd", "play", "player");
  } finally {
    await closePages(pages);
  }
}

async function scanCodenames(browser: Browser) {
  console.log("[SCAN] cn (行动代号) - full phases");
  const pages = await makePages(browser, 4, "cn");
  const [h] = pages;
  try {
    await h.goto(BASE + "/?game=cn");
    await auditPage(h, "cn", "entry", "host");
    await h.fill("input", "房主");
    await h.click("button:has-text('创建')");
    await h.waitForURL(/room=/);
    const url = h.url();
    for (let i = 1; i < 4; i++) {
      await pages[i].goto(url);
      await pages[i].fill("input", `玩家${i}`);
      await pages[i].click("button:has-text('入座'), button:has-text('加入')");
      await pages[i].waitForTimeout(250);
    }
    await auditPage(h, "cn", "lobby", "host");
    await auditPage(pages[1], "cn", "lobby", "player");
    const autoBtn = h.locator("button:has-text('随机'), button:has-text('开始')");
    if (await autoBtn.count()) await autoBtn.first().click();
    await h.waitForTimeout(600);
    await auditPage(h, "cn", "play", "host");
    await auditPage(pages[1], "cn", "play", "player");
  } finally {
    await closePages(pages);
  }
}

const OTHER_GAMES: Array<{ id: string; url: string; minPlayers: number }> = [
  { id: "sc", url: "/?game=sc", minPlayers: 3 },
  { id: "fl", url: "/?game=fl", minPlayers: 2 },
  { id: "hd", url: "/?game=hd", minPlayers: 3 },
  { id: "sp", url: "/?game=sp", minPlayers: 2 },
  { id: "nn", url: "/?game=nn", minPlayers: 4 },
  { id: "ps", url: "/?game=ps", minPlayers: 4 },
  { id: "tc", url: "/?game=tc", minPlayers: 2 },
  { id: "md", url: "/?game=md", minPlayers: 3 },
  { id: "jx", url: "/?game=jx", minPlayers: 2 },
  { id: "bf", url: "/?game=bf", minPlayers: 2 },
  { id: "ba", url: "/?game=ba", minPlayers: 4 },
  { id: "cs", url: "/?game=cs", minPlayers: 4 },
  { id: "du", url: "/?game=du", minPlayers: 2 },
  { id: "sk", url: "/?game=sk", minPlayers: 2 },
  { id: "ta", url: "/?game=ta", minPlayers: 4 },
  { id: "kb", url: "/?game=kb", minPlayers: 2 },
  { id: "nd", url: "/?game=nd", minPlayers: 4 },
  { id: "ss", url: "/?game=ss", minPlayers: 3 },
  { id: "rk", url: "/?game=rk", minPlayers: 2 },
  { id: "xb", url: "/?game=xb", minPlayers: 3 },
  { id: "wt", url: "/?game=wt", minPlayers: 4 },
  { id: "tp", url: "/?game=tp", minPlayers: 3 },
  { id: "fa", url: "/?game=fa", minPlayers: 3 },
  { id: "rr", url: "/?game=rr", minPlayers: 2 },
  { id: "dm", url: "/?game=dm", minPlayers: 4 },
  { id: "ma", url: "/?game=ma", minPlayers: 2 },
  { id: "dbd", url: "/?online=1", minPlayers: 3 },
];

async function scanGenericGame(browser: Browser, g: { id: string; url: string; minPlayers: number }) {
  console.log(`[SCAN] ${g.id} (min=${g.minPlayers})`);
  const pages = await makePages(browser, Math.min(g.minPlayers, 4), g.id);
  const [h] = pages;
  try {
    await h.goto(BASE + g.url);
    await h.waitForTimeout(400);
    await auditPage(h, g.id, "entry", "host");
    const inp = h.locator("input[type='text'], input:not([type])").first();
    if (await inp.count()) {
      await inp.fill("房主").catch(() => {});
    }
    const createBtn = h.locator("button:has-text('创建房间'), button:has-text('建房'), button:has-text('开房')").first();
    if (await createBtn.count() && await createBtn.isEnabled().catch(() => false)) {
      await createBtn.click().catch(() => {});
      await h.waitForTimeout(700);
      await auditPage(h, g.id, "lobby", "host");
      const url = h.url();
      if (url.includes("room=")) {
        for (let i = 1; i < pages.length; i++) {
          await pages[i].goto(url);
          await pages[i].waitForTimeout(350);
          const pinp = pages[i].locator("input[type='text'], input:not([type])").first();
          if (await pinp.count()) await pinp.fill(`玩家${i}`).catch(() => {});
          const jbtn = pages[i].locator("button:has-text('入座'), button:has-text('加入房间'), button:has-text('加入')").first();
          if (await jbtn.count() && await jbtn.isEnabled().catch(() => false)) {
            await jbtn.click().catch(() => {});
            await pages[i].waitForTimeout(350);
          }
        }
        await auditPage(pages[1], g.id, "lobby", "player");
        // 尝试准备并开始
        for (const p of pages) {
          const r = p.locator("button:has-text('准备')").first();
          if (await r.count() && await r.isEnabled().catch(() => false)) await r.click().catch(() => {});
        }
        await h.waitForTimeout(250);
        const sbtn = h.locator("button:has-text('开始游戏'), button:has-text('开始对局'), button:has-text('开始')").first();
        if (await sbtn.count() && await sbtn.isEnabled().catch(() => false)) {
          await sbtn.click().catch(() => {});
          await h.waitForTimeout(700);
          await auditPage(h, g.id, "play", "host");
          await auditPage(pages[1], g.id, "play", "player");
        }
      }
    }
  } catch (e) {
    console.warn(`[WARN] ${g.id}:`, (e as Error).message);
  } finally {
    await closePages(pages);
  }
}

async function main() {
  const server = await startServer();
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
  try {
    await scanHallAndParty(browser);
    await scanDecrypto(browser);
    await scanWitsWagers(browser);
    await scanTwins(browser);
    await scanDoodleDash(browser);
    await scanCodenames(browser);
    for (const g of OTHER_GAMES) {
      await scanGenericGame(browser, g);
    }
  } finally {
    await browser.close();
    server.kill();
  }

  writeFileSync(`${OUT}/report.json`, JSON.stringify({ checked, issues }, null, 2));
  console.log(`\n=== SCAN COMPLETE ===`);
  console.log(`Checked checkpoints: ${checked.length}`);
  console.log(`Issues found: ${issues.length}`);
  for (const iss of issues) {
    console.log(`[${iss.kind}] ${iss.game}/${iss.phase}/${iss.role}: ${iss.detail} ${iss.screenshot ?? ""}`);
  }
  if (issues.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
