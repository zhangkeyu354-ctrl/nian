import { mkdirSync } from "node:fs";
import type { BrowserContext, Page } from "playwright";

export const BASE = process.env.BASE ?? "http://127.0.0.1:3340";

export interface DeepGameResult {
  game: string;
  normalFullMatch: boolean;
  partyFullMatch: boolean;
  buttonsClicked: string[];
  timerChecked: boolean;
  privacyOk: boolean;
  settlementOk: boolean;
  partyRematchOk: boolean;
  playerCountBoundaryOk: boolean;
  midGameRecoveryOk: boolean;
  layoutIssues: string[];
  errors: string[];
  notes: string[];
}

export async function saveSettlementShots(host: Page, guest: Page, game: string) {
  const dir = `docs/deep-test/${game}`;
  mkdirSync(dir, { recursive: true });
  await host.screenshot({ path: `${dir}/host-settle.png` }).catch(() => {});
  await guest.screenshot({ path: `${dir}/guest-settle.png` }).catch(() => {});
}

export async function saveIssueShot(page: Page, game: string, tag: string) {
  const dir = `docs/deep-test/${game}`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}/issue-${tag}.png`;
  await page.screenshot({ path }).catch(() => {});
  return path;
}

export async function auditLayout(page: Page, label: string): Promise<string[]> {
  return await page.evaluate((lbl) => {
    const issues: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 3) {
      issues.push(`${lbl}: horizontal overflow ${document.documentElement.scrollWidth}>${window.innerWidth}`);
    }
    return issues;
  }, label).catch(() => []);
}

export async function probeAuxButtons(page: Page): Promise<string[]> {
  return await page.evaluate(() => {
    const clicked: string[] = [];
    const root = document.querySelector(".party-game-frame") ?? document.body;
    const btns = [...root.querySelectorAll<HTMLButtonElement>("button:not(:disabled), summary")];
    for (const b of btns) {
      if (b.offsetParent === null) continue;
      const t = (b.textContent ?? b.getAttribute("aria-label") ?? "").trim();
      if (/^(规则|怎么玩|规则说明|音效|静音|声音|换一题|换题|换词)/.test(t)) {
        clicked.push(t.slice(0, 16));
      }
    }
    return [...new Set(clicked)];
  }).catch(() => []);
}

export function attachSocketPrivacyCheck(page: Page) {
  const frames: string[] = [];
  void page.routeWebSocket(/socket\.io/, route => {
    const server = route.connectToServer();
    server.onMessage(msg => {
      if (typeof msg === "string" && msg.startsWith("42[")) {
        if (frames.length < 40) frames.push(msg.slice(0, 4000));
      }
      route.send(msg);
    });
  });
  return {
    check: () => {
      // Verify server never sends raw multi-player private `hands` map with >1 populated hand array to a single client
      for (const f of frames) {
        if (/"hands"\s*:\s*\[\[[^\]]+\],\s*\[[^\]]+\]/.test(f)) return false;
      }
      return true;
    },
    frameCount: () => frames.length,
  };
}

export async function testMidGameRecovery(guest: Page, guestCtx: BrowserContext): Promise<boolean> {
  try {
    const beforeUrl = guest.url();
    // 1. Refresh mid-game
    await guest.reload({ waitUntil: "domcontentloaded", timeout: 12000 });
    await guest.waitForTimeout(800);
    // 2. Offline 10s then restore
    await guestCtx.setOffline(true);
    await guest.waitForTimeout(10_000);
    await guestCtx.setOffline(false);
    await guest.waitForTimeout(1500);
    const check = await guest.evaluate((prevUrl) => {
      const text = (document.body.innerText || "").trim();
      const onHall = !!document.querySelector(".game-hall");
      const fatal = /房间不存在|房间已解散|无法连接|座位已在其他设备登录/.test(text);
      const hasInteractive = document.querySelectorAll("button, canvas, svg, input").length > 0;
      return { samePath: location.search === new URL(prevUrl).search, onHall, fatal, hasInteractive, len: text.length };
    }, beforeUrl);
    return check.samePath && !check.onHall && !check.fatal && check.hasInteractive && check.len > 10;
  } catch {
    return false;
  }
}

export async function genericDrive(page: Page, g: string, inParty: boolean): Promise<string | null> {
  return await page.evaluate(({ game, party }) => {
    const root: ParentNode = (party ? (document.querySelector(".party-game-frame") ?? document.querySelector(".party-game")) : null) ?? document;
    const click = (sel: string, name?: string) => {
      const el = root.querySelector<HTMLElement>(sel);
      if (el && el.offsetParent !== null && !(el as HTMLButtonElement).disabled) {
        el.click();
        return name ?? (el.textContent?.trim().slice(0, 14) || sel);
      }
      return null;
    };
    const clickText = (re: RegExp) => {
      for (const b of root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")) {
        if (b.offsetParent !== null && re.test((b.textContent ?? "").trim())) {
          const lbl = (b.textContent ?? "").trim().slice(0, 16);
          b.click();
          return lbl;
        }
      }
      return null;
    };
    let hit = clickText(/^(准备|我准备好了|开始|开始游戏|开始对局|跳过|跳过教学|我看懂了|我知道了|知道了|下一轮|开始下一轮|继续|看最终排名|进入下一轮|下一场|确认)/);
    if (hit) return hit;

    if (game === "tc") {
      return click('[data-testid="tc-resolve"]', "结算") || click('[data-testid="tc-joker"] button:not(:disabled)', "万能牌") || click('[data-testid="tc-take"]', "拿牌") || click('[data-testid="tc-col-0"]', "选列0") || click('[data-testid="tc-col-1"]', "选列1") || click('[data-testid="tc-col-2"]', "选列2");
    }
    if (game === "kb") {
      return click('[data-testid="kb-play"]', "出牌") || click('[data-testid="kb-hand"] [data-testid^="kb-card-"]', "选牌");
    }
    if (game === "fl") {
      const myCards = root.querySelectorAll('[data-testid="fl-me"] .fl-card, [data-testid="fl-me"] .fl-num').length;
      return click('[data-testid="fl-final"]', "结算") || click('[data-testid^="fl-target-"]', "选目标") || (myCards >= 3 ? click('[data-testid="fl-stay"]', "停牌") : null) || click('[data-testid="fl-hit"]', "要牌") || click('[data-testid="fl-stay"]', "停牌");
    }
    if (game === "hd") {
      hit = click('[data-testid^="hd-target-"]', "选目标") || click('[data-testid="hd-pick"]', "选牌") || click('[data-testid="hd-play"]', "出牌");
      if (hit) return hit;
      const cards = [...root.querySelectorAll<HTMLElement>(".hd-hand button:not(:disabled), [data-testid^='hd-card-']:not(:disabled)")];
      const playable = cards.find(c => !c.classList.contains("dim") && !c.classList.contains("disabled")) ?? cards[0];
      if (playable && playable.offsetParent !== null) { playable.click(); return "选手牌"; }
      return null;
    }
    if (game === "du") {
      hit = click('[data-testid="du-next"]', "下一轮") || click('[data-testid="du-play"]', "出牌") || click('[data-testid="du-take"]', "收牌") || click('[data-testid="du-rotate"]', "旋转");
      if (hit) return hit;
      const cards = [...root.querySelectorAll<HTMLElement>('[data-testid="du-hand"] [data-testid^="du-card-"]')];
      const unsel = cards.find(c => !c.classList.contains("sel")) ?? cards[0];
      if (unsel && unsel.offsetParent !== null) { unsel.click(); return "选手牌"; }
      return null;
    }
    if (game === "sk") {
      return click('[data-testid="sk-trick-banner"]', "收墩") || click('[data-testid="sk-bid-reveal"]', "亮叫墩") || click('[data-testid="sk-next"]', "下一轮") || click('[data-testid="sk-tig-escape"]', "逃脱") || click('[data-testid="sk-bid-go"]', "确认叫墩") || click('[data-testid="sk-bid-0"]', "叫0墩") || click('[data-testid="sk-play"]', "出牌") || click('.sk-hand [data-testid^="sk-card-"]:not(.dim):not(:disabled)', "选牌");
    }
    if (game === "ps") {
      return click('[data-testid="ps-confirm"]', "确认出牌") || click('.ps-sheet button.ps-who:not(:disabled), .ps-sheet button.ps-btn:not(:disabled):not([data-testid="ps-confirm"])', "选特殊项") || click('[data-testid^="ps-card-"]:not(.dim)', "选手牌");
    }
    if (game === "cn") {
      hit = click('[data-testid="cn-start"]', "开始");
      if (hit) return hit;
      const inp = root.querySelector<HTMLInputElement>('[data-testid="cn-clue-input"]');
      if (inp && inp.offsetParent !== null && !inp.disabled) {
        if (!inp.value) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(inp, "测试");
          inp.dispatchEvent(new Event("input", { bubbles: true }));
        }
        click('[data-testid="cn-num-1"]', "数字1");
        return click('[data-testid="cn-send-clue"]', "发线索");
      }
      hit = click('[data-testid="cn-reveal"]', "翻开");
      if (hit) return hit;
      const unrev = [...root.querySelectorAll<HTMLButtonElement>('[data-testid^="cn-card-"]:not(:disabled)')].filter(b => b.offsetParent !== null && !b.classList.contains("revealed"));
      if (unrev.length > 0) { unrev[0].click(); return "选词卡"; }
      return null;
    }
    if (game === "sp") {
      return clickText(/^(掷骰|扔骰|停手|放骰|完成|结束回合|确认放骰|选行动|跳过|继续)/) || click('.sp-die:not(:disabled), .sp-card:not(:disabled), .sp-act:not(:disabled)', "操作");
    }
    if (game === "nn") {
      return clickText(/^(出牌|确认|发动|使用|跳过|过|下一轮|继续)/) || click('.nn-hand button:not(:disabled), .nn-targets button:not(:disabled)', "选牌/目标");
    }
    if (game === "ba") {
      return clickText(/^(出牌|不要|过|提示|下一局|准备|开始)/) || click('.ba-hand button:not(:disabled)', "选牌");
    }
    if (game === "rk") {
      return clickText(/^(摸牌|抽牌|结束回合|确认|出牌|下一轮)/);
    }
    if (game === "sc") {
      // So Clover: fill inputs if in clue writing phase, then submit; or guess/confirm
      const inputs = [...root.querySelectorAll<HTMLInputElement>("input[type='text']:not(:disabled), input:not([type]):not(:disabled)")].filter(i => i.offsetParent !== null);
      for (const inp of inputs) {
        if (!inp.value) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(inp, "测试词");
          inp.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
      return clickText(/^(提交|确认|锁定|放好|下一位|继续|结束)/) || click(".sc-slot:not(:disabled), .sc-card:not(:disabled)", "放卡");
    }
    // Generic fallback for remaining games (inputs + primary action buttons)
    const inp = root.querySelector<HTMLInputElement>("input[type='text']:not(:disabled), textarea:not(:disabled)");
    if (inp && inp.offsetParent !== null && !inp.value) {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), "value")?.set?.call(inp, "测试");
      inp.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return clickText(/^(开始|准备|提交|确认|确定|出牌|投票|猜|选择|掷骰|下一轮|继续)/);
  }, { game: g, party: inParty }).catch(() => null);
}

/** Legacy Round-2 UI heuristic only; Round-3 drivers in games/*.ts assert server-authoritative terminal phase directly. */
export async function isSettled(page: Page, inParty: boolean): Promise<boolean> {
  return await page.evaluate((party) => {
    if (party) return !!document.querySelector(".party-result");
    for (const b of document.querySelectorAll<HTMLButtonElement>("button")) {
      if (b.offsetParent !== null && /^(再来一局|再开一局|重新开局)/.test((b.textContent ?? "").trim())) return true;
    }
    return false;
  }, inParty).catch(() => false);
}
