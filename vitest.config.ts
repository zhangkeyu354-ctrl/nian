import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["packages/**/test/**/*.test.{ts,tsx}", "apps/**/test/**/*.test.{ts,tsx}"], maxWorkers: 1,
    // 电脑同时在跑别的时，几款游戏的整局模拟会超过默认的 5 秒，报成假失败；真卡死的 60 秒也会报出来
    testTimeout: 60_000 },
});
