# 《聪明绝顶》接手说明

## 工作区
同机请打开 D:\Archive\codex-docs\clever-site，分支 codex/clever-adult，仓库 https://github.com/zhangkeyu354-ctrl/nian.git 。本次交接基于 463e61fd97f8e0cc9d24930b8f8efc0cf103b1c8。交接时所有本功能改动都在工作区，含未跟踪的新文件。先看 git status -sb 和 git diff，不要重置或清理。同机已有改动时无需再应用补丁。不要直接在旧 nian 目录开发。

异机请在仓库中以该提交新建干净工作树，解压交接包后在新工作树根目录执行以下命令，按实际位置调整补丁路径。

    git apply --check ../clever.patch
    git apply ../clever.patch
    npm ci --ignore-scripts

交接包只含功能差异、必要素材、测试及说明，不含整站、存档、凭证或用户原始规则包。需要核对原版规则时，同机参考上一级 clever-ref 及原附件第一卷 V2、第二卷 V6。异机可请用户重新附上两卷。

## 开工顺序
1. 阅读工作区和仓库 AGENTS.md、docs/handoff/协作规则_多个AI共用仓库.md、docs/测试规则.md、docs/新游戏界面验收清单.md、docs/clever-adult.md。后者以末尾本地交付记录为准。
2. 先运行 node tests/clever-adult.mjs 和 node tests/clever-room.mjs。再运行 npm run typecheck、npm run build 和 npm run server。端口如有占用，先核实进程，再选空闲端口。桌面入口 http://127.0.0.1:3000/clever/station.html ，端口随服务调整。旧 index.html 不是选桌入口。
3. 在第二个 PowerShell 窗口设 $env:HALL_URL='http://127.0.0.1:3000'，依次运行 node tests/clever-online.mjs、node tests/clever-browser.mjs、node tests/clever-feedback.mjs、node tests/clever-station.mjs、node tests/clever-layout.mjs。浏览器测试需要 Playwright Chromium，有些截图会写入仓库上一级。
4. 前一轮上述七项测试有通过记录，另有构建、类型检查和大厅筛选通过记录。不能由此推断每条规则都已验证或全站回归通过。优先复核九盘边界、断线占座和邀请链路，检查手机和电脑实机截图。核对最新主线后再集成，尤其注意两个共享文件的其他游戏改动。合并前做 npm run check 和大厅验收，未获确认不要推 main 或部署。

## 产品与代码
成人四代经典与挑战 I 加红狐 Mixed 共九盘。单人、同屏和 2–4 人私人联机。儿童版排除。联机按座位依次结算被动选择，使用独立六位房号，尚未验证公网跨设备及生产环境重启持久性。没有公开发布。
- apps/web/public/clever 下 station.* 为选桌，table.html、game.js、ink.js、table.css 为游戏，art/ 为图和字，engine.js 与 data.js 为共享规则和盘面，online.js 为联机前端。
- apps/server/src/clever.mjs 为房间服务，入口 main.ts。大厅入口 apps/web/src/GameHall.tsx。不要共享含座位令牌的房间存档。
- 保留狐狸快车原创铁路套色版画、车票、五站选盘和圈划反馈。用户看重独创性，反感通用 AI 风格，不要模仿参考酒吧或回退水晶金边。重点检查选骰预告、确认、连锁、放大、结算。手机与电脑都要看实际画面。
