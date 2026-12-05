# 幸运四叶草开发验收报告

> 本文是首轮记录。第二轮界面改版、断线裁定和最新截图见 [第二轮修改与截图](followup-report.md)。

日期：2026-12-05（东京时间）  分支：`codex/so-clover`  状态：待 Claude 验收；未合并或推送 `main`。

## 实现

- 用户定稿经典卡库原样放入 `packages/so-clover/data/classic-cards.json`。原文件和仓库文件 SHA-256 一致（前缀 `9E4AAA19F9A45C44`）。220 张、880 个不同词。
- 纯函数规则引擎：3–6 人、共享牌库不重复、四个提示词、旋转、1/2 张干扰卡、随机初始方向、同步摆牌、两次作答、正确卡锁定、6 分/0–4 分计分、轮流推理及全队结算。
- 服务器权威房间：座位凭证、命令序号、断线恢复、房主设置/踢人/再来一局、私密视图、三秒揭晓、房间历史最高。正式房间固定种子关闭。
- 派对房适配器：复用现有入座、回房和多人房流程；大厅新增幸运四叶草入口与 SVG 临时封面。
- 手机界面：原创 SVG/CSS 叶片与四边词卡、点击/拖动、旋转、规则说明、写词、推理与结算。移动与旋转先在本地显示，服务器拒绝时回弹；移动者姓名与座位颜色在卡牌旁短暂显示。正式大厅封面提示词与公告草稿已保存，公告未发布。
- 官方规则核对：[Repos Production 英文规则书](https://cdn.svc.asmodee.net/production-rprod/storage/downloads/games/so-clover/sc-en01-rules-16197761427wP8d.pdf) 第 1–6 页；线上决定者及中文提示词限制来自本次用户授权的 `task.md`。

## 检查

- `npx vitest run apps/server/test/party-coverage.test.ts packages/so-clover/test/game.test.ts`：2 个测试文件、73 项通过（其中新游戏规则 7 项）。
- `npm run typecheck`：通过。
- `npm run build`：通过。
- `ENTRY_GAME=sc npx tsx scripts/verify-entry-matrix.mts`：12 个派对/独立房人数场景通过，结果 `entry-matrix.json`。
- `scripts/verify-entry-browsers.mts`（sc，仅两浏览器）：房号加入、进游戏、刷新、回房、局中加入全部通过；日志 `screens/entry-browsers.txt`。
- `scripts/verify-sc-flow.ts`：3 人完整对局，浏览器两席，等待→写词→推理→揭晓→结算；卡位点击与模拟触摸拖放同步，页面脚本错误 `[]`，横向溢出 `false`，12 张截图。
- `reference/`：仅 README 和 `.gitkeep`，无原版照片/PDF。
- `npm test`（单 worker，退出码 0）：`Test Files 212 passed | 1 skipped (213)`；`Tests 2396 passed | 1 skipped (2397)`；完整原始输出见 `full-tests-serial.txt`。曾尝试 4 worker 并行，其他游戏的计时用例失败，已停止并用默认配置完整重跑；部分输出保存在 `full-tests-parallel-incomplete.txt`。

## 截图自查

| 阶段 | 截图 |
|---|---|
| 房主/普通玩家 | [房主](screens/lobby-host-390x844.png) · [普通玩家](screens/lobby-guest-390x844.png) |
| 自己操作/看别人操作 | [写词](screens/clue-own-390x844.png) · [旁观](screens/solve-owner-390x844.png) |
| 推理/同步/揭晓 | [决定者 390×844](screens/solve-decider-390x844.png) · [360×740](screens/solve-360x740.png) · [844×390](screens/solve-844x390.png) · [同步落牌](screens/solve-click-sync-390x844.png) · [揭晓](screens/reveal-390x844.png) |
| 结算 | [390×844](screens/finish-390x844.png) · [360×740](screens/finish-360x740.png) · [844×390](screens/finish-844x390.png) |
| 质感对照 | [Flip 7 房间](screens/fl.png) · [幸运四叶草房间](screens/sc.png) |

自查：390×844 主界面无横向滚动；底部操作区使用 sticky；规则说明、按钮反馈、卡牌层次可见。桌游棋盘在手机横屏需要纵向滚动。官方美术、Logo 均未使用。

## 尚未完成或局限

- 正式大厅封面 WebP 待用户按提示词生成；当前是原创 SVG 临时封面。
- 第一次全对的叶片散开与第一次出错的短暂抖动已编码，完整浏览器流程未覆盖第一轮全对的动画帧。
- 断线处理问题已在第二轮由用户裁定并实现，见 [第二轮修改报告](followup-report.md)。
