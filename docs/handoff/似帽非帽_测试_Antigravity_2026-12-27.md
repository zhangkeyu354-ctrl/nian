# 似帽非帽测试（给 Antigravity）

> 站长 2026-12-27 21:22（上海）：“批量检查继续antigravity做”。

只测试、只写报告，**不改代码、不提交、不推送、不合并**。全程用中文。

## 守则
- 只能写 `D:\claude-tmp\mz-qa-1227`。不要碰 `E:\DBD-BoardGame-Web`、`E:\mz-work` 和其他文件夹，不要改 Antigravity 的全局设置。
- 不要用 `git push`、`git reset`、`git clean`。只连本机服务器，不要对线上网站跑测试。
- 失败就如实写，不要为了通过去改测试或跳过。没跑的写「没跑」和原因。只结束你自己启动的进程。
- 电脑内存小，一次只跑一项。全站检查在 GitHub 上跑，这里不要跑 `npm run check`。

## 准备
仓库在 `D:\claude-tmp\mz-qa-1227\nian`，分支 `claude/project-thread-beucmv`。`git log -1` 记下版本号，`npm ci`，浏览器没装就 `npx playwright install chromium`，然后 `npm run build`。

## 依次跑，输出各存一个 txt
1. `npm run verify:mz-engine -- 100`：全部设置 × 每种人数各 100 局。超过 40 分钟就停，改跑 `-- 20`，写明跑了多少。
2. `npm run verify:mz-stuck`
3. `npm run verify:mz-looks`
4. `npm run verify:mz-browsers` 跑 2 遍。
5. `npm run verify:lobby`
6. `npm run verify:refresh`、`npm run verify:site-stats`：按 `AGENTS.md` 写的办法启动，`verify:refresh` 能只测 mz 就只测 mz。

## 亲眼看
自己开浏览器：手机竖屏 390×844 打一局基础版（加 3 个电脑），电脑 1366×768 打一局隐姓埋名（加 4 个电脑），360×640 打一局流行文化、每人三件、加满 8 人。
- 每一步能不能说清：轮到谁、刚才发生了什么、我该点什么。说不清就截图。
- 牌、字、按钮有没有出屏、互相盖住、看不清。
- 右上角“菜单”打得开、关得掉；中途刷新回来还是自己的座位。
- 演出有没有闪、跳、牌飞错地方、停住不动。

## 报告
写 `D:\claude-tmp\mz-qa-1227\报告.md`：版本号；每条是通过、没通过还是没跑；没通过的贴原始报错和截图路径。最后一行只写 `结论：全部通过` 或 `结论：有问题`。
