// 只给 verify-cs-browsers 用：在服务器启动前加载，让测试能把时钟往前拨（不用干等天亮），并指定第二轮抽到哪个事件。
import fs from "node:fs";
const file = process.env.CS_CLOCK, want = process.env.CS_EVENT, now = Date.now.bind(Date), random = Math.random, from = Array.from;
let ahead = 0, forced = 0;
setInterval(() => { try { ahead = Number(fs.readFileSync(file, "utf8")) || 0; } catch { /* 还没写 */ } }, 50).unref();
Date.now = () => now() + ahead;
if (want) {
  // 洗牌从后往前换：第一次换到最前面，后面都不动，想要的事件就成了牌堆顶
  Math.random = () => { if (!forced) return random(); const first = forced === -1; forced = first ? 200 : forced - 1; return first ? 0 : 0.99999; };
  Array.from = function (...a) { const list = from.apply(this, a); if (list.length === 6 && list[0] === "event-01") { forced = -1; return [...list.filter((x) => x !== want), want]; } return list; };
}
