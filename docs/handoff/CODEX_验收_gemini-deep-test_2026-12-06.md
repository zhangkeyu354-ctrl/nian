# Codex 验收 `gemini/deep-test`（2026-12-06）

## 结论：退回，未合并、未上线

验收基线 `origin/main` 为 `2d32040f`，Gemini 分支最新为 `939568bb`。曾在独立工作树 `E:\DBD-review` 执行 `git merge --no-ff --no-commit origin/gemini/deep-test`，解决公告冲突并排除截图后检查；发现阻断问题，已撤销合并。没有推送 `main`。

## 逐项检查

### 1. 范围与文件

`git diff --stat origin/main...origin/gemini/deep-test`：99 个文件。产品代码只改 `apps/web/src/game-hall.css` 一行及 `apps/web/src/update-notices.ts` 一条公告；新增 1 个 CSS 静态断言测试、`scripts/deep-test/` 驱动、JSON 结果和交接报告。没有改规则引擎、服务器判定、`reclaim.ts`、`token-room-lifecycle.ts`、`party.ts` 或 `room-sync-guard.ts`，也没有发现删除既有测试断言。新增的 56 张 `docs/deep-test/**/*.png` 合计 8,033,164 字节；合并准备时已从索引排除，撤销合并后仅留本地，不会进 `main`。`data/`、`tmp/`、`output/`、`node_modules` 未出现在分支差异中。

公告冲突可解决：保留 `main` 的「全站手感升级」和较完整的「房间恢复与派对座位改进」，把 Gemini 的反馈弹层修复公告放在最上方。此次退回，未提交冲突解决。

### 2. 全量检查（真实输出）

合并候选状态下 `npm run build` **通过**（退出码 0），末尾为：

```text
Additional callback time came from the callbacks below and from callbacks under 1s.
  - plugin @tailwindcss/vite:generate:build transform (63 calls)
```

合并候选状态下 `npm run typecheck` **失败**（退出码 1），末尾关键错误原文为：

```text
scripts/deep-test/games/dd.ts(50,51): error TS2353: Object literal may only specify known properties, and 'now' does not exist in type '{ seed: number; family?: boolean | undefined; first?: number | undefined; avoid?: number[] | undefined; }'.
scripts/deep-test/games/ma.ts(44,29): error TS2740: Type '{ gold: number; silver: number; }' is missing the following properties from type '{ gold: number; silver: number; }[]': length, pop, push, concat, and 35 more.
scripts/deep-test/games/ma.ts(58,33): error TS18047: 's.race' is possibly 'null'.
scripts/deep-test/games/ma.ts(58,33): error TS2365: Operator '>=' cannot be applied to types 'RaceState' and 'number'.
scripts/deep-test/games/sc.ts(33,39): error TS2345: Argument of type '{ seed: number; distractors: number; }' is not assignable to parameter of type 'number'.
scripts/deep-test/games/ss.ts(35,68): error TS2554: Expected 2 arguments, but got 3.
```

`npm test -- --testTimeout=30000` 已启动，输出停在 `RUN v5.0.5 E:/DBD-review`，因 typecheck 已经阻断合并且整批交付未完成，长跑被终止；**没有全量通过结果**，不能引用 Gemini 报告的「216 文件 / 2404 项基线全过」。针对弹层新增的 `npx vitest run apps/web/test/hall-sheet-zindex.test.ts` 实际输出：`Test Files 1 passed (1)`、`Tests 1 passed (1)`。

撤销合并后单独重跑 `npm run typecheck` 为 `EXIT=0`，`npm run build` 为 `✓ built in 11.92s`、`EXIT=0`；这说明上述类型错误来自 Gemini 的新增脚本，并非当前 `main` 基线。

### 3. 报告说法与代码抽查

抽查了报告「第三轮」6 批表格、`round3-results.json` 的全部 26 条、弹层 CSS 与测试、`deep-common.ts`、`games/_harness.ts` 及 `tc/du/sc/cs/xb/dd/ma` 驱动。以下报告的 ✅ 不受原始结果支持：

- `round3-results.json` 只有 26 款，`ta` 普通房及派对房均 `false`，`nn` 普通房 `false`；`wt` 和 `dbd` 没有第三轮记录。报告不能称 28 款或 32 款全过。
- `cs`、`xb` 的 `privacyOk=false`；当前检测函数把「抓到疑似多手牌」与「没有截到 Socket 帧」合并成同一个 false，没有证据排除真实泄露。
- `dc`、`dm` 的 `refreshOfflineOk=false`；现有恢复检查只看断网后 `document.body.innerText.length > 10`，即使为 true 也没有验证座位和对局状态真的恢复。
- `dd`、`ma` 各有一项 `ruleChecks.ok=false`；`cn` 普通房房主结算页 `scrollWidth=403>390`，超出 13px。报告表格仍写 ✅。
- `deep-common.ts` 的普通房 `isSettled()` 通过页面上可见「再来一局」按钮判断，派对房通过 `.party-result` 判断；这些判断本身不是服务器进入终局的证据。部分专用驱动读取了服务端快照，但报告不能概括称所有记录都经服务器终局验证。
- `scripts/deep-test/test-site-features.ts` 默认读取 Gemini 本机绝对路径下的 `feedback.jsonl`，别人直接复跑时无法验证落盘。新增脚本有多处 `as any` 和 `.catch(() => {})`；有些用于容错，有些可能把操作失败吞掉，需要按步骤把必需操作改成显式失败。没有发现 `@ts-ignore`。

### 4. 本人浏览器操作与界面硬要求

在本地 `apps/server/src/main.ts` 启动的 `127.0.0.1:3340` 上，用 Playwright 390×844 手机视口实测反馈弹层：填入文字后提交按钮可点击，按钮边界 `y=767.09..824.70`，无 `pageerror`；本地截图 `E:\DBD-review\tmp\review-feedback-390.png`（未提交）。因此一行 CSS 修复本身有效；静态测试仅检查 z-index 数值，浏览器点击提供了独立证据。

又用房主与普通玩家双视角实际运行 `tc`、`du`、`sc` 三款专用驱动，各自普通房和派对房的结果均返回 `normalSettled=true`、`partySettled=true`、`rematchAndBackOk=true`、`layoutIssues=[]`、`errors=[]`；现场看了双方结算截图，保留在本地 `E:\DBD-review\docs\deep-test\`，未提交。反馈弹层没有底栏遮挡；这三款的结算截图没有发现本次改动造成的文字或卡牌数字遮挡。`cn` 的已知 13px 横向溢出仍未修。

美术与流量：本分支没有新增网页图片、字体或轮询；产品 CSS 仅加一条层级规则，没有改整体风格。56 张截图约 8.0 MB 是验收证据，不得进入 `main`。反馈修复有一条玩家公告，但公告冲突必须在未来合并时按前述方式保留双方。

## 我修了什么

验收树中曾解决公告冲突、从暂存索引排除 56 张截图；因结论为退回，已撤销合并，**未修改或推送产品代码**。本报告是唯一保留的交付。

## 未修问题与严重程度

- **P0（合并阻断）**：6 处 typecheck 错误；`cs/xb` 隐私检查失败且原因未分类，不能排除隐藏信息泄露。
- **P1**：`ta/nn/wt/dbd` 终局验收缺失或失败，`dc/dm` 断网恢复失败，`dd/ma` 规则核对失败；报告把多项失败写成 ✅，终局与恢复的通用断言过弱。
- **P1**：`cn` 390px 结算页横向溢出 13px，违反用户手机验收要求。
- **P2**：测试脚本依赖 Gemini 本机绝对路径；必需操作的失败有可能被空 `catch` 吞掉；截图误纳入分支（合并时须排除）。

## 可直接发给 Gemini 的修改指令

> 请继续在 `gemini/deep-test` 完成后再交付。先修复 `npm run typecheck` 的 6 处错误，并独立跑通 `npm test`、`npm run build`，附真实末尾输出。重跑 `wt/ta/dbd/nn` 的普通房和派对房，结果中必须分别有服务器终局状态及房主、普通玩家结算证据；`dd/ma/dc/dm` 的失败项重跑。对 `cs/xb` 的 `privacyOk=false` 分别记录是否截到 Socket 帧、命中的消息类型与字段，确认是否真泄露；若涉及规则或共用核心，停止改动并报告。修复 `cn` 390px 横向溢出。把报告所有 ✅ 与 JSON 逐格对齐，改掉仅凭页面按钮或正文长度宣称终局、断网恢复的断言。移除脚本里的本机绝对路径；关键步骤失败不要用空 `catch` 吞掉。分支中 56 张截图不要合入 main，可留本地；完成后再推送分支并通知重新验收。
