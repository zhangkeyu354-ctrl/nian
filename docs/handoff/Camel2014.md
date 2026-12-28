# 骆驼大赛 · 2014 初版

独立工作树 E:/camel2014，分支 codex/camel-2014。入口 /?game=camel，私人房间和派对房均使用 camel 前缀事件，座位凭证留在当前浏览器，房间保存在服务端 data/camel2014。已接入派对房，未提供机器人和离线模式。开发资料包共 13 项文件通过 SHA-256，对照的 2014_base_EN.pdf 摘要为 d62dffe774f42f7cd19ac41c99a660e7ab70f0e3d8ed5549f684a2d7249cd45c。原件不入库。

| source_level | source_ref | status | 对应实现 |
|---|---|---|---|
| B | 2014_base_EN.pdf p.1–2 | CONFIRMED | 2–8 人、3 币、五色骰各 1–3 等概率，最年轻者先手。房主指定先手，同格顺序任意，服务器随机排列 |
| B | 同书 p.2–3 | CONFIRMED | 16 格，栈顶领先，移动时带走上方全组，正常叠顶，顺时针每回合一次行动 |
| B | 同书 p.3 | CONFIRMED | 取 5/3/2 票、金字塔、沙漠板。改放须换格，禁止第 1 格、非空格、其他地形相邻格。触发后主人立即 +1，绿洲前进叠顶，海市蜃楼后退垫底 |
| B | 同书 p.3–4 | CONFIRMED | 封冠军或末名，每色共用一张。五骰用完结算，按第一票面、第二 +1、其余 −1 和金字塔 +1 合计后扣付。下家继续 |
| B | 同书 p.2、4 | CONFIRMED | 越线立即结算最后赛段，再按冠军、末名分别逐张计分。正确按顺序 8/5/3/2/1，之后 1，错误 −1。余额不负，并列同胜 |

## 本机复核

- 运行 npm run build 和 npm run server 后，将 CAMEL_URL 指向服务地址，执行 node --import tsx scripts/cu-smoke.mjs。可用 CAMEL_SCREENSHOT 指定截图位置，CAMEL_RANDOM=1 增加 25 秒交互压力测试。
- 初版 Vitest 输出 Tests 5 passed (5)，含固定种子 2–8 人整局。双浏览器从大厅开局、封牌隔离、刷新、地形、赛段票、掷骰到结算输出 24 获胜 · 乙。加入断网恢复及连续操作后另一次输出 68 获胜 · 甲。数字是脚本循环序号。移动端截图见 ../camel-up/mobile.png。
- 大厅与房间显示检查通过（79 款游戏）。大厅操作检查全部通过。未做真人真机、弱网延迟、独立新手盲测。浏览器只覆盖本机浏览器环境。
- 后续依次为 2018 第二版、Supercup、裁判骆驼、撒哈拉大奖赛、2016 纸牌版与追赶奖杯。不得把二版逆行骆驼或纸牌版规则混入初版。
- 补接派对房、标题字体、来源与统计前，全套 Vitest 输出 7 failed | 6501 passed | 1 skipped。补完后重跑全部 5 份失败文件和初版测试，输出 6 passed (6)，335 passed (335)。npm run typecheck 与 npm run build 通过。初次全站浏览器回归因低内存、页面超时且构建版本已更新而中止，全站 npm run check 未通过，不作为上线依据。
- 更新后私人房双人断线重连整局输出 19 获胜 · 甲。node scripts/cu-eight.mjs 用 8 个独立会话指定 8 号先手，拦截第 9 人并确认全桌同一胜者，输出 8 seats agree, ninth rejected 获胜 · 访客8。
- 派对房首次断线测试发现重载误入私人房，原因是同时带有 party 和 game 参数。入口改为优先判断 party。
- 修正入口后重新打包，node --import tsx scripts/verify-play.mts camel 输出 ✓ camel 163 秒，点到按钮 6/6 种，1 款全部通过。截图见 ../camel-up/party.png。
