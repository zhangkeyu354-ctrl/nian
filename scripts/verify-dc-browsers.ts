// 截码战整局实测：两个真浏览器（房主、普通玩家，分在两队）加几位用联机协议出手的假玩家，从建房打到终局再来一局。
// 真的去点、去拖、去写：点插口接线、拖线、拔线、换线、按住锁定、回车写下一条、刷新后草稿还在。
// 每个画面第一次出现时，在几种屏幕上查：横向出屏、文字溢出或装不下、底栏不在屏内、互相盖住；全程查控制台报错。
// 用法：npm run build，开服务器（DC_ALLOW_FIXED_SEED=1），然后
//   DC_URL=http://127.0.0.1:3000 N=4 SHOTS=/tmp/shots npx tsx scripts/verify-dc-browsers.ts
// N：几个人；PARTY=1：从派对房进（文字房，一直留着规则速览条）；VOICE=1：语音房，刷新后再加一条语音提示；RULES=off：先收起规则速览；VPS：要查的屏幕；SEED：假玩家的随机数；MS：最多打多久；
// ONLY=40：只查名字以它开头的画面，快；ONLY=20 每一轮的接线板都查；
// END：想看的结局，win（房主队截获赢）、tie（打到猜词决胜）、不写就随便打
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { Bot, pickClues, pickCode, random } from "./dc-bots.ts";

const URL = process.env.DC_URL ?? "http://127.0.0.1:3000", N = Number(process.env.N ?? 4), OUT = process.env.SHOTS ?? "/tmp/dc-shots", VOICE = process.env.VOICE === "1", PARTY = VOICE || process.env.PARTY === "1", MS = Number(process.env.MS ?? 170000), END = process.env.END ?? "";
const VPS = (process.env.VPS ?? "390x844,360x640,844x390,820x1180,1440x900").split(",").map((x) => x.split("x").map(Number) as [number, number]);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? process.env.PW_EXEC ?? undefined });
const problems = new Set<string>(), seen = new Set<string>(), did = new Set<string>(), t0 = Date.now(), r = random(Number(process.env.SEED ?? 7)), bots: Bot[] = [];
const open = async (who: string) => {
  const p = await (await browser.newContext({ viewport: { width: VPS[0][0], height: VPS[0][1] }, hasTouch: true, permissions: [] })).newPage();
  p.setDefaultTimeout(6000);
  await p.addInitScript("window.__name = (f) => f");
  p.on("pageerror", (e) => problems.add(who + "页面报错 " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load/.test(m.text())) problems.add(who + "控制台 " + m.text().slice(0, 200)); });
  return p;
};
const audit = async (p: Page, name: string) => {
  const bad = await p.evaluate(() => {
    document.getAnimations().forEach((a) => { try { a.finish(); } catch {} }); // 进场动画直接到位再量
    const out: string[] = [], W = document.documentElement.clientWidth, H = innerHeight, q = (s: string) => document.querySelector(s) as HTMLElement | null;
    if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出 " + document.documentElement.scrollWidth);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(".dc-app *"))) {
      if (el.closest(".mini .slim > div,.dc-scene,.dc-fx,.dc-doors,.dc-hero,svg,[aria-hidden=true]")) continue;
      const b = el.getBoundingClientRect(), cs = getComputedStyle(el), txt = (el.textContent ?? "").slice(0, 14);
      if (!b.width || cs.visibility === "hidden") continue;
      if (b.right > W + 2 || b.left < -2) out.push("出屏 " + el.className + " " + txt);
      if (el.matches("button,b,span,td,small,p,em,h2,h3,li") && cs.display !== "inline" && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 3 && !el.matches(".dc-tape,.dc-slot,.seal,.dc-truth,.word,.enc,.crew")) out.push("文字溢出 " + el.tagName + "." + el.className + " 「" + txt + "」");
      if (el.matches(".dc-fit,.dc-past,.flap,.dc-side .who,.dc-verdict,.dc-encrypt li > div,.dc-slot .body") && el.scrollHeight > el.clientHeight + 3) out.push(`装不下 ${el.className || el.tagName} 「${txt}」 ${el.scrollHeight}/${el.clientHeight}`);
      if (el.matches("input") && b.height < 34 && !el.closest(".tiny .slim,.mini .slim")) // 派对房里弹键盘只剩两百多像素高，没在写的两条收窄
        out.push("输入框太矮 " + Math.round(b.height));
    }
    if (q(".dc-game") && !q(".dc-sheet")) {
      const R = (e: Element | null) => e?.getBoundingClientRect();
      for (const d of Array.from(document.querySelectorAll(".dc-dock"))) { const b = R(d)!; if (b.bottom > H + 1) out.push(`底栏超出屏幕 ${Math.round(b.bottom)}/${H}`); }
      for (const b of Array.from(document.querySelectorAll<HTMLElement>(".dc-dock > button"))) if (b.offsetHeight && b.offsetHeight < 42) out.push("按钮太矮 " + b.textContent);
      const slot = R(q(".dc-slot")); if (slot && (slot.height < (innerHeight - q(".dc-game")!.offsetHeight > 150 ? 40 : 44) || slot.width < 90)) out.push(`插口太小 ${Math.round(slot.width)}×${Math.round(slot.height)}`);
      const boxes = Array.from(document.querySelectorAll(".dc-top,.dc-side,.dc-panel,.dc-verdict,.dc-dock")).map((e) => [e.className, R(e)!] as const);
      boxes.forEach(([a, x], i) => boxes.slice(i + 1).forEach(([b, y]) => { const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (w > 3 && h > 3) out.push(`${a} 和 ${b} 叠在一起 ${Math.round(h)}`); }));
    }
    // 能点的东西取九个点，真能点到它本身才算没被挡（弹层和关门开门时不查）
    if (!q(".dc-sheet,.dc-doors") && q(".dc-game")) for (const el of Array.from(document.querySelectorAll<HTMLElement>(".dc-game :is(input,button,a)"))) {
      const b = el.getBoundingClientRect(); if (!b.width || !b.height || el.closest(".tiny .slim") || getComputedStyle(el).visibility === "hidden" || (el as HTMLButtonElement).disabled && !el.matches("input,.dc-dock *")) continue;
      let n = 0; for (const x of [0.12, 0.5, 0.88]) for (const y of [0.15, 0.5, 0.85]) { const h = document.elementFromPoint(b.left + b.width * x, b.top + b.height * y); if (h && (el === h || el.contains(h))) n++; }
      if (n < 9) out.push(`被挡住 ${el.className || el.tagName} 「${(el.getAttribute("aria-label") ?? el.textContent ?? "").slice(0, 12)}」 ${n}/9，高 ${Math.round(b.height)}`);
    }
    return [...new Set(out)];
  });
  bad.forEach((x) => problems.add(`${name}：${x}`));
};
const hold = (x: boolean) => bots.forEach((b) => { b.hold = x; if (!x) void b.think(); });
/** 照真人那样点中心：线索框要能聚焦、写了不丢；情报记录只能打开记录，不能点到旁边的队伍 */
const probe = async (p: Page, name: string) => {
  const center = async (q: ReturnType<Page["locator"]>) => { const b = await q.boundingBox(); if (b) await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(130); return !!b; };
  if (name.startsWith("10")) for (let i = 0; i < 3; i++) {
    const q = p.locator(".dc-encrypt input").nth(i); await center(q); const on = await q.evaluate((e) => e === document.activeElement); await p.keyboard.type("试"); await p.waitForTimeout(80);
    if (!on || (await q.inputValue()) !== "试") problems.add(`${name}：第 ${i + 1} 个线索框点中心写不进去`); else did.add("点中心写线索"); await q.fill("");
  }
  const note = p.locator(".dc-dock >> text=情报记录");
  if (/^(12|14|20|22)/.test(name) && await note.count()) {
    const on = () => p.locator(".dc-side.on").evaluateAll((x) => x.map((e) => e.getAttribute("data-team")).join()), was = await on();
    await center(note.first()); if (!(await has(p, ".dc-sheet")) || (await on()) !== was) problems.add(`${name}：点情报记录中心没打开记录`); else did.add("点中心开情报记录");
    if (await has(p, ".dc-sheet")) { await press(p, ".dc-sheet >> text=关闭"); await p.waitForTimeout(250); }
  }
};
/** 这个画面第一次出现：停住别人，每种屏幕查一遍、截一张 */
const once = async (p: Page, name: string, wait = 500) => {
  if (seen.has(name) || (process.env.ONLY && !name.startsWith(process.env.ONLY))) return;
  seen.add(name); hold(true); await p.waitForTimeout(wait);
  for (const [w, h] of VPS) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(260); await audit(p, `${name} ${w}×${h}`); await p.screenshot({ path: `${OUT}/${name}-${w}x${h}.jpg`, type: "jpeg", quality: 82 }); await probe(p, `${name} ${w}×${h}`); }
  await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(250);
};
const has = (p: Page, s: string) => p.locator(s).count();
const press = (p: Page, s: string) => p.locator(s).first().click({ timeout: 2000 }).then(() => true, () => false);
const long = async (p: Page, s: string) => { const b = await p.locator(s).first().boundingBox({ timeout: 1500 }).catch(() => null); /* 队友可能先锁了 */ if (!b) return; await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(760); await p.mouse.up(); };
const drag = async (p: Page, from: string, to: string) => {
  const a = await p.locator(from).first().boundingBox(), b = await p.locator(to).first().boundingBox();
  if (!a || !b) return;
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 7 }); await p.mouse.up();
};
const LIVE = ".phase-guess .dc-board.live"; // 宽屏两块板并排，只操作还能接的那块
const label = (p: Page, i: number) => p.locator(`${LIVE} [data-tape="${i}"]`).first().getAttribute("aria-label").then((x) => Number(x?.match(/接在 (\d)/)?.[1] ?? 0));
const A = await open("房主"), B = await open("玩家"), who = new Map([[A, "房主"], [B, "玩家"]]);
const names = ["阿明", "大黄先生", "青青", "Christopher", "米粒", "阿豆"];
if (PARTY) {
  const enter = async (p: Page, url: string, name: string) => {
    await p.addInitScript((n) => localStorage.setItem("zl:nickname", n), name); await p.goto(url);
    await p.waitForSelector(".party-lobby, .party-entry-gate");
    if (!(await has(p, ".party-lobby"))) { if (await has(p, "[name=party-entry-mode]")) await p.getByRole("radio", { name: VOICE ? /语音房/ : /文字房/ }).check(); await p.getByRole("button", { name: VOICE ? /闭麦加入/ : /文字房/ }).last().click(); await p.waitForSelector(".party-lobby"); }
  };
  await enter(A, URL + "/?party=new&choose=1", "小红");
  const party = new globalThis.URL(A.url()).searchParams.get("party")!;
  await enter(B, `${URL}/?party=${party}`, "起名字好难啊啊");
  for (let i = 2; i < N; i++) bots.push(await Bot.party(URL, party, names[i - 2], r));
  await A.click('.party-games button[data-game="dc"]'); await A.click(".party-detail .party-start-button");
  for (const p of [A, B]) await p.waitForSelector(".dc-lobby");
} else {
  await A.goto(URL + "/?game=dc"); await A.waitForSelector(".dc-form"); await once(A, "00入口");
  await A.fill(".dc-form input", "小红"); await A.click("text=创建房间"); await A.waitForSelector(".dc-code");
  const code = (await A.textContent(".dc-code b"))!.trim();
  for (let i = 6; i > N; i--) { await A.click('[aria-label="减少人数"]'); await A.waitForTimeout(200); }
  for (let i = 6; i < N; i++) { await A.click('[aria-label="增加人数"]'); await A.waitForTimeout(200); }
  await B.goto(`${URL}/?game=dc&room=${code}`); await B.fill(".dc-form input", "起名字好难啊啊"); await B.click(".dc-form >> text=入座"); await B.waitForSelector(".dc-lobby").catch(async (e) => { await B.screenshot({ path: OUT + "/进不去.png" }); throw e; });
  for (let i = 2; i < N; i++) bots.push(await Bot.join(URL, code, names[i - 2], r));
}
await B.waitForTimeout(300);
await press(B, "text=换到白队"); await B.waitForTimeout(250); if (await press(B, "text=换到黑队")) did.add("换队");
await once(A, "01候场-房主"); await once(B, "01候场-玩家"); hold(false);
for (const b of bots) if (b.s && !b.s.view && !b.s.players[b.s.mySeat!]?.ready) await b.act({ type: "READY" });
for (const p of [B, A]) await p.locator(".dc-dock-lobby >> text=准备").first().click();
await A.click(".dc-dock-lobby >> text=开始"); await A.waitForSelector(".dc-game"); await B.waitForSelector(".dc-game");
await A.waitForTimeout(700); await A.screenshot({ path: `${OUT}/05关门.jpg`, type: "jpeg", quality: 80 }); await A.waitForTimeout(1300);
if (VOICE) { await A.reload(); await A.waitForSelector(".dc-game", { timeout: 9000 }); for (const p of [A]) if (await p.waitForSelector(".party-voice-choice-compact", { timeout: 5000 }).then(() => 1, () => 0)) did.add("语音提示条在"); }
if (PARTY) { await B.reload(); await B.waitForSelector(".dc-game", { timeout: 9000 }).then(() => did.add("派对房刷新回座"), () => problems.add("派对房刷新后没回到牌桌")); }

if (PARTY && process.env.RULES === "off") for (const p of [A, B]) { await p.click(".party-brief-bar >> text=我看懂了").catch(() => problems.add("规则速览收不起来")); await p.waitForTimeout(600); if (await has(p, ".party-brief-bar")) problems.add(who.get(p) + "点了「我看懂了」规则速览还在"); }

/** 真密码：假玩家里谁是那队的加密者就问谁，真浏览器写的线索就从页面上看 */
const codes: Record<string, number[]> = {};
const truth = async (team: number) => {
  for (const b of bots) { const v = b.s?.view; if (v?.myTeam === team && v.myCode) return v.myCode; }
  for (const p of [A, B]) { const v = await p.locator(".dc-truth").allTextContents(); if (v.length === 3 && (await p.locator(`.dc-app.team-${team ? "black" : "white"}`).count())) return v.map(Number); }
  return codes[team] ?? null;
};
/** 想要的结局：决定这次猜对还是猜错 */
const answer = async (p: Page, mineBoard: boolean) => {
  const my = (await p.locator(".dc-app.team-black").count()) ? 1 : 0, team = mineBoard ? my : 1 - my, code = await truth(team), wrong = (c: number[]) => [c[1], c[0], c[2]];
  if (!code || !END) return pickCode(r);
  if (END === "win") return mineBoard || my === 0 ? code : wrong(code);
  return mineBoard ? code : wrong(code); // tie：都解对、都没截到，打满 8 轮
};
for (const b of bots) b.plan = (x) => { // 有真浏览器能动手的那块板，留给它
  const v = x.s!.view!, T = v.teams[v.myTeam], me = x.s!.mySeat!, human = v.players.findIndex((p, i) => p.team === v.myTeam && (p.name === "小红" || p.name.startsWith("起名字")));
  if (v.phase === "CLUE" && T.encryptor === me && !T.clueDone && ((v.round === 1 && !seen.has("13等线索-第1轮")) || (v.round === 2 && !did.has("记猜测")))) return null; // 等真浏览器看完「等线索」的画面
  if (v.phase !== "GUESS") return undefined;
  if (!T.done.decode && T.encryptor !== me && T.encryptor === human) { const c = bots.map((y) => y.s?.view).find((y) => y?.myTeam === v.myTeam && y.myCode)?.myCode ?? codes[v.myTeam]; return { type: "GUESS", kind: "decode", guess: END && c ? c : pickCode(r) }; }
  return null;
};

const step = async (p: Page): Promise<boolean> => {
  const w = who.get(p)!, team = (await p.locator(".dc-app.team-black").count()) ? 1 : 0;
  if (await has(p, ".dc-doors")) return false;
  if (await has(p, ".phase-clue .dc-encrypt") && !(await has(p, ".dc-sheet"))) {
    codes[team] = (await p.locator(".dc-encrypt .flap").allTextContents()).map(Number);
    const words = (await p.locator(".dc-encrypt .about b").allTextContents()), clues = pickClues(r, words), box = p.locator(".dc-encrypt input");
    await once(p, `10写线索-第${await p.textContent(".dc-round .dc-digits")}轮-${who.get(p)}`, 700);
    if (!did.has("回车写下一条")) {
      await box.nth(0).fill(words[0] + "一样"); if (await has(p, "text=不能直接写关键词") && await p.locator(".dc-dock > button").isDisabled()) did.add("拦住关键词");
      await box.nth(0).fill(clues[0]); await box.nth(0).press("Enter"); await p.keyboard.type(clues[1]); await p.keyboard.press("Enter"); await p.keyboard.type(clues[2]); await p.waitForTimeout(100);
      if (await box.nth(2).inputValue() === clues[2]) did.add("回车写下一条");
      await p.reload(); await p.waitForSelector(".dc-encrypt"); if (await p.locator(".dc-encrypt input").nth(2).inputValue() === clues[2]) did.add("刷新后线索还在");
    } else for (let i = 0; i < 3; i++) await box.nth(i).fill(clues[i]);
    if (!seen.has("键盘")) {
      seen.add("键盘"); hold(true); await box.nth(1).focus();
      for (const [x, y] of [[390, 440], [360, 340]]) { await p.setViewportSize({ width: x, height: y }); await p.waitForTimeout(350); await audit(p, `键盘弹出 ${x}×${y}`); await p.screenshot({ path: `${OUT}/键盘弹出-${x}x${y}.jpg`, type: "jpeg", quality: 82 }); }
      await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(200);
    }
    await once(p, "11线索写好"); await press(p, "text=发送情报"); hold(false); await p.waitForTimeout(200);
    if (await has(p, ".phase-clue .dc-tape")) await once(p, `12线索交了等对手-第${await p.textContent(".dc-round .dc-digits")}轮`, 600);
    hold(false); return true;
  }
  if (await has(p, LIVE)) {
    const mine = (await has(p, ".dc-duo")) ? (await has(p, `.dc-duo section:first-child .dc-board.live`)) > 0 : (await p.locator('.dc-side.on[data-team="' + team + '"]').count()) > 0, g = await answer(p, mine), tag = mine ? "解码" : "截获";
    if (!did.has("点一下就接上")) { await press(p, `${LIVE} [data-slot="${g[0]}"]`); await p.waitForTimeout(150); if (await label(p, 0) === g[0]) did.add("点一下就接上"); }
    await once(p, `20${tag}-接线中-${w}${process.env.ONLY === "20" ? "-第" + await p.textContent(".dc-round .dc-digits") + "轮" : ""}`, 700); hold(true);
    if (!did.has("拖线")) {
      const spare = [1, 2, 3, 4].find((d) => !g.includes(d))!;
      await drag(p, `${LIVE} [data-tape="1"]`, `${LIVE} [data-slot="${spare}"]`); await p.waitForTimeout(250); if (await label(p, 1) === spare) did.add("拖线");
      await press(p, `${LIVE} [data-slot="${spare}"]`); await p.waitForTimeout(250); if (await label(p, 1) === 0) did.add("拔线");
      await press(p, `${LIVE} [data-slot="${g[1]}"]`); await press(p, `${LIVE} [data-slot="${g[2]}"]`); await p.waitForTimeout(200);
      await press(p, `${LIVE} [data-tape="0"]`); await press(p, `${LIVE} [data-slot="${g[1]}"]`); await p.waitForTimeout(250); if (await label(p, 0) === g[1] && await label(p, 1) === g[0]) did.add("换线");
    }
    for (let i = 0; i < 3; i++) if (await label(p, i) !== g[i]) { await press(p, `${LIVE} [data-tape="${i}"][aria-pressed="false"]`); await press(p, `${LIVE} [data-slot="${g[i]}"]`); await p.waitForTimeout(90); }
    await p.waitForTimeout(300); await once(p, `21${tag}-接好了`, 500);
    if (!did.has("松手不算")) { await press(p, ".dc-hold"); await p.waitForTimeout(200); if (await has(p, "text=按住别松手") && await has(p, LIVE)) did.add("松手不算"); }
    await long(p, ".dc-hold"); hold(false); await p.waitForTimeout(250);
    if (!mine || !(await has(p, ".dc-side.todo"))) await once(p, "22锁好等别人", 500);
    hold(false); return true;
  }
  if (await has(p, ".phase-guess .dc-side.todo:not(.on)")) { if (await has(p, ".dc-truth")) await once(p, "23加密者看队友接线"); await press(p, ".dc-side.todo"); hold(false); return true; }
  if (await has(p, ".phase-result .dc-verdict.over")) { await once(p, `30揭晓完-${await has(p, ".dc-verdict .grid:not(.three)") > 0 ? "有截获" : "第1轮"}`, 400); hold(false); if (await press(p, ".dc-dock .dc-primary")) did.add("看完去下一轮"); return true; }
  if (await has(p, ".phase-tiebreak .dc-tie input:not([disabled])")) {
    await once(p, "40猜词决胜"); const box = p.locator(".dc-tie input"); for (let i = 0; i < 4; i++) await box.nth(i).fill(["月亮", "火锅", "长城", "冰箱"][i]);
    if (!seen.has("决胜键盘")) { seen.add("决胜键盘"); await box.nth(2).focus(); await p.setViewportSize({ width: 360, height: 340 }); await p.waitForTimeout(350); await audit(p, "决胜键盘 360×340"); await p.screenshot({ path: `${OUT}/决胜键盘.jpg`, type: "jpeg", quality: 82 }); await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await p.waitForTimeout(200); }
    await long(p, ".dc-hold"); did.add("猜词决胜"); hold(false); return true;
  }
  return false;
};
let early = false, over = false, tick = 0, film = 0;
while (Date.now() - t0 < MS) {
  if (PARTY && !(await has(A, ".dc-final")) && await has(A, ".party-result")) early = true;
  if (await has(A, ".dc-final") && await has(B, ".dc-final")) { over = true; break; }
  if (await has(A, ".phase-result .dc-verdict:not(.over)")) {
    if (process.env.ONLY) { for (const p of [A, B]) await press(p, "text=直接看结果"); }
    else if (film < 2 && (await has(A, ".dc-verdict .grid:not(.three)") > 0 ? film === 1 : film === 0)) { film++; for (let i = 0; i < 11; i++) { await A.screenshot({ path: `${OUT}/演出${film}-${String(i).padStart(2, "0")}.jpg`, type: "jpeg", quality: 75 }); await A.waitForTimeout(620); } did.add("看完整段揭晓"); }
    else if (film === 2) for (const p of [A, B]) if (await press(p, "text=直接看结果")) did.add("跳过揭晓");
  }
  const a = await step(A), b = await step(B);
  if (!a && !b) {
    for (const p of [A, B]) {
      if (await has(p, ".phase-clue .dc-writing") && !(await has(p, ".dc-doors"))) {
        const round = await p.textContent(".dc-round .dc-digits"); await once(p, round === "1" ? "13等线索-第1轮" : "14等线索-看对手记录", 700);
        if (round !== "1" && !did.has("记猜测")) { await press(p, (await has(p, ".dc-duo")) ? ".dc-duo section:last-child [data-slot]" : "[data-slot]"); await p.waitForTimeout(300); if (await has(p, ".dc-sheet .dc-cols input")) { await p.locator(".dc-sheet .dc-cols input").first().fill("月亮"); await once(p, "50情报记录", 300); await press(p, "text=关闭"); if (await has(p, ".dc-slot >> text=月亮")) did.add("记猜测"); } }
      }
    }
    if (!did.has("菜单")) { await press(B, "text=菜单"); if (await has(B, ".dc-roster")) { did.add("菜单"); await once(B, "51菜单", 300); } await press(B, "text=关闭"); }
    hold(false); await A.waitForTimeout(60);
    if (++tick % 40 === 0) bots.forEach((x) => void x.think());
  }
}
if (!over) { problems.add(`${MS / 1000} 秒内没有打完`); await A.screenshot({ path: OUT + "/卡住-房主.png" }); await B.screenshot({ path: OUT + "/卡住-玩家.png" }); }
else {
  await A.waitForTimeout(300); await A.screenshot({ path: `${OUT}/59开门.jpg`, type: "jpeg", quality: 80 }); await A.waitForTimeout(2600); await once(A, "60终局-房主"); await once(B, "60终局-玩家");
  if (PARTY) {
    if (early) problems.add("派对总结算抢在终局前面弹出来了");
    await A.waitForSelector(".party-result", { timeout: 20000 }).then(() => did.add("派对总结算"), () => problems.add("派对总结算没出来"));
    for (const [p, w] of [[A, "房主"], [B, "玩家"]] as const) await once(p, "70派对结算-" + w);
  } else {
    await A.screenshot({ path: `${OUT}/60终局-整页.jpg`, type: "jpeg", fullPage: true });
    await press(A, "text=再来一局"); await A.waitForSelector(".dc-lobby").then(() => did.add("再来一局"), () => problems.add("再来一局没有反应"));
  }
}
["换队", ...(N === 4 ? ["回车写下一条", "拦住关键词", "刷新后线索还在"] : []), ...(seen.has("14等线索-看对手记录") ? ["记猜测"] : []), "点一下就接上", "拖线", "拔线", "换线", "松手不算", "看完整段揭晓", "看完去下一轮", "菜单", PARTY ? "派对总结算" : "再来一局", ...(END === "tie" ? ["猜词决胜", "跳过揭晓"] : [])].filter((x) => over && !did.has(x) && !(process.env.ONLY && x.includes("揭晓"))).forEach((x) => problems.add("没做成：" + x));
bots.forEach((b) => b.socket.close()); await browser.close();
console.log(`${N} 人，${Math.round((Date.now() - t0) / 1000)} 秒；操作：${[...did].join("、")}`);
console.log(problems.size ? "问题：\n" + [...problems].join("\n") : "PASS");
process.exit(problems.size ? 1 : 0);
