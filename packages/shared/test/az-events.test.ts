import { expect, test } from "vitest";
import { AZ_EDITIONS, applyAz, azSettings, botAz, createAz, waitingAz } from "../src/az/index.ts";

// 牌桌按事件编号演动画：编号断了或重了，砖就不飞、直接跳过去（2026-12-22 出过）
test.each(AZ_EDITIONS.map(e => e.id))("%s 整局的事件编号一个接一个", edition => {
  let s = createAz(["a", "b"], azSettings({ edition }), 7), last = 0;
  const check = () => { for (const e of s.events.filter(e => e.n > last)) { expect(e.n).toBe(last + 1); last = e.n; } expect(last).toBe(s.eventNo); };
  check();
  for (let i = 0; i < 600 && s.phase === "playing"; i++) { const seat = waitingAz(s)[0]; s = applyAz(s, seat, botAz(s, seat, "normal")); check(); }
  expect(s.phase).toBe("ended");
});
