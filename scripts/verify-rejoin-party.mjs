// 派对房：每款游戏开局后，真浏览器里的玩家刷新 3 次，检查派对成员数和游戏座位里有没有多出「自己」
import { chromium } from "playwright";
import { io } from "socket.io-client";
// 用法：先 npm run build 并启动服务器，再 REJOIN_URL=http://127.0.0.1:端口 node scripts/verify-rejoin-party.mjs [游戏代号...]
const base = process.env.REJOIN_URL ?? "http://127.0.0.1:3271";
const call = (s, e, r) => s.timeout(6000).emitWithAck(e, r);
const joinEvents = { dbd: "room:join", tp: "dp:join", fa: "dp:join" };
const browser = await chromium.launch();
const probe = io(base);
const games = (await call(probe, "party:create", { name: "Probe" })).snapshot.games; probe.disconnect();
const only = process.argv.slice(2);
const bad = [];
const scan = (snap, name) => { const text = JSON.stringify(snap ?? {}); const found = new Set(text.match(new RegExp(`"${name}\\d*"`, "g")) ?? []); return [...found]; };
for (const g of games.filter(g => !only.length || only.includes(g.game))) {
  const host = io(base); const fillers = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 760 } });
  await ctx.addInitScript(() => localStorage.setItem("party-name", "刷新甲"));
  const page = await ctx.newPage();
  try {
    const party = await call(host, "party:create", { name: "房主乙" });
    await page.goto(`${base}/?party=${party.code}`);
    await page.waitForFunction(k => !!localStorage.getItem(k), "party:" + party.code, { timeout: 15000 });
    if (!g.bots) for (let i = 2; i < g.min; i++) { const f = io(base); fillers.push(f); await call(f, "party:join", { code: party.code, name: "填充" + i }); }
    const entered = new Promise(r => host.once("party:enter", r));
    const start = await call(host, "party:start", { code: party.code, token: party.token, game: g.game, addBots: g.bots });
    if (!start.ok) { bad.push(`${g.game}: 开局失败 ${start.error}`); continue; }
    const seat = await entered;
    await page.waitForTimeout(3000);
    const before = await call(host, "party:sync", { code: party.code, token: party.token });
    for (let i = 0; i < 3; i++) { await page.reload(); await page.waitForTimeout(3000); }
    const after = await call(host, "party:sync", { code: party.code, token: party.token });
    const ev = joinEvents[g.game] ?? `${g.game}:join`;
    const pushed = [];
    const grab = (_event, payload) => pushed.push(payload);
    host.onAny(grab);
    const room = await call(host, ev, { code: seat.code, token: seat.token });
    await new Promise(r => setTimeout(r, 800));
    host.offAny(grab);
    // 有的游戏入座回执里不带快照，快照随后单独推送（如我是大老板）
    const names = scan(room.snapshot ?? room.data ?? pushed.find(p => p && p.code === seat.code && p.players), "刷新甲");
    const members = after.snapshot.members.map(m => m.name + (m.online ? "" : "(离线)"));
    const okMembers = after.snapshot.members.length === before.snapshot.members.length && after.snapshot.members.find(m => m.name === "刷新甲")?.online;
    const line = `${g.game}: 成员 ${members.join(",")} · 游戏里 ${names.join(",") || "(没找到)"} · ${page.url().replace(base, "")}`;
    console.log((okMembers && names.length === 1 ? "OK  " : "BAD ") + line);
    if (!(okMembers && names.length === 1)) bad.push(line);
  } catch (e) { bad.push(`${g.game}: ${e.message}`); console.log("ERR", g.game, e.message); }
  finally { host.disconnect(); fillers.forEach(f => f.disconnect()); await ctx.close(); }
}
await browser.close();
console.log(bad.length ? "\n问题：\n" + bad.join("\n") : "\n全部通过");
process.exit(bad.length ? 1 : 0);
