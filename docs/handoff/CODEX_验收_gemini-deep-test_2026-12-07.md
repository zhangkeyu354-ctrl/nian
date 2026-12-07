# Codex 复验：gemini/deep-test（2026-12-07）

## 结论：退回，不合并 main

验收基线 `origin/main` 为 `7a0cb258`，Gemini 分支为 `ad0a2ba2`。在独立工作树试合并无冲突；发现报告的几项“通过”缺乏有效验收证据，已中止合并。`main` 未推送。

## 必查项

### 1. 范围

`git diff --stat origin/main...origin/gemini/deep-test`：46 文件、6605 行新增。只有 `.gitignore`、`apps/web/src/cn/cn.css` 为产品相关改动，其余为 `docs/deep-test/` 的 JSON/报告和 `scripts/deep-test/` 驱动。无规则引擎、服务器判定、共用核心、测试断言删除或放宽；无 PNG、录屏、`data/`、`tmp/`、`output/`、`node_modules` 入库。行动代号 CSS 两处 `overflow-x: clip` 与本任务有关。未增加图片、字体或轮询流量。玩家公告中的反馈弹窗修复已由此前 `6e638a9d` 单独上线；这次行动代号的 CSS 修复尚无玩家公告。

### 2. 全量检查

在独立工作树执行 `npm ci --ignore-scripts` 后实测：

```text
npm run typecheck
> tsc --noEmit
退出码 0

npm run build
✓ built in 13.67s
退出码 0

npm test -- --maxWorkers=4 --reporter=dot
Test Files  219 passed | 1 skipped (220)
Tests       2408 passed | 1 skipped (2409)
Duration    448.40s
退出码 0
```

### 3. 报告说法与代码抽查

`round3-results.json` 有 28 行，所有布尔字段均为 `true`。抽查 `cn`、`cs`、`xb` 实际重跑，三款均由脚本驱动普通房和派对房到终局；其中 `cs` 抓 30 帧、`xb` 抓 21 帧。两款以前的零帧问题确实已修。

但 19/28 款结果缺少新加的 `privacyDetail`，说明这些旧行没有按改进后的抓包断言全部重跑。`_harness.ts` 的 `framesAdvanced = tap.frameCount() >= framesBeforeOffline` 恒容许帧数不变，无法证明断网后重新收到数据。隐私断言只查找 `hands` 的双重数组文字形态，不能支持“没有任何隐藏信息泄露”的广义结论。脚本中仍有 `as any`，另有若干空 `catch`；未见 `@ts-ignore`。

最大人数检查在 `_harness.ts` 中发出 `START` 后没有验证 ack 或服务器阶段，随后只检查页面横向宽度，却写入 `maxPlayersR1Ok = true`。因此该字段不能证明“最大人数进入第一轮”。

### 4. 双视角手机实测与截图

本地服务器 `apps/server/src/main.ts`，Playwright 390×844，抽查行动代号 `cn`、犯罪现场 `cs`、瞎掰王 `xb`：三款脚本均报告普通房/派对房终局、`layoutIssues: []`，并生成房主和普通玩家截图。行动代号结算画面未见横向裁切。

但犯罪现场房主与普通玩家截图、瞎掰王普通玩家截图均被新手教学弹窗盖住，结算正文和按钮无法检查。实际截图保存在本地工作树 `docs/deep-test/{cn,cs,xb}/`，未提交。脚本主要通过 Socket 驱动行动，不能算已用两个浏览器视角亲手点完三款整局；该验收项未完成。

### 5. 用户硬性要求

行动代号 390px 截图未见横向溢出；抽查截图的教学弹窗阻挡结算信息，不能确认所有底栏、文字和手牌要求。CSS 没改变整体风格。无新增产品媒体或轮询。行动代号修复需要玩家公告，本分支没有。

## 修复与未修问题

本次没有修改 Gemini 的产品代码或测试脚本。全量检查和抽查结果已记录，避免在证据不完整时推送上线。

| 严重度 | 问题 | 复现与建议 |
|---|---|---|
| P1 | 结算截图被新手教学盖住 | 查看本地 `docs/deep-test/cs/{host,guest}-settle.png` 和 `xb/guest-settle.png`。脚本需关闭教学弹窗后分别验证双方结算正文、按钮可见、无裁切，再截图。 |
| P1 | 断网恢复断言可假阳性 | `_harness.ts` 中帧数 `>=` 改为确实出现新数据，并验证重连身份/房间状态；重跑受影响游戏。 |
| P1 | 19 款沿用旧隐私结果 | 19 行缺 `privacyDetail`。修正检查覆盖后重跑全部 28 款；不要沿用旧 JSON 真值。 |
| P1 | 最大人数第一轮断言不足 | 校验 `START` 成功、服务器进入首轮，再测双视角布局。 |
| P2 | 隐私检查范围过窄 | 按各游戏真正私密字段和接收身份做白名单/反向对照，而非仅匹配 `hands` 双数组。 |
| P2 | 玩家公告缺失 | 为行动代号手机结算横向溢出修复补一条玩家能懂的公告。 |

## 发给 Gemini 的修改指令

请在 `gemini/deep-test` 修复复验报告中的 P1/P2：关闭 `cs`、`xb` 等新手教学后再核对并截图双方真正结算页；断网恢复必须证明重连后收到新状态；最大人数需确认服务器确实进入第一轮；隐私检查按每款游戏的私密字段逐款验证，并重跑全部 28 款，不沿用缺少 `privacyDetail` 的旧结果。行动代号 CSS 修复补玩家公告。报告每格以重跑后的真实结果填写，失败标 ❌。完成后推分支，交 Codex 复验；不要动 `main`。
