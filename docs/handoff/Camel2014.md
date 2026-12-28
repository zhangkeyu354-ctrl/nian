# 骆驼大赛（全系列）

2026-12-28 起由 Claude 接手。大厅归在「运气手速」。入口 /camel.html，派对房内嵌同一页（?party=1，座位凭证用 postMessage 传入）。候场由房主选玩法。

| 玩法 | rules.edition | 人数 | 规则文件 | 牌桌 |
|---|---|---|---|---|
| 第二版（默认） | 2 | 3–8 | packages/camel-up/index.ts | camel.html |
| 2014 初版，可加 long spicy camera spots pals referee whirl | 1 | 2–8，超级杯四项全开 9–10 | 同上 | camel.html |
| 2016 纸牌版，可加 trophies | 2016 | 2–6 | cards.ts | camel/cards.js |
| 2023 纸牌版 | 2023 | 只有 4 | cards.ts | camel/cards.js |
| 淡季商队 | 2021 | 3–5 | offseason.ts | camel/off.js |

- 每步在 state.event 留一份结构化记录，网页照它演动画。
- 房间：apps/server/src/camel.ts。大家同时做的步骤（纸牌版分牌、淡季出价）带 step，别人先做完不算过期。派对里谁都能按开赛，自己开的桌由开桌的人按。
- 图：apps/web/public/camel/，全部由 docs/camel-up/样张/scene.py 渲染（主题 wood）。
- 不外发：押全场的颜色、别人的手牌、淡季里别人的钱和出价、市场暗牌。
- 验收：先起服务器，再跑 node scripts/verify-camel.mjs 人数 前缀 步数 玩法，玩法如 2、1+long+camera、2016+trophies、2023。淡季用 node scripts/verify-offseason.mjs 人数 前缀。环境变量 CU_URL、CU_OUT、CU_VIEW。
- 没做：机器人、回合倒计时、淡季扩展 Show Off。真手机和音效没有实际听看过。

## CHECK_REQUIRED
- 2023 纸牌版 2、3、5、6 人的设置卡没找到，所以只开放 4 人。
- 淡季商队 127 张货物牌背面，8 种拍卖条件各几张没找到，暂按机会均等，规则页有写明。
- Show Off 扩展没有规则书，没做。

## 其他版本的规则依据
| source_level | source_ref | status |
|---|---|---|
| B | 2018_second_EN.pdf | CONFIRMED |
| B | 2015_supercup_EN.pdf、2015_referee_EN.pdf | CONFIRMED |
| B | 2016_cards_EN.pdf | CONFIRMED |
| D | 2023 版规则文字稿和 4 人设置卡实拍 2023_setup_photo.jpg | 4 人 CONFIRMED，其余 CHECK_REQUIRED |
| B | 2021_offseason_EN.pdf p.1–6，附录见 2021_offseason_UA.pdf p.7–8 | 除拍卖条件张数外 CONFIRMED |

## 2014 初版规则依据

| source_level | source_ref | status | 对应实现 |
|---|---|---|---|
| B | 2014_base_EN.pdf p.1–2 | CONFIRMED | 2–8 人、3 币、五色骰各 1–3 等概率，最年轻者先手。房主指定先手，同格顺序任意，服务器随机排列 |
| B | 同书 p.2–3 | CONFIRMED | 16 格，栈顶领先，移动时带走上方全组，正常叠顶，顺时针每回合一次行动 |
| B | 同书 p.3 | CONFIRMED | 取 5/3/2 票、金字塔、沙漠板。改放须换格，禁止第 1 格、非空格、其他地形相邻格。触发后主人立即 +1，绿洲前进叠顶，幻影后退垫底 |
| B | 同书 p.3–4 | CONFIRMED | 封冠军或末名，每色共用一张。五骰用完结算，按第一票面、第二 +1、其余 −1 和金字塔 +1 合计后扣付。下家继续 |
| B | 同书 p.2、4 | CONFIRMED | 越线立即结算最后赛段，再按冠军、末名分别逐张计分。正确按顺序 8/5/3/2/1，之后 1，错误 −1。余额不负，并列同胜 |

## 规则书复核（2026-12-28）

Antigravity 拿规则书逐条对代码，报的不一致又翻原书核过，改了这些：

- 裁判骆驼：拆开的一排走到只剩一只，或一只骆驼单独停到裁判格，就是普通骆驼，从它底下钻进去的能驮着它走（裁判规则页、2014 规则书第 3 页）。
- 淡季商队 A1：翻到几张不一样的同类货，自己挑一张留下（乌克兰语附录第 8 页），新步骤 `want`。
- 淡季商队 A2、F2：标记可以攒着一起用，公用的各 5 个（附录第 8 页的注，英文规则书第 3 页）。
- 新纸牌版：跑道接到 24 格以后，黑骆驼最多搬到最后一格，不进终点格。
- 规则页里写漏写错的话一起改了。

淡季商队 B1：附录文字写“换别处任意一张”，招牌图标画的是明牌换明牌。站长 2026-12-28 定：开房时加开关，默认关，照图标只换明牌；打开（`anyswap`）后别处的暗牌也能换，没偷看过的暗牌由服务器随机抽一张，换出去的明牌扣着留在那个市场。扣着留下是按“两张对调位置”理解的，附录没有另外写明。

按现有做法不改：2016 纸牌版钱一样少时，规则书让年纪最小的先走，网页不知道年龄，按座位顺序算。